# Local Redis for Tournament Platform

This setup is for local development only, not production. PostgreSQL stays on the existing native Windows service; run only the Redis Compose service. Do not start all Compose services: its PostgreSQL service would conflict with the existing port 5432.

## Configuration

- Image: redis:7-alpine (verified Redis 7.4.11 on 13 October 2026).
- Endpoint: 127.0.0.1:6379; localhost in REDIS_URL also works on the verified machine.
- Bind: host loopback only; not exposed to the LAN.
- Storage: named volume tournament_redis (current Compose project resolves to docker_tournament_redis), mounted at /data; appendonly=yes.
- Restart policy: unless-stopped, while Docker Engine is running. This does not automatically start Docker Desktop after Windows login.
- No password/TLS: suitable only for trusted local development. Processes/users on this machine can connect; use ACL/authentication and TLS/network isolation for deployed environments.
- PostgreSQL remains the source of truth for sessions and revocation; persistent Redis does not authorize access by itself. Auth/session is not implemented by this setup.

Official references: [Redis Docker setup](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/docker/), [Docker Compose health checks](https://docs.docker.com/compose/how-tos/startup-order/).

## Start and check

1. Press the Windows key, type Docker Desktop and open it. Wait for Engine running.
2. In VS Code, Terminal > New Terminal (PowerShell).
3. Run from the repository root:

```powershell
Set-Location 'E:\tournament\TournamentPlatform'
docker compose -f infra/docker/compose.yaml up -d --no-deps --wait --wait-timeout 60 redis
docker compose -f infra/docker/compose.yaml exec -T redis redis-cli ping
npm.cmd run check:readiness
```

Expected: container healthy, PONG, then Dependencies ready. If Docker is still starting, wait until Engine running and retry; no database reset is needed. If port 6379 is occupied, inspect the owner instead of killing an unrelated service.

## HTTP check

Run `npm.cmd run dev:api` in another terminal and leave it open. If it reports EADDRINUSE for 3000, an API is already listening: use the existing API or stop your own original API terminal with Ctrl+C before restarting; do not kill an unknown process.

Open http://localhost:3000/api/v1/ready. Expect success=true, data.postgres=ok, data.redis=ok. The strict CLI above checks both dependencies, unlike core HTTP readiness which permits degraded Redis.

## Stop / inspect without deleting data

```powershell
docker compose -f infra/docker/compose.yaml ps redis
docker compose -f infra/docker/compose.yaml logs --tail 50 redis
docker compose -f infra/docker/compose.yaml stop redis
```

Stopping preserves the volume. Never use `down -v`, `FLUSHALL` or volume deletion as a startup fix. No persistence restart/crash test has been performed; PONG, health status and appendonly configuration are the verified evidence.
