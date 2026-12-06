import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function readMigrations(directory) {
  const names = (await readdir(directory)).filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name)).sort();
  const versions = new Set();
  return Promise.all(names.map(async (name) => {
    const version = name.slice(0, 4);
    if (versions.has(version)) throw new Error(`Duplicate migration version: ${version}`);
    versions.add(version);
    const source = await readFile(join(directory, name), 'utf8');
    const checksum = createHash('sha256').update(source).digest('hex');
    // Legacy migration 0001 owns an outer transaction. The runner now owns it.
    const sql = source.trim().replace(/^BEGIN;\s*/i, '').replace(/\s*COMMIT;$/i, '');
    if (/\b(BEGIN|COMMIT|ROLLBACK)\s*;/i.test(sql)) throw new Error(`Nested transaction is not supported: ${name}`);
    return { name, checksum, sql };
  }));
}

export async function migrate(client, migrations, { statusOnly = false } = {}) {
  await client.query('SELECT pg_advisory_lock(74183001)');
  try {
    await client.query('CREATE SCHEMA IF NOT EXISTS infra');
    await client.query(`CREATE TABLE IF NOT EXISTS infra.schema_migrations (
      name TEXT PRIMARY KEY, checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    const { rows } = await client.query('SELECT name, checksum FROM infra.schema_migrations ORDER BY name');
    const applied = new Map(rows.map((row) => [row.name, row.checksum]));
    const known = new Set(migrations.map((migration) => migration.name));
    for (const name of applied.keys()) {
      if (!known.has(name)) throw new Error(`Applied migration missing from repository: ${name}`);
    }
    const results = [];
    let pendingSeen = false;
    // Validate the entire history before executing any pending migration.
    for (const migration of migrations) {
      if (applied.has(migration.name)) {
        if (applied.get(migration.name) !== migration.checksum) throw new Error(`Applied migration changed: ${migration.name}`);
        if (pendingSeen) throw new Error(`Migration inserted before applied history: ${migration.name}`);
      } else pendingSeen = true;
    }
    for (const migration of migrations) {
      if (applied.has(migration.name) || statusOnly) {
        results.push({ name: migration.name, status: applied.has(migration.name) ? 'applied' : 'pending' });
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query('INSERT INTO infra.schema_migrations (name, checksum) VALUES ($1, $2)', [migration.name, migration.checksum]);
        await client.query('COMMIT');
        results.push({ name: migration.name, status: 'applied' });
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
    return results;
  } finally {
    await client.query('SELECT pg_advisory_unlock(74183001)');
  }
}
