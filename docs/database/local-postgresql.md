# Persistent local PostgreSQL and pgAdmin

Target: native PostgreSQL on 127.0.0.1:5432, database tournament. This is separate from isolated test clusters on port 55432.

## Provision once

Run in PowerShell from the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-local-database.ps1
```

Enter the postgres administrator password locally at the hidden prompt, never in chat. The script refuses to overwrite an existing .env, tournament database or either target role. No existing data is removed. It creates:

- tournament_migrator: database owner, login, non-superuser; migrations only.
- tournament_runtime: login, non-superuser, no DB/role creation; narrow table/column grants supplied by migrations.
- root .env: generated random role passwords and connection URLs, ignored by git. Never commit/share it. JWT/storage placeholders remain unconfigured; this setup does not implement Auth or storage.

If setup fails after .env creation, credentials are deliberately retained. Do not delete .env or recreate roles blindly. Check database/roles first; report the sanitized failure stage.

## Register in pgAdmin

Right-click Servers → Register → Server (or Add New Server).

| Tab / field | Value |
| --- | --- |
| General / Name | Tournament Local |
| Connection / Host | 127.0.0.1 |
| Connection / Port | 5432 |
| Connection / Maintenance database | tournament |
| Connection / Username | tournament_migrator |
| Connection / Password | Password portion of MIGRATION_DATABASE_URL in local .env |

Use tournament_runtime instead for a separate restricted connection, with the password from DATABASE_URL. Do not use postgres for API runtime. Save Password is optional on your own trusted machine; pgAdmin storage depends on local settings.

After Save: Databases → tournament → Schemas. Expect infra/audit/identity and other module boundaries. Query Tool:

```sql
SELECT name, applied_at FROM infra.schema_migrations ORDER BY name;
SELECT current_database(), current_user;
SELECT id, status, version FROM identity.user_account;
```

An empty User table is expected: no real users/credentials have been seeded. Do not edit RuleAcceptance or Audit history directly.

## Later migrations / API

```powershell
npm.cmd run db:status
npm.cmd run db:migrate
```

These read MIGRATION_DATABASE_URL from root .env. API startup and the readiness CLI now load the current directory's .env, falling back to the repository root .env when absent. An apps/api/.env takes priority and is not merged with the root file. Existing process environment variables take priority over file values. Do not use the migration URL for API. Redis remains a separate dependency; this PostgreSQL setup does not start Redis.

## Start API and verify HTTP readiness

In VS Code, Terminal > New Terminal, run from the repository root:

```powershell
npm.cmd run dev:api
```

Keep that terminal open. Open these URLs in your browser:

- http://localhost:3000/api/v1/live : process liveness, not database verification.
- http://localhost:3000/api/v1/ready : PostgreSQL runtime connection and required migrations. Redis may be degraded while core REST remains ready.

Expect HTTP 200 with success=true, data.postgres=ok. If data.redis=degraded, Redis is not ready; follow [local Redis setup](local-redis.md). The CLI `npm.cmd run check:readiness` intentionally requires both PostgreSQL and Redis and exits nonzero when either fails. Stop the development API with Ctrl+C. Do not run isolated integration tests against this persistent database.
