# Backend implementation — nguồn hiện hành System/Backend/Frontend v2.5

## Cập nhật mở rộng Admin & Engagement — 02/12/2026 — [ADR-0001](decisions/0001-user-profile-telemetry-age-policy-and-prestige-frames.md)

- **Profile & Session Telemetry (Migration `0049`):** bổ sung `date_of_birth`, `phone`, `phone_verified_at`, `public_handle`, `avatar_url`, `bio`, `ugc_status`, `created_at` trên `identity.user_account`; tự động ghi `ip_address`, `device_name`, `user_agent`, `last_seen_at` trên `identity.session` khi đăng nhập/refresh (`LocalAuthController`/`LocalAuthService`); thêm `wallet.payout_account` và `PATCH /api/v1/users/me/profile`. Tất cả query dùng PostgreSQL `SAVEPOINT` để tương thích ngược trước khi chạy migration.
- **Prestige Avatar Frame Catalog & Event `FRAME` Reward (Migration `0050`):** thêm bảng danh mục khung không bán thương mại `engagement.avatar_frame_catalog` (6 cấp độ hiếm `COMMON`–`SOVEREIGN`, hỗ trợ asset động CDN `asset_type`/`asset_url` không cần build lại app, chính sách thời hạn `PERMANENT` / `SEASONAL_NEXT_SEASON` 90 ngày / `CUSTOM_DURATION`), bảng sở hữu `engagement.user_frame_grant`, cột nullable `identity.user_account.equipped_frame_key` (`NULL` = không khung mặc định), và mở rộng `engagement.event_reward.reward_type` + `EventRewardType` thêm `'FRAME'`.
- **Admin Controllers mới (`PrivilegedSurfaceInterceptor`):** `AdminAccountsController` (`/admin/accounts*`), `AdminTeamsController` (`/admin/teams*`), `AdminAvatarFramesController` (`/admin/frames*`), `AdminCommsSupportController` (`/admin/notifications/broadcasts`, `/admin/support/tickets*`), `AdminWithdrawalAuditController` (`/admin/withdrawals/audit*`), `AdminPricingPlanController` (`/admin/tournaments/pricing-plans*`).
- **Kiểm chứng & Giới hạn:** `npm.cmd --workspace @tournament/api run typecheck` và `npm.cmd --workspace @tournament/admin-web run typecheck` đều đạt (**Exit code 0**). Migrations `0049`–`0050` chưa tự áp lên persistent `tournament` DB; các production real-money/KYC/bank payout gates giữ nguyên trạng thái khóa.

## Tiến độ hiện hành — 04/11/2026 — CCR-044–045

- **Legacy ưu tiên cao:** loại bỏ nhánh tự tạo no-show/DQ/bracket từ thiếu check-in cho cả staff/system. Appeal legacy không còn tự đặt Identity thành ACTIVE khi thu hồi account-ban/suspension; nhánh đó yêu cầu nguồn khôi phục do Identity quản lý trước khi sửa appeal/sanction. Đây là chặn shortcut sai, chưa phải triển khai xong workflow khôi phục tài khoản. [CCR-044](api/proposals/CCR-044-legacy-state-integrity.md).
- **Season/ranking:** chặn DRAFT/terminal → ACTIVE; SCHEDULED vẫn yêu cầu approved reward/scope snapshot mà legacy chưa có producer. Chỉ CLOSING được freeze; SQL cấm sửa/xóa snapshot và sửa bảng xếp hạng đã frozen. Definition chỉ được tạo/sửa khi DRAFT/SCHEDULED, khóa parent season trước board để serialize với freeze. Finalize-season legacy yêu cầu canonical reconciliation; không công nhận freeze là đủ để FINALIZED hay trao thưởng.
- **Kế hoạch bù có nguồn duyệt:** [CCR-045](api/proposals/CCR-045-paid-correction-funded-plan.md) có ba API tạo plan → checker độc lập duyệt ngân sách → giải phóng ngân sách. Dành cho đề xuất sửa chung kết PLAYED có phí sau quyết toán gốc SETTLED trong SANDBOX/FAKE_V. Staff chọn rõ tài khoản PLATFORM cùng instance; server và SQL derive assessment/amount/recipients từ policy/roster/payment gốc và đối soát ledger. Không nhận tiền/người nhận từ client, không thu hồi thưởng cũ hay chọn quỹ ngầm.
- **Nguồn và đồng thời:** FINANCE + MODERATION + TOURNAMENT_OPERATIONS/MFA; loại participant, Operator, original finalizer; maker khác checker. Identity → instance → Wallet locks, idempotency, immutable plan/approval/release và Audit cùng transaction. Tổng budget active không vượt available đã kiểm chứng; một proposal tối đa một budget active. Released budget không dùng lại. Approval chỉ dành ngân sách bằng metadata, chưa chuyển tiền/escrow và không thay proof finality.
- **Giữ khóa:** mọi receipt `execution_allowed=false`; chưa có endpoint chi bù hay quyền áp dụng paid correction từ budget approval. Các bước cần PUSH thật/PLAYER_FAULT và tiền thật tiếp tục khóa. Kế hoạch nguồn khác tài khoản PLATFORM cùng instance, BR/unplayed hoặc sửa vòng trước ảnh hưởng trận đã đấu chưa thuộc phạm vi này.
- **Kiểm thử:** `npm test` **330 tests đạt**; workspace typecheck/API build đạt. PostgreSQL full suite **115/115 subcases** (TAP 116 gồm outer), Foundation đạt tại `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-96d926ea62424104bb66929472d509b5`; đã dừng. Gồm freeze/ranking SQL guards, paid source từ actual sandbox settlement, quyền/maker-checker, rollback Audit, race ngân sách và release; không chi bù hoặc tạo paid correction. Sau guard cuối cho một budget/proposal và positive amount, Foundation cùng focused **37/37 subcases** (TAP 38) đạt tại `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-722f4048430d4b2191ca8567a8d1d1f2`; đã dừng. Ca race cuối dùng hai proposal khác nhau cùng quỹ để kiểm chứng aggregate budget. API typecheck/build cuối đạt. Docker/Redis/Mailpit đã phục hồi; lỗi môi trường 503 ở lượt đầu đã hết, không bỏ limiter/session checks.
- **Artifact:** migration 0044–0045 chỉ áp trên PostgreSQL tạm; persistent `tournament` chưa đổi. SDK 139 operations; catalog 191 (52 excluded); 190 HTTP / 190 catalogued / 0 uncatalogued, 51 HTTP excluded gồm 38 legacy quarantine. [Review từng route đã cập nhật](api/legacy-route-review.json); còn DTO/idempotency/privacy/source/pagination cần xử lý trước khi đưa các route legacy vào SDK.

**Tiếp theo:** nối kế hoạch đã duyệt với execution bù và revision lifecycle/financial finality khi các điều kiện nguồn được đáp ứng; giữ gate chi tiền cho đến lúc đó. Hoàn thiện Identity-owned restoration và approved Season policy/scope trước khi mở lại các shortcut legacy đã khóa. Không coi budget approval là khoản tiền đã chi hay bằng chứng financial finality mới.

## Lịch sử — 30/10/2026 — CCR-042–043

- **Rà 38 route legacy:** đã có [finding từng route](api/legacy-route-review.json), actor scope và file controller tương ứng; test đối chiếu đủ 38, không trùng và chưa đưa route nào vào SDK. Đây là hoàn tất lượt rà, **chưa phải sửa hết 38 route**. Các vấn đề còn lại gồm lifecycle/frozen season, canonical seasonal statistics, private evidence pagination, prestige visibility, legacy auto-DQ và lobby/dispute locking/idempotency.
- **Đã sửa các đường tài chính legacy nguy hiểm:** capture-revenue/finalize-settlement và system shortcuts luôn trả `FINANCIAL_FINALITY_REQUIRED` trước business SQL; loại bỏ implementation ghi ledger cũ không còn dùng. Settlement-summary và reconcile-fund yêu cầu FINANCE + TOURNAMENT_OPERATIONS/MFA, chặn session bất kỳ đọc danh sách người nhận/journal. Không diễn giải arithmetic summary cũ thành financial finality. [CCR-042](api/proposals/CCR-042-legacy-route-review.md).
- **Bounded reads:** leaderboard limit phải là đúng một số nguyên 1–100; từ chối query lạ/lặp/UUID sai. Public Operator reviews giữ allowlist và trả lỗi nếu lịch sử vượt 100 thay vì âm thầm cắt thiếu; cursor pagination còn phải bổ sung. Reputation read kiểm tra UUID/query, không trở thành authority qualification.
- **Sửa kết quả giải có phí:** [CCR-043](api/proposals/CCR-043-paid-result-correction-assessment.md) thêm GET private assessment cho proposal sửa chung kết PLAYED với original reviewed SANDBOX policy. Tournament port kiểm tra source hash/terms/bracket/FINALIZE, Wallet kiểm chứng capture/journals và tính chênh lệch theo policy gốc. Sau khi đã trả thưởng, chỉ khoản tăng được tính là funding cần bổ sung; khoản giảm không cấp quyền thu hồi từ người nhận. **Luôn `execution_allowed=false`**, không ghi correction, approval, bút toán, finality hoặc outbox. Paid APPROVE tiếp tục khóa; assessment không phải hoàn tất workflow quyết toán bù.
- **Kiểm chứng:** `npm test` **330 tests đạt** (261 API, 31 contract/tooling, 5 frontend API, 5 migrations, 9 Worker, 15 Realtime, 4 SDK); workspace typecheck và API build đạt. Focused PostgreSQL **36/36 subcases** (TAP 37) tại `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-0a2a0eb9c5b44a4897e7962f3d50361c` đã dừng: paid assessment dùng actual registrations/holds/capture/dual reports/FINAL, kiểm tra concurrent read không ghi tiền, quyền và paid approval vẫn khóa. Chỉ match-start dùng fixture, không fake positive PUSH/PF/finality. Post-payment delta hiện mới có domain tests, chưa chứng nhận monetary execution E2E.
- **API inventory:** 136 SDK operations, catalog 188 (52 excluded), 187 HTTP / 187 catalogued / 0 uncatalogued; 51 HTTP excluded, gồm 38 legacy quarantine. Capture metadata được cập nhật để hai lệnh tài chính luôn khóa không còn khai báo success response.

**PostgreSQL toàn bộ sau thay đổi:** **113/113 subcases đạt** (TAP 114 gồm outer), Foundation cũng đạt tại `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-b08171716cd7432aa4e5bbdb65a70be3`; cluster đã dừng trong `finally`. Gồm test Player không đọc được legacy recipient summary, staff có đủ quyền vẫn không chạy legacy cash, paid assessment không ghi journal/correction/payment. HTTP input regression và API typecheck/build chạy lại đạt sau khi siết kiểm tra GET body. Không migrate persistent `tournament`, không bật provider hay chi tiền thật.

**Tiếp theo:** sửa lần lượt findings rủi ro cao trong 38 route (đặc biệt legacy auto-DQ, season snapshot/finality, sanction appeal restoration), hoàn thiện kế hoạch bù có nguồn tiền được duyệt và revision của lifecycle/financial finality trước khi cho áp dụng paid correction. PUSH thật và bước chi tiền giữ khóa; persistent `tournament` chưa thay đổi. Chưa có authority để lấy tiền của người nhận cũ hoặc chọn quỹ bù mặc định.

## Lịch sử cùng ngày — CCR-035–041

Lượt xử lý theo năm ưu tiên đã có các thay đổi sau; **chưa tuyên bố hoàn tất toàn bộ backlog hoặc đủ điều kiện rollout**. Các mục ngày cũ bên dưới là lịch sử.

| Công việc | Phần đã triển khai | Giới hạn còn lại |
| --- | --- | --- |
| Dependency | Nest 12.3.2 đồng bộ API/Worker/Realtime; body-parser 2.4.0, multer 2.5.0, qs 6.17.1, Nodemailer 10.3.1. Full audit sau vá **0 vulnerabilities**, không dùng force/nhảy major. Regression gzip lỗi không làm chết parser, JSON identity giữ nguyên bytes. | Audit 0 không chứng nhận release. [Snapshot trước/sau vá](security/dependency-audit-2026-10-29.md). |
| Quyết toán mở lại | [CCR-036](api/proposals/CCR-036-funded-financial-reopening.md): ba API derive plan → independent approval → execute cho **full additional-obligation waiver sau execution**. Kiểm chứng case resolution, payment journals, original receipt, nguồn platform + retained surplus; kiểm tra quỹ thật dưới locks, stable compensating journal, reconciliation/Audit/outbox, unique receipt chống hoàn trùng. Effective debt/payment reads dùng compensation view; old settlement receipt/history giữ nguyên. | Thiếu nguồn hợp lệ hoặc thiếu tiền không tạo credit. Không thu hồi thưởng của người khác. Positive monetary PostgreSQL E2E chưa được chứng nhận vì chưa có nguồn provider/PF/finality thật. Award redistribution/fee reversal hoặc revocation ngoại lệ chưa được suy ra từ waiver này. |
| Sửa kết quả | [CCR-038](api/proposals/CCR-038-reviewed-result-corrections.md): maker/checker MODERATION + TO, private evidence và expected effective hash; append-only canonical revision, reversal/replacement facts và tính lại streak tại thời điểm thi đấu gốc. Bracket/match reads lấy effective result, Audit/outbox atomic. | Đã kiểm thử authenticated correction của free FINAL, rollback/race/replay, đổi rồi khôi phục feeder chưa bắt đầu và chặn khi vòng sau đã bắt đầu hoặc đã cấp phòng/host. Fresh finalize trả kết quả hiệu lực; key cũ giữ receipt lịch sử. Paid corrections, BR/unplayed corrections cần workflow riêng. |
| Admin case queue | [CCR-035](api/proposals/CCR-035-case-discovery-and-history.md): paginated triage metadata; owner/independent-staff evidence pages theo sequence, strict query, no-store, rate-limit, audit. | Metadata listing không cấp quyền đọc evidence hoặc phán quyết; không thay UI của dev frontend. |
| Deadline/contract | [CCR-037](api/proposals/CCR-037-durable-tournament-deadlines.md): source-derived durable final-lock, readiness reminder/close và absence notification jobs qua owner commands; original due time được SQL derive lại. [CCR-039](api/proposals/CCR-039-tournament-read-contracts.md): 5 GET Tournament đã có schema cụ thể, Team owner query port, bỏ fake fee/prize/capacity/time/5v5; tiền là decimal-string V. [CCR-040](api/proposals/CCR-040-legacy-leaderboard-authorization.md): hai lệnh Admin leaderboard chuyển sang staff capability/MFA, bỏ email fallback khi rebuild tên public. | Runner vẫn chỉ explicit loopback `*_test`, chưa deploy scheduler production. [CCR-041](api/proposals/CCR-041-legacy-quarantined-shapes.md) đã capture metadata schema từ PostgreSQL tạm và DTO cho **38 route legacy**; có contract quarantine, tất cả excluded khỏi SDK cho tới khi rà nguồn/quyền/privacy/idempotency/pagination. Capture không chứng nhận sẵn sàng tích hợp. |

**Bằng chứng kiểm thử:** lần chạy Node gần nhất **325 tests đạt** (257 API, 30 contract/tooling, 5 frontend API, 5 migrations, 9 Worker, 15 Realtime, 4 SDK); workspace typecheck và API build đạt. HTTP missing-token unit tests đã tách dependency rate-limit để không đòi Redis thật; logic rate-limit 503/quota vẫn được kiểm thử riêng, không sửa production để bỏ Redis. Actual PostgreSQL integration dùng Redis thật; Redis/Mailpit đã hoạt động lại.

PostgreSQL disposable: full suite **111/111 subcases** (TAP 112 gồm outer) tại `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-4b062c458cbe43a29255853918cbf05f`, gồm discovery CCR-039 và feeder replacement/restore. Foundation và Auth/Mailpit compatibility đạt. Focused source/correction/deadline mới nhất **35/35 subcases** (TAP 36) tại `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-05402782c84a497da26aa062d7139bec` xác nhận fresh finalize sau correction và guard phòng đấu/host; Foundation cũng đạt với checksum SQL cuối. Metadata capture CCR-041 thành công tại `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-b32a9759c7644e50bb62ee73709f360c`. Match-start/phòng đấu chỉ là fixture test; không seed positive PUSH/PF/financial finality giả để chứng nhận luồng tiền. Các cluster trên đã dừng; persistent `tournament` chưa migrate.

**Cần xử lý tiếp:** rà 38 route quarantine để chứng nhận từng contract; bổ sung nguồn PUSH thật và monetary PostgreSQL E2E khi có nguồn hợp lệ; xây workflow paid award redistribution, BR/unplayed correction; hoàn thiện deployment scheduler/consumers, frontend wiring và migration/backup trước rollout. Vướng môi trường kiểm thử ở lượt trước đã được khôi phục; không còn coi metadata capture hay Redis ngừng chạy là blocker hiện hành.

API hiện **135 SDK operations**, catalog **187** (52 excluded), **186 HTTP / 186 catalogued / 0 uncatalogued**, gồm **51 HTTP excluded**, trong đó **38 legacy quarantine**. Catalog gồm một operation excluded chưa có HTTP tương ứng. Tất cả vẫn draft/local; số catalogued không là bằng chứng readiness hay route đã bị tắt HTTP. PUSH/PLAYER_FAULT/chi tiền giữ genuine-source gate; persistent `tournament` chưa nâng migration.

## Lịch sử — 29/10/2026 — CCR-031–034

[Hướng dẫn tích hợp và giới hạn](security/local-reviewed-results.md) · [BR contract](api/proposals/CCR-031-br-reviewed-results.md) · [Exception HTTP/metrics](api/proposals/CCR-032-exception-http-and-observed-metrics.md) · [FINAL effects](api/proposals/CCR-033-final-result-effects.md) · [Local consumer](api/proposals/CCR-034-local-result-consumer.md). Các mục cũ bên dưới là lịch sử; mô tả “BR chỉ đọc” áp dụng cho nguồn legacy, không còn áp dụng cho giải mới có approved original scoring policy.

- **BR:** author/independent approve/publish policy trước đăng ký; draft CAS/idempotency, strict placements/kills/penalty codes, SQL + domain tự tính điểm và hòa điểm, submit, independent review, original server dispute window và FINAL. Không có mặc định công thức hay retrofit. Thiếu policy vẫn read-only. Migration 0039 append-only; private evidence không vào Audit/outbox.
- **Exception HTTP:** 8 route nối đúng application commands CCR-029: owner appeal/private read/evidence, staff proposal/checker, clearance/revocation/financial-review case. Giữ ownership, MFA, independence, source hash, CAS và idempotency. Staff queue/pagination lịch sử evidence trên 100 bản ghi còn thiếu; mở financial review chưa phải thực hiện hoàn tiền.
- **Projection thù lao:** 7 ngày Việt Nam × 3 nguồn LEGACY/REVIEWED_SETTLEMENT/EXCEPTION_SETTLEMENT từ paid facts, decimal-string V. SLA/historical engagement vẫn unavailable, không tạo số giả.
- **Head/multi-round:** original `head_to_head` policy và hai báo cáo captain xác thực của trận thực sự bắt đầu; matching → PROVISIONAL → FINAL theo server deadline/no open dispute. Mismatch → DISPUTED; shortcut nhập winner/immediate-final đã bị chặn, independent correction/adjudication còn thiếu. FINAL ghi durable job; consumer kiểm chứng nguồn, exact feeder cùng instance và bất biến roster, ghi source receipt + per-player facts + Audit cùng transaction. Hai bán kết → chung kết → free lifecycle completion đã kiểm thử. BR không tạo played win/loss/streak; walkover vẫn theo sealed unplayed path riêng. SeasonPoints/season rewards chưa được tự gán.
- **Durable consumer:** explicit `run:local-reviewed-jobs -- --once/--watch`, chỉ loopback runtime `*_test`. Handler-specific claim sửa lỗi notification worker có thể lấy nhầm FINAL job; lease/fencing/retry/dead-letter, commit-before-ack replay không cộng trùng. Chưa có durable deadline discovery cho registration/readiness hay production scheduler; không tự phạt hoặc chi tiền.

Kiểm chứng: **319 Node tests đạt**, workspace typecheck và API build đạt; OpenAPI/generated drift đạt. PostgreSQL 18 disposable cổng 55432: Foundation đạt, full reviewed-registration **104/104 subcases** (TAP 105 gồm outer), gồm rollback, race, đa vòng, bất biến, hết lease và replay. Match-start fixture là mô phỏng chỉ trong test; reports/review/FINAL/effects dùng authenticated commands thật. Không seed PUSH/PF/outcome/financial finality giả để làm xanh E2E. Migrations tới **0040 chỉ chạy trên database tạm**, không migrate persistent `tournament`. Cluster đầy đủ đã dừng; artifacts `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-aad1d53bdae948fa94ede300a4d65900`.

API/SDK: **123 operations**, catalog **137** (14 excluded), HTTP **179/136 catalogued/43 gaps**. Hai route head legacy đã có contract; inventory cũng có route mới từ phần phát triển khác, không diễn giải số gap giảm thành hoàn tất mọi route.

**Còn phải triển khai:** funded independently approved post-execution compensation + reconciliation, phán quyết sửa kết quả/ảnh hưởng dependent bằng nguồn mới không sửa lịch sử; Admin case queue/paginated evidence; scheduler deadline và các consumer còn lại; 43 route chưa có contract; frontend wiring/backup/migration/rollout. PUSH/provider chưa có, PLAYER_FAULT và tiền vẫn có genuine-source gate. Paid BR còn thiếu Wallet adapter/finality. **Dependency audit 29/10 đã chạy sau khi anh cho phép**: cả full và omit-dev đều báo 5 package bị ảnh hưởng (3 High, 2 Moderate, 0 Critical). [Đối chiếu mã, advisory và thứ tự vá](security/dependency-audit-2026-10-29.md). Chưa nâng package hoặc khắc phục cảnh báo; ưu tiên body-parser trước rollout. Lần từ chối automatic approval trước đó đã được giải quyết bằng ủy quyền này.

## Backoffice query gaps — 28/10/2026 — CCR-030

Đã thêm **10 GET thuộc 8 nhóm GAP-01–08**: danh sách giải, journal ledger, danh sách Operator, Dashboard, KPI/attention của Operator, check-in theo đội/thành viên, assignments/open-shifts và BR placements chỉ đọc. [Hướng dẫn frontend và giới hạn từng trường](frontend/backoffice-queries.md); [CCR-030](api/proposals/CCR-030-backoffice-query-gaps.md). Query qua public owner ports, session/capability/MFA hoặc assignment hiện hành; strict query, bounded pagination, no-store và rate limit. Số tiền/count dùng decimal string, không làm tròn BIGINT bằng JavaScript Number.

Không có migration trong slice query. Không mở admission/PUSH/real-money/payout. BR chưa có nguồn kills/điểm thành phần hoặc approved scoring policy, nên trả null và canSubmit=false; POST không thuộc phần đã hoàn tất. SLA/historical engagement/remuneration trend chưa có projection đo, không tạo chart giả. Frontend chưa được đấu nối bởi thay đổi này.

Kiểm chứng 28/10: **315 Node tests đạt**, generated drift/OpenAPI lint, workspace typecheck và API build đạt. PostgreSQL 18 dùng database tạm cổng 55432: Foundation integration đạt; bộ reviewed-registration **95/95 subcases đạt** (TAP 96 gồm outer test), gồm 5 nhóm query mới và grouped check-in trên attendance facts thật. Kiểm tra thiếu quyền/MFA hết hạn, profile đình chỉ, assignment bị thu hồi, pagination trang rỗng, journal debit/credit cân bằng, BR không tự sinh kills/điểm. Chỉ migrate database thử nghiệm; không thay đổi database `tournament` dùng lâu dài. SDK hiện 108 operations; catalog 122 (14 excluded), HTTP 165/121 catalogued/44 gaps.

## Concrete PostgreSQL exception adapters — 27/10/2026 — CCR-028, GENUINE PROOF/PAYOUT GATES RETAINED

Đã triển khai [CCR-028](api/proposals/CCR-028-postgres-exception-adapters.md) / [hướng dẫn hiện hành](security/local-exception-postgres.md): `PostgresExceptionExecutionUnit`, `PostgresCompensationUnit` và `SandboxExceptionService` đã đăng ký trong AppModule. Đây là implementation adapter PostgreSQL và authenticated internal commands thực, không còn chỉ transaction interfaces của CCR-027. Không thêm HTTP route, Worker tự động hoặc body/flag cấp quyền payout.

Settlement revalidates source/plan hashes, original 24h policy, actual collected base, verified current clearance, completed canonical commission assignment và recipients dưới sorted Identity → instance → Wallet locks. Account provisioning creation-XID-bound, exact original winning holds, stable journals, immutable receipt/manifest, Audit/outbox/key và owner terminal effects cùng transaction. Replay kiểm tra lại source/journals/balances/proof/terminal trước khi trả receipt. Collection cash projection chỉ giữ trường authority ổn định; verified transfer metadata thay đổi trong transaction không gây false source conflict.

Đã nối `WalkoverTerminalPort` giải phóng original player schedules và identity reservations qua public owner ports, Operations commitments, rồi lưu COMPLETED; `UnplayedOutcomePort` lưu canonical placements không tạo match/score, played win/loss, streak hay season points. Phạm vi original two-entry final không có match/dependent bracket. NoShow source đọc lại được terminal history thông qua exact guarded owner record; không mở generic Result/bracket/season scoring consumers.

Compensation đọc nguyên original debt/payment history + independently resolved full-waiver evidence, derive refund paid base/surplus và unpaid write-off; SQL chặn self/original-reviewer/participant maker-checker và future payment sau correction. Đã nối effective debt/admission restriction/owner payment reads: `WAIVED`, unpaid `waived_v`, paid `refunded_v`; không sửa principal/payment/journal gốc hay clear sanction khác. CCR-025 nhận đúng verified transfer/refund, expose `base_transferred_v`, `ADJUSTED` và full-liability `waived_v`, không coi phần miễn là cash. Surplus-only waiver không chặn một original budget đã thu đủ base; thiếu actual base vẫn chặn. Post-execution correction cần EXCEPTION_REOPEN_REQUIRED, không auto rewrite final proof.

Migration **0036** có private source seams Notification/Moderation **runtime SELECT-only**, guarded finality, fund/receipt/correction/terminal/effect tables và source-derived SQL journal/hold/balance checks. Source notices phải phủ exact original roster; clock bắt đầu từ genuine delivery; clearance phải latest, sau đủ 24h và chưa revoked. Revocation dùng cùng instance lock. Không có quyền runtime insert proof hoặc general clearing-account INSERT; không seed PUSH/PF/outcome/finality/waiver giả để làm xanh tests.

**Phần vẫn khóa:** actual provider decision-notice ingestion và source-review authoring/ingestion chưa bật; chưa có nguồn thật để cấp PLAYER_FAULT/finality/waiver. Chỉ có reader/guard/source seams, không được gọi đó là đã gửi thông báo hay đã có independent appeal decision. Positive provider-backed PostgreSQL execution/correction/financial E2E vẫn chưa chứng nhận. General multi-round consumers, exceptional post-final reopening, frontend UI/HTTP wiring và rollout là công việc riêng. Adapter completion không thay thế những nguồn này hoặc mở admission/real money.

Kiểm chứng cuối: **311 Node tests đạt** (246 API, 28 contracts, 4 tooling, 5 migrations, 9 Worker, 15 Realtime, 4 SDK), workspace typecheck/API build và generated API drift/lint đạt. Adapter tests thêm exact roster delivery/clearance rejection, effective debt invariants, canonical journal hash/line order, authorization/reopening guards, stable collection projection và positive numeric compensation outbox version. Unit positives vẫn dùng synthetic units, không là genuine source certification.

PostgreSQL 18 disposable `tournament_test` tại **55432**: Foundation/migration 0036 đạt; Wallet suite có **3/3 ledger-mechanics subcases** dùng concrete ledger reader đạt; combined source/registration/lifecycle/finance/restrictions/readiness/attendance/review/outcome gates **87/87 subcases** (TAP 88 gồm parent), SDK/CORS **4/4** đạt. New integration lấy service thật từ AppModule, kiểm tra staff/source denial, runtime cannot write proof/provision accounts, SQL fake finality/execution/correction rejection và zero effect rows. Không có fake positive PF/outcome trong PG. Cluster cuối đã dừng trong finally; artifacts `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-dbd04192bf8d499b97c46b9da4068fde`. Persistent `tournament` không migrate. API/SDK vẫn **98 operations**, catalog **111** (13 excluded), HTTP **154**, catalogued **110**, **44 legacy gaps**. Chưa chạy lại browser visual vì không đổi UI/HTTP route. Các phần bên dưới là lịch sử.

## Exception execution preparation — 27/10/2026 — CCR-026/027, CHƯA HOÀN TẤT 5 MỤC

Hiện hành: [CCR-026](security/local-walkover-distribution.md) đã có policy giải mới chia thưởng cho thành viên có mặt, loại người chịu trách nhiệm no-show; immutable plan không chi tiền. [CCR-027](api/proposals/CCR-027-exception-execution.md) / [phạm vi và phần còn thiếu](security/local-exception-execution.md) bổ sung lựa chọn của anh **24 giờ kể từ thông báo quyết định được gửi thành công**, chỉ giải mới. API maker/checker nhận optional `walkover_finality_policy`, publication lưu nguyên trong terms; không default/retrofit giải cũ. Gate thời gian dùng server UTC, không đếm từ lúc tạo yêu cầu, decision hay delivery thất bại; hết 24 giờ nhưng còn appeal chặn vẫn không FINAL. Owner source chỉ thêm field khi originally published, không thay hash nguồn cũ.

Đã viết domain budget/journal/reconciliation và **hai coordinator transaction nội bộ**: `ExecuteExceptionSettlement`, `ApplyObligationCompensation`. Lõi quyết toán derive winning original holds + fully-collected losing base thành original gross, không tiêu receivable/surplus, original prize/commission/platform giữ tổng; assignment commission phải COMPLETED, recheck recipients, exact source/plan hashes, holds, stable journal refs, replay/current proof, bounded retry và owner revalidation trước commit. Manifest/proof chặn thiếu/trùng/đổi journal, sai line order/balance. Owner-facing FINAL walkover effect chỉ mô tả placements cho final hai entry không có dependent match, không tạo match/played win/loss/streak/season points.

Lõi correction derive **full additional-obligation waiver** từ final appeal độc lập + maker/checker, tách unpaid write-off và refund paid base/surplus; không sửa debt/payment/journal gốc, không có quyền hoàn original forfeited fee hay clawback prize, không tự clear restriction. Thiếu tiền ở nguồn hoàn thì fail FINANCE_ATTENTION. Đồng thời đã bỏ thuật toán `CompetitiveStatsService.compensateMatchOutcome` vốn cho normal session đảo transaction tùy ý; nay yêu cầu SEASON_MANAGEMENT + MODERATION và tiếp tục CANONICAL_SOURCE_REQUIRED khi chưa có appeal source adapter. Không có HTTP compensation route mới.

**Ranh giới chưa hoàn tất:** hai coordinator mới **chưa có concrete PostgreSQL/owner-finality/appeal adapters và chưa được nối AppModule/HTTP/Worker**. Chưa có execution/correction/finality records hay actual exception payout từ lõi này; chưa update lifecycle, bracket, stats hoặc effective debt/restrictions. `financial_finality:true` trong unit result không phải API capability. CCR-025 hiện cố ý từ chối unexplained base spending; phải bổ sung narrowly guarded persistence và reconciliation nhận đúng verified transfer/refund trước khi nối adapter. Không thể bỏ qua các bước này chỉ vì đã có planner/interface/tests. Genuine PUSH/provider source vẫn thiếu, chưa có positive no-show source E2E. HTTP admission, punitive/payout và automatic-consumer gates giữ khóa. Không có migration mới trong CCR-027.

Kiểm chứng lượt cuối: **301 Node tests đạt** (237 API, 27 contracts, 4 tooling, 5 migrations, 9 Worker, 15 Realtime, 4 SDK); workspace typecheck và API build đạt. API generated drift/lint được chạy trong npm test, bundle/SDK vẫn **98 operations**, catalog **111** (13 excluded), HTTP **154**, catalogued **110**, **44 legacy gaps**. Hai outcome routes được catalogued là blocked, không phải đã có canonical stats consumers. Chưa chạy lại browser visual trong lượt này; lần gần nhất 98 local/3 approved.

PostgreSQL 18 cổng 55432/disposable `tournament_test`: Foundation đạt; Wallet suite đạt, thêm **3/3 ledger-mechanics subcases** cho full batch rollback (journals/Audit/outbox/key/version), concurrent replay/exact balances/conflicting request, partial AVAILABLE/base-first transfer và overdraft rejection. Harness chỉ dùng test-owner sandbox accounts, **không chèn fake PUSH/PF/outcome/finality/obligation**. Combined reviewed registration/lifecycle/settlement/restrictions/attendance/review/outcome gates **86/86 subcases**, bao gồm snapshot policy 24h mới, đạt; SDK/CORS **4/4** đạt. Đây không chứng nhận notification→exception payout/correction E2E. Cluster cuối đã dừng trong finally; artifacts `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-5e315ff523d44de5aafdccf2fdfff41e`. Lần đầu chuyển hướng toàn bộ runner bị kẹt pg_ctl Windows, đã dừng đúng test cluster và chạy lại không redirect thành công. Persistent `tournament` không thay đổi.

**Công việc còn lại theo đúng thứ tự:** concrete transaction units + SQL source/journal/hold/correction guards; genuine decision notification + independent appeal/finality owner; lifecycle/schedule/identity release và Result/bracket/stat consumers; correction-aware obligation/payment/restriction/reopening reconciliation; rồi positive provider-backed PostgreSQL E2E và rollout. Các mục bên dưới là lịch sử, không thay thế trạng thái mới này.

## Source-bound sandbox no-show Wallet — 26/10/2026 — CCR-025 GUARDED TRANSACTION, CHƯA POSITIVE DB E2E

Đã nối [CCR-025](api/proposals/CCR-025-no-show-wallet.md), [hướng dẫn/API/giới hạn](security/local-no-show-wallet.md): Finance + TOURNAMENT_OPERATIONS + fresh MFA, nonparticipant staff, empty commands và sorted participant Identity → sealed Tournament owner source → Wallet accounts/holds. Không truy cập owner tables khác trong Wallet application code. Exact original losing-side holds được kiểm tra journal/ownership/fee trước effect; present losing members HELD→own AVAILABLE refund; responsible original individual fee HELD→base revenue. Winning-side holds giữ nguyên. Không tự debit AVAILABLE, không thay prize/commission/account status.

Có immutable Wallet header/items, two zero-valued per-tournament revenue classifications (không reserve/fund), narrow creation-XID-bound SECURITY DEFINER provisioning/issuance, PUBLIC EXECUTE revoked. Nghĩa vụ additional T−fee/confirmed responsible member và base-first/surplus attribution derive từ source, không nhận amount/destination/payer. Runtime vẫn **không có general INSERT nghĩa vụ hoặc revenue mapping**. Original/effect journals, hold transitions, source-derived obligations, Audit/outbox/key cùng transaction; deferred DB guards đối chiếu exact rows/lines/source/amounts. Owner payment API cũ vẫn là opt-in, không bị thay thành auto collection.

Reconciliation code revalidates sealed source, originals/effects, holds, obligations, ordered exact owner payment journals and revenue balances; unknown movements fail. Read/settle mismatch 409; explicit reconcile ghi deduplicated FINANCE_ATTENTION, không repair lịch sử. Aggregate receipt tách actual base/surplus cash khỏi outstanding. `COLLECTED` chỉ là losing-side source collection; **financial_finality:false**, không unlock full tournament COMPLETE/prize/commission/bracket/stats/admission. `/wallet/ledger` purpose enum/SDK được đồng bộ với các journal sandbox đã triển khai, gồm purpose no-show mới.

**Giới hạn kiểm chứng:** thiếu PUSH thật nên không chèn fake PUSH/PF/outcome để cấp quyền trong PostgreSQL. Positive tests là synthetic in-memory source/SQL/ledger adapters: K=1/K=2 và mọi K/R, invariant ownership/attribution, refund/forfeiture/obligation plan, later owner payments, journal/hold/obligation mismatch và outbox error propagation. Chúng **không chứng nhận positive PostgreSQL posting/rollback/concurrency/collection E2E**. Real integration chỉ chứng minh migration/negative gates/strict auth-input/function rejection/no general debt/mapping grant, không có no-show tiền/nợ mới khi source thiếu. Cần genuine provider-backed source rồi kiểm thử positive DB và deferred-proof/race/rollback đầy đủ trước rollout.

Kiểm chứng cuối: **279 Node tests** (217 API, 25 contracts, 4 tooling, 5 migrations, 9 Worker, 15 Realtime, 4 SDK); workspace typecheck/API build, generated drift/bundle lint và browser Edge **96 local / 3 approved operations** đạt. PostgreSQL/Redis/session thật: Foundation, combined registration/lifecycle/finance/restrictions/readiness/attendance/review/outcome/Wallet gates **85/85 subcases** (TAP 86), frontend SDK/CORS **4/4** đạt. SQL negative tests xác nhận functions không thể provision/issue với source giả và runtime không có direct obligation/revenue-map INSERT. Positive eight new unit cases dùng synthetic adapters, không đồng nghĩa positive PostgreSQL monetary execution.

Migration **0034 chỉ trên `tournament_test` tạm**; persistent `tournament` không thay đổi. Lượt đầu phát hiện syntax CASE trong deferred constraint, đã sửa parentheses và migration regression sau đó đạt. Cluster cuối đã dừng trong finally; artifacts `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-e511e21645ef4357985cf0dfdb76ed78`. API/SDK **96 operations**, catalog **107** (11 excluded), coverage **152 HTTP operations**, 106 catalogued/**46 legacy chưa catalogued**. Approved bootstrap giữ nguyên. HTTP create/join, PUSH/PF punitive gate, tiền thật và automatic financial consumers vẫn khóa. Tiếp theo cần genuine PUSH/source positive DB E2E và deferred-guard/rollback/race tests, rồi winning-side/exception lifecycle/finality/compensation; không gọi losing-side collection là full completion. Các entry bên dưới là lịch sử.

## Guarded canonical two-entry outcome source — 26/10/2026 — CCR-024 LOCAL, PUSH/FINANCE VẪN KHÓA

Đã triển khai [CCR-024](api/proposals/CCR-024-canonical-walkover.md) và [hướng dẫn/phạm vi](security/local-no-show-outcome.md): optional reviewed outcome policy theo terms gốc, domain derives two-entry winner/loser/placement và service GET/POST strict empty command. Source kiểm tra exact immutable roster/registration identities, original final-lock SINGLE_ELIMINATION, chưa có match, grace expired, opponent đủ attendance/current eligibility và mọi missing loser có independent confirmed PLAYER_FAULT + unchanged actual all-channel/contact evidence. Không caller winner/score/amount, không force from NO_RESPONSE.

Có bảng immutable `no_show_outcome`, source hash/receipt, unique instance, SQL source/proof guards và redacted Audit/outbox/idempotency cùng transaction. Dedicated no-play event/receipt không thêm played win/streak hoặc tiền. Cancellation chặn khi đã có sealed outcome để tránh tự hoàn khoản forfeited qua luồng cũ. Public Tournament owner port `sealedWithin` cung cấp nguồn revalidated cho Wallet sau này; không truy cập Wallet table hoặc mở quyền tạo nghĩa vụ.

**Giới hạn bắt buộc:** user chưa có PUSH, CCR-023 vẫn từ chối giả PUSH success/PLAYER_FAULT. Positive unit tests dùng synthetic in-memory facts/adapters, không tạo PUSH/PF giả trong PostgreSQL. Do đó chưa chứng nhận positive DB/live forfeit E2E. Real integration kiểm chứng negative gate/strict input/SQL shortcut/no outcome/no match/no debt. Đây là guarded persistence/source implementation, **chưa phải hoàn tất Result/lifecycle/bracket/statistics integration hoặc no-show financial transaction**. Refund/journal/collection/obligation issuance/finality vẫn chưa triển khai; runtime obligation INSERT không thay đổi. HTTP create/join, automatic consumers, provider/tiền thật vẫn khóa.

Kiểm chứng: **270 Node tests** (209 API, 24 contracts, 4 tooling, 5 migrations, 9 Worker, 15 Realtime, 4 SDK), workspace typecheck/API build và API bundle drift/lint đạt. PostgreSQL tạm: Foundation, combined registration/lifecycle/finance/restrictions/readiness/attendance/review/outcome gates **84/84 subcases** (TAP 85), frontend SDK/CORS **4/4** đạt. Migration **0033 chỉ ở `tournament_test` tạm**, server đã dừng trong `finally`; artifacts `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-55535865a09241a6888eedc31f0e41bf`. Persistent `tournament`/quyền thật không thay đổi. API/SDK **93 operations**, catalog **104** (11 excluded), coverage **149 HTTP operations**, 103 catalogued/**46 legacy chưa catalogued**. Approved bootstrap giữ nguyên.

Tiếp theo: Wallet-owned no-show transaction/source proof và exception reconciliation, Result/lifecycle integration, genuine PUSH evidence/E2E; không bật gate chỉ vì unit math hoặc negative tests xanh. Các entry bên dưới là lịch sử, không thay thế trạng thái hiện tại.

Browser Edge lượt cuối hiển thị **93 local / 3 approved operations**, không mutation controls/remote requests; checks SDK types và generated contract vẫn đạt. Không có positive PUSH/PF/outcome fixture được chèn vào PostgreSQL để làm xanh tests.

## Critical notification & independent absence review — 26/10/2026 — CCR-023 LOCAL, CHƯA HOÀN TẤT 1→5

Đã triển khai [CCR-023](api/proposals/CCR-023-no-show-review.md), [API/hướng dẫn](security/local-absence-review.md) và [checklist rollout NO-GO](updates/2026-10-26-no-show-rollout-checklist.md). User xác nhận **chưa có push provider/configuration, giữ khóa an toàn**. Không tự đổi critical channels thành in-app-only hoặc dùng mock/SQL fixture để cấp PLAYER_FAULT, result hay quyền tạo nợ.

1. **Notification/evidence — triển khai phần local, push còn thiếu:** optional reviewed `no_show_review_policy` snapshot trước acceptance; due command theo original grace/roster/DB clock tạo intent theo semantic key. Notification owner port ghi **IN_APP inbox thực** + DELIVERED attempt (không là đã đọc/device presence), PUSH **FAILED/PUSH_NOT_CONFIGURED**, không gửi dịch vụ ngoài. Audit/outbox failure rollback, retry/concurrent jobs không nhân đôi; SQL từ chối giả PUSH DELIVERED. Có owner-only inbox API và private Operator/staff evidence read, không raw notes/rationale trong generic receipt/Audit/outbox. Runtime không được cấp UPDATE bảng append-only để phục vụ khóa.
2. **Responsibility — workflow đã triển khai, punitive gate khóa:** năm classification rõ ràng; proposal không là quyết định tiền/result. Independent nonparticipant staff + TOURNAMENT_OPERATIONS + MFA confirm latest unchanged evidence, current proposer assignment/profile/sanctions, original terms/grace. UNRESOLVED không được confirm; superseded/stale hash conflict. PLAYER_FAULT bắt buộc mọi critical channel DELIVERED + ba contact hợp lệ sau delivery + absence + human review, nên **chưa confirm được khi thiếu push thật**. EXCUSED/SYSTEM_FAULT/GAME_PROVIDER_FAULT confirmation không tạo tiền phạt.
3. **Forfeit/walkover — chỉ pure guard/planning, chưa canonical producer:** full roster/opponent attendance/confirmed faults, supported head-to-head format và không played win/streak. Chưa ghi outcome/bracket advancement/Result finality. Không được coi test planning là Result integration đã xong.
4. **No-show finance — chỉ công thức/planning, chưa Wallet transaction:** 5×10 V, K=1/K=2 đúng refund/individual forfeiture/liability/base/surplus, không tăng prize/commission, overflow guarded. Chưa tạo no-show refund/collection/journal/obligation/finality; runtime obligation INSERT vẫn khóa. Owed total không được coi là tiền đã thu.
5. **Jobs/rollout — seam local, chưa durable scheduler/consumer rollout:** bounded sequential due batch <=20 instances và CLI one-shot chỉ local runtime `*_test`, bắt buộc opt-in; không luôn chạy, không adjudicate/pay tự động. HTTP create/join vẫn REGISTRATION_CONTRACT_NOT_READY. Push integration, canonical Result/Wallet exception chain, appeals/corrections, durable jobs/consumers, 46 legacy contract gaps/dependency review và persistent migration approval còn phải xử lý.

Kiểm chứng cuối: **263 Node tests** (203 API, 23 contracts, 4 tooling, 5 migrations, 9 Worker, 15 Realtime, 4 SDK); workspace typecheck/API build và bundle drift/lint đạt. Browser Edge xác nhận **91 local / 3 approved operations**, không remote/mutation controls; một lượt render timeout đã được chẩn đoán/re-run đạt, không bỏ qua assertion. PostgreSQL thật/Redis/runtime sessions: Foundation; combined registration/lifecycle/finance/restrictions/readiness/attendance/review **83/83 subcases** (TAP 84), gồm **8 CCR-023 subcases**, và frontend SDK/CORS **4/4** đạt. Integration phát hiện SELECT FOR UPDATE đòi UPDATE trên intent append-only; đã sửa sang khóa instance, không nới UPDATE grant, lượt cuối đạt.

Migration **0032 chỉ trên `tournament_test` tạm**, server đã dừng trong `finally`; artifacts lượt cuối `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-c8d15ac46e6b4979876b8056b5a08df8`. API read/list đã trả `confirmed` hiện hành từ confirmation table; proposal replay là historical receipt, không giả trạng thái mới. Regression cuối và browser đã chạy lại đạt sau cập nhật này. Persistent `tournament`, quyền thật, provider/tiền thật không thay đổi. CLI thiếu explicit opt-in bị từ chối trước DB action. Bundle/SDK **91 operations**, catalog **102** (11 excluded), coverage **147 HTTP operations**, 101 catalogued/**46 uncatalogued**. Approved bootstrap giữ nguyên. Đây là tiến độ hiện hành; các mục dưới là lịch sử.

## Individual attendance & contact — 24/10/2026 — BƯỚC 2 LOCAL, CHƯA NO-SHOW/FINANCE

Đã triển khai [CCR-022](api/proposals/CCR-022-attendance.md) và [hướng dẫn frontend/backend](security/local-attendance.md). `attendance_policy` tùy chọn đi qua maker/checker + publication + exact acceptance hiện có; final-lock snapshot immutable window theo terms gốc. Không default/backfill/extend policy. Own session API chỉ cho từng thành viên check-in chính mình, dùng timestamp DB, ON_TIME hoặc DURING_GRACE; Captain không thay mặt. NO_RESPONSE/ISSUE Readiness không cản check-in. Tournament attendance không là Match ready hay bằng chứng game-client presence.

Assigned ACTIVE Operator/profile không bị sanction được đọc board đã redaction và ghi private manual contact attestation. Tối đa ba lần, CAS `expected_attempts`, khoảng cách tối thiểu và grace deadline từ policy gốc; không nhận client time/amount/fault/grace override. Evidence note append-only, không ra generic receipt/Audit/outbox/board. Đây không phải chứng nhận đã gửi thông báo/provider delivery. Identity actor+subject khóa theo UUID rồi instance; owner assignment/profile read locks giữ quyền tới commit. SQL guards recheck clock/roster; Audit/outbox/key cùng transaction, retry không nhân đôi fact/effect. GRACE_EXPIRED chỉ là attention, không tạo NO_SHOW/DQ/debt hoặc tiền.

OpenAPI/SDK tập trung hiện **85 operations**, catalog **96** (11 excluded), coverage **141 HTTP operations** (95 catalogued, **46 legacy chưa catalogued** không đổi). Approved bootstrap không bị nâng bởi proposal local. Migration **0031 chỉ kiểm thử trên PostgreSQL `tournament_test` tạm**, chưa migrate persistent `tournament`, không seed/grant/provider thực; HTTP create/join vẫn khóa.

Kiểm chứng: full `npm test` **255 Node tests** (196 API, 22 contracts, 4 tooling, 5 migrations, 9 Worker, 15 Realtime, 4 SDK), workspace typecheck/API build, generated drift/bundle lint và Swagger Edge **85 local / 3 approved operations** đạt. PostgreSQL/Redis/session thật: Foundation, assignment regression **28/28**, combined registration/lifecycle/finance/restrictions/readiness/attendance **75/75 subcases** (TAP 76 tính parent), gồm **8 attendance/contact subcases**: atomic initialization rollback, self/proxy/strict input, check-in concurrent retry + suspended replay + immutability, Readiness-independent grace/contact privacy/CAS/spacing/retry/removed Operator, contact/check-in race, grace expiry/no money, old terms no retrofit và cancellation/check-in latch race. Fixture enum tạm thời dùng sai đã sửa thành TEMPORARILY_SUSPENDED; lượt regression cuối của nhóm nghiệp vụ đạt toàn bộ. Mục trước bên dưới là lịch sử, không ghi đè trạng thái hiện tại.

**Tiếp theo:** critical-notification evidence/transport và workflow đọc bằng chứng + quyết định trách nhiệm PLAYER_FAULT/EXCUSED/SYSTEM_FAULT/GAME_PROVIDER_FAULT/UNRESOLVED; chỉ sau guards đủ mới forfeit/walkover và no-show refunds/liability/base-surplus exactly-once settlement. Không dùng hết grace hoặc đủ ba contact records để tự kết luận lỗi Player. Automatic scheduler/consumers, dependency advisories nền và 46 route legacy vẫn là release work chưa hoàn tất.

Regression cuối frontend SDK/CORS/session thật cũng **4/4 subcases** đạt; runner đã dừng PostgreSQL trong `finally`. Artifacts test giữ tại `C:/Users/hsthp/AppData/Local/Temp/tournament-pg-5c27c4f9cdf64524870e28003c64ffa7`, không phải dữ liệu vận hành. Migration 0031 chưa được áp dụng lên database lâu dài.

## Reviewed Readiness — 24/10/2026 — BƯỚC 1, CHƯA LÀ CHECK-IN/NO-SHOW

Đã triển khai [CCR-021](api/proposals/CCR-021-readiness.md): optional readiness policy qua pipeline maker/checker hiện có và snapshot trước Player acceptance; final-lock tạo immutable readiness window + NotificationIntent một lần cho từng roster member. Policy/cửa sổ cũ không tự backfill. API owner-only read/response có session, ACTIVE account, strict DTO/key, optimistic revision và append-only history; Captain không thể xác nhận thay. Raw issue note chỉ ở storage/read riêng, không lọt generic receipt/Audit/outbox.

Trusted due-command coalesce reminder mốc đến hạn theo policy, tạo intent chống trùng cho PENDING/ISSUE, ghi NO_RESPONSE fact một lần khi thiếu phản hồi sau deadline. Assigned ACTIVE Operator được đọc attention đã redaction qua owner ports/current Operator sanction guard. Cancellation/response/job dùng Identity → instance locks; Audit/outbox failure rollback cả history/intent/fact. **Intent không phải push đã gửi; chưa bật automatic scheduler/delivery/consumer.** Legacy tournament-level check-in đã chặn reviewed roster trước mutation để không làm bằng chứng attendance giả.

Kiểm chứng cuối: **251 Node tests** (193 API, 21 contracts, 4 tooling, 5 migrations, 9 Worker, 15 Realtime, 4 SDK), workspace typecheck/API build và bundle lint đạt. PostgreSQL tách biệt: Foundation/Operator; audit **21/21**, assignment **28/28**, CCR-014 **15/15**, CCR-015 **16/16**, frontend SDK/CORS **4/4** subcases đạt. Combined registration/lifecycle/finance/restrictions/readiness **67/67 subcases** (TAP 68 tính parent), trong đó **8 Readiness subcases**: initialization rollback/retry, owner/proxy/strict input, CAS/privacy/no attendance effects, response rollback, Operator authorization/redaction, reminder dedup/rollback/cancel race, old terms no retrofit, deadline dedup/rollback và legacy check-in gate. Browser docs xác nhận **81 local / 3 approved operations**, không remote requests/mutation controls.

Migration **0030 chỉ trên `tournament_test` tạm**, PostgreSQL đã dừng trong `finally`; chưa nâng `tournament`, không cấp quyền/seed/provider thật. [Hướng dẫn/API/giới hạn](security/local-readiness.md). Bundle local hiện **81 operations**; coverage **137 HTTP operations**, **46 legacy operations chưa catalogued** vẫn chưa được chứng nhận. Các con số ở mục trước là lịch sử.

**Tiếp theo là bước 2:** snapshot contract attendance/check-in window, grace/contact policy gốc, check-in từng roster member bằng server timestamp và contact workflow của assigned Operator. Sau đó mới explicit responsibility/forfeit/WALKOVER rồi no-show refunds/liability/base-surplus reconciliation; không suy diễn PLAYER_FAULT từ NO_RESPONSE. HTTP create/join, actual no-show producer, tiền thật/provider và production rollout vẫn khóa. Dependency advisories nền và contract gaps legacy vẫn là release work riêng, chưa được xử lý chỉ bởi slice Readiness.

## Frontend integration hub — 24/10/2026 — LOCAL TOOLING, KHÔNG MỞ GATE

Đã bổ sung [API Integration Hub](api/README.md), [Frontend Quickstart & Local Setup](frontend/quickstart.md) và [CCR-020](api/proposals/CCR-020-frontend-integration-tooling.md). Manifest nguồn rõ ràng + generator đóng gói OpenAPI local, namespace refs/security/schema, chọn CCR-016 khi trùng publication route, loại DTO không còn được route sử dụng và kiểm tra drift. Approved bootstrap giữ nguyên. Bundle/typed TypeScript fetch SDK có **78 operations**, **11 blocked/contract-only operations bị loại**, không biến proposal thành production contract.

Đối chiếu metadata hiện có **134 HTTP operations**: 88 khớp catalog (bao gồm route khóa), **46 chưa catalogued**, được ghi trong coverage inventory, không tự đưa vào SDK/chứng nhận. Flutter/Dart SDK và REST wiring, các panel demo Admin/Operator còn cần task riêng. Không tự tạo OpenAPI “hợp lệ” từ luồng legacy chưa review.

Swagger UI loopback **3300**, assets local, không CDN/validator ngoài, không persist token và không Try-it-out/mutation. SDK chỉ dùng API origin đã cấu hình, không per-request origin override để lộ token, credentials omitted/redirect error/no-store, không auto-refresh/retry hay lưu token. Hai web apps khai báo workspace SDK; dev ports Operator **4100**, Admin **4200**. API giữ **3000**; CORS local-Auth development/test chỉ exact loopback origins, không wildcard/cookie credentials. Rules proxy cũ giữ nguyên allowlist.

Kiểm chứng: full `npm test` **247 Node tests** (4 tooling, 20 contracts, 5 migrations, 190 API, 9 Worker, 15 Realtime, 4 SDK), workspace typecheck và API build đạt. Generated bundle lint không warning; source contract lint còn các cảnh báo localhost lịch sử. Browser Edge headless xác nhận **78 local/3 approved operations**, không nút mutation hoặc request ngoài. Isolated PostgreSQL: Foundation và **4/4 SDK/CORS/Auth subcases** (TAP 5 gồm parent) đạt; smoke readiness/preflight, session thật, logout/revocation và không cấp staff quyền từ browser origin. DB test đã dừng; không migrate `tournament`, seed/grant thực hoặc thay UI bằng API ngầm.

Caveat: online npm audit hiện có **7 dependency advisories nền** (1 critical, 5 high, 1 moderate), đã ghi trong API Hub; không tự upgrade major/force trong task này. Tiếp theo backend nghiệp vụ vẫn readiness/actual check-in/no-show source, còn frontend nên nối từng slice trong bundle bằng session/provisioning thật. HTTP create/join, provider/tiền thật và production rollout không đổi.

## Participation restrictions — 24/10/2026 — LOCAL, CREATE/JOIN VẪN KHÓA

Đã triển khai [CCR-019](api/proposals/CCR-019-participation-restrictions.md): Wallet lưu immutable obligation/payment, API riêng của chủ tài khoản để đọc và thanh toán sandbox một phần/toàn bộ từ AVAILABLE; không dùng HELD, không âm ví, không thu trùng khi retry. Ghi journal, payment attribution base-before-surplus, Audit/outbox và receipt cùng transaction; deferred DB guards đối chiếu journal gốc và chống overpayment. Runtime **không có quyền tạo/sửa/xóa nghĩa vụ**, không có API staff nhập khoản nợ tùy ý.

Canonical create/join kiểm tra nợ và scoped sanctions theo Game/Instance gốc trước cả replay; subject Identity lock dùng chung với phát sinh nợ, thanh toán và thay đổi sanction. Nợ phát sinh sau không làm mất hiệu lực membership đã commit hoặc final-lock, nhưng current sanctions/rules/account vẫn được kiểm tra. Đã nối scope authoring có MODERATION/MFA/key + kiểm tra case/violation/subject và owner resource; scope bất biến. Không khóa login/wallet/rút lui vì nợ; earned prizes dùng financial-review guard riêng, không biến nợ thành tịch thu thưởng.

Kiểm chứng cuối: **237 Node tests** (188 API, 20 contracts, 5 migrations, 9 Worker, 15 Realtime), workspace typecheck, API build và contract lint đạt. Isolated PostgreSQL: Foundation/Operator, audit **21/21**, assignment **28/28**, CCR-014 **15/15**, CCR-015 **16/16** regression đạt. Combined registration/lifecycle/finance/restrictions **59/59 subcases** đạt (TAP 60 gồm parent), gồm **18 ca CCR-019**: race registration–debt insert, debt/sanction commit trước admission, payment–admission, snapshot chronology/final-lock, HELD isolation, journal mismatch và payment sau nội quy mới. PostgreSQL test đã dừng trong `finally`. [API, cách kiểm thử, phạm vi và giới hạn](security/local-participation-restrictions.md).

Migration **0029 chỉ chạy trên `tournament_test` tạm**, chưa nâng `tournament`. Nghĩa vụ trong integration là **owner-only fixtures**, không phải canonical no-show producer. HTTP create/join, tiền thật và production rollout vẫn khóa. Tiếp theo: readiness/contact/actual check-in và PLAYER_FAULT adjudication → no-show financial settlement/refunds/liability creation đúng policy; sau đó transfer/compensation, financial finality cho exception, scheduler/consumers và contract/UI rollout. Không tự phạt từ NO_RESPONSE. Những mục dưới là lịch sử tại thời điểm ghi nhận.

## Sandbox paid settlement — 22/10/2026 — LOCAL, CREATE/JOIN VẪN KHÓA

Đã triển khai [CCR-018](api/proposals/CCR-018-sandbox-settlement.md): reviewed terms có fixed prize positions + deterministic split policy; capture original HELD → per-instance revenue escrow; allocation đúng prize/operator/platform; immutable entitlement/payment/journal facts, full journal/hold/escrow reconciliation và Wallet financial-finality proof. Paid lifecycle COMPLETE dùng proof khớp terms/gross/result, không tin legacy SETTLED flags. Terms cũ thiếu bảng thưởng không được tự suy diễn hoặc backfill.

Commission chỉ trả cho assignment gốc đã COMPLETED qua Operations; completion có thể dựa vào competitive FINALIZE để tránh circular dependency với financial completion. Không tự cấp completion trong Finance. Sanction updates có recipient lock protocol; blocked recipient/mismatch giữ tiền và tạo deduplicated FINANCE_ATTENTION, không tịch thu hoặc silent repair. Không trả prize riêng Captain; integer remainder phân bổ theo user UUID cố định.

Phạm vi local full-roster SINGLE_ELIMINATION; start/result integration dùng fixture owner-only, **chưa chứng nhận readiness/start end-to-end**. Migration **0028 chỉ trên `tournament_test` tạm**, không áp dụng vào `tournament`. Tiền thật/provider và HTTP create/join vẫn OFF. [API, nguồn bắt buộc, transaction, kiểm thử và giới hạn](security/local-sandbox-settlement.md). Các entry dưới là lịch sử tại thời điểm ghi nhận.

Kiểm chứng: **212 Node tests**, workspace typecheck/API build/contract lint đạt; Foundation/Operator, audit **21/21**, assignment **28/28**, CCR-014 **15/15**, CCR-015 **16/16** regression đạt. Combined registration/lifecycle/settlement mới **41/41 subcases**, bao gồm concurrency, rollback, exact prize split/commission, sanction locks và financial mismatch/attention. Bước tiếp vẫn là canonical unpaid obligations/restrictions và readiness/attendance/start/scheduler, rồi contract/consumer/HTTP rollout; chưa mở gate chỉ từ slice finance xanh.

## Canonical lifecycle — 22/10/2026 — LOCAL, CREATE/JOIN VẪN KHÓA

Đã nối [CCR-017](api/proposals/CCR-017-registration-lifecycle.md): conditional Admin approval, final-lock theo database clock/current eligibility, roster refs/UID bất biến + readiness requests; canonical cancellation hoàn đúng khoản giữ gốc, giải phóng UID/Player và Operations-owned assignments/lịch trong một transaction. FILL_FIRST tạo duy nhất một child, không sao chép review/terms; child cần được duyệt/xuất bản riêng. Parent có child không quay về OPEN khi có người rút.

Competitive finalization kiểm tra cây SINGLE_ELIMINATION có đầy đủ FINAL results, participants/advancement và dispute closure, chốt immutable result-set hash. **Chỉ giải 0 phí/0 phân bổ có thể complete hiện tại**; giải có phí còn chặn `FINANCIAL_FINALITY_REQUIRED`. Đã chặn legacy settlement/capture và auto-no-show check-in đối với reviewed queues, không giả lập quyết toán. Trusted due-command có kiểm thử nhưng **chưa tự bật scheduler**, chưa chứng nhận readiness/start/bracket end-to-end. Migration **0027 chỉ chạy trên `tournament_test` tạm**, không nâng database `tournament`.

Kiểm chứng: **207 Node tests**, workspace typecheck/API build/contract lint đạt. Isolated PostgreSQL: Foundation/Operator, audit **21/21**, assignment **28/28**, CCR-014 **15/15**, CCR-015 **16/16** và combined CCR-016/017 **33/33 subcases** đạt. [Phạm vi, kiểm thử, hướng dẫn và các gate còn lại](security/local-registration-lifecycle.md). Unpaid restrictions/sanction concurrency, paid financial finality, live operations/event consumers và contract/HTTP rollout vẫn còn việc; **không mở gate từ kết quả xanh của slice này**. Các entry bên dưới là snapshot lịch sử.

## Reviewed publication + atomic registration kernel — 21/10/2026 — LOCAL, HTTP CREATE/JOIN VẪN KHÓA

Đã triển khai [CCR-016](api/proposals/CCR-016-reviewed-registration-transactions.md): policy/legal source bất biến, maker/checker khác người, cả FINANCE + TOURNAMENT_OPERATIONS + MFA, capture/revalidate canonical config, source hash và publisher có DB provenance guard. Lệnh xuất bản không nhận arbitrary price/window/legal defaults. Migration **0025–0026** không seed và chưa chạy vào `tournament`.

Đã nối canonical application transaction create/join/hold/withdraw qua owner ports: exact account/terms/acceptance, current teammates, active UID reservation/identity snapshot, shared schedule, exact sandbox ledger/hold, slot/counters/readiness, Audit/outbox/idempotency cùng transaction. Phí 0 không tạo journal/hold. Snapshot ownership có composite FK; IGN edit không rewrite lịch sử. HTTP leave dùng canonical withdrawal và không đòi accept nội quy mới để hoàn khoản giữ gốc; đã bỏ legacy withdrawal SQL algorithm.

**HTTP create/join vẫn REGISTRATION_CONTRACT_NOT_READY**, không env bypass. Kernel mới được kiểm thử bằng application commands có session thật, không phải HTTP admission đã mở. Final-lock/cancel/completion/FILL_FIRST, canonical unpaid restriction/sanction concurrency và event/contract rollout còn gate. Không cấp quyền user/provider/tiền thật, không sửa UI.

Kiểm chứng: **204 Node tests**, typecheck toàn workspace/API build/contract lint đạt. PostgreSQL tách biệt: Foundation/Operator, audit **21/21**, assignment **28/28**, CCR-014 **15/15**, CCR-015 **16/16** regression đạt; CCR-016 mới **25/25** subcases. [Phạm vi thực thi, cách chạy, bằng chứng và bước tiếp](security/local-reviewed-registration.md). Các entry bên dưới là snapshot lịch sử, không ghi đè trạng thái hiện tại.

## Registration prerequisites persistence — 21/10/2026 — local slice, CREATE/JOIN VẪN KHÓA

Đã triển khai migration additive **0024**, immutable QueueTerms/acceptance storage, API đọc/chấp nhận điều khoản và private owner ports Game/Operations theo CCR-015. Canonical document được kiểm tra structure/hash/frame/scope; legacy thiếu nội dung không fallback. Acceptance lấy actor từ session, recheck ACTIVE/current global rules, strict DTO + key, IP/actor rate limit; concurrency/idempotency/Audit rollback trong cùng transaction. Runtime không có quyền xuất bản hoặc cấp timestamp acceptance tùy ý.

Kiểm chứng: full `npm test` **202 Node tests** đạt; typecheck toàn workspace và API build đạt, không sửa UI. PostgreSQL 18 tách biệt: Foundation/Operator đạt, rollout audit **21/21**, assignment **28/28**, CCR-014 admin/provider **15/15** và CCR-015 prerequisites mới **16/16** subcases đạt. Có HTTP/Redis/session thực, acceptance races/rollback/permissions, Game ownership/revision và unified Player–Operator schedule exclusion/adjacency/race. Không migrate database `tournament`, không seed policy/legal/provider thực. [Phạm vi, lệnh test, giới hạn và bước tiếp](security/local-registration-prerequisites.md).

**Chưa có reviewed-source publisher**: bảng canonical thật không tự có dữ liệu, admin publication vẫn CANONICAL_SOURCE_REQUIRED. **Create/join vẫn REGISTRATION_CONTRACT_NOT_READY**; chưa có immutable registration identity/active UID reservation, public Team/Wallet/restriction ports đầy đủ hoặc admission/withdraw/cancel/final-lock end-to-end. Player schedule port chỉ là transactional effect, không tự cấp eligibility. Tiếp theo hoàn thiện reviewed policy/config/legal-source publisher, rồi atomic admission và recovery tests; không gỡ gate chỉ vì tests prerequisites xanh. Các mục bên dưới là lịch sử ở thời điểm ghi nhận.

## Registration prerequisites contract — 21/10/2026 — contract-ready, RUNTIME VẪN KHÓA

Đã hoàn thiện [CCR-015: GameAccount + QueueTerms + lịch tham gia](api/proposals/CCR-015-registration-prerequisites.md) và [OpenAPI proposal](api/proposals/local-registration.json). Contract yêu cầu chọn account/revision rõ ràng, immutable identity/terms snapshots, acceptance đúng queue/hash/version, complete financial/no-show disclosures, unified Player/Operator busy windows và atomic slot/member/hold/commitment/Audit/outbox/key. Publisher chỉ nhận approved source references, không arbitrary fee/window/legal defaults. Không dùng preview làm quyền đăng ký.

Đã có **40 executable contract tests + 2 schema tests mới**, full `npm test` đạt **180 Node tests**; API typecheck/build và proposal lint đạt. Kiểm tra typecheck toàn workspace còn 3 lỗi prop `loading`/`isLoading` trong Operator Web ngoài phạm vi contract; không coi toàn workspace xanh hoặc sửa đè UI đang thay đổi.

**Create/join vẫn trả REGISTRATION_CONTRACT_NOT_READY.** Đây là hoàn thiện contract, chưa phải persistence/admission implementation: schema hiện có còn thiếu snapshot identity/terms/schedule đầy đủ và các public owner ports. Không tạo legal text/policy, không thêm migration, không chạy admission PostgreSQL/race tests mới hoặc thay database `tournament` trong lượt này.

Bước triển khai tiếp: additive schema + public Game/Identity/Team/Operations/Wallet/restriction ports → canonical terms publisher/read/accept → atomic create/join/withdraw/final-lock/cancel integration → PostgreSQL/HTTP race/rollback tests → mới mở gate local. Các kết quả integration ở entry cũ chỉ chứng minh slice/ngày tương ứng.

## Privileged admin / provider boundary — 21/10/2026 — local hardening, CHƯA ROLLOUT

Đã siết các admin service Event/Reward/Compliance/Tax/Payout bằng staff capability + MFA riêng: Event dùng SEASON_MANAGEMENT; Finance/Compliance dùng FINANCE. Các lệnh authoring được hỗ trợ có strict DTO, Idempotency-Key, resource/state/window guards, audit và rollback cùng transaction. Có no-store, rate limit và envelope/meta cho HTTP surfaces liên quan.

Đã **xóa nhánh giả lập payout thành công** và webhook UPDATE tùy ý/fallback test secret; raw webhook bytes được giữ nguyên. Chưa chọn provider nên payout/webhook trả PAYMENT_PROVIDER_NOT_CONFIGURED, không gọi dịch vụ hoặc ghi attempt/status. REAL_MONEY_ENTRY/PAYOUT bị khóa ở runtime và checklist luôn NO-GO dù DB bị đánh dấu xanh.

Các luồng thiếu nguồn chuẩn **chưa được mở**: Event evaluate-progress/claim, SeasonalReward estimate/grant, Tax creation và QueueTerms publication trả CANONICAL_SOURCE_REQUIRED trước effects. Đã bỏ thuật toán tự cấp tiền/prestige theo client progress/revenue override khỏi các đường runtime này; không coi khóa an toàn là hoàn thiện nghiệp vụ. Create/join registration vẫn chờ GameAccount/Terms contract như trước.

Kiểm chứng: **138 Node tests**, typecheck toàn workspace/API build đạt; Foundation và Operator PG suites đạt; audit **21/21**, assignment **28/28**, admin/provider mới **15/15** trên cluster test tách biệt đạt. Không migrate `tournament`, không cấp quyền thực hoặc bật provider/tiền thật. [Contract, phạm vi, bằng chứng và lệnh chạy](api/proposals/CCR-014-privileged-admin-provider-boundary.md) · [OpenAPI draft](api/proposals/local-privileged-admin.json).

Ưu tiên tiếp theo: hoàn thiện canonical prerequisites cho đăng ký (explicit GameAccount, QueueTerms snapshot/acceptance, lịch tham gia) và owner-domain ports cho các luồng đang khóa; sau đó triển khai live operations v2.5. Provider thật vẫn là gate riêng, không tự chọn hoặc bật dịch vụ trả phí. Các entry bên dưới là lịch sử tại thời điểm ghi nhận.

## Assignment authorization/eligibility — 20/10/2026 — local slice, CHƯA ROLLOUT

Đã kiểm chứng admin assignment/completion theo CCR-013 với staff capability + MFA riêng, account/rules/scoped qualification/verification/trust/reliability/sanction/availability/conflict/participation guards; xử lý legacy Player schedule thiếu commitment theo fail-closed. Replay, concurrent primary/overlap, completion và audit rollback không tạo hiệu ứng trùng. Hardcoded reputation `v1` không được dùng làm eligibility evidence hoặc ghi đè reviewed snapshot.

CLI staff enroll/replace/revoke và OpenAPI draft đã bổ sung; không cấp quyền user thực hoặc activate profile. Create/join TournamentTeam hiện chặn `REGISTRATION_CONTRACT_NOT_READY` trước giữ V cho tới khi contract GameAccount/Terms snapshot hoàn thiện; không coi negative audit xanh là happy-path registration đã xong.

Kiểm chứng: **136 Node tests toàn workspace**, typecheck và API build đạt; Foundation PG và Operator PG/HTTP đạt; **21/21 audit cases + 28/28 assignment cases** đạt trên cluster `tournament_test` riêng. Không chạy Flutter/UI hoặc provider thật; không migrate `tournament`. Các số liệu bên dưới là lịch sử. [Bằng chứng, giới hạn và gap v2.5](updates/2026-10-20-assignment-hardening-v2.5.md) · [Hướng dẫn local](security/local-assignment.md).

Đối chiếu code còn P0 admin Event/SeasonalReward/Compliance chỉ kiểm tra session ở nhiều command, payout simulation/fallback test secret chưa tách khỏi xử lý thật; readiness/no-show/Companion/BR/penalty/profile/privacy chưa đạt v2.5. Ưu tiên tiếp theo là đóng các P0 này và chốt contract prerequisites trước mở thêm workflow hoặc rollout.

## Cập nhật baseline tài liệu — 20/10/2026

Nguồn hiện hành là bộ System/Backend/Frontend **v2.5, ngày 17/10/2026**. Đã chuyển ba Word sang Markdown, đối chiếu thay đổi so với v2.3 và cập nhật chỉ mục/guardrails. [Phạm vi, mapping và điểm cần làm rõ](updates/2026-10-20-v2.5-baseline.md).

Lượt cập nhật này **chỉ thay tài liệu và công cụ chuyển đổi**, không chạy migration vào `tournament`, không bật provider/tiền thật và không nghiệm thu code theo v2.5. Authorization/eligibility assignment đang hardening, chưa hoàn tất regression gate. Readiness/no-show, Companion/evidence thread, BR placement, penalty/restriction và Profile/Privacy cần được đối chiếu từng contract và test với code hiện có trước khi đánh dấu hoàn thành. Các số liệu test bên dưới thuộc từng snapshot lịch sử, không chứng nhận workspace hiện tại hoặc toàn bộ v2.5.

## Rollout gate 0014–0020 — 15/10/2026 — KHÔNG ROLLOUT

Audit PostgreSQL/HTTP thật mới có 21 tình huống: 2 đạt, 19 không đạt. Xác nhận bypass assignment/admin/room, thiếu one-active-primary/conflict/completion-idempotency, history có thể rewrite và lỗi SQL 42501/42703/0A000. Suite mặc định `npm test` cuối lượt đạt 128 tests (105 API + 11 contracts + 5 migrations + 5 Worker + 2 Realtime), nhưng không chạy opt-in gate mới đang đỏ. Không thay đổi business code hoặc rollout trong lượt review; `tournament` vẫn 0001..0011 + 0013. [Findings, bằng chứng, cách chạy và thứ tự sửa](updates/2026-10-15-assignment-rollout-audit.md).

## Snapshot kiểm chứng CCR-012 — 15/10/2026

Qualification theo Game/GameMode/rule/policy, API quản lý policy và CLI enroll/đổi quyền/thu hồi reviewer đã được triển khai cục bộ. Verification port mặc định chưa cấu hình và không cấp evidence; chưa có nhà cung cấp thực. Migration 0013 đã áp dụng vào `tournament`, không seed account/catalog/policy/grant. 5 bộ tích hợp PostgreSQL và 27 unit tests liên quan đạt; vòng cuối `npm test` toàn workspace đạt 123 Node tests (100 API, 11 contracts, 5 migrations, 5 Worker, 2 Realtime). Workspace typecheck và API build đạt. Lỗi CompetitiveStats ở lượt rà soát đầu không còn tái hiện sau cập nhật workspace; lượt qualification này không sửa module đó. Readiness tổng thể chưa đạt vì code workspace yêu cầu migrations 0014..0020 còn pending; không áp dụng các slice đó trong lượt qualification. Các số liệu ở entry cũ bên dưới là lịch sử, không phải bằng chứng cho snapshot này.

[Bằng chứng/phạm vi và việc tiếp theo](updates/2026-10-15-operator-qualification.md) · [Hướng dẫn qualification/policy/reviewer](security/local-operator-qualification.md).

Historical source baseline for the entries below: System/Backend/Frontend v2.3, 2026-10-14. Local Operator application/onboarding and policy groundwork were added; earlier entries retain their original context. Regression evidence is scoped to tested local slices, not full baseline compliance. [v2.3 changes and source review points](updates/2026-10-14-v2.3-baseline.md).

Historical verification reported by the entries below (not rerun for the v2.5 documentation refresh): 134 tests across workspace (111 API unit tests, 16 contracts/migrations, 5 Worker, 2 Realtime) and 23 Flutter tests passed; workspace typecheck and API build passed. Do not use these counts as the current hardening/rollout verdict.

## v2.3 Production Compliance, Real-Money Capability Gates & Security Hardening — VSL-12 (2026-10-15)

- **Server-Enforced Capability Gates & Launch Evidence Checklist (Spec §22, §36–§44, §48)**:
  - **Capability Gates (`compliance.capability_gate`)**:
    - `REAL_MONEY_ENTRY` & `REAL_MONEY_PAYOUT` are strictly `false` by default on bootstrap.
    - Real-money capabilities CANNOT be enabled unless 100% of required launch evidence gates (`LEGAL_APPROVAL`, `LICENSED_PAYMENT_PROVIDER`, `PUBLISHER_COMPLIANCE`, `TAX_POLICY`) are evaluated as `GO` with a non-empty, audited `evidence_reference`.
    - Admin force-enable without verified evidence fails closed with `REAL_MONEY_LAUNCH_BLOCKED` (403).
  - Endpoints: `GET /api/v1/compliance/gates`, `POST /api/v1/admin/compliance/gates/:gateKey/evidence`, `POST /api/v1/admin/compliance/gates/:gateKey/toggle`, `GET /api/v1/compliance/launch-checklist`.
- **Pure Skill Competition / No-Betting Boundary (Spec §36)**:
  - Enforces platform invariant: tournaments are strictly skill-based esports competitions.
  - Absolute server-side ban on odds, side-betting, spectator wagering, outcome betting, and random cash jackpots. Attempting to configure betting triggers immediate rejection.
- **Age Policy Guard & Youth Protection (Spec §38 & §41)**:
  - Server-enforced age verification based on date of birth (`dob`):
    - Minors (< 18 years old) are fully eligible for free-entry tournaments, skill ranking, leaderboards, seasonal prestige frames/titles, and cosmetic badges.
    - Minors are **strictly prohibited** from paid tournament entry (`MINOR_PAID_ENTRY_BLOCKED`, 403) and cashout/payout requests (`MINOR_CASHOUT_BLOCKED`, 403).
  - Endpoints: `POST /api/v1/admin/compliance/verify-age-guard`.
- **Independent Tax Assessment Abstraction (Spec §40 & §42)**:
  - Decoupled from Tournament Core: `TaxAssessmentService` handles personal income tax (PIT) calculations under versioned tax policies (`compliance.tax_policy`).
  - Baseline Seed Policy `VN_PIT_2026_ESPORTS_V1`: 10% withholding tax on prize amounts exceeding the 10,000,000 VND exempt threshold ($10,000,000\text{ V}$).
  - **Currency Conservation Invariant**: Database check constraint strictly enforces $gross = withholding + net$ without rounding loss or floating-point drift.
  - Endpoints: `POST /api/v1/admin/compliance/tax/assess`.
- **Licensed Payment Provider Adapter & Webhook Hardening (Spec §39 & §43)**:
  - **Constant-Time Webhook Verification**: Uses `crypto.timingSafeEqual` with HMAC SHA-256 to prevent timing attacks. Forged or mismatched signatures fail with `INVALID_WEBHOOK_SIGNATURE` (401).
  - **Idempotent Payout Execution (`compliance.payout_attempt`)**: Unique `idempotency_key` prevents double-payouts; duplicate attempts return existing transaction records safely.
  - Endpoints: `POST /api/v1/compliance/webhooks/payment`, `POST /api/v1/admin/compliance/payouts/execute`.
- **Publisher Compliance Profiles (Spec §37)**:
  - Manages commercial game tournament rights (`compliance.publisher_compliance_profile`) with statuses `PENDING`, `APPROVED`, `REJECTED`, `EXPIRED`.
  - Creating commercial or real-money tournaments for unauthorized titles is rejected with `PUBLISHER_APPROVAL_REQUIRED` (422).
  - Endpoints: `POST /api/v1/admin/compliance/publishers/profiles`, `GET /api/v1/compliance/publishers/:gameId`.
- **Consumer Protection Pre-Commitment Terms Snapshot (Spec §44)**:
  - Captures an immutable `tournament.queue_terms_snapshot` (SHA-256 hash of rules, entry fees, prize tables, dispute windows) at the exact moment queue registration opens.
  - Prohibits retroactive administrative modifications after player entry commitments.
  - Endpoints: `POST /api/v1/admin/compliance/tournaments/:instanceId/terms-snapshot`.
- **Database Migration 0023 (`0023_production_compliance_and_gates.sql`)**:
  - Created schema `compliance`, tables `compliance.capability_gate`, `compliance.tax_policy`, `compliance.tax_assessment`, `compliance.publisher_compliance_profile`, `compliance.payout_attempt`, and `tournament.queue_terms_snapshot`.
  - Runtime permissions granted to role `tournament_runtime`.
  - Updated `database/migrations/README.md` and `dependency-readiness.ts`.
- **Verification**: 111 API unit tests pass 100% including dedicated `production-compliance.test.ts` (capability gates, age policy, skill boundary, publisher profile, tax assessment, webhook HMAC, 401 unauthenticated HTTP endpoints).

## v2.3 Dynamic Event Engine & Seasonal Prestige / Reward Entitlements — VSL-11 (2026-10-15)

- **Dynamic Event Engine (Spec §19 & §33)**:
  - **Content-Driven, Versioned Event Architecture**:
    - `engagement.event_template`: reusable composition formulas (`SEASONAL`, `WEEKEND`, `SPECIAL_TOURNAMENT`, `COMMUNITY`, `ONBOARDING`) with default configurations.
    - `engagement.event_campaign`: concrete scheduled campaigns (`DRAFT` $\rightarrow$ `SCHEDULED` $\rightarrow$ `ACTIVE` $\rightarrow$ `PAUSED` $\rightarrow$ `ENDED` $\rightarrow$ `CANCELLED` $\rightarrow$ `ARCHIVED`).
    - `engagement.event_definition_version`: published competitive rules and objectives immutable once active.
  - **Rule Builder Safety & Capability Whitelist Invariant**:
    - Whitelist capability registry strictly enforced: `TOURNAMENT_COMPLETED`, `TOURNAMENT_WON`, `TOURNAMENT_PLACEMENT`, `MATCH_WON`, `CHECK_IN`, `WIN_STREAK`.
    - **Code Execution Ban**: MUST NOT execute arbitrary JavaScript, Python, or raw SQL. Evaluates typed parameters safely.
  - **Idempotent Progress Evaluation & Deduplication**:
    - `engagement.event_progress`: per user and objective tracking.
    - Idempotency guard: duplicate domain events with identical `sourceId` are recognized via `last_source_id` and do not increment progress twice.
    - Progress completion updates `completed = true` and `completed_at` once `current_count >= target_count`.
  - **Reward Claiming & Anti-Abuse**:
    - Validates user has completed 100% of required objectives before claim.
    - Prevents double-claim abuse via `engagement.event_reward_claim` unique constraint (`campaign_id, reward_id, user_id`).
    - Automatically grants cosmetic badges into `engagement.legacy_badge_grant`.
  - Endpoints: `POST /api/v1/admin/events/templates`, `POST /api/v1/admin/events/campaigns`, `POST /api/v1/admin/events/campaigns/:id/publish`, `POST /api/v1/admin/events/campaigns/:id/activate`, `POST /api/v1/admin/events/campaigns/:id/end`, `POST /api/v1/admin/events/evaluate-progress`, `GET /api/v1/events/active`, `GET /api/v1/events/:campaignId/progress`, `POST /api/v1/events/:campaignId/rewards/:rewardId/claim`.
- **Seasonal Prestige, Reward Fund & Entitlements (Spec §21, §22 & §34)**:
  - **Money Conservation & Reward Fund Invariant**:
    - `wallet.season_reward_fund`: funded strictly by **20% of Eligible Net Platform Revenue** ($Fund = \lfloor \frac{\text{revenue} \times 2000}{10000} \rfloor$).
    - Platform fee is the only source; never deducted from tournament prize allocation or operator referee commission.
  - **Deterministic 50% / 30% / 20% Top 1–3 Split**:
    - Equal allocation across all rewarded leaderboards defined from season start.
    - Top 1: 50%, Top 2: 30%, Top 3: 20% of leaderboard fund share.
    - **Community Team Roster Split**: reward divided equally among eligible roster members, not paid solely to team captain.
  - **Prestige Grants Protocol**:
    - **Seasonal VIP Frames (`engagement.seasonal_frame_grant`)**: rank-specific (`SEASON_<CODE>_RANK_1_VIP_FRAME`, etc.), **NON_PURCHASABLE**, active throughout the subsequent season (valid 90 days after season end).
    - **Seasonal Titles (`engagement.seasonal_title_grant`)**: Leaderboard display title + rank/season identity (`Champion - ...`, `Runner-up - ...`).
    - **Permanent Legacy Badges (`engagement.legacy_badge_grant`)**: permanent historical achievement (`is_permanent = true`), never stripped on season rollover.
  - Endpoints: `POST /api/v1/admin/seasons/:seasonId/reward-fund/estimate`, `POST /api/v1/admin/seasons/:seasonId/grant-rewards`, `GET /api/v1/users/me/prestige`, `GET /api/v1/users/:userId/prestige`.
- **Database Migration 0021**:
  - Added `wallet.season_reward_fund`, `wallet.seasonal_reward_entitlement`, `engagement.seasonal_frame_grant`, `engagement.seasonal_title_grant`, `engagement.legacy_badge_grant`, `engagement.event_template`, `engagement.event_campaign`, `engagement.event_definition_version`, `engagement.event_objective`, `engagement.event_progress`, `engagement.event_reward`, `engagement.event_reward_claim`, and expanded ledger purpose to include `SEASON_REWARD_PAYOUT`.
- **Verification**: 105 API tests pass 100% including dedicated `dynamic-event-rewards.test.ts` (capability whitelist validation, versioned campaign creation, progress deduplication, duplicate reward claim rejection, 20% reward fund calculation, 50%/30%/20% split, VIP frame/title/legacy badge grants, and 401 unauthenticated HTTP endpoints).

## v2.3 Season System, Competitive Statistics & Leaderboard Engine — VSL-10 (2026-10-15)

- **Season Lifecycle Management (Spec §18 & §33)**:
  - Full state transition machine: `DRAFT` $\rightarrow$ `SCHEDULED` $\rightarrow$ `ACTIVE` $\rightarrow$ `CLOSING` $\rightarrow$ `LEADERBOARD_FROZEN` $\rightarrow$ `FINALIZED` $\rightarrow$ `REWARDED` $\rightarrow$ `ARCHIVED`.
  - **Single Active Season Invariant**: Partial unique index `engagement.one_active_season` strictly enforces that at most one season can be in `ACTIVE` state platform-wide at any given time.
  - Endpoints: `POST /api/v1/admin/seasons`, `POST /api/v1/admin/seasons/:id/activate`, `POST /api/v1/admin/seasons/:id/close`, `POST /api/v1/admin/seasons/:id/freeze`, `POST /api/v1/admin/seasons/:id/finalize`, `GET /api/v1/seasons/active`, `GET /api/v1/seasons/:seasonId`, `GET /api/v1/seasons/:seasonId/stats/me`.
- **Append-Only Competitive Statistics & Win Streak Semantics (Spec §18.2 & §20)**:
  - **Append-Only Transaction Ledger (`engagement.competitive_stat_transaction`)**: records granular delta events (`MATCH_RESULT`, `TOURNAMENT_OUTCOME`, `PENALTY_DEDUCTION`, `ADMIN_ADJUSTMENT`, `REVERSAL`) with idempotency key, source entity reference, and actor attribution.
  - **Win Streak Preservation Invariant**:
    - Match victory increments `current_win_streak`, updating `max_win_streak = max(max_win_streak, current_win_streak)`.
    - Match loss (or DQ/No-show) resets `current_win_streak = 0` but **strictly preserves `max_win_streak` unchanged**.
  - **Deterministic Win Rate**: computed in basis points ($0..10000$ bp, $10000 = 100.00\%$) as $\lfloor \frac{\text{matches\_won} \times 10000}{\text{matches\_played}} \rfloor$.
  - **Compensating Transactions & Projection Rebuild**:
    - In case of dispute resolution, DQ overturned, or match void, `compensateTransaction` generates compensating transaction with `reversal_ref_id`.
    - `rebuildSubjectProjection` deterministically re-aggregates entire transaction history from zero.
  - Ingestion endpoints: `POST /api/v1/admin/seasons/match-outcome`, `POST /api/v1/admin/seasons/tournament-outcome`.
- **Configurable Leaderboard Engine & Deterministic Tie-breaking (Spec §18.3 & §34)**:
  - **Data-Driven Definitions (`engagement.leaderboard_definition`)**: no hardcoded queries; configurable `metric_type` (`SEASON_POINTS`, `MATCHES_WON`, `WIN_RATE`, `WIN_STREAK`), `scope_type` (`SEASONAL`, `ALL_TIME`), optional `game_id` and `game_mode_id`.
  - **WIN_RATE Minimum Match Invariant**: enforces `minimum_matches >= 1` (default 5) for win-rate leaderboards, preventing a $1/1 = 100\%$ participant from dominating participants with $90/100 = 90\%$.
  - **Deterministic Tie-Breaking Sort**:
    1. Primary: `metric_value DESC`
    2. Secondary: `matches_won DESC`
    3. Tertiary: `win_rate_bp DESC`
    4. Deterministic final: `updated_at ASC`
  - **Snapshot Protocol**:
    - Automatically captures `FROZEN_CANDIDATE` snapshots when season transitions to `LEADERBOARD_FROZEN`.
    - Captures `FINAL_SETTLED` snapshots upon transition to `FINALIZED`.
  - Endpoints: `POST /api/v1/admin/leaderboards`, `POST /api/v1/admin/leaderboards/:id/rebuild`, `GET /api/v1/leaderboards/:id`, `GET /api/v1/leaderboards/:id/me`.
- **Database Migration 0020**:
  - Added schema `engagement`, tables `engagement.season`, `engagement.competitive_stat_transaction`, `engagement.competitive_statistic`, `engagement.leaderboard_definition`, `engagement.leaderboard_entry`, and `engagement.leaderboard_snapshot`.
- **Verification**: 100 API tests pass 100% including dedicated `season-stats-leaderboard.test.ts` (single active season constraint, win streak preservation on loss, compensating transaction & deterministic projection rebuild, WIN_RATE minimum matches & tie-breaking order, and 401 unauthenticated HTTP endpoints).


- **Evidence-First Moderation Pipeline (Spec §16 & §33)**:
  - `POST /api/v1/moderation/reports`: community reports with typed targets (`USER`, `MATCH`, `TOURNAMENT`, `CHAT`, `OPERATOR_REVIEW`) and standardized reason codes (`CHEATING`, `MATCH_FIXING`, `HARASSMENT`, `NO_SHOW_ABUSE`, etc.). **Invariant**: signal-only, reports NEVER trigger automatic bans.
  - `GET /api/v1/admin/moderation/reports`: staff investigation query.
  - `POST /api/v1/admin/moderation/cases`: opens formal evidence collection case with auto-generated unique case number and links relevant reports.
  - `POST /api/v1/admin/moderation/violations`: records formal violation with typed severity (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), evidence references and decision actor.
  - `POST /api/v1/admin/moderation/sanctions`: applies laddered sanction (0..5: `WARNING`, `FEATURE_RESTRICTION`, `TOURNAMENT_SUSPENSION`, `OPERATOR_SUSPENSION`, `ACCOUNT_TEMP_SUSPENSION`, `ACCOUNT_PERMANENT_BAN`).
  - **Maker-Checker Invariant for Permanent Ban**:
    - `ACCOUNT_PERMANENT_BAN` begins strictly in `DRAFT` status and cannot be activated by the proposing administrator.
    - `POST /api/v1/admin/moderation/sanctions/:id/approve-ban`: requires independent Senior Admin approval. Once approved, transitions sanction to `ACTIVE` and sets `identity.user_account.status = 'PERMANENTLY_BANNED'`.
- **Appeal Lifecycle & Reviewer Isolation**:
  - `POST /api/v1/moderation/appeals`: allows penalized subject to appeal within the configured `appeal_deadline` window.
  - `POST /api/v1/admin/moderation/appeals/:id/resolve`: handles appeal determination (`UPHELD`, `REDUCED`, `REVOKED`, `REJECTED`). **Invariant**: original sanctioning actor is strictly prohibited from reviewing appeals for serious sanctions (`ACCOUNT_PERMANENT_BAN`, `ACCOUNT_TEMP_SUSPENSION`, `OPERATOR_SUSPENSION`). Upon revocation, account status is cleanly restored to `ACTIVE`.
  - `GET /api/v1/moderation/my-sanctions`: query active/historical sanctions for current session actor.
- **Participant-Only Operator Reviews & Reputation Engine (Spec §13.3 & §33)**:
  - `POST /api/v1/tournaments/instances/:instanceId/operator-review`: allows registered tournament participants to submit 1..5 star reviews with optional commentary.
  - **Invariants**:
    - Tournament instance and operator assignment must both be `COMPLETED`.
    - **Participant-Only Guard**: Reviewer must belong to the locked `tournament.tournament_roster_member` of that instance (`OPERATOR_REVIEW_NOT_ELIGIBLE` for outsiders).
    - Operator cannot review themselves.
    - **Duplicate Guard**: `UNIQUE(operator_assignment_id, reviewer_user_id)` prevents multi-review abuse (`OPERATOR_REVIEW_ALREADY_EXISTS`).
    - **Low-Rating-No-Auto-Sanction Invariant**: Poor ratings (1–2 stars) update reputation metrics and tier projections, but NEVER trigger automated sanctions or account restrictions.
  - `operation.operator_reliability_event` & `operation.operator_reputation_snapshot`: deterministic 0..100 reputation score and trust tier projections (`PROBATION`, `QUALIFIED`, `TRUSTED`).
  - `GET /api/v1/operators/:id/reviews` & `GET /api/v1/operators/:id/reputation`: public views for published reviews and reputation status.
- **Database Migration 0019**:
  - Added `moderation.moderation_case`, `moderation.report`, `moderation.violation`, `moderation.sanction`, `moderation.appeal`, `operation.operator_assignment`, `operation.operator_review`, `operation.operator_reliability_event`, and `operation.operator_reputation_snapshot`.
- **Verification**: 95 API tests pass 100% including dedicated `governance-moderation.test.ts` (report signal-only, maker-checker permanent ban approval, appeal deadline & reviewer isolation, participant-only review enforcement, low-rating-no-auto-sanction, and 401 unauthenticated HTTP endpoints).

## v2.3 Tournament Settlement & Prize Allocation — VSL-08 (2026-10-14)

- **Double-Entry Revenue Capture (`captureTournamentRevenue`)**:
  - Moves entry fees from participant `HELD` balance to platform clearing account (`SANDBOX_CLEARING AVAILABLE`).
  - Allocates revenue into `wallet.tournament_fund` verifying Money Conservation Invariant: $GrossCaptured = PrizeTotal + OperatorCommission + PlatformFee$.
- **Tournament Finalization & Prize Allocation (`finalizeTournamentSettlement`)**:
  - Validates tournament completion, zero unfinalized matches, and zero active disputes.
  - Deterministically calculates placements across Single Elimination, Swiss, and FFA formats.
  - Deterministic Team Prize Split: splits prize pool equally across eligible roster members, with integer remainder distributed deterministically in `user_id ASC` order.
  - Credits Operator Commission into assigned referee's sandbox wallet account.
  - Balanced double-entry journal: `SANDBOX_CLEARING AVAILABLE` (DEBIT) -> Winners & Operator `AVAILABLE` (CREDIT).
- **Audit & Fund Reconciliation**:
  - `GET /api/v1/tournaments/instances/:instanceId/settlement-summary`: player and public view of prizes and fund distribution.
  - `GET /api/v1/admin/tournaments/instances/:instanceId/reconcile-fund`: accounting verification of fund ledger balance.
- **Database Migration 0018**:
  - Added `wallet.tournament_fund`, `wallet.prize_entitlement`, `wallet.operator_commission_entitlement`, and ledger purpose expansion for `TOURNAMENT_CAPTURE` and `TOURNAMENT_SETTLEMENT`.
- **Verification**: 89 API tests pass 100% including dedicated `tournament-settlement.test.ts`.

## v2.3 Match Room Management, Dual Submission, Dispute & Bracket Advancement — VSL-05 / VSL-06 / VSL-07 (2026-10-14)

- **Match Room & Host Assignment**:
  - Implemented `GET /api/v1/tournaments/matches/:matchId/room`: retrieves match room credentials (`custom_room_id`, `custom_room_password`, `host_type`, `host_user_id`, host display name).
  - Implemented `PATCH /api/v1/tournaments/matches/:matchId/room`: permits the assigned Host, Operator, or Admin to configure in-game custom room ID and password.
- **Dual Result Submission & Finality Protocol (Spec §9.1)**:
  - Implemented `POST /api/v1/tournaments/matches/:matchId/submit-result`: handles dual submissions from team captains / operators with scores, claimed winner, and evidence URLs.
  - **Single Submission**: transitions match state to `RESULT_PENDING`.
  - **Matching Dual Submissions**: creates canonical `tournament.match_result` (`PROVISIONAL`), opens a 10-minute dispute window (`dispute_closes_at`), and transitions match state to `PROVISIONAL`. (PROVISIONAL results do NOT advance the bracket).
  - **Conflicting Dual Submissions (Mismatch)**: automatically creates a `tournament.match_dispute` and transitions match state to `DISPUTED` for Operator L1 intervention.
- **Dispute Lifecycle & Operator Resolution**:
  - Implemented `POST /api/v1/tournaments/matches/:matchId/dispute`: allows participating teams to contest a provisional result during the dispute window. Validates window expiry and transitions match state to `DISPUTED`.
  - Implemented `POST /api/v1/admin/tournaments/matches/:matchId/resolve-dispute`: Operator/Admin resolves active disputes, establishes official score/winner, and options immediate `FINAL` transition with bracket advancement.
- **Finality & Automated Bracket Advancement (Spec §9.2 & §11)**:
  - Implemented `POST /api/v1/admin/tournaments/matches/:matchId/finalize-result`: formalizes result to `FINAL` after dispute window expires or upon operator decree.
  - Evaluates match dependency graph: identifies `next_match_id` and `next_match_slot` (`A` or `B`), sets winner entry into target `tournament.match_participant`.
  - When both slots (`A` and `B`) of the next match are populated, automatically unlocks and transitions the next match from `PENDING` to `SCHEDULED`.
- **Database Migration 0017**:
  - Added `tournament.match_submission`, `tournament.match_result`, `tournament.match_dispute`, and extended `tournament.match` with room credentials, host assignments, dispute deadlines, and winner IDs.
- **Verification**: 85 API tests pass 100% including dedicated `tournament-result.test.ts` (room details/update, single submission to RESULT_PENDING, matching submissions to PROVISIONAL, conflicting submissions to DISPUTED, dispute window expiration rejection, operator resolution, and automated bracket advancement to next round).

## v2.3 Check-in Window & Match Generation (Nhánh đấu Đơn Elimination / Swiss / FFA) — VSL-04 (2026-10-14)

- **Check-in Window & No-show Protocol**:
  - Implemented `POST /api/v1/tournaments/entries/:entryId/check-in`: allows individual roster members to perform tournament-level check-in (Spec §9.3). Validates roster membership and automatically updates `competition_entry` to `CHECKED_IN` when member threshold is met (5/5 for AoV, 4/4 for Free Fire, 1/1 for Solo).
  - Implemented `POST /api/v1/admin/tournaments/instances/:instanceId/finalize-check-in`: evaluates check-in window completion at T-15m, marks unready entries as `DISQUALIFIED` with `NO_SHOW` status, numbers verified entries with sequential seed numbers (1..N), transitions instance to `ACTIVE`, and triggers automated bracket generation.
- **Bracket Generation & Dependency Graph (Spec §9.2)**:
  - **Single Elimination (16 teams / $2^k$)**: constructs full binary tree (e.g. 15 matches across 4 rounds for 16 teams). Classic seeding applied (1v16, 8v9, 4v13, 5v12, 2v15, 7v10, 3v14, 6v11). Round 1 matches linked to initial seeds (`DIRECT_ENTRY`) in `SCHEDULED` state; subsequent round matches linked via `next_match_id` and `next_match_slot` (`A` or `B`) with `MATCH_RESULT_WINNER` dependencies in `PENDING` state. Matches advance independently without waiting for full round completion.
  - **Swiss Tournament**: pairs checked-in teams into round 1 matches (`SWISS_ROUND_1`) in `SCHEDULED` state.
  - **Free For All / Battle Royale (FFA)**: generates single consolidated match (`FFA_LOBBY`) with 12 slots for Free Fire Squad mode.
- **Match-level Ready Check-in & Bracket View**:
  - `GET /api/v1/tournaments/instances/:instanceId/bracket`: returns hierarchical bracket view grouped by rounds with match nodes, participants, seeds, scores and dependency links.
  - `GET /api/v1/tournaments/matches/:matchId`: retrieves match room details, participants and ready status.
  - `POST /api/v1/tournaments/matches/:matchId/ready`: implements match-level ready check-in within match room (Spec §9.3, distinct from tournament check-in). Transitions match state `SCHEDULED` -> `READY` -> `IN_PROGRESS` when both teams have confirmed readiness.
- **Database Migration 0016**:
  - Added `tournament.match`, `tournament.match_participant`, `tournament.match_check_in`, and check-in/seeding columns to `competition_entry` and `tournament_roster_member`.
- **Verification**: 79 API tests pass 100% including dedicated `tournament-match.test.ts` (roster membership validation, no-show disqualification, 16-team single elimination bracket tree, Swiss & FFA generation, structured bracket query, dual-team ready transition and route authentication).

## v2.3 Registration Window & Dynamic Instance Sequencing (FILL_FIRST) — VSL-03 (2026-10-14)

- **Dynamic Instance Sequencing (FILL_FIRST)**:
  - Added `GET /api/v1/slots/:slotId/active-queue`: retrieves the oldest forming instance in `OPEN` status with remaining capacity, letting players join without manual instance picking.
  - Implemented `spawnNextInstanceWithin`: automatically provisions instance #n+1 (`OPEN`) with new queue (`FORMATION_OPEN`) and 1..N team slots (`AVAILABLE`) when the current instance hits full capacity (`ready_entries >= max_entries`). Guarded against concurrent duplicate spawns.
  - Integrated into `joinTeam`: when the 16th/final team becomes `READY`, instance status immediately transitions to `CAPACITY_FILLED` and initiates dynamic spawning.
- **Registration Window Transitions & Roster Lock**:
  - `FORMATION_OPEN` -> `CONSOLIDATION`: automatically triggered when current time passes 75% of the registration window (`now - opens_at >= 0.75 * (final_lock_at - opens_at)`).
  - At `final_lock_at` (T-3h):
    - **PASS Scenario (`ready_entries >= max_entries`)**: Queue transitions `LOCKING` -> `CLOSED`. Instance transitions to `ROSTER_LOCKED`. Snapshots ready teams into `tournament.competition_entry` (`QUALIFIED`) with sequential entry numbers (1..N) and active members into `tournament.tournament_roster_member`.
    - **FAIL Scenario (`ready_entries < max_entries`)**: Instance and teams transition to `CANCELLED`, queue to `CLOSED`. Executes automatic double-entry refunds through the internal ledger (`HELD` DEBIT 10 V, `AVAILABLE` CREDIT 10 V, purpose `SANDBOX_INTERNAL_MOVEMENT`), updates wallet account version and sets participation holds to `RELEASED`.
- **Admin Control & Evaluation Endpoints**:
  - `POST /api/v1/admin/tournaments/instances/:instanceId/approve`: early approval of `CAPACITY_FILLED` / `PENDING_ADMIN_APPROVAL` instances by authenticated admins.
  - `POST /api/v1/admin/tournaments/evaluate-windows`: triggers window evaluation cycle via authenticated admin endpoint or internal cron service.
- **Database Migration 0015**:
  - Added `tournament.competition_entry` and `tournament.tournament_roster_member` with composite uniqueness, sequential entry indices, foreign key cascades, and runtime grants.
- **Verification**: 73 API tests pass 100% including dedicated `tournament-window.test.ts` (FILL_FIRST retrieval, race condition prevention, consolidation threshold, roster lock snapshot, double-entry auto-refund, admin approval and route authentication).

## v2.3 Tournament Template, Queue & Team Registration — VSL-02 (2026-10-14)

- Added Migration `0014_tournament_template_queue_team.sql`: templates, pricing plans, schedule slots, queue instances, queue team slots, tournament teams, team members, and participation holds.
- Seed presets created in `scripts/seed-tournament-presets.mjs` for Arena of Valor 5v5 (16 entries, 10 V entry fee) and Free Fire Squad 4v4 (12 entries, 10 V entry fee).
- Implemented `createTeam`, `joinTeam`, `leaveTeam`, and `getQueueTeams` with double-entry ledger holds (10 V `AVAILABLE` -> `HELD`), Argon2id team passwords, captain handoff upon leave, and full transaction rollback on failures.

## v2.3 Operator application/onboarding — CCR-011 (2026-10-14)

- Seven local HTTP endpoints implement own application submission/read/withdraw, private profile summary, separate reviewer MFA/list/review. ACTIVE/current Community + Operator rules required for apply/approval; session actor only, strict bodies/queries, no client identity/verification/tier flags.
- Reviewer is an independent OPERATOR_APPLICATION_REVIEW grant, not RULES_ADMIN. Fresh session-bound 15-minute TOTP proof; no self-review. Sorted Identity user locks and public Identity/Rules boundaries recheck target/account/rules/status inside decision transaction. Pending withdrawal recovery remains available to RESTRICTED accounts.
- Versioned immutable sandbox onboarding policy controls required verification and explicit reapply permissions. No policy/grant seeded. APPROVED yields VERIFICATION_REQUIRED or QUALIFICATION_REQUIRED, never ACTIVE profile/trust/qualification/assignment readiness. Profile status/trust/onboarding remain distinct; absent profile is null and readiness false.
- Transactional idempotency, revision/CAS, immutable decision history, reason hash in Audit and draft local outcome Outbox; injected failures prove all effects and keys roll back together. Runtime cannot create staff grants/profiles or change policies/profile status/tier.
- Framework-free assignment/review/reputation guards enforce scoped qualification, probation, scheduling/conflicts, eligible completed participants, review uniqueness/window, configurable rating weight <=10% and confidence. These are unit-tested groundwork, NOT actual qualification/assignment/review/reputation integrations. Rating does not trigger sanctions.
- Migration 0011 applied to persistent `tournament` after two successful isolated integration runs. Status 0001..0011, strict PostgreSQL/Redis readiness and compiled API smoke passed. No fixture users, reviewer grants, profiles, KYC or policy added to `tournament`. Temporary test clusters stopped; artifacts retained; no UI testing performed.
- [CCR-011](api/proposals/CCR-011-local-operator-onboarding.md), [OpenAPI draft](api/proposals/local-operator-onboarding.yaml), [implementation/security guide](security/local-operator-onboarding.md). Pending: actual verification/age/payout adapters, qualification/attempts, assignment scheduling, review persistence/moderation, reputation projector/promotions, public profile, reviewer enrollment and Admin policy-management workflow. Next dependency remains real Game/GameMode/rules contracts followed by these adapters, not fabricated ACTIVE Operators or fake tournament review subjects.

## Fake Wallet Foundation — CCR-010 (2026-10-14)

- Added local `POST /wallet`, `GET /wallet`, `GET /wallet/ledger`. Session owner only; initializer ACTIVE + current community/player terms + strict empty body + Idempotency-Key. Same/different-key repetitions yield one zero wallet and one initialization Audit; GET never writes. Restricted read permitted; ban/suspend/revoke and stale-rule initialize replay denied.
- FAKE_V/SANDBOX display config in DB; V and 1000 VND/V reference, real money/cash redemption false. Amounts exact decimal strings over HTTP, BIGINT/BigInt in storage/domain. AVAILABLE/HELD/PENDING_WITHDRAW derived from immutable ledger in a single read snapshot; no SetBalance or mutable projection.
- Domain/application journal handler uses supplied unit; no NestJS/SQL/provider dependency. Internal local-only adapter locks account UUIDs in order, resolves unique reference/hash replay, posts lines/versions and sanitized Audit atomically. No public funding/transfer/withdraw/hold route, no unapproved financial event activated.
- Migration 0010 applied to persistent `tournament`; status `0001..0010` verified, strict CLI and compiled HTTP readiness passed. Immutable header/entry/config; deferred balanced 2–100 lines; nonnegative/int64 user bucket guards; entry account locks and creation XID seal against appending to old committed headers. Narrow runtime column/sequence grants; ownership/config/history/system-clearing creation denied. Only safe display config seed, no wallets/credits seeded in persistent user DB.
- Real PG/HTTP evidence: concurrent zero initialization, own reads, no client financial/owner fields, exact >JS-safe amounts, reference replay/conflict, derived bucket conservation, append/update/delete denial, no-entry/unbalanced/negative/overflow rejection, independent concurrent spend one winner, initialization/journal Audit-failure rollback (including key/version), keyset pagination, account/rule guards and logout. Fixtures confined to `_test`; temporary PostgreSQL stopped.
- Redis/Mailpit were unavailable initially; Docker Desktop and the two existing local service containers started, then the complete backend suite passed. No PostgreSQL Docker container provisioned by the test workflow; isolated native PostgreSQL used for fixture data. No paid/external email service.
- [CCR-010](api/proposals/CCR-010-local-fake-wallet.md), [draft OpenAPI](api/proposals/local-fake-wallet.yaml), [guide](security/local-fake-wallet.md). Remaining: reviewed production Auth/Game verification/catalog policies, complete business holds/settlement/reversal/reconciliation, published events/transport and end-to-end VSL integration. Next backend scope: VSL-02 Game/Mode + Template/Pricing/Schedule contracts, not arbitrary wallet credits or production activation.

## Local GameAccount — CCR-009 (2026-10-13)

- Added session-authenticated `GET /games`, `GET/POST /users/me/game-accounts` and IGN-only `PATCH /users/me/game-accounts/{id}`. Creation/edit use Identity public active-account/current-community-and-player-rules boundary; Game module never directly queries Identity tables. RESTRICTED users may read/recover/accept terms but cannot create/edit; suspension/ban/logout deny access.
- Domain/application validate bounded UID/normalized IGN and use repository/effects/Clock/Id ports. Owner/time/UUID derive from server. Game/server/UID/owner/creation policy immutable; DB unique tuple prevents cross-actor races and takeover. All linked accounts remain UNVERIFIED; no publisher/manual verification or game password collection.
- Idempotency-Key required for both mutations. New in-transaction FoundationStore helper reuses the already-authorized transaction, not nested connections. Stable original receipt stores only account UUID/revision/UNVERIFIED; UID/IGN/credentials excluded from generic records. Replays re-check sanctions/current rules first. Optimistic IGN revision and safe 404 cross-owner response implemented.
- Migration 0009 creates catalog/server policy/account tables without seeds and is applied to persistent `tournament`; status `0001..0009` and strict PostgreSQL/Redis readiness pass. Runtime cannot edit catalog/policies/identity or delete accounts. Narrow fixed-search-path definer function locks the catalog; policy insertion locks the same parent. Effective policy checked with database time after acquiring the lock, avoiding a stale pre-lock clock.
- Real integration tests: register → captured email → verify → login → accept both rules → link UID; missing/future/disabled config; UID format; same-key creation/update concurrency; cross-owner UID race and BOLA; revision conflicts; canonical receipt replay after later edits; Audit failure rollback of account/key/Audit; DB immutability/runtime denial; policy reference retained across new versions; sanctions, new-rule replay denial and logout. Fixtures confined to `_test`; temporary PostgreSQL stopped. No Admin UI exercise required.
- [CCR-009](api/proposals/CCR-009-local-game-accounts.md), [OpenAPI draft-local](api/proposals/local-game-accounts.yaml), [backend guide](security/local-game-accounts.md). Bootstrap production OpenAPI/events unchanged. Remaining VSL-01 work: fake-wallet foundation, reviewed catalog/identifier/ownership policies and actual verification integration; registration/tournament snapshots and production authorization/contracts not complete.

## Local Admin Rules — CCR-008 (2026-10-13)

- `/admin/auth/step-up` and Admin drafts/create/update/publish/version-history endpoints use verified server session, DB RULES_ADMIN grant, ACTIVE status and fresh session-bound TOTP. No public grant endpoint; no auto-promoted account. Local mode only; production staff RBAC/WebAuthn/recovery remain pending.
- Authoring UI `/rules` is real backend integration, separate from existing mock dashboard identity/data. Plain-text preview, revision conflicts, immutable published versions, mandatory onboarding rules, future schedule, reason/Audit, no token storage in localStorage. Loopback-only allowlisted BFF; Host validated as loopback and full Origin matched (handles localhost vs 127.0.0.1 Next internal URL), rejects cross-site mutations. Esports tokens, layered dark surfaces, mono IDs/time, semantic states and responsive layout used.
- Migration `0008_local_admin_rules.sql` passed isolated tests and is applied to persistent `tournament`; checksum history `0001..0008` verified. No Admin grant or legal text seeded in `tournament`. Interactive `admin:bootstrap-local` requires choosing an existing verified ACTIVE account and confirming authenticator enrollment. Encrypted TOTP is account-bound; `.cache` enrollment file is secret and must be removed by owner after enrollment.
- HTTP tests cover Player denial, missing MFA, replay, restricted/revoked staff, optimistic edit races, duplicate publication, immutability, duplicate versions, no backdating, future activation, runtime grant denial and MFA expiry. Injected Audit failure verifies metadata/text/draft rollback; newly effective Admin-published version rejects stale acceptance while retaining older history. Existing session logout/reuse revocation still applies. No fabricated RULE_PUBLISHED event; transport remains pending.
- Chrome E2E on isolated `_test` database uses actual Next BFF/API/PostgreSQL/Redis: login/MFA → save/edit → escaped preview → publish → history/locked content → logout. Desktop 1440px and mobile 390px screenshots inspected; no horizontal overflow or browser page errors. Test server processes and temporary PostgreSQL stopped; retained test data/screenshots ignored locally.
- Current bootstrap API/OpenAPI remains untouched; Admin contract is [draft-local](api/proposals/local-admin-rules.yaml), [CCR-008](api/proposals/CCR-008-local-admin-rules.md). [Operational guide](security/local-admin-rules.md). VSL-01 still incomplete: GameAccount/fake wallet and downstream capability/resource guard integrations remain future work.

Backend v2.2 update: Word conversion retains all body text and 162 tables. Migration 0003 adds per-event attempts/next_attempt_at/dead_letter marker; failed delivery commits sanitized retry metadata, published_at remains null, and dead-lettered records are excluded from claims. Retry threshold is adapter-configurable (default 5); batch claim, attention notification and audited requeue remain pending. Typed ApplicationError maps the implemented registry subset; real-money Alpha guard always denies and startup rejects env enablement. Auth draft verification path is now /auth/verify-email; co-review is still pending.

Latest verification: 32 Node tests and 1 real PostgreSQL integration test pass, including persisted retry/dead-letter behavior. Typecheck/build checks are recorded separately. Success envelope, /live,/ready HTTP, actor/payload event envelope and shared Clock/Id ports remain work items; no full Foundation/backend completion claimed. See CCR-003 for compatibility decisions.

Remaining gaps: real outbox transport/consumer wiring; canonical email uniqueness/verification; versioned RuleAcceptance; sanction guards. Season/Event/Leaderboard/Prestige and production compliance are not implemented. [Baseline differences](updates/2026-10-13-baseline.md).

## VSL-00 Foundation

Identity persistence/application advance: migration 0005 adds user_account, immutable rule_document and immutable rule_acceptance with unique/FK/hash constraints and narrow runtime grants. AcceptRuleVersion and PostgresRuleAcceptanceUnit use injected Clock/Id, user/version lock and rule publication lock, reject stale/hash mismatch and ban/suspension, return original duplicate acceptance, append Audit/Outbox atomically. No public endpoint/auth/session/verification runtime is implemented. RULE_ACCEPTED event remains draft, transport disabled. CCR-005 and Identity README document integration gates.

Latest evidence: 42 Node tests + 1 isolated real PostgreSQL integration test pass. Real DB assertions cover concurrent acceptance (one row/event), immutable document update rejection, runtime delete denial, stale version rejection, effects-failure rollback/version preservation and banned actor. Migration 0005 is included in readiness requirements.

Next delivery: GET /api/v1/live and /ready added under CCR-004, preserving /health. Readiness checks non-superuser DB and expected migration records; Redis failure degrades without blocking core REST. Migration 0004 grants read-only migration metadata. HTTP tests and isolated PostgreSQL verify missing-migration failure and ready-after-migrate behavior. The CLI check:readiness intentionally remains stricter (both dependencies) for infrastructure verification.

Identity domain policy started: canonical email normalization per authoritative System §2.2 and exact current rule version/hash acceptance checks with injected time. No Identity endpoints, repositories, sessions or verification delivery implemented yet. Auth policy/co-review gate remains. Latest checks: 38 Node tests + 1 real PostgreSQL integration pass, workspace typecheck and API build pass; no full VSL-00/01 completion claimed.

Foundation adapter: transaction cleanup, transactional Audit/Outbox append, scoped idempotent replay/hash conflict, ProcessedEvent deduplication, SKIP LOCKED publish-then-ack. Transport semantics are at-least-once. Real PostgreSQL 18 isolated test passed migration repeatability, non-superuser permissions, concurrent same-key execution, audit/reservation rollback, failed-publish retry and concurrent consumer deduplication. This is not an OS crash/kill test. No business HTTP operation exists yet.

Worker now has an OutboxRunner/lifecycle with idle wait, capped exponential retry, counters and graceful drain. It remains explicitly disabled without OUTBOX_DISPATCHER. No fake publisher marks events delivered. Actual transport wiring requires committed business event contracts and consumers.

Evidence: 30 Node tests passed; 1 opt-in real PostgreSQL integration test passed; workspace typecheck and API/Worker/Realtime build passed. Redis, Flutter and hosted CI are not verified. Isolated PostgreSQL cluster was stopped after test; temp artifacts are retained for inspection, no user database was modified.

13/10/2026 alignment: UUID request/correlation headers and health OpenAPI synchronized; runtime role separated from migration URL; readiness rejects superuser. Migration 0002 adds infrastructure records and least-privilege grants, but producers/consumers/application transaction adapters are still pending. Identity/Rules draft now includes verification, logout, canonical-email policy, sanctions and immutable rule acceptance. Frontend co-review remains pending.

Mobile default and release mode expose no demo data. Debug preview is opt-in with `--dart-define=TOURNAMENT_DEMO=true` and carries a DEMO banner; new local GameAccounts are not auto-verified. Production API integration is still absent. Existing database volumes must be provisioned with runtime role explicitly, without deleting data; see infra/docker/init/README.md.

| Item | Status | Evidence / remaining work |
| --- | --- | --- |
| API / worker / realtime bootstrap | Implemented | NestJS applications and bootstrap tests |
| Health endpoint | Implemented | HTTP test for `/api/v1/health` |
| Request / correlation IDs | Implemented | Safe header validation, response headers and error metadata |
| Shared error envelope | Partial | Generic existing `HTTP_ERROR` / `INTERNAL_ERROR`; sanitized messages prevent query-token leakage. Per-domain codes and validation details require published contracts. |
| PostgreSQL migration runner | Verified on isolated PostgreSQL 18 | Atomic SQL/history transaction, checksum validation, advisory lock, unit tests + real integration |
| Runtime configuration | Implemented for API | Validates port and PostgreSQL/Redis URL; missing/invalid configuration rejects startup without logging secrets |
| PostgreSQL / Redis readiness | Internal CLI implemented | `npm run check:readiness`; bounded connection/query probes, sanitized output; no new HTTP endpoint |
| Auth / session | Local-only prototype implemented | CCR-006; production contracts/MFA and realtime resource authorization remain pending |
| OpenAPI lint / event checks | OpenAPI lint implemented; event checks structural | Redocly validates structure and references in published bootstrap and Auth draft; CI runs it through contracts:test. Localhost/unused-bootstrap warnings remain. |
| INT-001 Auth contract | Proposed, co-review pending | docs/api/proposals/CCR-001-auth.md and machine-readable draft; no Auth endpoints published or implemented |
| Integration base | PostgreSQL local passed; hosted CI pending | Isolated native PostgreSQL fallback; Redis/Docker unavailable; Testcontainers not yet implemented |

## Local commands

On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`:

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run check:readiness
npm.cmd run build --workspace @tournament/api
npm.cmd run build --workspace @tournament/worker
npm.cmd run build --workspace @tournament/realtime
```

After Docker is running and local `.env` has a valid `DATABASE_URL`:

```powershell
docker compose -f infra/docker/compose.yaml up -d postgres redis
npm.cmd run db:status
npm.cmd run db:migrate
```

`db:status` initializes migration metadata when absent; it is not strictly read-only. Migrations were applied only to an isolated temporary test cluster, not the user's database.

## Next implementation gate

Finish VSL-00 contract lint, approved HTTP readiness contract and verify the new PostgreSQL/Redis CI job. Publish INT-001 contracts before implementing users, password hashing, sessions and refresh-token rotation in VSL-01. Wallet, Queue and financial mutations are not implemented yet; their transaction, idempotency and authorization requirements must not be bypassed.

OpenAPI lint is wired into CI through `contracts:test`. CCR-001 is intentionally draft: co-review must resolve registration/login DTOs, account verification, rate limits and session policy before publication. Lint success is not contract approval. Redis and hosted CI verification remain pending.

The API requires DATABASE_URL and REDIS_URL at startup. API and readiness CLI load the working-directory .env when present, otherwise fall back to root .env; external environment variables keep priority. `/health` remains a liveness endpoint, not database readiness.

## Persistent database / API verification — 13 October 2026

After local provisioning, verified the persistent tournament database with tournament_runtime (not the migration owner). PostgreSQL readiness passed, including non-superuser role and five required migration records. Added shared environment loading so `npm.cmd run dev:api` works with the ignored root .env without copying credentials into apps/api; workspace-local .env overrides are kept separate.

Evidence: 31 API tests passed (including five environment-loader tests), API typecheck and build passed. Started the actual development API using the npm workspace command and queried /api/v1/live and /api/v1/ready over localhost:3000: both returned success=true; ready reported postgres=ok and redis=degraded. The verification API process was stopped afterwards. No user/business records were inserted by these checks, and no database reset or credential overwrite occurred. Redis remains unverified/unavailable; strict CLI readiness will not pass until Redis is ready. This is not completion of VSL-00 or Auth/session implementation.

## Local Redis verification — 13 October 2026

Started Docker Desktop and only the Compose Redis service via `up -d --no-deps --wait redis`. Redis is bound to host 127.0.0.1:6379, with named volume storage, appendonly=yes and restart=unless-stopped. Verified Redis 7.4.11, container healthy, redis-cli PONG, and `npm.cmd run check:readiness` exited 0 with Dependencies ready. The existing API on localhost:3000 returned success=true, postgres=ok, redis=ok. Redis remains running for development; PostgreSQL/database credentials were not modified. See [local Redis guide](database/local-redis.md).

Clarification to the earlier API entry: Ctrl+C ended the prior tool session, but port 3000 subsequently still had a listening API. A fresh workspace startup attempt encountered EADDRINUSE; that attempt was stopped, and HTTP evidence above is from the already-running API, not a newly-started process. No unrelated listening process was terminated.

Auth/session remains unimplemented. CCR-001 is still proposed: expiry/resend/rate-limit policy, unverified access, MFA/recovery and Frontend co-review remain unresolved. Redis setup does not freeze contracts or approve security policy. No Auth endpoint or session-table migration was added in this step.

## Local Auth verification — 13 October 2026

User authorized local implementation/testing, so added the opt-in CCR-006 experiment without freezing production INT-001 or publishing Auth in bootstrap OpenAPI. Eight local endpoints implement registration, email verification/resend, login, refresh rotation, profile, logout/logout-all. Argon2id passwords, hashed opaque tokens, 15-minute access JWT with live DB session/sanction checks, absolute 30-day session family, 30-minute single-use verification, fixed loopback Mailpit delivery and real Redis rate limits. Reuse revocation is committed, including concurrent refresh. Invalid/disabled/production configuration is rejected; no credentials in Audit metadata or logs. Auth business event delivery, MFA/recovery and production policy are not implemented.

Migration 0006 was verified on isolated PostgreSQL and then applied to persistent tournament without deleting/backfilling existing records. Local signing key and enable flag were configured in ignored .env, preserving database URLs. Mailpit is healthy on 127.0.0.1:1025/8025; no SMTP relay configured. Successful local integration used a dedicated tournament_test database with real Redis/Mailpit and no test users inserted into persistent tournament. Test clusters were stopped; temp artifacts retained. Captured test emails may remain visible in Mailpit.

Evidence: 34 API tests, 5 contract tests, 5 migration tests, 5 worker tests and 2 realtime tests passed (51 Node tests total); workspace typecheck and API build passed; 1 Foundation PostgreSQL integration + 1 local Auth HTTP integration passed. Local Auth integration covers duplicate email, password/token hashes, wrong/unverified login, verification resend/single-use/expiry, forged/expired JWT, concurrent refresh/reuse revocation, logout/all, suspensions/bans, rate limits and sanitized Audit. Compiled standalone API smoke test on a temporary loopback port passed against tournament/Redis, including enabled-route validation; its exact child process was stopped, leaving any existing API on 3000 untouched. No new real user records were written by that smoke check.

Manual setup/use: [local Auth walkthrough](security/local-auth.md). Production release, real email ownership proof, Frontend co-review, durable delivery/outbox and full VSL-01 completion are not claimed.

## Local Identity / Rules verification — 13 October 2026

CCR-007 adds a separate local contract for GET /rules and GET/POST /users/me/rule-acceptances; production bootstrap OpenAPI/INT-001 remain unfrozen. Routes require the local verified session, derive actor from JWT + PostgreSQL, reject actor/time injection and return success/data/meta. User/session are rechecked under lock within the same transaction as acceptance/version/Audit/Outbox. Repeated current submissions preserve the original timestamp and emit only once. Stale/future/hash mismatch returns REQUIRED_RULE_NOT_ACCEPTED (422).

Migration 0007 adds immutable full-text rule content, SHA-256/UTF-8 CHECK and runtime read-only grants. Isolated database integration passed before migration was applied to persistent tournament; no existing data deleted or legal/test text seeded there. Missing newest content fails closed, never falls back to an old readable version. A reusable withEligibility boundary always checks COMMUNITY_RULES plus explicit action-specific types; Player participation requires PLAYER_CODE_OF_CONDUCT, Operator assignment requires OPERATOR_CODE_OF_CONDUCT. It is not staff-role/resource/restricted-capability authorization; no gameplay/assignment command currently exists to wire into.

Evidence: 54 Node tests (36 API + 6 contract + 5 migration + 5 worker + 2 realtime), workspace typecheck, API build and 2 real integration suites passed. Expanded real HTTP Auth integration includes Rules text/hash, current/future/stale versions, missing prerequisites, forged actor/time, concurrent duplicate acceptance (one version/event), actor-scoped history, new-version eligibility invalidation, failed protected callback rollback, missing-content failure, immutable/hash constraints/runtime insertion denial and revoked/banned/suspended sessions. Fresh compiled API smoke passed against persistent tournament/Redis on a temporary loopback port; exact child stopped, existing port 3000 left untouched. No test accounts/documents written to tournament. Isolated test cluster stopped; artifacts retained.

Manual/API guide: [local Rules](security/local-rules.md). Remaining: approved real rule text and publication workflow, production/Frontend co-review, rule prerequisites wired into future GameAccount/participation commands with resource/capability policy, transport of RULE_ACCEPTED and full VSL-01 delivery.

To run integration, configure RUN_BACKEND_INTEGRATION=1, runtime DATABASE_URL and MIGRATION_DATABASE_URL pointing to a dedicated *_test database. Without opt-in, tests skip rather than certify success. The test writes test records; never target a user database. On Windows with PostgreSQL 18 binaries, `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1` provisions and stops a separate loopback-only cluster on port 55432; artifacts are retained, not deleted.
