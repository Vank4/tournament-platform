# Frontend Quickstart & Local Setup Guide

[Kiểm tra thực tế kết nối frontend ngày 04/11/2026](integration-status-2026-11-04.md): các dashboard hiện trộn API/demo, Mobile có repository HTTP nhưng UI thông thường vẫn khóa dịch vụ. Số operation trong SDK không phải số chức năng frontend đã nghiệm thu.

**Cập nhật 04/11/2026:** [API Hub](../api/README.md) hiện có 139 operations trong SDK, gồm assessment sửa chung kết có phí và ba lệnh tạo/duyệt/release ngân sách bù (CCR-043/045). Funding account phải được chọn rõ, chỉ hỗ trợ PLATFORM đã đối soát cùng instance; budget approval không phải payout, mọi receipt `execution_allowed=false`. Case queue/private evidence pagination, correction miễn phí và 5 GET Tournament có contract. `GET /tournaments` dùng decimal-string V và canonical format code; cập nhật formatter thay vì ép tiền sang Number. Xem [phạm vi và gate](../security/local-reviewed-results.md); 38 route legacy vẫn excluded. Legacy finalize-check-in/season finality và account restoration shortcut đã khóa; frontend cần hiển thị thiếu nguồn, không tự suy ra thành công.

Cho dev **Admin Web, Operator Web và Player Mobile**, baseline v2.5, trạng thái 26/10/2026. Đọc [API Hub](../api/README.md) và [backend progress](../backend-progress.md) trước khi nối nghiệp vụ. Mục tiêu: gọi đúng backend thật cục bộ, không xung đột cổng/database, không nhầm demo với tính năng đã hoàn thiện.

## 1. Chuẩn bị và chọn đúng phạm vi

VS Code → **Terminal → New Terminal → PowerShell**. Các lệnh Node bên dưới chạy ở root:

```powershell
Set-Location 'E:\tournament\TournamentPlatform'
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run api:generate
npm.cmd run api:check
```

Node **>=22**, npm hỗ trợ workspaces; dùng lockfile hiện hành. Không `npm install` riêng từng app, không tạo thêm lockfile hoặc dùng `--force`. PowerShell dùng `npm.cmd` để tránh lỗi execution policy của `npm.ps1`; Git Bash có thể dùng `npm`. `npm run dev` tại root không tồn tại: chọn đúng script `dev:api`, `dev:admin`, `dev:operator`.

**Có thể đọc Swagger/sử dụng mock fetch SDK tests mà chưa cần DB.** Muốn gọi API thật cần backend owner chuẩn bị môi trường riêng, local Auth và database đủ migrations. Không chạy production rollout từ hướng dẫn này.

## 2. Cổng cố định — mỗi dịch vụ một Terminal

| Dịch vụ | Địa chỉ | Lệnh/thông tin |
| --- | --- | --- |
| REST API | `http://127.0.0.1:3000/api/v1` | `npm.cmd run dev:api` |
| Swagger UI | `http://127.0.0.1:3300` | `npm.cmd run api:docs`, chỉ đọc |
| Operator Web | `http://127.0.0.1:4100` | `npm.cmd run dev:operator` |
| Admin Web | `http://127.0.0.1:4200` | `npm.cmd run dev:admin`; Rules thật ở `/rules` |
| Flutter Web demo | `http://127.0.0.1:4300` | Lệnh riêng ở mục 7; repository REST mới nối một phần, UI live vẫn khóa |
| Realtime | `http://127.0.0.1:3001/realtime` | Tùy chọn, chưa coi là E2E-ready; không cần cho REST quickstart |
| PostgreSQL local | `127.0.0.1:5432` | Native DB `tournament`, không phải API |
| PostgreSQL isolated tests | `127.0.0.1:55432` | Runner tạo/dừng `tournament_test`, không dùng làm DB dev lâu dài |
| Redis | `127.0.0.1:6379` | Auth/rate limits, không quản lý bằng pgAdmin |
| Mailpit | `http://127.0.0.1:8025` | Inbox local; SMTP backend dùng 1025 |

Nếu báo `EADDRINUSE`, kiểm tra process chủ sở hữu trong Task Manager hoặc `Get-NetTCPConnection -LocalPort 4200`. Chỉ Ctrl+C Terminal của chính mình; không kill PostgreSQL/API của dev khác. Đổi web port cần cập nhật CORS exact origin phía backend và restart; không để Next tự chọn cổng khác rồi nghĩ CORS đã đúng. `localhost` và `127.0.0.1` là **hai origin khác nhau**; nên thống nhất 127.0.0.1.

## 3. Backend local — phối hợp owner, không đụng DB dùng chung

Backend owner kiểm tra root `.env` riêng: `NODE_ENV=development`, `AUTH_LOCAL_ENABLED=true`, signing key riêng, đúng runtime database URL và Redis. **Không gửi `.env`, password, key hoặc MFA enrollment cho frontend.** File mẫu không có mật khẩu deploy hợp lệ.

- Repo hiện có migrations tới **0045** (gồm legacy state integrity và paid correction budget); các migration mới chỉ được kiểm chứng trên database tạm. **Không tự chạy `db:migrate`, setup/seed/bootstrap hoặc SQL trên `tournament` đang dùng.** Hướng dẫn cũ có lệnh migrate không phải phê duyệt nâng DB hiện tại.
- Nếu cần DB dev mới: backend owner provision instance/database riêng, duyệt migration plan, dùng runtime role cho API, owner/migrator chỉ cho migration. [PostgreSQL guide](../database/local-postgresql.md) mô tả provisioning một lần, không tái chạy lên DB đã có.
- Không trỏ frontend trực tiếp PostgreSQL/Redis; không tạo fake rule/policy/GameAccount/obligation để mở eligibility. Không dùng test fixture như dữ liệu thật.

Sau khi Docker Desktop báo Engine running, backend owner chỉ khởi chạy hai dependency cần thiết:

```powershell
docker compose -f infra/docker/compose.yaml up -d --no-deps --wait redis mailpit
npm.cmd run db:status
npm.cmd run dev:api
```

**Không `docker compose up -d` toàn bộ** khi PostgreSQL native đã dùng cổng 5432. `db:status` chỉ kiểm tra; nếu schema thiếu, dừng và chuyển owner xử lý, không thay bằng lệnh migrate. Root/API `.env` loading: biến process ưu tiên; `.env` ở working directory ưu tiên hơn root fallback, không merge hai file. Không tạo `apps/api/.env` vô tình che cấu hình root.

Terminal khác:

```powershell
Invoke-RestMethod 'http://127.0.0.1:3000/api/v1/live'
Invoke-RestMethod 'http://127.0.0.1:3000/api/v1/ready'
npm.cmd run frontend:check
```

`live` chỉ xác nhận process. Để thử Auth, `ready.data.postgres=ok` **và** `ready.data.redis=ok`; trạng thái Redis degraded chưa đủ. 503 → backend dependency/schema, không phải lỗi UI. Restart API nếu vừa thay cấu hình.

## 4. Cấu hình web đúng thư mục

Next đọc `.env.local` trong **thư mục app**, không tự dùng root `.env`. Các file này chỉ có địa chỉ public; không copy cả backend `.env` vào web.

```powershell
if (!(Test-Path 'apps/admin_web/.env.local')) {
  Copy-Item 'apps/admin_web/.env.example' 'apps/admin_web/.env.local'
}
if (!(Test-Path 'apps/operator_web/.env.local')) {
  Copy-Item 'apps/operator_web/.env.example' 'apps/operator_web/.env.local'
}
```

Kiểm tra tại chỗ: `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:3000/api/v1`; Realtime URL chỉ là địa chỉ dự kiến, không làm socket tự có quyền. Admin `LOCAL_RULES_API_URL` là biến server-only cho proxy Rules đã tồn tại.

API local đã cho CORS exact origins 4100/4200/4300 trên localhost/127.0.0.1, chỉ khi local Auth + development/test. Không dùng `*`, không bật cookie credentials. Header được cho phép: Authorization, Content-Type, Idempotency-Key, X-Request-Id, X-Correlation-Id. Custom allowlist dùng `LOCAL_FRONTEND_ORIGINS` trong môi trường **backend**, không phải NEXT_PUBLIC; nhập đủ origins cần dùng rồi restart API. CORS không cấp quyền tài khoản.

Mở hai Terminal riêng, đều ở root:

```powershell
npm.cmd run dev:operator
```

```powershell
npm.cmd run dev:admin
```

Mở 4100/4200 theo bảng. **Chỉ trang Admin `/rules` đã có luồng backend hoàn chỉnh trong phần UI hiện tại; nhiều dashboard panels vẫn demo/hardcoded.** Việc thêm SDK không tự thay wiring màn hình. Proxy `/api/rules-admin/*` giữ allowlist riêng; không dùng nó cho Wallet/Operator hoặc nới thành generic proxy.

## 5. Tạo session thật và dùng SDK

Luồng đầu tiên nên nối: **register → email verify → login → users/me**. [Hướng dẫn Auth chi tiết](../security/local-auth.md) có thao tác Mailpit; bỏ qua bước migrate trong hướng dẫn cũ nếu chưa được owner duyệt.

1. Gửi `POST /auth/register` đúng schema email/username/password, không `user_id`/role. Register trả 201 nhưng **không trả token đăng nhập**.
2. Mở Mailpit 8025 → bấm thư mới đúng email → copy token vào body `{token}` của `POST /auth/verify-email`. Token 30 phút, dùng một lần; không đặt trên URL hay gửi qua chat. Email không gửi ra ngoài.
3. Gửi `POST /auth/login`, giữ access token trong memory; GET `/users/me` phải đúng tài khoản đã xác minh.
4. Đọc/chấp nhận từng nội quy hiện hành qua `/rules` và `/users/me/rule-acceptances` bằng đúng `rule_type`, `rule_version`, `content_hash`. Không tự seed/accept điều khoản không được duyệt. List rỗng không chứng minh đủ điều kiện.

Hai web apps đã khai báo dependency workspace `@tournament/api-contracts`; dùng client trong tầng service/data, không gọi từ component để suy diễn quyền:

```typescript
import {createTournamentClient} from '@tournament/api-contracts';

// Một instance cho một phiên/người dùng; SSR không dùng global token dùng chung.
let accessToken: string | undefined;
const api = createTournamentClient({
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
  getAccessToken: () => accessToken,
});

// email/password lấy từ form; không console.log hoặc đưa vào URL.
const login = await api.POST('/auth/login', {body: {email, password}});
if (!login.data) throw new Error('Không thể đăng nhập');
accessToken = login.data.data.access_token;
const profile = await api.GET('/users/me');
// Hiển thị data hoặc error.code; không log toàn bộ request/response Auth.
```

Wallet ví dụ sau khi đã đủ nội quy:

```typescript
const key = crypto.randomUUID(); // giữ nguyên key/payload cho retry của ý định này
const initialized = await api.POST('/wallet', {
  params: {header: {'Idempotency-Key': key}}, body: {},
});
const balance = await api.GET('/wallet'); // V là string, không Number/parseFloat
```

Ví được tạo **0 FAKE_V**, không tự có tiền thử. 404 Wallet chưa tạo, 422 thiếu rule/eligibility, 403 thiếu quyền/MFA đều là kết quả có ý nghĩa. Không sửa UI để báo thành công khi server từ chối.

Access 15 phút; refresh session 30 ngày tuyệt đối, xoay vòng. Frontend phải **single-flight refresh** giữa các request/tab phù hợp; dùng lại refresh token cũ thu hồi family. SDK không auto-refresh/retry/ghi token. Logout thu hồi session; xóa token state và query cache theo user. Không chia sẻ staff session/OTP giữa dev; backend owner provision riêng qua các [staff guides](../security/local-assignment.md), không phải register một role Admin từ client.

## 6. API nào chưa được nối như chức năng hoàn tất?

- Create/join HTTP vẫn khóa, eligibility proposal chưa có controller: SDK cố ý không có các path đó. Terms publication/acceptance **không** mở gate đăng ký.
- Debt/payment đã có local contract; CCR-025 thêm source-bound issuance qua quyền hẹp, nhưng genuine PUSH/PF/outcome vẫn thiếu nên chưa mở positive database flow tạo nợ thực. Không dùng SQL giả nợ để demo cho user.
- [CCR-025 no-show Wallet](../security/local-no-show-wallet.md) đã nối guarded settle/read/reconcile code qua sealed owner source, không auto-debit AVAILABLE. Khi chưa có genuine PUSH/PF/outcome thì positive database posting vẫn không mở; unit positive adapters không là DB chứng nhận. `OUTSTANDING` khác tiền đã thu; `COLLECTED` vẫn financial_finality:false. Không dùng receipt để complete giải hay trả prize/commission tự động.
- [CCR-023 inbox/absence review](../security/local-absence-review.md): inbox IN_APP thực, PUSH FAILED khi chưa tích hợp; private evidence và independent staff/MFA review có API/SDK. PLAYER_FAULT vẫn khóa khi thiếu PUSH proof; review receipt không cấp quyền result/Wallet. No-show Wallet code mới xem CCR-025; chưa bật scheduler/consumers tự động.
- [CCR-024](../security/local-no-show-outcome.md) bổ sung guarded outcome persistence/source port cho hai entry chưa có match. Live positive path vẫn chặn khi thiếu PUSH/PF; không làm endpoint này thành kết quả demo hoặc giả winner/amount. Chưa nối bracket/lifecycle/stats/full Wallet completion; CCR-025 không thay thế các gate đó. Contract local không là chứng nhận rollout.
- KYC/age/payout provider chưa chọn: backend chặn khi thiếu bằng chứng; không frontend mock “verified”. Tiền thật/payout OFF.
- Readiness CCR-021 có API phản hồi/attention khi terms gốc chứa policy đã duyệt; [Readiness guide](../security/local-readiness.md). [Attendance/contact CCR-022](../security/local-attendance.md) có own check-in và Operator contact metadata theo policy/grace gốc, đã vào bundle/SDK. Check-in tournament không là Match ready; không dùng NO_RESPONSE/hết grace/contact count làm penalty/DQ. No-show adjudication/exception settlement, transfer và delivery/scheduler/consumers còn gate.
- Realtime có code/tests riêng nhưng chưa chứng nhận REST-session revocation/membership end-to-end; quickstart không tự bật Worker/Realtime hoặc đưa signing key ra frontend. Dùng REST refetch; socket events không phải nguồn truth. Tránh token query string; không hạ authorization để kết nối được.
- [CCR-026](../security/local-walkover-distribution.md) có policy/plan thưởng cho giải mới: người có mặt được nhận phần thưởng hạng gốc, loại responsible no-show; thiếu người nhận thì block, không tự redirect. Đây chưa là payout. Hai API legacy ghi match/tournament stats theo caller winner đã khóa; không dùng chúng để cập nhật điểm/streak hay làm fallback.
- [CCR-027](../security/local-exception-execution.md): optional `walkover_finality_policy` trong API authoring, review/publication thành `walkover_finality` cho giải mới: **24 giờ từ thông báo quyết định được gửi thành công**, không default giải cũ. Chưa có UI authoring mới, HTTP exception payout/finality/correction hay canonical Result consumer; không tự tạo FINAL hoặc dùng timer frontend để mở thưởng.
- [CCR-028](../security/local-exception-postgres.md) nối PostgreSQL/owner ports bằng service nội bộ, chưa mở HTTP execution/correction. SDK bổ sung trạng thái nợ `WAIVED` và collection `ADJUSTED`; hiển thị miễn khoản chưa thu và hoàn khoản đã thu riêng, không đổi chúng thành PAID/COLLECTED. Proof sources chỉ cho runtime đọc; không demo bằng cách seed nguồn xác minh.
- Xem catalog và coverage report trước khi chọn các route khác; **38 HTTP operations legacy đã có contract quarantine về shape nhưng excluded khỏi SDK**, cần review quyền/nguồn/privacy/idempotency/pagination trước khi tích hợp. Trong 43 route trước đây, 5 GET đã rà cụ thể; phần còn lại chưa được chứng nhận sẵn sàng.

## 7. Player Mobile / Flutter

```powershell
flutter doctor -v
Set-Location 'apps/player_mobile'
flutter pub get
flutter run -d chrome --web-hostname 127.0.0.1 --web-port 4300 --dart-define=TOURNAMENT_DEMO=true
```

Dart SDK phải tương thích `^3.9.2` trong pubspec. Đây là **demo UI opt-in, không giao dịch thật**. Khi không bật `TOURNAMENT_DEMO`, app hiện thông báo chưa kết nối dịch vụ; chưa có REST client/provider wiring đầy đủ. Không xóa guard để trình bày mock như tài khoản/ví thật. Hiện SDK tập trung là TypeScript cho web; **chưa sinh Dart SDK**. Dev Flutter dùng cùng OpenAPI local và bổ sung Dio adapter theo task riêng; config address không tự tạo network integration.

Để kiểm thử adapter Dio sau khi được triển khai: browser dùng 127.0.0.1:3000 và CORS 4300; emulator/thiết bị Android có `localhost` riêng. Có thể dùng `adb -s <device-id> reverse tcp:3000 tcp:3000` rồi adapter trỏ `http://127.0.0.1:3000/api/v1`, kiểm tra debug network policy/HTTP cleartext riêng. Đây là cấu hình kết nối cho adapter tương lai, không phải một dart-define đang được app đọc. Không đổi API Local Auth sang `0.0.0.0` hoặc công khai key để thử điện thoại. iOS cần môi trường macOS/device tooling phù hợp; không thể chạy iOS simulator trực tiếp trên Windows.

## 8. Troubleshooting

| Triệu chứng | Kiểm tra/xử lý |
| --- | --- |
| `Missing script: dev` | Đang ở root: dùng `dev:api`, `dev:admin` hoặc `dev:operator`. |
| Cổng bị chiếm | Xác minh owner; Ctrl+C đúng Terminal hoặc đổi port + origins/base URL. |
| Swagger mở nhưng API không chạy | Docs server độc lập; kiểm tra 3000/live, không gọi 3300 như backend. |
| Browser Failed to fetch/CORS | API local Auth bật? Origin đúng 4100/4200/4300? API restart? Base URL có đúng `/api/v1`? |
| Admin proxy 403 | Mở bằng đúng loopback Host; giữ same-origin; không dùng Rules proxy cho route khác. |
| 401 | Verify email/login, session/expiry/logout; refresh single-flight, không chép token từ dev khác. |
| 403 | Capability/MFA/account; UI tab không cấp quyền, chuyển backend owner cấp quyền đúng flow. |
| 422 | Hiển thị code, xử lý rules/terms/policy; gate chưa mở thì không tự bypass. |
| 429 | Dừng retry loop, chờ rate limit; SDK không auto-retry. |
| 503 / Redis degraded | Backend kiểm tra dependencies và migrations; không tự migrate DB dùng chung. |
| Client types lỗi sau đổi contract | `api:generate` → `api:check` → typecheck; không edit generated types cho compile xanh. |
| Mobile chỉ có màn “chưa kết nối” | Đúng trạng thái hiện tại. Demo flag chỉ xem giao diện; cần task REST wiring riêng. |

## 9. Checklist bàn giao một slice frontend

Để xác nhận SDK/Auth/CORS trên database tạm (PostgreSQL 18 local + Redis, không dùng `tournament`):

```powershell
$env:RUN_LOCAL_FRONTEND_INTEGRATION='1'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Runner kiểm tra migrations/Foundation, sau đó SDK login/profile/logout và browser preflight. Database test dừng trong `finally`; tài khoản fixture không là quyền thật. Browser Swagger test tùy chọn: cài Playwright browser hoặc dùng Edge đã có, đặt `RUN_FRONTEND_DOCS_BROWSER=1` và `PLAYWRIGHT_CHANNEL=msedge` trong shell rồi chạy `npm.cmd run test:api-docs-browser`. Không cần các browser test này để đọc tài liệu.

- Contract path/method/status có trong bundle; prerequisite/role/MFA và gate rõ ràng.
- Read/mutation dùng session thật; strict DTO; mutation key theo contract; money/time không suy diễn.
- Có loading/empty/401/403/409/422/429/503; chuyển user/logout không lộ cache trước đó.
- Mock/demo adapter tách rõ; không fallback báo thành công khi API lỗi.
- `npm.cmd run api:check`, `npm.cmd run typecheck`, SDK/API tests đạt; không tạo migration/seed/role grant ngầm.
- QA với backend-owner-provisioned data; isolated fixtures không là bằng chứng production E2E. Báo cáo không kèm token, `.env`, UID/private evidence.
