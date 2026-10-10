<div align="center">

![Tournament Platform — Community Tournament Operating System](docs/assets/readme/banner.svg)

# Tournament Platform

**Từ đội hình đầu tiên đến khoảnh khắc nâng cúp.**

Nền tảng vận hành giải đấu cộng đồng dành cho **Player · Captain · Operator · Admin**.

![Specification](https://img.shields.io/badge/Specification-v1.4-8B5CF6?style=for-the-badge)
![Development](https://img.shields.io/badge/Status-Foundation_in_progress-F59E0B?style=for-the-badge)
![Alpha](https://img.shields.io/badge/Alpha-Sandbox_V-06B6D4?style=for-the-badge)

![Flutter](https://img.shields.io/badge/Flutter-Android_%2F_iOS-02569B?style=flat-square&logo=flutter&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-API_%26_Workers-E0234E?style=flat-square&logo=nestjs&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-Operator_%26_Admin-18181B?style=flat-square&logo=nextdotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Source_of_truth-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-Cache_%26_Presence-DC382D?style=flat-square&logo=redis&logoColor=white)

[Khởi chạy dự án](#phát-triển-cục-bộ) · [Kiến trúc](#kiến-trúc-hệ-thống) · [Roadmap](#lộ-trình-phát-triển) · [Đặc tả v1.4](docs/Tournament_Platform_System_Specification_v1.4.md)

</div>

---

## Giới thiệu hệ thống

Tournament Platform được xây dựng cho những giải đấu cộng đồng — từ nhóm người chơi muốn tổ chức một giải “ao làng” đến đội ngũ vận hành cần quản lý nhiều trận đấu cùng lúc. Sản phẩm hướng đến một **Community Tournament Operating System** cho cộng đồng Esports Việt Nam, kết nối người chơi, đội trưởng, Operator và quản trị viên trong một hành trình thống nhất.

Hệ thống quản lý toàn bộ vòng đời giải: định danh người chơi, liên kết UID game, đăng ký đội, giữ phí tham gia, check-in, tổ chức trận đấu, xác minh kết quả, giải quyết tranh chấp, chia thưởng và lưu lịch sử. Người chơi tham gia qua ứng dụng mobile; Operator và Admin tác nghiệp trên các web dashboard riêng.

> [!NOTE]
> **Các khả năng sản phẩm bên dưới là mục tiêu thiết kế theo đặc tả v1.4.** Dự án đang xây dựng Foundation; xem [trạng thái triển khai](#trạng-thái-triển-khai) để biết phần nào đã có trong mã nguồn.

### Vấn đề hệ thống hướng đến giải quyết

Khi đăng ký, lịch thi đấu, mã phòng và bằng chứng kết quả nằm rải rác trong các nhóm chat hoặc bảng tính, việc vận hành phụ thuộc nhiều vào thao tác thủ công. Tournament Platform hướng đến tập trung các thông tin và hành động này theo từng giải, từng đội và từng trận.

- **Đăng ký và đội hình:** theo dõi slot, UID, điều kiện tham dự và cam kết phí trong cùng một luồng.
- **Lịch đấu và check-in:** hiển thị deadline thống nhất, nhắc người chơi và hỗ trợ Operator xử lý vắng mặt theo policy.
- **Lobby và thông tin trận:** cung cấp mã phòng, quyền host, trạng thái ready và thông báo cho đúng người tham gia.
- **Kết quả và tranh chấp:** đối chiếu khai báo hai bên, lưu evidence và đưa xung đột vào workflow có người chịu trách nhiệm.
- **Phí và giải thưởng:** phân biệt V khả dụng/đang giữ, áp dụng quy tắc hoàn phí và lưu lịch sử quyết toán có thể truy vết.

### Giá trị cho từng người dùng

| Người dùng | Trải nghiệm mục tiêu |
| --- | --- |
| 🎮 **Player** | Tìm giải, chọn đội, xác nhận tham dự, check-in, xem lobby và theo dõi kết quả/thưởng trong ứng dụng mobile. |
| 🛡️ **Captain** | Theo dõi đội hình, rủ đồng đội, host trận khi được chỉ định và gửi kết quả/bằng chứng theo quyền được cấp. |
| 🎛️ **Operator** | Giám sát trận đấu, ưu tiên attention items, xử lý no-show, host fallback và tranh chấp từ một trung tâm tác nghiệp. |
| 🧩 **Admin** | Quản lý game, rule versions, templates, queues, staff và phân quyền; hỗ trợ moderation/finance/audit qua các workflow tương ứng. |

### Điểm khác biệt trong thiết kế

- **Vận hành trọn vòng đời:** đăng ký, thi đấu và quyết toán nằm trong cùng mô hình trạng thái, có snapshot lịch sử.
- **Hỗ trợ nhiều game và thể thức:** tách GameMode, RuleVersion và result model; khởi đầu với Liên Quân 5v5 và mở rộng sang Free Fire Battle Royale.
- **Gom đội linh hoạt:** tạo/tham gia đội mở hoặc có mật khẩu, chuyển đội atomic và tái sử dụng Participation Hold trong cùng Queue.
- **Kết quả có quy trình xác minh:** phân biệt PROVISIONAL với FINAL, có dispute window trước khi advance bracket.
- **Tài chính có dấu vết:** ledger kép, transaction và payout idempotent hỗ trợ đối soát phí, thưởng và commission.
- **Tự động hóa kết hợp con người:** hệ thống xử lý luồng chuẩn; Operator tập trung vào ngoại lệ cần đánh giá và quyết định.

### Hành trình trải nghiệm

| 🎮 Assemble | ⚔️ Compete | 🏆 Celebrate |
| :--- | :--- | :--- |
| Liên kết UID, chọn giải, lập đội và xác nhận tham dự. | Check-in, vào lobby, thi đấu và xác minh kết quả. | Chốt kết quả, chia thưởng và lưu dấu hành trình. |

| Thông tin | Giá trị |
| --- | --- |
| Đặc tả hiện hành | System Specification v1.4 — 10/10/2026 |
| Giai đoạn phát triển | VSL-00 Foundation — đang triển khai |
| Kiến trúc | Modular Monolith + Domain Events + Transactional Outbox |
| Client chính | Flutter Android/iOS; Operator Web và Admin Web riêng |
| Tài chính Alpha | Sandbox / Fake V |

<details>
<summary><strong>🧭 Khám phá tài liệu dự án</strong></summary>


- [Giới thiệu hệ thống](#giới-thiệu-hệ-thống)
- [Tầm nhìn và phạm vi](#tầm-nhìn-và-phạm-vi)
- [Trạng thái triển khai](#trạng-thái-triển-khai)
- [Vai trò và quyền hạn](#vai-trò-và-quyền-hạn)
- [Luồng nghiệp vụ](#luồng-nghiệp-vụ)
- [Kiến trúc hệ thống](#kiến-trúc-hệ-thống)
- [Công nghệ](#công-nghệ)
- [Cấu trúc repository](#cấu-trúc-repository)
- [API và realtime contracts](#api-và-realtime-contracts)
- [Phát triển cục bộ](#phát-triển-cục-bộ)
- [Kiểm thử và CI](#kiểm-thử-và-ci)
- [Bảo mật và vận hành](#bảo-mật-và-vận-hành)
- [Lộ trình phát triển](#lộ-trình-phát-triển)
- [Quy trình đóng góp](#quy-trình-đóng-góp)
- [Tài liệu và quyết định còn mở](#tài-liệu-và-quyết-định-còn-mở)

</details>

---

## Tầm nhìn và phạm vi

### Mục tiêu MVP

- Vận hành một giải **Liên Quân 5v5, 16 đội, single elimination** từ đăng ký đến quyết toán thưởng.
- Dùng một primary Tournament Operator; các vòng R16/QF/SF hỗ trợ captain-hosted lobby, trận Final do Operator host.
- Tự động hóa luồng chuẩn; đưa no-show, host timeout, lobby issue, result conflict và dispute vào hàng đợi xử lý của Operator.
- Hỗ trợ **Free Fire Battle Royale một lobby** để kiểm chứng engine đa thể thức và kết quả theo placement/score.
- Bảo đảm transaction, ledger, kết quả và payout có tính toàn vẹn, retry-safe và audit được.

### Phạm vi Alpha đầu

Liên Quân phải có đủ **16 đội READY**, mỗi đội **5/5 người hợp lệ**, không dùng BYE. Alpha sử dụng Sandbox/Fake V, tắt reserve/substitution và Team Waitlist. SOLO Waitlist có thể phát triển theo policy riêng.

Payment/withdrawal tiền thật, Community feed đầy đủ, AI/rank matchmaking, advanced reschedule, league/season và double elimination nâng cao được triển khai ở giai đoạn sau. Các quy định về thanh toán, rút tiền, tuổi, dữ liệu cá nhân và KYC cần được rà soát trước Production theo đặc tả.

## Trạng thái triển khai

README mô tả cả thiết kế mục tiêu và mã nguồn hiện có. **VSL-00 chưa được nghiệm thu hoàn tất.**

| Thành phần | Hiện trạng |
| --- | --- |
| Monorepo | npm workspaces, TypeScript config và repository boundaries đã được tạo |
| API | NestJS bootstrap, `GET /api/v1/health`, request-id middleware và error filter |
| Worker | Application-context bootstrap và module smoke test; chưa có scheduler/consumer nghiệp vụ |
| Realtime | Gateway bootstrap; hiện chỉ kiểm tra token có tồn tại, chưa xác minh token hoặc authorize resource subscriptions |
| Operator/Admin Web | Hai Next.js app shell riêng; chưa tích hợp dữ liệu nghiệp vụ |
| Player Mobile | Flutter scaffold; các thư mục feature-first đã tạo, dependency baseline và app shell nghiệp vụ còn cần triển khai |
| Design system | Flutter tokens/theme và web CSS tokens đã có |
| Database/infra | Docker Compose và SQL extensions/schema baseline; chưa có migration runner hoặc kiểm chứng database integration |
| Contracts | OpenAPI bootstrap và event envelope; chưa publish business endpoints/events hoặc generated client pipeline |
| CI | Workflow Node và Flutter đã tạo; chưa xác nhận chạy trên remote CI |

Trong lượt kiểm tra Foundation gần nhất, **Node typecheck, 5 contract/bootstrap tests và build của API/Worker/Realtime/Operator/Admin đã pass**. Flutter analyze/test, Android Emulator, database migration và staging golden path chưa được xác nhận.

## Vai trò và quyền hạn

| Vai trò | Trách nhiệm |
| --- | --- |
| Player | Liên kết GameAccount, đăng ký, check-in, xem lobby, báo issue và evidence |
| Captain | Quản lý đội theo policy, host khi được chỉ định, chat Match Room, gửi/xác nhận kết quả |
| Tournament Operator | Xác nhận assignment, vận hành giải, xử lý no-show, lobby, result conflict và dispute cấp L1 |
| Moderator | Review appeal cấp L2 và moderation case; không xét lại quyết định L1 của chính mình |
| Finance | Withdrawal, reconciliation và adjustment workflow; không thay đổi kết quả giải |
| System Admin | Cấu hình game, rule, template, staff và hệ thống |
| System/Worker | Thực hiện scheduled commands và event consumers qua domain guards |

Phân quyền kết hợp **RBAC và resource/attribute authorization**. Operator chỉ tác nghiệp trên giải có assignment hợp lệ; mọi command phải kiểm tra actor, resource, current state và conflict of interest. Không role nào có API chỉnh balance trực tiếp.

## Luồng nghiệp vụ

```text
User → GameAccount/UID → GameMode → Queue/QueueTerms
→ Tạo hoặc tham gia TournamentTeam → xác nhận Terms + Hold V
→ Team READY → registration LOCKING → CompetitionEntry/Roster snapshot
→ Tournament → Operator → check-in → R16/QF/SF/Final
→ Result PROVISIONAL → dispute window → FINAL
→ Prize/Commission → Fund settlement → Archive
```

### Định danh và đội thi đấu

UID là identity chính, unique theo game/server/UID; IGN là thông tin hiển thị. Game rules được version hóa và snapshot cho giải. Hệ thống không yêu cầu mật khẩu tài khoản game.

Community Team/Clan là đội lâu dài. `TournamentTeam` là đội tạm thời thuộc một Queue, có access type `OPEN` hoặc `PASSWORD_PROTECTED`. Thành viên chỉ ACTIVE sau khi eligibility, Terms acceptance và Hold thành công trong cùng transaction.

`QueueParticipationHold` thuộc cặp **User + Queue**. Transfer lock source/target theo thứ tự xác định, chuyển membership atomic và giữ nguyên Hold. Target đầy, password sai hoặc request thất bại thì người chơi vẫn thuộc đội cũ. Withdraw release Hold theo policy.

### Registration và deadlines

| Phase | Hành động và kết quả |
| --- | --- |
| `FORMATION_OPEN` | Create, Join, Transfer, Withdraw; tạo đội khi còn team slot |
| `CONSOLIDATION` | Soft deadline: ngừng tạo đội mới, tiếp tục Join/Transfer/Withdraw để gom đội |
| `LOCKING` | Hard deadline: khóa mutation, expire đội thiếu/không hợp lệ, release Hold và snapshot đội READY |
| `CLOSED` | Đăng ký read-only; chuyển sang Tournament/Operations |

TEAM `CompetitionEntry` và roster chỉ được tạo trong `LOCKING`. Queue state là `OPEN → VALIDATING → READY → LOCKED → CONVERTED`, có nhánh `EXPIRED/CANCELLED`. FULL là derived count; `team_slots_claimed` và `ready_team_count` phải hiển thị riêng. Thiếu 16 đội READY sau hard close xử lý `CANCEL_REFUND` hoặc `RESCHEDULE` theo QueueTerms.

QueueTerms snapshot fee, prize, refund/no-show, schedule, roster rules và allocations; immutable sau khi mở đăng ký. Deadline và server time do backend quyết định.

### Tournament, check-in và trận đấu

```text
CREATED → WAITING_OPERATOR → WAITING_APPROVAL → ROSTER_LOCKED
→ CHECK_IN → READY → ACTIVE → PENDING_FINALIZATION
→ FINAL → COMPLETED → ARCHIVED
Exceptions: PAUSED / CANCELLED / FAILED
```

Tournament check-in và Match check-in là hai cấp riêng, theo từng Player. No-show đi qua notification, ba contact attempts và grace-period guards trước DQ theo policy. Captain không check-in thay người khác.

Host fallback: Captain A → Acting Captain A → Captain B → Acting Captain B → Operator. Final là Operator-hosted. Operator no-show phải reassign backup; nếu không có backup thì giải trì hoãn/tạm dừng theo policy.

Bracket sử dụng dependency graph: match sau chỉ phụ thuộc parent matches của nó. Trong Match Room Liên Quân, Captain hai bên và Operator có quyền chat; Player khác dùng structured actions. Lobby credentials nằm ở endpoint riêng và chỉ hiển thị cho audience được authorize.

### Kết quả và tranh chấp

```text
PLAYING → RESULT_PENDING → PROVISIONAL → FINAL
                         ↘ DISPUTED ↗
```

Hai submission khớp tạo PROVISIONAL result. Hết dispute window và không có blocking dispute mới FINAL; **chỉ FINAL mới advance bracket**. Một captain không submit đúng hạn phải đi qua Operator/API-verification workflow. Submission, evidence và quyết định tranh chấp được lưu riêng khỏi canonical result.

Appeal thông thường phải kết thúc trước dependent match start. Sửa kết quả sau finality dùng exceptional correction/compensating workflow có audit, không rewrite lịch sử.

### Wallet và quyết toán

| Tác vụ | Luồng V |
| --- | --- |
| Create/Join | `AVAILABLE → HELD` |
| Transfer | Không thay đổi Wallet/ledger |
| Withdraw/expire/system cancel trước start | `HELD → AVAILABLE` theo policy |
| Tournament start | Capture Hold vào Tournament Revenue |
| Revenue allocation | Prize / Operating / Platform / Penalty-Refund |
| Settlement | Payout và commission idempotent; fund remaining bằng 0 |

Ledger sử dụng **double-entry, append-only**, debit bằng credit; WalletBalance là projection. V/VND dùng số nguyên, không dùng floating point. Quy ước sản phẩm `1 V = 1.000 VND` thuộc CurrencyConfig có version.

Prize chia cho eligible roster members, không trả toàn bộ cho Captain; remainder chia deterministic theo stable roster order. Operator commission chỉ lấy từ Operating Allocation. Duplicate final event không được double payout. Reconciliation mismatch tạo `FINANCE_ATTENTION` để review.

## Kiến trúc hệ thống

```mermaid
flowchart LR
  Clients["Player Mobile / Operator Web / Admin Web"] -->|REST| API["API — commands, queries, authorization"]
  Clients <-->|WebSocket| RT["Realtime — subscription và fan-out"]
  API --> PG[(PostgreSQL)]
  Worker["Worker — outbox, scheduler, integrations"] --> PG
  Worker -->|Committed events| RT
  API --> Redis[(Redis)]
  RT --> Redis
  API --> Storage["Object Storage — media/evidence"]
```

Sơ đồ thể hiện kiến trúc mục tiêu. Module boundaries được giữ trong modular monolith để transaction, debug và vận hành đơn giản; việc tách services chỉ thực hiện khi traffic/risk chứng minh nhu cầu.

| Domain | Sở hữu dữ liệu/nghiệp vụ |
| --- | --- |
| Identity / Game | User, session, GameAccount, GameMode và rule version |
| Team | Community Team, membership và invitation |
| Tournament | Template, Queue, TournamentTeam, Entries, Roster, Match, Result và Dispute |
| Operations | Assignment, Rooms, Lobby, Issue và Attention |
| Wallet / Payment | Ledger, Hold, Fund, Prize, Commission, PaymentIntent và Withdrawal |
| Notification / Media | Delivery, media metadata, evidence storage |
| Social / Community / Moderation | Friend/DM/feed, report và restriction |
| Audit / Infra | Audit log, outbox, processed-event và idempotency |

Layering: **Presentation → Application → Domain**; Infrastructure implements ports. Domain không import framework/ORM/vendor SDK. Cross-module access qua public application interfaces/events. Worker gọi application commands; Realtime phát committed events.

Outbox ghi trong cùng DB transaction với state change; consumer dùng processed-event/business keys để bảo đảm retry-safe. Redis hoặc notification failure không được làm mất canonical Tournament/Wallet state.

## Công nghệ

| Phần | Baseline/hiện trạng |
| --- | --- |
| Runtime/tooling | Node.js 22+, npm workspaces, TypeScript; lockfile tại root |
| Backend | NestJS; repository hiện dùng major 12 |
| Web | Next.js/React/TypeScript; repository hiện dùng Next.js 16, React 19 và CSS tokens |
| Mobile | Flutter/Dart Android/iOS; pubspec hiện yêu cầu Dart `^3.9.2` |
| Mobile baseline mục tiêu | Riverpod, Dio, go_router, flutter_secure_storage, WebSocket, Rive; optional Lottie |
| Local storage stack | PostgreSQL 17, Redis 7, MinIO qua Docker Compose |
| Contracts | OpenAPI 3.1; event registry có event/aggregate versions |

Visual contract: Futuristic Esports, dark layered surfaces, accent có kiểm soát, semantic status, monospace cho timer/Wallet/lobby code. Rich motion phải có reduced-motion/static fallback, không che state/action và được profile trên thiết bị mục tiêu. Operator/Admin ưu tiên desktop workflow và data density.

Android là target phát triển Alpha chính; iOS build/sign cần macOS + Xcode. Flutter-generated desktop/web folders hiện ngoài release scope chính.

## Cấu trúc repository

```text
TournamentPlatform/
├── apps/
│   ├── api/src/{modules,shared,infrastructure}/
│   ├── worker/src/{consumers,jobs,schedulers,shared}/
│   ├── realtime/src/{gateways,auth,subscriptions,shared}/
│   ├── player_mobile/lib/{app,core,features,shared}/
│   ├── operator_web/src/{app,features,components,lib,styles}/
│   └── admin_web/src/{app,features,components,lib,styles}/
├── packages/
│   ├── api-contracts/
│   ├── event-contracts/
│   ├── design_system/
│   ├── ts-config/
│   └── eslint-config/
├── database/{migrations,seeds,fixtures}/
├── docs/{architecture,api,events,database,security,decisions}/
├── tests/{e2e,integration,contract,failure}/
├── infra/{docker,local,monitoring}/
├── scripts/
├── .agents/
├── .github/workflows/
├── .env.example
├── CODEX.md
├── package.json
└── README.md
```

Module code phát triển theo `domain/application/infrastructure/presentation`. Flutter feature giữ repository/provider/view-model/view gần nhau. Package shared chỉ chứa contracts/tooling hoặc components generic; chi tiết được tạo theo vertical slice.

## API và realtime contracts

- Base path: `/api/v1`; auth mục tiêu là Bearer access token.
- Critical mutations dùng `Idempotency-Key`, request hash và `X-Request-Id`; cùng key khác payload trả `IDEMPOTENCY_KEY_REUSED`.
- Success envelope mục tiêu: `{ success, data, meta.request_id }`.
- Error envelope: `{ success:false, error:{code,message,details}, meta }`; client xử lý `error.code`.
- Critical aggregate có version; endpoint riêng cho commands và lobby credentials.
- Event envelope có event ID/type/version, aggregate type/ID/version, occurred time, correlation ID và data.
- Authorized channels mục tiêu: `user:{id}`, `tournament:{id}`, `match:{id}`, `conversation:{id}`.
- Reconnect/version gap: refetch canonical REST resource; bỏ stale events.

Health endpoint hiện trả `{ status, service, version }`. Contract artifacts còn ở bootstrap; generated TypeScript/Dart client sẽ sinh từ cùng OpenAPI. Event registry là nguồn chung cho producer/consumer validation.

## Phát triển cục bộ

### Yêu cầu

Node.js 22+, npm 10+, Docker Compose v2 và Flutter SDK đi kèm Dart tương thích `^3.9.2`. Android development cần Android SDK/Emulator; iOS cần macOS/Xcode.

### Cài đặt và hạ tầng

Chạy tại root repository:

```bash
npm ci
docker compose -f infra/docker/compose.yaml up -d
docker compose -f infra/docker/compose.yaml ps
```

Xem [.env.example](.env.example) để thiết lập biến môi trường. Bootstrap hiện đọc `process.env`; chưa tự load `.env`. Có thể export biến trong terminal; PowerShell dùng `$env:API_PORT = '3000'` trước khi chạy app.

| Dịch vụ local | Địa chỉ mặc định |
| --- | --- |
| API health | `http://localhost:3000/api/v1/health` |
| Realtime | Port `3001`, Socket.IO namespace `/realtime` |
| PostgreSQL | `localhost:5432`, database/user `tournament` |
| Redis | `localhost:6379` |
| MinIO API / Console | `localhost:9000` / `localhost:9001` |

Compose credentials chỉ dành cho local. Storage bucket/provisioning và migration runner chưa được tự động hóa.

### Chạy các ứng dụng

Mỗi lệnh chạy ở terminal riêng:

```bash
npm run dev:api
npm run dev:worker
npm run dev:realtime
```

Hai web app cần port riêng để tránh xung đột API:

```bash
npm run dev --workspace @tournament/operator-web -- --port 3100
npm run dev --workspace @tournament/admin-web -- --port 3200
```

PowerShell bị hạn chế execution policy có thể dùng `npm.cmd` thay `npm`.

### Player Mobile

```bash
cd apps/player_mobile
flutter pub get
flutter devices
flutter run -d <android-device-id>
```

Thay `<android-device-id>` bằng ID từ `flutter devices`. Android emulator gọi host API qua `10.0.2.2`; thiết bị thật cần địa chỉ LAN hoặc môi trường staging khi API client được tích hợp.

## Kiểm thử và CI

```bash
npm run typecheck
npm run contracts:test
npm test
npm run build
```

Flutter được kiểm tra riêng:

```bash
cd apps/player_mobile
flutter analyze
flutter test
```

[CI workflow](.github/workflows/ci.yml) chạy Node install/typecheck/test/build và Flutter analyze/test. Test strategy mục tiêu gồm domain unit, application, PostgreSQL integration, contract, E2E, load, security và failure/retry tests.

Alpha phải kiểm chứng: final team/member slot races, transfer chéo và hard-close race, Hold rollback, duplicate payout, Operator no-show, host fallback, một captain không submit, result conflict và notification outage.

## Bảo mật và vận hành

Thiết kế yêu cầu password hashing hiện đại, token rotation/reuse detection, staff MFA và step-up cho sensitive actions; resource authorization và DTO allow-list chống truy cập chéo/mass assignment.

Lobby secrets lưu encrypted-at-rest, evidence private với signed short-lived URLs. Upload phải validate type/size/content; không log token, password, payment secret hoặc PII. Webhook xác minh signature/event ID/amount/state; financial adjustments theo maker-checker workflow.

Vận hành cần structured logs với request/correlation/actor/resource context, metrics và tracing; outbox retries/dead-letter, health/readiness, PostgreSQL backups/PITR, restore tests và RPO/RTO. Critical deadlines chạy server-side. Community degradation không được ảnh hưởng check-in, lobby, result hoặc Wallet.

Mobile companion mục tiêu: Android overlay theo permission; iOS Push/Live Activity/deep link. Offline cache/outbox chỉ phục vụ actions phù hợp; Finalize/DQ/Override cần online authority. Các khả năng này chưa được triển khai ở Foundation hiện tại.

## Lộ trình phát triển

| Slice | Kết quả bàn giao | Trạng thái |
| --- | --- | --- |
| VSL-00 | Foundation, CI, local infra, contracts, auth/client skeleton | Đang triển khai |
| VSL-01 | Identity, GameAccount, Sandbox Wallet và Queue discovery | Chưa triển khai |
| VSL-02 | Team Selection, Create/Join, Terms và atomic Hold | Chưa triển khai |
| VSL-03 | Transfer, Consolidation, warnings và hard-close expiry | Chưa triển khai |
| VSL-04 | Roster/Entry snapshots, Tournament và Operator assignment | Chưa triển khai |
| VSL-05 | Player check-in, contact attempts và no-show/DQ | Chưa triển khai |
| VSL-06 | Capture Holds, allocations, Tournament start và bracket | Chưa triển khai |
| VSL-07 | Match Room, captain host, lobby, ready và realtime | Chưa triển khai |
| VSL-08 | Submissions/evidence, comparison và provisional results | Chưa triển khai |
| VSL-09 | Dispute, decision, appeal guards và audit | Chưa triển khai |
| VSL-10 | Operator-hosted Final và tournament finalization | Chưa triển khai |
| VSL-11 | Prize split, commission, reconciliation và fund settlement | Chưa triển khai |
| VSL-12 | Free Fire Battle Royale và placement results | Chưa triển khai |

Sau core Alpha: payment/withdrawal, Social/Community/Moderation mở rộng và production hardening. Alpha exit gate cần giải 16 đội end-to-end trên staging, failure scenarios, ledger reconciliation, authorization tests, backup restore và outage runbook pass.

## Quy trình đóng góp

1. Chọn VSL/interface và khóa contract, errors, events, exit gate.
2. Backend publish OpenAPI/examples/event schemas; Frontend generate client và mock từ cùng nguồn.
3. Implement đúng ownership; khi backend ready thì tích hợp staging và chạy contract/E2E.
4. Thay đổi contract dùng CCR trong PR/issue: interface, lý do, field cũ/mới, breaking status và affected slices. Hai phía review trước merge.
5. Migration đã áp dụng là append-only; generated code không sửa tay; correction dùng additive/compensating workflow.

Feature Done cần domain/state guards, authorization, validation, idempotency/concurrency, migrations, outbox/audit, tests, observability và documentation đầy đủ. UI cần loading/empty/error/offline/reconnect, accessibility, permission-driven actions và visual QA.

AI-assisted development tuân [CODEX.md](CODEX.md), đặc tả và project skill; không invent endpoints/enums hoặc đưa business authority vào client. External skills/assets cần review license/source và pin version khi dùng trong team.

## Tài liệu và quyết định còn mở

| Tài liệu | Nội dung |
| --- | --- |
| [System Specification v1.4](docs/Tournament_Platform_System_Specification_v1.4.md) | Source of truth về sản phẩm, nghiệp vụ và kiến trúc |
| [Backend Work Package v1.4](docs/Dev_Backend_Work_Package_v1.4.md) | Backend ownership, deliverables và acceptance tests |
| [Frontend Work Package v1.4](docs/Dev_Frontend_Work_Package_v1.4.md) | Client contracts, UX, visual baseline và integration |
| [Documentation index](docs/README.md) | Contract registry và tài liệu kỹ thuật |
| [OpenAPI](docs/api/openapi.yaml) | API contract source |
| [Event Registry](docs/events/event-registry.yaml) | Event contract source |
| [Packages](packages/README.md) | Shared/generated packages |
| [Architecture decisions](docs/decisions/README.md) | ADR conventions |

Contract fingerprints hiện hành:

- `TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09` — được v1.4 giữ nguyên.
- `FRONTEND-VISUAL-CONTRACT-1.0 / 2026-10-10`.
- `REPOSITORY-ARCHITECTURE-CONTRACT-1.0 / 2026-10-10`.

Mục 27 của System Specification ưu tiên khi có mâu thuẫn về Team/Queue/Hold/result/finance; mục 28–29 bổ sung frontend/repository contracts. Các tham chiếu v1.2/v1.3 trong tài liệu v1.4 là phiên bản phần kế thừa, không tự động đổi fingerprint theo phiên bản file.

Các quyết định cần khóa trước feature/Production tương ứng gồm substitution/reserve policy, refund, disconnect/remake, submit timeout, appeal SLA, BR scoring, insufficient-team outcome, Operator commission/replacement, phone contact, recording retention và real-money compliance. Policy phải được version hóa/snapshot, không hard-code rải rác.
