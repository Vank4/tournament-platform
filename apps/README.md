# Applications

Mỗi thư mục trong `apps/` là một deployable độc lập:

| App | Trách nhiệm |
| --- | --- |
| `player_mobile` | Flutter app cho Player/Captain trên Android/iOS |
| `api` | NestJS HTTP/OpenAPI, authorization và transaction boundary |
| `worker` | Outbox consumers, schedulers, payout và reconciliation jobs |
| `realtime` | WebSocket authentication, subscriptions và event fan-out |
| `operator_web` | Dashboard xử lý vận hành và ngoại lệ của giải |
| `admin_web` | Dashboard quản trị, moderation, finance và audit |

Các app chỉ chia sẻ generated contracts/tooling qua `packages/`; không chia sẻ mutable state hoặc business authority.

