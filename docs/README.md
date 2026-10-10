# Project Documentation

Thư mục này quản lý đặc tả hệ thống, work package, architecture contract và các source artifact được version-control cùng mã nguồn.

## Tài liệu hiện hành — v1.4

- [Tournament Platform System Specification v1.4](Tournament_Platform_System_Specification_v1.4.md)
- [Backend Developer Work Package v1.4](Dev_Backend_Work_Package_v1.4.md)
- [Frontend Developer Work Package v1.4](Dev_Frontend_Work_Package_v1.4.md)

Ba file Markdown trên được chuyển đầy đủ từ tài liệu Word ngày 10/10/2026. Bảng, danh sách, code block và bốn sơ đồ của System Specification được giữ lại; media nằm trong `assets/system-specification-v1.4/`.

## Contract registry

| Phạm vi | Contract hiện hành | Ngày | Ghi chú |
| --- | --- | --- | --- |
| System Specification | v1.4 | 10/10/2026 | Source of truth tổng thể hiện hành |
| Team Formation | `TEAM-FORMATION-CONTRACT-1.2` | 09/10/2026 | V1.4 không thay đổi business contract đã freeze |
| Frontend Visual | `FRONTEND-VISUAL-CONTRACT-1.0` | 10/10/2026 | Game/Esports visual language, motion và accessibility |
| Repository Architecture | `REPOSITORY-ARCHITECTURE-CONTRACT-1.0` | 10/10/2026 | Boundary monorepo, deployable, contract và dependency |

## Source of truth

Thứ tự ưu tiên khi có nội dung mâu thuẫn:

1. System Specification v1.4 và các phần Architecture/System Resolution được đánh dấu authoritative.
2. OpenAPI, Event Registry, Shared Enum Registry và contract đã được phê duyệt.
3. Backend/Frontend Work Package v1.4 trong phạm vi ownership tương ứng.
4. ADR/changelog đã được review.
5. Implementation, generated client, mock và fixtures.

Mọi thay đổi endpoint, field, enum, state hoặc event phải thông qua Contract Change Request (CCR). Third-party skill hoặc AI coding agent không có quyền thay đổi business, security hay architecture contract.

## Kiến trúc v1.4

Hệ thống sử dụng **Modular Monolith + Domain Events + Transactional Outbox** với các deployable riêng:

- `apps/api`: NestJS HTTP API, authorization và transaction boundary.
- `apps/worker`: outbox consumer, scheduler, deadline, payout, reconciliation và retryable jobs.
- `apps/realtime`: WebSocket authentication, subscription và fan-out committed events.
- `apps/player_mobile`: Flutter/Dart app cho Player/Captain, mục tiêu Android/iOS.
- `apps/operator_web`: Next.js/React/TypeScript dashboard vận hành giải.
- `apps/admin_web`: Next.js/React/TypeScript dashboard quản trị, moderation, finance và audit.

PostgreSQL là source of truth; Redis phục vụ cache/rate limit/presence/short-lived lock; Object Storage lưu media/evidence. Realtime chỉ là delivery layer và không được tự mutate canonical state.

## Frontend baseline v1.4

Player Mobile sử dụng Flutter + Dart với baseline:

- Riverpod cho client/feature state.
- Dio cho REST, interceptor và error mapping.
- `go_router` cho route, guard và deep link.
- `flutter_secure_storage` cho token material.
- WebSocket kết hợp canonical REST resync.
- Rive cho interactive motion; Lottie là tùy chọn cho packaged animation.

Visual direction là Futuristic Esports / Game UI: dark neon có kiểm soát, layered surfaces, chiều sâu, dynamic lighting và rich motion. UI phải có reduced-motion/static fallback, giữ contrast tốt và không truyền đạt trạng thái chỉ bằng màu hoặc animation.

Backend vẫn là authority cho eligibility, Wallet, registration phase, capabilities, result finality, bracket và authorization. Client hoặc AI agent không được tự suy hay phát minh business state.

## Repository structure contract

```text
TournamentPlatform/
├── apps/
│   ├── player_mobile/
│   ├── api/
│   ├── worker/
│   ├── realtime/
│   ├── operator_web/
│   └── admin_web/
├── packages/
│   ├── api-contracts/
│   ├── event-contracts/
│   ├── ts-config/
│   └── eslint-config/
├── database/
│   ├── migrations/
│   ├── seeds/
│   └── fixtures/
├── docs/
│   ├── architecture/
│   ├── api/openapi.yaml
│   ├── events/event-registry.yaml
│   ├── database/
│   ├── security/
│   └── decisions/
├── tests/
│   ├── e2e/
│   ├── integration/
│   ├── contract/
│   └── failure/
├── infra/
├── scripts/
├── .agents/skills/
├── .github/workflows/
├── .env.example
├── CODEX.md
└── README.md
```

Không tạo hàng trăm file rỗng trước khi feature tồn tại. Chỉ tạo boundary cấp cao ở VSL-00; cấu trúc chi tiết được bổ sung theo vertical slice.

## Domain boundaries

Các khái niệm sau phải được tách biệt:

- Community Team khác TournamentTeam.
- Current GameAccount khác Tournament Identity Snapshot.
- TournamentTeam formation khác CompetitionEntry/TournamentRoster snapshot.
- ResultSubmission khác canonical MatchResult.
- Match khác MatchGame trong BO3/BO5.
- Match Room khác Match state.
- WalletBalance chỉ là projection; LedgerEntry mới là financial source of truth.
- Entry fee `HELD` khác `CAPTURED` hoặc Tournament Revenue.
- Tournament `FINAL` không đồng nghĩa prize đã payout hoàn tất.

## API và event conventions

- Base path: `/api/v1`.
- Authentication: `Authorization: Bearer <access_token>`.
- Mutation quan trọng dùng `Idempotency-Key` và `X-Request-Id`.
- Client xử lý theo stable `error.code`, không parse `message`.
- Event có `event_id`, `event_type`, `event_version`, `aggregate_id`, `aggregate_version`, `occurred_at` và `correlation_id`.
- Khi event sai thứ tự, thiếu version hoặc client reconnect, phải refetch REST canonical resource.
- `docs/api/openapi.yaml` và `docs/events/event-registry.yaml` là source artifact; generated code không được sửa tay.

## Security baseline

- Resource-level authorization cho Tournament, Match, Lobby và Evidence.
- Staff bắt buộc MFA; sensitive action cần step-up authentication.
- Refresh token rotation và reuse detection.
- Wallet/Payment dùng row lock hoặc optimistic version, idempotency và unique constraints.
- Payment webhook phải xác minh signature, event ID, amount, reference và expected state.
- Evidence dùng private bucket và signed short-lived URL.
- Không log token, password, lobby credential, payment secret hoặc dữ liệu cá nhân không cần thiết.

## VSL-00 bootstrap gate

- Các root boundary `apps`, `packages`, `database`, `docs`, `tests`, `infra`, `scripts`, `.agents` và `.github` có owner rõ.
- Player Mobile chạy trên Android Emulator và tuân `app/core/features/shared`.
- API có NestJS bootstrap, health endpoint và global error/request-id pipeline.
- Worker/Realtime có entrypoint/build config hoặc placeholder README rõ ràng.
- PostgreSQL/Redis local config, migrations và deterministic fixtures được xác định.
- OpenAPI/Event Registry tồn tại trước vertical slice phát sinh contract đầu tiên.
- CI lint/test/build theo app thay đổi; không bắt build iOS trên Windows.

## Definition of Done tối thiểu

- Domain rule/state transition đã được định nghĩa và kiểm thử.
- Authorization, validation và stable error codes đầy đủ.
- Có chiến lược idempotency/concurrency cho critical mutation.
- Migration, constraints và indexes đã bổ sung.
- Side effect đáng tin cậy đi qua transactional outbox.
- Sensitive staff/finance action có audit.
- Unit, integration, contract và E2E tests phù hợp đều pass.
- OpenAPI, Event Registry, examples, mock và generated client đồng bộ.
- Có logging, metrics, failure/retry behavior và visual/accessibility QA phù hợp.
