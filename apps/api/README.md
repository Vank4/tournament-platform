# API

NestJS modular-monolith API. `src/modules/` chia theo business capability; mỗi module phát triển theo `domain → application → infrastructure/presentation` khi vertical slice cần đến.

- `src/modules/`: Identity, Game, Team, Tournament, Operations, Wallet, Payment và supporting modules.
- `src/shared/`: auth, errors, database primitives, events, idempotency và observability.
- `src/infrastructure/`: PostgreSQL, Redis, object storage và messaging implementations.

Không đặt business workflow trong global utility, controller hoặc ORM model.

