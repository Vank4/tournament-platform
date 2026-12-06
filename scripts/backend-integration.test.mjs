import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { FoundationStore } from '../apps/api/src/infrastructure/persistence/foundation-store.ts';
import { AcceptRuleVersion } from '../apps/api/src/modules/identity/application/accept-rule.ts';
import { PostgresRuleAcceptanceUnit } from '../apps/api/src/modules/identity/infrastructure/rule-acceptance-unit.ts';
import { createDependencyChecks, readinessStatus } from '../apps/api/src/infrastructure/health/dependency-readiness.ts';
import { migrate, readMigrations } from './migration-runner.mjs';

// Opt-in and dedicated disposable database only. Never run against production.
test('real PostgreSQL: migrations, runtime permissions, concurrency, rollback, outbox retry and consumer deduplication', {
  skip: process.env.RUN_BACKEND_INTEGRATION !== '1',
}, async () => {
  assert.ok(process.env.MIGRATION_DATABASE_URL, 'MIGRATION_DATABASE_URL is required');
  for (const value of [process.env.DATABASE_URL, process.env.MIGRATION_DATABASE_URL]) {
    assert.ok(value && new URL(value).pathname.endsWith('_test'), 'Dedicated *_test database is required');
  }
  const client = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL, connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    const dependencyChecks = createDependencyChecks({ port: 3000, databaseUrl: process.env.DATABASE_URL, redisUrl: 'redis://127.0.0.1:1' });
    const checks = { postgres: dependencyChecks.postgres, redis: async () => { throw new Error('test Redis outage'); } };
    assert.equal((await readinessStatus(checks)).ready, false, 'missing migrations must block readiness');
    const migrations = await readMigrations(fileURLToPath(new URL('../database/migrations/', import.meta.url)));
    await migrate(client, migrations);
    if(process.env.CAPTURE_LEGACY_CONTRACTS==='1')await (await import('./capture-legacy-contracts.mjs')).captureLegacyContracts(client);
    assert.deepEqual(await readinessStatus(checks), { ready: true, postgres: 'ok', redis: 'degraded' });
    const before = await client.query('SELECT name, checksum, applied_at FROM infra.schema_migrations ORDER BY name');
    await migrate(client, migrations);
    const after = await client.query('SELECT name, checksum, applied_at FROM infra.schema_migrations ORDER BY name');
    assert.deepEqual(after.rows, before.rows);
    assert.equal(after.rows.length, migrations.length);
    const schemas = await client.query("SELECT schema_name FROM information_schema.schemata WHERE schema_name IN ('wallet', 'identity', 'tournament')");
    assert.equal(schemas.rowCount, 3);
    const runtime = new pg.Client({ connectionString: process.env.DATABASE_URL });
    try {
      await runtime.connect();
      const role = await runtime.query('SELECT rolsuper FROM pg_roles WHERE rolname = current_user');
      assert.equal(role.rows[0].rolsuper, false);
      const permission = await runtime.query("SELECT has_table_privilege(current_user, 'audit.audit_log', 'DELETE') AS can_delete, has_table_privilege(current_user, 'infra.processed_event', 'INSERT') AS can_insert");
      assert.equal(permission.rows[0].can_delete, false);
      assert.equal(permission.rows[0].can_insert, true);
      const columns = await runtime.query("SELECT has_column_privilege(current_user, 'infra.outbox_event', 'payload', 'UPDATE') AS can_rewrite_payload, has_column_privilege(current_user, 'infra.outbox_event', 'published_at', 'UPDATE') AS can_publish");
      assert.equal(columns.rows[0].can_rewrite_payload, false);
      assert.equal(columns.rows[0].can_publish, true);
      const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
      try {
        const store = new FoundationStore(pool);
        const actorId = randomUUID();
        const scope = { actorId, command: 'integration-only', key: randomUUID(), requestHash: 'a'.repeat(64) };
        let executions = 0;
        const command = async (tx) => {
          executions++;
          await store.appendAudit(tx, { id: randomUUID(), actorId, action: 'integration-only', resourceType: 'TEST', resourceId: actorId, correlationId: actorId, metadata: {} });
          return { status: 201, body: { id: actorId } };
        };
        const replies = await Promise.all([store.executeOnce(scope, command), store.executeOnce(scope, command)]);
        assert.equal(executions, 1);
        assert.deepEqual(replies[0], replies[1]);
        await assert.rejects(store.executeOnce({ ...scope, requestHash: 'b'.repeat(64) }, command), { code: 'IDEMPOTENCY_KEY_REUSED' });
        const audit = await runtime.query('SELECT count(*)::int AS count FROM audit.audit_log WHERE actor_id=$1', [actorId]);
        assert.equal(audit.rows[0].count, 1);
        const failedId = randomUUID();
        await assert.rejects(store.executeOnce({ ...scope, key: failedId }, async (tx) => {
          await store.appendAudit(tx, { id: failedId, actorId, action: 'rollback-test', resourceType: 'TEST', resourceId: actorId, correlationId: actorId, metadata: {} });
          throw new Error('intentional rollback');
        }), /intentional rollback/);
        assert.equal((await runtime.query('SELECT id FROM audit.audit_log WHERE id=$1', [failedId])).rowCount, 0);
        assert.equal((await runtime.query('SELECT key FROM infra.idempotency_record WHERE key=$1', [failedId])).rowCount, 0);
        const eventId = randomUUID();
        await store.transaction((tx) => store.appendOutbox(tx, { eventId, eventType: 'INTEGRATION_ONLY', eventVersion: 1, aggregateType: 'TEST', aggregateId: actorId, aggregateVersion: '1', correlationId: actorId, occurredAt: new Date().toISOString(), payload: {} }));
        await assert.rejects(store.dispatchOne(async () => { throw new Error('delivery failed'); }), /retry state persisted/);
        assert.equal((await runtime.query('SELECT published_at FROM infra.outbox_event WHERE event_id=$1', [eventId])).rows[0].published_at, null);
        assert.equal((await runtime.query('SELECT attempts FROM infra.outbox_event WHERE event_id=$1', [eventId])).rows[0].attempts, 1);
        await client.query('UPDATE infra.outbox_event SET next_attempt_at=now() WHERE event_id=$1', [eventId]);
        assert.equal(await store.dispatchOne(async (event) => { assert.equal(event.eventId, eventId); }), true);
        assert.notEqual((await runtime.query('SELECT published_at FROM infra.outbox_event WHERE event_id=$1', [eventId])).rows[0].published_at, null);
        const deadId = randomUUID();
        await store.transaction((tx) => store.appendOutbox(tx, { eventId: deadId, eventType: 'INTEGRATION_ONLY', eventVersion: 1, aggregateType: 'TEST', aggregateId: actorId, aggregateVersion: '1', correlationId: actorId, occurredAt: new Date().toISOString(), payload: {} }));
        await assert.rejects(store.dispatchOne(async () => { throw new Error('secret transport details'); }, 1), /retry state persisted/);
        const dead = (await runtime.query('SELECT attempts,dead_lettered_at,last_error_code FROM infra.outbox_event WHERE event_id=$1', [deadId])).rows[0];
        assert.equal(dead.attempts, 1);
        assert.notEqual(dead.dead_lettered_at, null);
        assert.equal(dead.last_error_code, 'DELIVERY_FAILED');
        assert.equal(await store.dispatchOne(async () => { throw new Error('dead event must not be published'); }), false);
        let effects = 0;
        const consumed = await Promise.all([store.consumeOnce('integration-only', eventId, async () => { effects++; }), store.consumeOnce('integration-only', eventId, async () => { effects++; })]);
        assert.equal(effects, 1);
        assert.deepEqual(consumed.sort(), [false, true]);
        const retryId = randomUUID();
        await assert.rejects(store.consumeOnce('integration-only', retryId, async () => { throw new Error('effect rollback'); }), /effect rollback/);
        assert.equal(await store.consumeOnce('integration-only', retryId, async () => {}), true);
        const ruleUser = randomUUID();
        await client.query("INSERT INTO identity.user_account(id,canonical_email,status) VALUES($1,$2,'ACTIVE')", [ruleUser, `${ruleUser}@example.test`]);
        const clock = { now: () => new Date('2026-10-13T12:00:00Z') };
        const ids = { newId: randomUUID };
        const hash = 'c'.repeat(64);
        await client.query("INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES('COMMUNITY_RULES','1','2026-10-01T00:00:00Z','test-only-no-legal-content',$1,true)", [hash]);
        const unit = new PostgresRuleAcceptanceUnit(store, ids);
        const accept = new AcceptRuleVersion(unit, clock, ids);
        const acceptanceInput = { actorId: ruleUser, correlationId: randomUUID(), ruleType: 'COMMUNITY_RULES', ruleVersion: '1', contentHash: hash };
        const accepted = await Promise.all([accept.execute(acceptanceInput), accept.execute(acceptanceInput)]);
        assert.equal(accepted[0].id, accepted[1].id);
        assert.equal((await runtime.query('SELECT version FROM identity.user_account WHERE id=$1', [ruleUser])).rows[0].version, '2');
        assert.equal((await runtime.query("SELECT count(*)::int AS n FROM infra.outbox_event WHERE event_type='RULE_ACCEPTED' AND aggregate_id=$1", [ruleUser])).rows[0].n, 1);
        await assert.rejects(client.query("UPDATE identity.rule_document SET content_ref='rewritten' WHERE rule_type='COMMUNITY_RULES'"), /immutable/);
        await assert.rejects(runtime.query('DELETE FROM identity.rule_acceptance WHERE user_id=$1', [ruleUser]), /permission denied/);
        await client.query("INSERT INTO identity.rule_document(rule_type,version,effective_from,content_ref,content_hash,required) VALUES('COMMUNITY_RULES','2','2026-10-13T00:00:00Z','test-only-no-legal-content',$1,true)", ['d'.repeat(64)]);
        await assert.rejects(accept.execute(acceptanceInput), { code: 'REQUIRED_RULE_NOT_ACCEPTED' });
        const failEffects = { run: (work) => unit.run((ports) => work({ ...ports, appendEffects: async () => { throw new Error('effects failure'); } })) };
        const failAcceptance = new AcceptRuleVersion(failEffects, clock, ids);
        await assert.rejects(failAcceptance.execute({ ...acceptanceInput, ruleVersion: '2', contentHash: 'd'.repeat(64) }), /effects failure/);
        assert.equal((await runtime.query("SELECT id FROM identity.rule_acceptance WHERE user_id=$1 AND rule_version='2'", [ruleUser])).rowCount, 0);
        assert.equal((await runtime.query('SELECT version FROM identity.user_account WHERE id=$1', [ruleUser])).rows[0].version, '2');
        await client.query("UPDATE identity.user_account SET status='PERMANENTLY_BANNED' WHERE id=$1", [ruleUser]);
        await assert.rejects(accept.execute({ ...acceptanceInput, ruleVersion: '2', contentHash: 'd'.repeat(64) }), { code: 'ACCOUNT_BANNED' });
      } finally { await pool.end(); }
    } finally { await runtime.end(); }
  } finally {
    await client.end();
  }
});
