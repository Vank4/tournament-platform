# Tournament Platform

Tournament Platform là nền tảng vận hành giải đấu cộng đồng từ lúc người chơi đăng ký tài khoản, liên kết UID game, tạo hoặc tham gia đội, giữ phí tham dự, check-in, thi đấu, xử lý kết quả/tranh chấp cho đến khi chia thưởng và lưu trữ lịch sử.

System Specification hiện hành: **v1.4 — 10/10/2026**.

## Mục tiêu MVP

- Vận hành end-to-end một giải Liên Quân 5v5 gồm 16 đội theo thể thức single elimination.
- Hỗ trợ Tournament Operator xử lý check-in, no-show, lobby, kết quả và tranh chấp.
- Hỗ trợ Free Fire Battle Royale một lobby để kiểm chứng engine không bị hard-code theo bracket.
- Cung cấp ứng dụng mobile cho Player/Captain và web dashboard cho Operator/Admin.
- Bảo đảm Wallet, ledger, kết quả giải và payout có tính toàn vẹn, idempotent và audit được.

Alpha đầu sử dụng Sandbox/Fake V; payment và withdrawal bằng tiền thật chỉ được triển khai sau khi hoàn tất security, compliance và legal review.

## Kiến trúc dự kiến

Hệ thống sử dụng **Modular Monolith + Domain Events + Transactional Outbox**.

- PostgreSQL là source of truth cho dữ liệu nghiệp vụ.
- Redis phục vụ cache, rate limit, presence và short-lived lock.
- Object Storage lưu media và evidence.
- Realtime Gateway cung cấp WebSocket; client phải tải lại REST resource khi reconnect hoặc phát hiện version gap.
- OpenAPI 3.x là contract chuẩn để sinh API client, mock và contract tests.
- Các mutation quan trọng sử dụng `Idempotency-Key`, transaction, locking/version và audit log.

Các module chính gồm Identity, Game, Team, Tournament, Tournament Operations, Wallet, Payment, Notification, Media, Audit, Social, Community và Moderation.

## Cấu trúc repository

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
├── database/
├── docs/                    # Tài liệu kiến trúc, contract và quy ước dự án
├── tests/
├── infra/
├── scripts/
├── .agents/
├── .github/
├── CODEX.md
├── .env.example
└── README.md
```

Cấu trúc đích theo `REPOSITORY-ARCHITECTURE-CONTRACT-1.0`:

```text
apps/
├── player_mobile/
├── api/
├── worker/
├── realtime/
├── operator_web/
└── admin_web/

packages/
├── api-contracts/
├── event-contracts/
├── ts-config/
└── eslint-config/

database/  docs/  tests/  infra/  scripts/
```

## Team Formation contract hiện hành

- `TournamentTeam` là đội tạm thời thuộc một Queue, khác Team/Clan cộng đồng.
- `QueueParticipationHold` thuộc cặp User + Queue và được giữ nguyên khi người chơi chuyển đội.
- Chuyển đội phải atomic; thất bại thì membership cũ và Wallet không thay đổi.
- Registration đi qua `FORMATION_OPEN → CONSOLIDATION → LOCKING → CLOSED`.
- TEAM `CompetitionEntry` và `TournamentRoster` chỉ được snapshot trong `LOCKING` từ đội `READY`.
- Alpha Liên Quân yêu cầu đủ 16 đội `READY`, không sử dụng BYE.
- Kết quả đi qua `RESULT_PENDING → PROVISIONAL → FINAL`; chỉ `FINAL` mới advance bracket.
- Ledger là append-only và double-entry; không có API chỉnh trực tiếp Wallet balance.
- Lobby password, token và private evidence không được ghi vào log, analytics hoặc push preview.

Contract fingerprint: `TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09`. System Specification v1.4 giữ nguyên contract nghiệp vụ này và bổ sung `FRONTEND-VISUAL-CONTRACT-1.0` cùng `REPOSITORY-ARCHITECTURE-CONTRACT-1.0`.

## Lộ trình phát triển

1. Foundation: workspace, CI, PostgreSQL, Redis, auth skeleton, OpenAPI và test base.
2. Identity/Game/Wallet: login, GameAccount, Sandbox V và Queue discovery.
3. Registration: TournamentTeam, eligibility, QueueTerms và Participation Hold.
4. Tournament Core: snapshot roster, tạo tournament, Operator assignment và bracket.
5. Match Operations: check-in, no-show, Match Room, lobby và realtime.
6. Result/Dispute: submission, evidence, provisional result và resolution.
7. Final/Settlement: Final, prize split, commission và fund settlement.
8. Free Fire BR, sau đó mới mở rộng Payment/Withdrawal và Community.

## Trạng thái hiện tại

VSL-00 Foundation đang được triển khai: monorepo tooling, API health endpoint, Worker/Realtime bootstrap, Operator/Admin app shell, PostgreSQL/Redis/Object Storage local stack, migration schema baseline, contract tests và CI đã có khung chạy được. OpenAPI và Event Registry vẫn ở trạng thái bootstrap, chưa chứa business endpoints/events.

### Lệnh nền tảng

```bash
npm install
npm run typecheck
npm test
npm run build
docker compose -f infra/docker/compose.yaml up -d
```

Flutter được kiểm tra riêng trong `apps/player_mobile` bằng `flutter pub get`, `flutter analyze` và `flutter test`.

Xem thêm tại [docs/README.md](docs/README.md) và [packages/README.md](packages/README.md).

