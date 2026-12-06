import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { PostgresRedisOutboxDispatcher, REALTIME_REDIS_CHANNEL } from '../src/outbox/postgres-redis-outbox-dispatcher.js';

test('PostgresRedisOutboxDispatcher: Transactional SKIP LOCKED claim and Redis Pub/Sub publishing', async (t) => {
  const publishedMessages: Array<{ channel: string; message: string }> = [];
  const mockPublisher = {
    publish: async (channel: string, message: string) => {
      publishedMessages.push({ channel, message });
    },
  };

  const eventId = randomUUID();
  const matchId = randomUUID();
  const correlationId = randomUUID();
  let statusUpdateCalled = false;
  let failureRecorded = false;

  await t.test('1. Successfully claims pending event and publishes envelope to Redis', async () => {
    const mockClient = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('BEGIN') || sql.includes('COMMIT') || sql.includes('ROLLBACK')) {
          return { rows: [] };
        }
        if (sql.includes('SELECT event_id, event_type')) {
          return {
            rows: [
              {
                event_id: eventId,
                event_type: 'MATCH_RESULT_PROVISIONAL',
                event_version: 1,
                aggregate_type: 'MATCH',
                aggregate_id: matchId,
                aggregate_version: '2',
                correlation_id: correlationId,
                occurred_at: new Date('2026-10-22T21:00:00Z'),
                payload: { score_a: 2, score_b: 1 },
                attempts: 0,
              },
            ],
          };
        }
        if (sql.includes('UPDATE infra.outbox_event') && sql.includes('published_at')) {
          statusUpdateCalled = true;
          assert.equal(params[0], eventId);
          return { rowCount: 1 };
        }
        return { rows: [] };
      },
      release: () => {},
    };

    const mockPool = {
      connect: async () => mockClient,
      query: async () => ({ rows: [] }),
    };

    const dispatcher = new PostgresRedisOutboxDispatcher(mockPool as any, mockPublisher);
    const result = await dispatcher.dispatchOne();

    assert.equal(result, true);
    assert.equal(statusUpdateCalled, true);
    assert.equal(publishedMessages.length, 1);
    assert.equal(publishedMessages[0]?.channel, REALTIME_REDIS_CHANNEL);

    const parsedEnvelope = JSON.parse(publishedMessages[0]!.message);
    assert.equal(parsedEnvelope.event_id, eventId);
    assert.equal(parsedEnvelope.event_type, 'MATCH_RESULT_PROVISIONAL');
    assert.equal(parsedEnvelope.aggregate_type, 'MATCH');
    assert.equal(parsedEnvelope.aggregate_id, matchId);
    assert.equal(parsedEnvelope.aggregate_version, 2);
    assert.deepEqual(parsedEnvelope.data, { score_a: 2, score_b: 1 });
  });

  await t.test('2. Returns false when no pending events are due (idle state)', async () => {
    const mockClient = {
      query: async (sql: string) => {
        if (sql.includes('SELECT event_id, event_type')) {
          return { rows: [] }; // No pending rows
        }
        return { rows: [] };
      },
      release: () => {},
    };

    const mockPool = {
      connect: async () => mockClient,
      query: async () => ({ rows: [] }),
    };

    const dispatcher = new PostgresRedisOutboxDispatcher(mockPool as any, mockPublisher);
    const result = await dispatcher.dispatchOne();

    assert.equal(result, false);
  });

  await t.test('3. Records failure attempts and exponential backoff when publisher throws', async () => {
    const failingPublisher = {
      publish: async () => {
        throw new Error('REDIS_CONNECTION_REFUSED');
      },
    };

    const mockClient = {
      query: async (sql: string) => {
        if (sql.includes('SELECT event_id, event_type')) {
          return {
            rows: [
              {
                event_id: eventId,
                event_type: 'MATCH_STATE_CHANGED',
                event_version: 1,
                aggregate_type: 'MATCH',
                aggregate_id: matchId,
                aggregate_version: '3',
                correlation_id: correlationId,
                occurred_at: new Date(),
                payload: { new_state: 'PLAYING' },
                attempts: 1,
              },
            ],
          };
        }
        return { rows: [] };
      },
      release: () => {},
    };

    const mockPool = {
      connect: async () => mockClient,
      query: async (sql: string, params: any[]) => {
        if (sql.includes('UPDATE infra.outbox_event') && sql.includes('SET attempts = $2')) {
          failureRecorded = true;
          assert.equal(params[0], eventId);
          assert.equal(params[1], 2); // attempts 1 -> 2
          return { rowCount: 1 };
        }
        return { rows: [] };
      },
    };

    const dispatcher = new PostgresRedisOutboxDispatcher(mockPool as any, failingPublisher);

    await assert.rejects(async () => {
      await dispatcher.dispatchOne();
    }, /REDIS_CONNECTION_REFUSED/);

    assert.equal(failureRecorded, true);
  });
});
