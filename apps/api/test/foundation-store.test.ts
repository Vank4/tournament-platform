import assert from 'node:assert/strict';
import test from 'node:test';
import { FoundationStore, type ConnectionPool } from '../src/infrastructure/persistence/foundation-store.js';

function fixture(rows: Record<string, unknown>[] = []) {
  const queries: string[] = [];
  let released = false;
  const connection = {
    async query(sql: string) { queries.push(sql); return { rows: sql.includes('RETURNING') || sql.startsWith('SELECT') ? rows : [] }; },
    release() { released = true; },
  };
  const store = new FoundationStore({ connect: async () => connection } as unknown as ConnectionPool);
  return { store, queries, released: () => released };
}
const scope = { actorId: '11111111-1111-4111-8111-111111111111', command: 'test.command', key: 'retry-1', requestHash: 'a'.repeat(64) };

test('transaction commits and releases one connection', async () => {
  const f = fixture();
  assert.equal(await f.store.transaction(async () => 42), 42);
  assert.deepEqual(f.queries, ['BEGIN', 'COMMIT']);
  assert.equal(f.released(), true);
});
test('failed command rolls back and releases connection', async () => {
  const f = fixture();
  await assert.rejects(f.store.transaction(async () => { throw new Error('failed'); }), /failed/);
  assert.deepEqual(f.queries, ['BEGIN', 'ROLLBACK']);
  assert.equal(f.released(), true);
});
test('idempotent retry returns stored response without executing work', async () => {
  const f = fixture([{ request_hash: scope.requestHash, response_status: 201, response_body: { id: 'public-id' } }]);
  const response = await f.store.executeOnce(scope, async () => { throw new Error('must not run'); });
  assert.deepEqual(response, { status: 201, body: { id: 'public-id' } });
  assert.ok(f.queries.some((sql) => sql.includes('FOR UPDATE')));
});
test('same key with different hash is rejected and rolled back', async () => {
  const f = fixture([{ request_hash: 'b'.repeat(64), response_status: 201, response_body: {} }]);
  await assert.rejects(f.store.executeOnce(scope, async () => ({ status: 200, body: {} })), { code: 'IDEMPOTENCY_KEY_REUSED' });
  assert.equal(f.queries.at(-1), 'ROLLBACK');
});
test('new command records canonical response before commit', async () => {
  const f = fixture([{ request_hash: scope.requestHash, response_status: null, response_body: null }]);
  await f.store.executeOnce(scope, async () => ({ status: 201, body: { accepted: true } }));
  assert.ok(f.queries.at(-2)?.startsWith('UPDATE infra.idempotency_record'));
  assert.equal(f.queries.at(-1), 'COMMIT');
});

test('idempotency reuses an existing authorized transaction without another connection',async()=>{
  const queries:string[]=[];
  const tx={query:async(sql:string)=>{queries.push(sql);return {rows:sql.startsWith('SELECT')?[{request_hash:scope.requestHash,response_status:null,response_body:null}]:[]};}};
  const store=new FoundationStore({connect:async()=>{throw new Error('Nested connection forbidden');}} as unknown as ConnectionPool);
  const result=await store.executeOnceWithin(tx as any,scope,async(actual)=>{assert.equal(actual,tx);return {status:201,body:{id:'public-id'}};});
  assert.equal(result.status,201);assert.equal(queries.includes('BEGIN'),false);assert.equal(queries.includes('COMMIT'),false);
});
test('duplicate consumed event does not execute transactional effect', async () => {
  const f = fixture();
  assert.equal(await f.store.consumeOnce('test-consumer', scope.actorId, async () => { throw new Error('must not run'); }), false);
});
test('failed consumer effect rolls back processed marker', async () => {
  const f = fixture([{ event_id: scope.actorId }]);
  await assert.rejects(f.store.consumeOnce('test-consumer', scope.actorId, async () => { throw new Error('effect failed'); }), /effect failed/);
  assert.equal(f.queries.at(-1), 'ROLLBACK');
});

test('empty outbox never invokes publisher', async () => {
  const f = fixture();
  assert.equal(await f.store.dispatchOne(async () => { throw new Error('must not run'); }), false);
  assert.ok(f.queries.some((sql) => sql.includes('SKIP LOCKED')));
});
const outbox = {
  event_id: scope.actorId, event_type: 'TEST_ONLY', event_version: 1,
  aggregate_type: 'TEST', aggregate_id: scope.actorId, aggregate_version: '1',
  correlation_id: scope.actorId, occurred_at: new Date('2026-10-13T00:00:00Z'), payload: {}, attempts: 0,
};
test('publisher failure persists retry metadata without acknowledging event', async () => {
  const f = fixture([outbox]);
  await assert.rejects(f.store.dispatchOne(async () => { throw new Error('transport unavailable'); }), /retry state persisted/);
  assert.ok(f.queries.some((sql) => sql.includes('last_error_code')));
  assert.equal(f.queries.some((sql) => sql.includes('SET published_at')), false);
  assert.equal(f.queries.at(-1), 'COMMIT');
});
test('outbox is acknowledged only after publisher resolves', async () => {
  const f = fixture([outbox]);
  assert.equal(await f.store.dispatchOne(async (event) => {
    assert.equal(event.eventId, scope.actorId);
    assert.equal(f.queries.some((sql) => sql.startsWith('UPDATE infra.outbox_event')), false);
  }), true);
  assert.ok(f.queries.at(-2)?.startsWith('UPDATE infra.outbox_event'));
  assert.equal(f.queries.at(-1), 'COMMIT');
});
test('audit and outbox append use the same command transaction', async () => {
  const f = fixture();
  await f.store.transaction(async (tx) => {
    await f.store.appendOutbox(tx, {
      eventId: scope.actorId, eventType: 'TEST_ONLY', eventVersion: 1,
      aggregateType: 'TEST', aggregateId: scope.actorId, aggregateVersion: '1',
      correlationId: scope.actorId, occurredAt: '2026-10-13T00:00:00Z', payload: {},
    });
    await f.store.appendAudit(tx, {
      id: scope.actorId, actorId: scope.actorId, action: 'test-only', resourceType: 'TEST',
      resourceId: scope.actorId, correlationId: scope.actorId, metadata: {},
    });
  });
  assert.equal(f.queries[0], 'BEGIN');
  assert.ok(f.queries[1]?.includes('INSERT INTO infra.outbox_event'));
  assert.ok(f.queries[2]?.includes('INSERT INTO audit.audit_log'));
  assert.equal(f.queries.at(-1), 'COMMIT');
});
