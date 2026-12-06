import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate, readMigrations } from './migration-runner.mjs';

const migration = { name: '0001_test.sql', checksum: 'checksum', sql: 'SELECT 1' };
function fakeClient(rows = [], failSql = false) {
  const queries = [];
  return { queries, async query(sql, parameters) {
    queries.push({ sql, parameters });
    if (failSql && sql === migration.sql) throw new Error('SQL failed');
    return { rows: sql.startsWith('SELECT name') ? rows : [] };
  } };
}
test('repository migrations have stable checksum and no outer transaction', async () => {
  const migrations = await readMigrations(fileURLToPath(new URL('../database/migrations/', import.meta.url)));
  assert.ok(migrations.length > 0);
  assert.match(migrations[0].checksum, /^[a-f0-9]{64}$/);
  assert.equal(/^BEGIN;/i.test(migrations[0].sql), false);
  assert.equal(/COMMIT;$/i.test(migrations[0].sql), false);
});
test('migration and history record commit in one transaction', async () => {
  const client = fakeClient();
  assert.deepEqual(await migrate(client, [migration]), [{ name: migration.name, status: 'applied' }]);
  const sql = client.queries.map((query) => query.sql);
  assert.ok(sql.indexOf('BEGIN') < sql.indexOf(migration.sql));
  assert.ok(sql.indexOf(migration.sql) < sql.indexOf('COMMIT'));
  assert.deepEqual(client.queries.find((query) => query.parameters)?.parameters, [migration.name, migration.checksum]);
  assert.match(sql.at(-1), /advisory_unlock/);
});
test('applied migration is skipped and checksum drift is rejected', async () => {
  const client = fakeClient([{ name: migration.name, checksum: migration.checksum }]);
  await migrate(client, [migration]);
  assert.equal(client.queries.some((query) => query.sql === 'BEGIN'), false);
  const drift = fakeClient([{ name: migration.name, checksum: 'changed' }]);
  await assert.rejects(migrate(drift, [migration]), /changed/);
  assert.match(drift.queries.at(-1).sql, /advisory_unlock/);
});
test('failed SQL rolls back and releases lock', async () => {
  const client = fakeClient([], true);
  await assert.rejects(migrate(client, [migration]), /SQL failed/);
  assert.ok(client.queries.some((query) => query.sql === 'ROLLBACK'));
  assert.equal(client.queries.some((query) => query.sql === 'COMMIT'), false);
  assert.match(client.queries.at(-1).sql, /advisory_unlock/);
});
test('status never executes pending migrations', async () => {
  const client = fakeClient();
  assert.deepEqual(await migrate(client, [migration], { statusOnly: true }), [{ name: migration.name, status: 'pending' }]);
  assert.equal(client.queries.some((query) => query.sql === 'BEGIN'), false);
});
