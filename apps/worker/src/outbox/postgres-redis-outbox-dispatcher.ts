import type { Pool, PoolClient } from 'pg';
import type { OutboxDispatcher } from './outbox-runner.js';

export interface OutboxMessagePublisher {
  publish(channel: string, message: string): Promise<void>;
}

export const REALTIME_REDIS_CHANNEL = 'tournament.realtime.events';

export class PostgresRedisOutboxDispatcher implements OutboxDispatcher {
  constructor(
    private readonly pool: Pool,
    private readonly publisher: OutboxMessagePublisher,
    private readonly channel: string = REALTIME_REDIS_CHANNEL,
  ) {}

  /**
   * Claims and dispatches one pending outbox event using transactional FOR UPDATE SKIP LOCKED.
   * Publishes standard event envelope to Redis Pub/Sub for realtime fan-out.
   */
  async dispatchOne(): Promise<boolean> {
    const client: PoolClient = await this.pool.connect();
    let claimedId: string | null = null;
    let attemptsCount = 0;

    try {
      await client.query('BEGIN');

      // 1. Claim next pending event avoiding concurrency contention
      const selectRes = await client.query<{
        event_id: string;
        event_type: string;
        event_version: number;
        aggregate_type: string;
        aggregate_id: string;
        aggregate_version: string;
        correlation_id: string;
        occurred_at: Date;
        payload: unknown;
        attempts: number;
      }>(
        `SELECT event_id, event_type, event_version, aggregate_type, aggregate_id,
                aggregate_version, correlation_id, occurred_at, payload, attempts
         FROM infra.outbox_event
         WHERE published_at IS NULL
           AND dead_lettered_at IS NULL
           AND next_attempt_at <= clock_timestamp()
         ORDER BY next_attempt_at ASC, occurred_at ASC
         LIMIT 1
         FOR UPDATE SKIP LOCKED`,
      );

      const row = selectRes.rows[0];
      if (!row) {
        await client.query('ROLLBACK');
        return false;
      }

      claimedId = row.event_id;
      attemptsCount = row.attempts;

      // 2. Build authoritative event envelope (System Spec v2.5 Section 24.2)
      const envelope = {
        event_id: row.event_id,
        event_type: row.event_type,
        event_version: row.event_version,
        aggregate_type: row.aggregate_type,
        aggregate_id: row.aggregate_id,
        aggregate_version: Number(row.aggregate_version),
        occurred_at: row.occurred_at.toISOString(),
        correlation_id: row.correlation_id,
        data: row.payload,
      };

      // 3. Publish to Redis Pub/Sub transport
      await this.publisher.publish(this.channel, JSON.stringify(envelope));

      // 4. Mark published in database
      await client.query(
        `UPDATE infra.outbox_event
         SET published_at = clock_timestamp(),
             attempts = attempts + 1
         WHERE event_id = $1`,
        [row.event_id],
      );

      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});

      // Record failure and exponential backoff
      if (claimedId) {
        await this.recordFailure(claimedId, attemptsCount, error);
      }

      throw error;
    } finally {
      client.release();
    }
  }

  private async recordFailure(eventId: string, currentAttempts: number, error: unknown): Promise<void> {
    const nextAttempts = currentAttempts + 1;
    const errorCode = error instanceof Error ? error.name : 'DISPATCH_ERROR';

    try {
      await this.pool.query(
        `UPDATE infra.outbox_event
         SET attempts = $2,
             next_attempt_at = clock_timestamp() + (interval '1 second' * power(2, least($2, 8))),
             last_error_code = $3,
             dead_lettered_at = CASE WHEN $2 >= 10 THEN clock_timestamp() ELSE NULL END
         WHERE event_id = $1`,
        [eventId, nextAttempts, errorCode],
      );
    } catch {
      // Suppress secondary error recording failure
    }
  }
}
