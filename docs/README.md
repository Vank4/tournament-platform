# Project Documentation

**Cập nhật mở rộng 02/12/2026 ([ADR-0001](decisions/0001-user-profile-telemetry-age-policy-and-prestige-frames.md)):** Bổ sung [Admin Web Console 09–10](ADMIN_WEB_DATA_CONTRACT_AND_INTEGRATION.md) (Quản lý Tài khoản/Đội phân trang, Thông báo & Hỗ trợ), chính sách độ tuổi 15+ tính theo ngày sinh, thu thập IP/thiết bị phiên đăng nhập & TK rút thưởng (`0049`), và **Hệ thống Khung Avatar Vinh Danh** (`engagement.avatar_frame_catalog` + `user_frame_grant` + hỗ trợ CDN không cần build lại app + thưởng `FRAME` trong Event Engine — `0050`).

Backend 04/11: [38 route legacy và findings đã cập nhật](api/legacy-route-review.json) · [State/snapshot guards](api/proposals/CCR-044-legacy-state-integrity.md) · [Kế hoạch bù có phê duyệt nguồn quỹ](api/proposals/CCR-045-paid-correction-funded-plan.md). Đã chặn auto-DQ/account restoration shortcut/season finality thiếu nguồn; budget workflow chưa cấp quyền áp dụng paid correction hay chi bù. 38 route legacy vẫn excluded khỏi SDK. Xem [tiến độ và bằng chứng kiểm thử](backend-progress.md) trước các ghi chú lịch sử bên dưới.

Frontend bắt đầu tại [Quickstart & Local Setup](frontend/quickstart.md) và [API Integration Hub / Swagger / SDK](api/README.md). Web ports: Operator **4100**, Admin **4200**, API **3000**, docs **3300**. Bundle draft-local không mở các gate nghiệp vụ hoặc chứng nhận route legacy.

> Baseline tài liệu hiện hành: **System/Backend/Frontend v2.5 — 17/10/2026**. [Tiến độ mới nhất](backend-progress.md) · [Admin/provider hardening 21/10](api/proposals/CCR-014-privileged-admin-provider-boundary.md) · [Đối chiếu code v2.5 ngày 20/10](updates/2026-10-20-assignment-hardening-v2.5.md). **Chưa rollout**: các luồng thiếu canonical source/provider đang khóa an toàn, chưa hoàn thiện nghiệp vụ. Audit/report cũ được giữ làm lịch sử, không phải trạng thái mới nhất.

Đăng ký/tài chính: [CCR-015](api/proposals/CCR-015-registration-prerequisites.md) · [CCR-016 publisher](api/proposals/CCR-016-reviewed-registration-transactions.md) · [CCR-017 lifecycle](api/proposals/CCR-017-registration-lifecycle.md) · [CCR-018 sandbox settlement](security/local-sandbox-settlement.md) · [CCR-019 hạn chế tham gia](security/local-participation-restrictions.md). Đã nối final-lock/cancellation/FILL_FIRST, paid sandbox completion và nợ/scoped sanctions/payment trong phạm vi local. Migrations 0024–0029 chỉ trên database tạm; **chưa migrate `tournament`, HTTP create/join vẫn khóa, chưa có canonical no-show liability producer, readiness-start/consumers/exception finance/full rollout chưa xong**. Không coi toàn bộ endpoint proposal đã hoạt động.

## Local infrastructure guides

- [CCR-026: policy thưởng giải mới cho người có mặt, plan bất biến chưa payout và khóa caller-selected stats](security/local-walkover-distribution.md)
- [CCR-027: policy khiếu nại 24 giờ cho giải mới và lõi execution/correction; phần PostgreSQL hiện hành xem CCR-028](security/local-exception-execution.md)
- [Hiện hành CCR-028: adapter PostgreSQL và kết nối nội bộ đã triển khai; nguồn chứng minh thật và chi tiền vẫn có guard](security/local-exception-postgres.md)

- [CCR-025: guarded source-bound sandbox Wallet transaction/reconciliation; chưa positive PostgreSQL E2E](security/local-no-show-wallet.md)

- [CCR-024: guarded canonical two-entry outcome/source port, chưa positive DB/live forfeit hoặc quyết toán](security/local-no-show-outcome.md)

- [CCR-023: critical inbox và xét trách nhiệm độc lập; PUSH chưa tích hợp, chưa forfeit/no-show finance](security/local-absence-review.md)
- [Checklist NO-GO và phạm vi từng bước no-show/finance — 26/10](updates/2026-10-26-no-show-rollout-checklist.md)

- [CCR-022: check-in từng người, grace theo policy gốc và bằng chứng liên hệ riêng tư; chưa adjudication no-show](security/local-attendance.md)

- [CCR-021: Readiness có reviewed policy, phản hồi cá nhân và notification intents; chưa là check-in/no-show](security/local-readiness.md)

- [CCR-019: hạn chế đăng ký, phạm vi sanction và thanh toán nợ sandbox; tạo nghĩa vụ thực/HTTP admission vẫn khóa](security/local-participation-restrictions.md)

- [Persistent PostgreSQL and pgAdmin](database/local-postgresql.md)
- [Local Redis: start, verify and stop safely](database/local-redis.md)
- [Local Player Auth and Mailpit walkthrough](security/local-auth.md)
- [Local Identity/Rules APIs and prerequisites](security/local-rules.md)
- [Backend GameAccount: session ownership, UID và idempotency](security/local-game-accounts.md)
- [Fake Wallet Foundation: ví 0 V, ledger bất biến và backend tests](security/local-fake-wallet.md)
- [Operator v2.3: application/onboarding, reviewer MFA và giới hạn activation](security/local-operator-onboarding.md)
- [Qualification theo Game/GameMode và quản lý policy/reviewer](security/local-operator-qualification.md)
- [Assignment v2.5: staff MFA/capabilities, eligibility và kiểm thử tách biệt](security/local-assignment.md)
- [Kiểm chứng qualification 15/10/2026 và các phần còn pending](updates/2026-10-15-operator-qualification.md)
- [Đối chiếu backend đã triển khai với v2.3](updates/2026-10-14-v2.3-backend-alignment.md)
- [Admin nội quy: cấp quyền, MFA và thao tác xuất bản trên giao diện](security/local-admin-rules.md)
- [CCR-008 — Local Rules Admin contract](api/proposals/CCR-008-local-admin-rules.md) · [OpenAPI draft-local](api/proposals/local-admin-rules.yaml)

Thư mục này quản lý đặc tả hệ thống, work package, architecture contract và các source artifact được version-control cùng mã nguồn.

## Tài liệu hiện hành — System/Backend/Frontend v2.5

- [Tournament Platform System Specification v2.5](Tournament_Platform_System_Specification_v2.5.md) — 17/10/2026, 919 đoạn không rỗng, 155 bảng.
- [Backend Developer Work Package v2.5](Dev_Backend_Work_Package_v2.5.md) — 17/10/2026, 587 đoạn không rỗng, 176 bảng.
- [Frontend Developer Work Package v2.5](Dev_Frontend_Work_Package_v2.5.md) — 17/10/2026, 513 đoạn không rỗng, 90 bảng.

Ba file Markdown đã kiểm tra giữ toàn bộ text run phần thân Word theo đúng thứ tự và chuyển toàn bộ bảng. Số đoạn ở trên không tính đoạn nằm trong bảng. Typography/page break không tái tạo nguyên dạng; số trang mục lục vẫn là số trang Word. Cả ba Word không có media/embedded objects; header/footer chỉ chứa nhãn tài liệu và phân trang, không lặp lại trong Markdown. Các điểm chưa nhất quán của nguồn được giữ nguyên và ghi riêng trong [ghi chú v2.5](updates/2026-10-20-v2.5-baseline.md).

### Quy tắc giữ tài liệu

Chỉ giữ **một bộ đặc tả đầy đủ hiện hành: v2.5**. Ngày 21/10/2026 đã dọn 6 bản Markdown v2.2/v2.3 bị thay thế, chỉ mục archive cũ và 4 ảnh v1.4 không còn được sử dụng; đã tạo và kiểm tra SHA-256 bản ZIP phục hồi ngoài repository trước khi xóa. Word v2.5 gốc không bị sửa/xóa.

- [Tiến độ backend](backend-progress.md): đầu mối đọc trạng thái triển khai, kết quả mới nằm ở đầu file.
- [Đối chiếu code và blocker v2.5](updates/2026-10-20-assignment-hardening-v2.5.md): báo cáo kiểm chứng mới nhất hiện có, không phải chứng nhận production.
- `security/`, `database/`: hướng dẫn vận hành riêng theo chức năng, không phải bản sao đặc tả.
- `api/`, `events/`, `decisions/`: giữ contract, CCR và quyết định; không xóa theo số phiên bản vì có thể vẫn được code/test tham chiếu.
- `updates/`: giữ bằng chứng kiểm thử và ghi chú lịch sử có nội dung riêng; ngày/phiên bản cũ không có nghĩa là tài liệu trùng. Không dùng snapshot cũ làm trạng thái hiện tại.

## Contract registry

| Phạm vi | Contract hiện hành | Ngày | Ghi chú |
| --- | --- | --- | --- |
| System Specification | v2.5 | 17/10/2026 | Live operations/no-show, Match Companion, penalty settlement và Player Profile/Privacy |
| Backend Work Package | v2.5 | 17/10/2026 | VSL-00..12; mở rộng readiness, forfeit/walkover, evidence/thread, BR placement, penalty và profile |
| Frontend Work Package | v2.5 | 17/10/2026 | FSL-00..14; mở rộng FSL-05..08 và profile; visual fingerprint giữ nguyên |
| OpenAPI / Event Registry | Bootstrap | Chưa publish business contracts | Không tự coi enum/event mới là đã freeze |

## Source of truth

Thứ tự ưu tiên khi có nội dung mâu thuẫn:

1. System Specification v2.5 và các phần được đánh dấu authoritative.
2. OpenAPI, Event Registry, Shared Enum Registry và contract đã được phê duyệt.
3. ADR đã phê duyệt trong `decisions/`: quyết định thay đổi có chủ đích sau baseline.
4. Database migrations và automated tests: bằng chứng implementation, không âm thầm thay contract.
5. Backend/Frontend v2.5: delivery/execution plans, không override spec. Generated client/mock/fixtures theo contract đã review. Frontend dùng FSL, Backend dùng VSL; mapping dựa trên phạm vi và contract, không chỉ số slice.

Thứ tự ở trên theo System v2.5 — Source-of-truth hierarchy. Backend v2.5 ghi ngược thứ tự ADR/contract trong Conflict rule; đã ghi nhận cần clarification, không dùng work package để override System. Proposal/draft chưa được phê duyệt không có quyền override baseline.

## Yêu cầu bổ sung v2.5

- **Readiness T-3h:** phản hồi của từng thành viên sau khóa roster; không thay check-in, không phạt chỉ vì `NO_RESPONSE`.
- **Team no-show:** responsibility classification, forfeit/walkover, hoàn phí người có mặt và nghĩa vụ theo policy đã snapshot; Operator không nhập số tiền tùy ý.
- **Match Companion:** một luồng Chụp kết quả → upload → structured evidence trong private official thread; capture chỉ là bằng chứng, có fallback theo capability nền tảng.
- **Result/BR:** matching submissions đi PROVISIONAL → FINAL; chỉ FINAL advance bracket; BR dùng placement 1..N và append-only revisions.
- **Penalty settlement:** obligation/restriction riêng, không âm ví hoặc khóa toàn tài khoản; surplus vào Platform Revenue, không tăng prize/commission, không tạo quỹ penalty riêng.
- **Player Profile/Privacy:** own/public DTO, handle unique không phân biệt hoa thường, version conflict, GameAccount che định danh, entitlement prestige và composed query qua module ports.

Các mục này là yêu cầu triển khai/kiểm thử; xem [mapping và rollout gate](updates/2026-10-20-v2.5-baseline.md) trước khi phát triển tiếp.

Mọi thay đổi endpoint, field, enum, state hoặc event phải thông qua Contract Change Request (CCR). Third-party skill hoặc AI coding agent không có quyền thay đổi business, security hay architecture contract.

## Kiến trúc hiện hành

Hệ thống sử dụng **Modular Monolith + Domain Events + Transactional Outbox** với các deployable riêng:

- `apps/api`: NestJS HTTP API, authorization và transaction boundary.
- `apps/worker`: outbox consumer, scheduler, deadline, payout, reconciliation và retryable jobs.
- `apps/realtime`: WebSocket authentication, subscription và fan-out committed events.
- `apps/player_mobile`: Flutter/Dart app cho Player/Captain, mục tiêu Android/iOS.
- `apps/operator_web`: Next.js/React/TypeScript dashboard vận hành giải.
- `apps/admin_web`: Next.js/React/TypeScript dashboard quản trị, moderation, finance và audit.

PostgreSQL là source of truth; Redis phục vụ cache/rate limit/presence/short-lived lock; Object Storage lưu media/evidence. Realtime chỉ là delivery layer và không được tự mutate canonical state.

## Frontend baseline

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
