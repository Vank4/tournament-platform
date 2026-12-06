import type { Pool, PoolClient } from 'pg';
import { ApplicationError } from '../../shared/errors/application-error.js';

export type Transaction = Pick<PoolClient, 'query'>;
export interface ConnectionPool { connect(): Promise<Pick<PoolClient, 'query' | 'release'>>; }
export interface CanonicalResponse { status: number; body: Record<string, unknown>; }
export interface OutboxRecord {
  eventId: string; eventType: string; eventVersion: number;
  aggregateType: string; aggregateId: string; aggregateVersion: string;
  correlationId: string; occurredAt: string; payload: Record<string, unknown>;
}
export interface AuditRecord {
  id: string; actorId: string | null; action: string;
  resourceType: string; resourceId: string; correlationId: string;
  metadata: Record<string, unknown>;
}

// Infrastructure adapter. Callers must supply authorized actor, validated command,
// canonical request hash and allowlisted public response/event/audit metadata.
// Never persist credentials, PII or private evidence in these generic records.
export class FoundationStore {
  constructor(private readonly pool: ConnectionPool | Pool) {}

  async transaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    let discard: Error | undefined;
    try {
      await client.query('BEGIN');
      try {
        const value = await work(client);
        await client.query('COMMIT');
        return value;
      } catch (error) {
        try { await client.query('ROLLBACK'); }
        catch { discard = new Error('Transaction rollback failed'); }
        throw error;
      }
    } finally { client.release(discard); }
  }

  async appendOutbox(tx: Transaction, event: OutboxRecord): Promise<void> {
    await tx.query(`INSERT INTO infra.outbox_event
      (event_id,event_type,event_version,aggregate_type,aggregate_id,aggregate_version,correlation_id,occurred_at,payload)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
    [event.eventId, event.eventType, event.eventVersion, event.aggregateType,
      event.aggregateId, event.aggregateVersion, event.correlationId,
      event.occurredAt, JSON.stringify(event.payload)]);
  }

  async appendAudit(tx: Transaction, audit: AuditRecord): Promise<void> {
    await tx.query(`INSERT INTO audit.audit_log
      (id,actor_id,action,resource_type,resource_id,correlation_id,metadata)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [audit.id, audit.actorId, audit.action, audit.resourceType,
      audit.resourceId, audit.correlationId, JSON.stringify(audit.metadata)]);
  }

  async executeOnce(scope: { actorId: string; command: string; key: string; requestHash: string },
    work: (tx: Transaction) => Promise<CanonicalResponse>): Promise<CanonicalResponse> {
    return this.transaction((tx) => this.executeOnceWithin(tx, scope, work));
  }

  // Reuse the caller's authorized transaction; do not open a nested transaction.
  async executeOnceWithin(tx: Transaction, scope: { actorId: string; command: string; key: string; requestHash: string },
    work: (tx: Transaction) => Promise<CanonicalResponse>): Promise<CanonicalResponse> {
    if (!scope.command || !/^[A-Za-z0-9_.:-]{1,128}$/.test(scope.key) || !/^[a-f0-9]{64}$/.test(scope.requestHash)) {
      throw new Error('Invalid internal idempotency scope');
    }
    // Unique conflict waits for the other transaction. Failed commands roll back
    // their reservation, so no durable incomplete records are created here.
    await tx.query(`INSERT INTO infra.idempotency_record (actor_id,command,key,request_hash)
      VALUES ($1,$2,$3,$4) ON CONFLICT (actor_id,command,key) DO NOTHING`,
    [scope.actorId, scope.command, scope.key, scope.requestHash]);
    const result = await tx.query<{ request_hash: string; response_status: number | null; response_body: Record<string, unknown> | null }>(
      `SELECT request_hash,response_status,response_body FROM infra.idempotency_record
       WHERE actor_id=$1 AND command=$2 AND key=$3 FOR UPDATE`, [scope.actorId, scope.command, scope.key]);
    const row = result.rows[0];
    if (!row) throw new Error('Idempotency reservation missing');
    if (row.request_hash !== scope.requestHash) throw new ApplicationError('IDEMPOTENCY_KEY_REUSED');
    if (row.response_status !== null && row.response_body !== null) {
      return { status: row.response_status, body: row.response_body };
    }
    const response = await work(tx);
    if (!Number.isInteger(response.status) || response.status < 200 || response.status > 299 || !response.body || Array.isArray(response.body)) {
      throw new Error('Only successful public object responses may be persisted');
    }
    await tx.query(`UPDATE infra.idempotency_record SET response_status=$4,response_body=$5::jsonb
      WHERE actor_id=$1 AND command=$2 AND key=$3`,
    [scope.actorId, scope.command, scope.key, response.status, JSON.stringify(response.body)]);
    return response;
  }

  async consumeOnce(consumer: string, eventId: string, effect: (tx: Transaction) => Promise<void>): Promise<boolean> {
    if (!consumer) throw new Error('Consumer name is required');
    return this.transaction(async (tx) => {
      const result = await tx.query(`INSERT INTO infra.processed_event (consumer,event_id)
        VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING event_id`, [consumer, eventId]);
      if (result.rows.length === 0) return false;
      // Only transactional application effects; external network calls are not
      // exactly-once and must use a downstream outbox/provider idempotency key.
      await effect(tx);
      return true;
    });
  }

  async dispatchOne(publish: (event: OutboxRecord) => Promise<void>, maxAttempts = 5): Promise<boolean> {
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new Error('Invalid delivery retry limit');
    const outcome = await this.transaction(async (tx) => {
      const result = await tx.query<{
        event_id: string; event_type: string; event_version: number;
        aggregate_type: string; aggregate_id: string; aggregate_version: string;
        correlation_id: string; occurred_at: Date; payload: Record<string, unknown>; attempts: number;
      }>(`SELECT event_id,event_type,event_version,aggregate_type,aggregate_id,aggregate_version,
        correlation_id,occurred_at,payload,attempts FROM infra.outbox_event
        WHERE published_at IS NULL AND dead_lettered_at IS NULL AND next_attempt_at <= now()
        ORDER BY next_attempt_at,occurred_at,event_id
        LIMIT 1 FOR UPDATE SKIP LOCKED`);
      const row = result.rows[0];
      if (!row) return 'idle' as const;
      // Await a durable delivery acknowledgement. Publisher must be bounded and
      // idempotent by eventId. Crash after publish/before commit means redelivery.
      try { await publish({
        eventId: row.event_id, eventType: row.event_type, eventVersion: row.event_version,
        aggregateType: row.aggregate_type, aggregateId: row.aggregate_id,
        aggregateVersion: row.aggregate_version, correlationId: row.correlation_id,
        occurredAt: row.occurred_at.toISOString(), payload: row.payload,
      }); } catch {
        const attempts = row.attempts + 1;
        const seconds = Math.min(300, 2 ** Math.min(attempts - 1, 16));
        await tx.query(`UPDATE infra.outbox_event SET attempts=$2::integer,
          next_attempt_at=now()+make_interval(secs=>$3::double precision),
          dead_lettered_at=CASE WHEN $2::integer >= $4::integer THEN now() ELSE NULL END,
          last_error_code='DELIVERY_FAILED' WHERE event_id=$1`, [row.event_id, attempts, seconds, maxAttempts]);
        return 'failed' as const;
      }
      await tx.query('UPDATE infra.outbox_event SET published_at=now() WHERE event_id=$1', [row.event_id]);
      return 'published' as const;
    });
    if (outcome === 'failed') throw new Error('Outbox delivery failed; retry state persisted');
    return outcome === 'published';
  }
}
