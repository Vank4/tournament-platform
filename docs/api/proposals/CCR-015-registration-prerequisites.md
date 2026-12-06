# CCR-015 — GameAccount, QueueTerms và lịch tham gia

Trạng thái: **draft-local, partial local implementation**, System/Backend v2.5. Storage/read/accept và Game/Operations owner ports đã kiểm thử riêng theo §13. Chưa freeze production, chưa mở create/join runtime, chưa cấp policy hoặc chạy migration vào `tournament`. Contract này thay thế yêu cầu chung “chờ prerequisites” của CCR-013; không tự gỡ `REGISTRATION_CONTRACT_NOT_READY`.

Triển khai tiếp theo đã có [CCR-016 reviewed publisher + staged transactions](CCR-016-reviewed-registration-transactions.md) và [hướng dẫn hiện hành](../../security/local-reviewed-registration.md). Những đoạn “publisher/ports chưa có” trong bản CCR-015 là trạng thái lịch sử trước lượt CCR-016; HTTP create/join vẫn khóa và không có rollout/persistent migration.

Nguồn: System §5.3, §6.6–6.7, §7, §8.1–8.3; Backend §9–11, §24, §34–35. [OpenAPI draft](local-registration.json) là schema request/response; [executable contract](../../../apps/api/src/modules/tournament/domain/registration-contract.ts) và tests kiểm tra selection/hash/window/eligibility. Đây chưa phải bằng chứng transaction PostgreSQL end-to-end.

## 1. Phạm vi và authority

- User từ verified session; không nhận `user_id`, UID/IGN/server, fee, clock/window, verification, role hoặc `eligible=true` từ client để cấp quyền.
- Client chọn **một GameAccount ID + expected revision**, đọc/chấp nhận **QueueTermsSnapshot ID + SHA-256**, gửi lệnh create/join. Preview chỉ hỗ trợ UX, không giữ chỗ, không giữ V và không phải authorization token.
- Queue/instance do Tournament xác định theo slot/FILL_FIRST. Join suy queue từ team; không nhận queue khác trong body. Không dùng “instance mới nhất bất kỳ” hoặc chuyển sang instance khác sau khi User đã accept terms của queue cũ.
- Local admission chỉ SANDBOX/FAKE_V; không age/KYC/payout mock để cấp quyền. Nếu policy yêu cầu provider verification nhưng chưa có evidence adapter thì từ chối. Tiền thật vẫn OFF theo CCR-014.
- Contract hỗ trợ phí 0: không tạo journal/hold 0 V; phí >0 phải có ví và AVAILABLE đủ. Đây là điều kiện bắt buộc cho adapter tương lai, không phải khả năng đã mở của legacy service.

## 2. Luồng API

| Thứ tự | Endpoint | Authority / hiệu ứng |
| --- | --- | --- |
| 1 | GET `/users/me/game-accounts` | Existing owner-only API; lấy id/revision, không suy account mặc định |
| 2 | GET `/tournaments/queues/{queueId}/terms` | Họ endpoint hiện có, draft payload mới: immutable document + id/version/hash; missing/incomplete source không fallback |
| 3 | POST `/queues/{queueId}/terms/acceptances` | Mới trong proposal: session actor, snapshot id/hash, key; acceptance immutable + audit trong một transaction |
| 4 | POST `/queues/{queueId}/registration/eligibility` | Mới trong proposal: selected account/revision + exact terms; không mutation, không reservation/token có quyền |
| 5a | POST `/queues/{queueId}/teams` | Existing route, strict request mới; atomically validate → slot/member/snapshot/commitment/hold/audit/outbox/key |
| 5b | POST `/teams/{teamId}/join` | Existing route, strict request mới; password/capacity + **tất cả ACTIVE members** cùng eligibility transaction |

Base `/api/v1`, Bearer session; mutations bắt buộc `Idempotency-Key`. `Cache-Control: no-store`, standard success/data/meta, request/correlation IDs, rate-limit cả account/IP và team-password attempts. Unknown query/body fields bị từ chối. Không truyền team password/account identity qua URL/log/Audit/outbox payload.

Publisher handoff dùng lại họ endpoint `POST /admin/compliance/queue-terms` nhưng thay body legacy bằng `{queue_id, expected_config_revision, legal_document_id, legal_content_hash}`. Yêu cầu **FINANCE + TOURNAMENT_OPERATIONS + fresh MFA**, key và audited owner-source read; không nhận fee/prize/window hoặc tự fetch URL bất kỳ. Legal document là reference tới nguồn đã duyệt, không tự sinh legal text. Chỉ publish trước admission thực sự/không có cam kết; phải còn trước final lock. New FILL_FIRST Queue phải có snapshot riêng trước khi `can_register` được tính true, kể cả slot opens_at đã qua. Re-publish cùng nguồn trả snapshot cũ; khác material source → TERMS_SNAPSHOT_CONFLICT, không overwrite. Endpoint runtime hiện vẫn bị CANONICAL_SOURCE_REQUIRED; schema mới không tự mở publisher.

Create: `{name, access_type, password?, game_account_id, game_account_revision, terms_snapshot_id, terms_hash}`. Join: `{password?, game_account_id, game_account_revision, terms_snapshot_id, terms_hash}`. Client gửi amount/server/UID/IGN/actor/capability hoặc thiếu selection đều 400; không chọn account thay client. Open team không nhận password lúc tạo. Password là credential ngắn hạn của team, không phải mật khẩu game/đăng nhập.

## 3. GameAccount và snapshot identity

1. Game public port khóa/read account đúng actor, game của GameMode, server được scope cho phép, enabled catalog/rule và current identifier policy. Không SELECT Game tables trực tiếp từ Tournament orchestration.
2. Expected revision phải khớp lúc chụp; stale → GAME_ACCOUNT_REVISION_CONFLICT. Không dùng check advisory từ preview làm bằng chứng.
3. Game port trả UID/IGN/server/identifier-policy-version/verification evidence tối thiểu; client không thể set chúng. Chỉ verified evidence từ owner/provider mới đáp ứng policy yêu cầu verification. `UNVERIFIED` vẫn là UNVERIFIED dù sandbox cho phép tham dự.
4. Snapshot mới bất biến: game_account_id/revision/user/game/server/UID/IGN/identifier_policy_version/verification_level/captured_at, cùng terms snapshot reference. Current IGN/revision edit sau đó **không sửa snapshot lịch sử** và không tự làm mất hiệu lực chỉ vì đổi IGN.
5. Unique active reservation theo `(queue_id, game_id, server, uid)` và `(queue_id,user_id)`. Snapshot giữ lịch sử; reservation ACTIVE/RELEASED riêng để leave/rejoin không phải xóa snapshot. UID phân biệt case/normalization theo Game owner policy, không lower-case tùy tiện.
6. Public team list không trả full UID/verification provider payload. Own selection và authorized Tournament operations có DTO riêng. Không chép Game/KYC entity nguyên khối vào response/Audit.

## 4. QueueTerms phải hoàn chỉnh trước mở Queue

Snapshot do Tournament application tạo từ reviewed immutable **Template/GameModeRule/Pricing/Scheduling/NoShow/Refund policies** và nội dung pháp lý đã được owner cung cấp. Không nhận arbitrary fee/prize/window từ form Finance hoặc dùng default legal text trong code.

Document tối thiểu:

- queue_id, instance_id, slot_id, snapshot/version, scope SANDBOX, currency FAKE_V, Game/GameMode/rule/version/server/verification requirement, roster size/capacity.
- Pricing version: per-player fee, required entries, expected gross, prize allocation, platform/operator allocation; số V là decimal string integer, tổng allocation = expected gross = entries × roster × fee; không float.
- opens_at, final_lock_at, starts_at, player_busy_from/player_busy_until, duration mode + scheduling policy version; busy window có check-in/max-end/buffer cấu hình, không lấy T-3h làm busy_from.
- Required Queue/Tournament rule/content references/hash, refund/no-show policy version và nội dung đọc được. Current Community/Player rules vẫn là gate riêng; QueueTerms cũ không thay acceptance global version hiện hành.
- Config revision và legal_document_id/legal_content_hash phải nằm trong document được băm, không chỉ nằm ở request publisher; không mất provenance khi rebuild snapshot.
- No-show disclosures: forfeit/walkover, refund người có mặt, mỗi responsible no-show liability = team fee, additional = team fee − individual forfeited fee, surplus policy, unpaid restriction/pay/appeal, excused/system/game-fault path. Không bịa legal text, waiver hoặc default phạt khi thiếu policy.

Server chuẩn hóa strings NFC, timestamps UTC ISO, amounts decimal strings; serialize object keys theo thứ tự lexicographic đệ quy, array giữ thứ tự. `terms_hash = SHA256(UTF-8(canonical document))`. Snapshot id/time/version là phần document được băm; persisted payload bất biến và hash được kiểm tra lại. Client **echo hash server**, không cần tự tái tạo document để có quyền.

Frame id/queue/version phải khớp document bên trong trước khi persist/serve. Hash chỉ kiểm tra content binding, không phải chữ ký duyệt policy hoặc eligibility token; public ports vẫn phải chứng minh nguồn/config authorization.

Acceptance lưu actor, queue_id, snapshot_id/version/hash, accepted_at từ database clock. Unique `(user_id,queue_id,snapshot_id)`. Repeat cùng snapshot giữ original timestamp, không duplicate Audit. Khác queue/hash/version, future snapshot, thiếu content hoặc chưa accept → TERMS_NOT_ACCEPTED / TERMS_SNAPSHOT_CONFLICT; không giữ V. Accept không tạo GameAccount/hold/membership/commitment.

Material terms không sửa giữa lúc queue đã mở/có cam kết. Thay fee/window/roster/policy phải qua audited cancel/replacement/new Queue và acceptance mới, không ghi đè snapshot hoặc tự chuyển người chơi. API authoring hiện tại CCR-014 vẫn khóa cho tới khi owner-source publisher này được thực thi.

## 5. Lịch tham gia và eligibility

- Busy window canonical `[from,until)`, from < until. Conflict iff `A.from < B.until && B.from < A.until`; chạm mép không conflict. Kiểm tra xuyên game, xuyên PLAYER_TOURNAMENT/OPERATOR_TOURNAMENT.
- Create/join phải kiểm tra actor **và mọi ACTIVE member** của team đích; current account/rules/sanction/game facts + selected immutable registration identity/accepted terms + existing hold + schedule. Team đầy nhưng có member invalid không được READY.
- Commitment Player được tạo **cùng transaction membership/hold**, không chờ check-in/T-3h. Operation-owned public port quản lý `schedule_commitment`; Tournament không viết bảng Operations trực tiếp.
- Thiếu commitment của membership/roster/assignment legacy đang hiệu lực là unknown workload → fail closed, yêu cầu reconciliation. Không suy user rảnh chỉ vì bảng mới chưa có row.
- Same-queue transfer giữ hold/commitment, chỉ move membership atomic; không leave rồi rejoin. Contract transfer cần slice riêng, không tự mở legacy transfer.
- Withdraw trước lock release hold + active reservation/commitment cùng transaction; financial ownership/recovery không phụ thuộc accept lại điều khoản mới hoặc GameAccount mới. Banned/session-revoked recovery đi audited support/finance workflow, không cho bypass auth.
- Khi đã lock/start: không tự release commitment lúc bị loại sớm. Cancellation/completion release theo canonical terminal command, không theo local UI clock.
- KYC/age/provider flags không do client cung cấp. No-show unpaid restriction/sanction phải kiểm tra qua public owner ports; nếu nguồn eligibility bắt buộc chưa sẵn sàng thì giữ gate.

## 6. Transaction, concurrency và idempotency

1. Nonlocking bounded discovery lấy member IDs/scope để xác định lock set; không được dùng nó làm quyết định cuối.
2. Identity khóa toàn bộ actor/target member IDs theo UUID sort, session của actor; revalidate ACTIVE/verified/rules. Không khóa thêm user ở thứ tự ngẫu nhiên khi đã giữ queue/team lock.
3. Tournament khóa instance → queue; recheck member set dưới team locks deterministic. Nếu set đổi so với discovery, rollback rồi retry transaction với set mới; không tiếp tục với member chưa khóa.
4. Game owner khóa catalog/account sau instance theo lock-order tương thích assignment; validate exact scope/revision. Điều khoản và các nguồn policy immutable; current global rule publication dùng cùng rule-lock protocol.
5. Recheck database clock: create chỉ FORMATION_OPEN, join FORMATION_OPEN/CONSOLIDATION, opens_at ≤ now < final_lock_at. Không tin phase bị scheduler cập nhật trễ; LOCKING/CLOSED/terminal reject kể cả UI hiển thị mở.
6. Team claim AVAILABLE slot/capacity dưới row lock; unique constraints bảo vệ slot/member/name/UID. Chuẩn hóa tên và case-insensitive unique ở DB, không chỉ precheck.
7. Schedule port reserve/check thống nhất; DB exclusion constraint cho user+active overlap. Wallet port khóa account deterministic, kiểm tra AVAILABLE và post immutable balanced ledger; fee=0 không ghi 0-value journal/hold.
8. Commit membership/game identity snapshot/terms ref/slot/commitment/hold + team readiness + audit + outbox + canonical idempotency receipt **cùng một transaction**. Fail bất kỳ bước nào rollback toàn bộ. Không nested transaction khi gọi module port.

Replay luôn recheck session/account/resource authority; cùng actor+command+key+request hash trả receipt gốc, không giữ V lần hai. Reuse key khác payload (kể cả password/selection/terms) → IDEMPOTENCY_KEY_REUSED. Hash password chỉ trong fingerprint nội bộ có key binding, không lưu plaintext trong idempotency body/Audit. Receipt không trả password/full UID. Database unique/exclusion conflict map stable errors; deadlock/serialization retry có giới hạn, không replay side effects ngoài transaction.

## 7. Storage và public ports cần triển khai

| Owner | Artifact/port và invariant |
| --- | --- |
| Game | OwnedRegistrationGameAccountPort: owned scoped revision + identity fact, catalog/identifier policy locks; không tự grant verification |
| Identity | Verified actor/member locks + current global rule acceptance; không nhận user_id tùy ý từ client |
| Tournament | Versioned registration policy/scope; complete immutable QueueTerms payload/hash; acceptance reference; registration snapshot và immutable refs khi lock roster |
| Team | Active reservation/member/name/UID uniqueness, sorted team locks, snapshot refs; không tự điều khiển Wallet |
| Operations | PlayerScheduleCommitmentPort: reserve/release/reconcile, unified conflict với Operator; DB exclusion |
| Wallet | ParticipationHoldPort: exact amount từ snapshot, balance/ledger/hold/release atomic, không SetBalance/top-up test qua API |
| Moderation/restriction owner | Current blocking sanction/unpaid restriction facts, scoped applicability; unknown required facts deny |

Migration mới phải additive; không sửa 0014/0015/0022/0023 đã có. Legacy rows thiếu nguồn/snapshot không auto-backfill bằng current profile hoặc “test terms”; đối soát trước activation. Schema hiện hành `queue_terms_snapshot` thiếu version/hash/schedule/no-show content, `tournament_team_member` thiếu selected identity snapshot, worker đang copy user/role không UID: **không đủ để mở runtime bằng schema request mới**.

## 8. Errors và trạng thái client

400 INVALID_REGISTRATION_REQUEST; 401 AUTH_INVALID_TOKEN; 403 ACTIVE_ACCOUNT_REQUIRED / applicable sanction; 404 QUEUE_NOT_FOUND / TEAM_NOT_FOUND / WALLET_NOT_INITIALIZED / owned GAME_ACCOUNT_NOT_FOUND (không leak account khác); 409 GAME_ACCOUNT_REVISION_CONFLICT / TERMS_SNAPSHOT_CONFLICT / IDEMPOTENCY_KEY_REUSED / UID_ALREADY_REGISTERED / SCHEDULE_CONFLICT; 422 EMAIL_NOT_VERIFIED / REQUIRED_RULE_NOT_ACCEPTED / TERMS_NOT_ACCEPTED / GAME_ACCOUNT_REQUIRED / GAME_CONFIGURATION_UNAVAILABLE / GAME_VERIFICATION_REQUIRED / ROSTER_VALIDATION_REQUIRED / TOURNAMENT_RESTRICTED / REGISTRATION_LOCKED / TEAM_FULL / QUEUE_CAPACITY_FULL / INSUFFICIENT_V / REGISTRATION_CONTRACT_NOT_READY; 429 rate limit. Proposed codes chỉ trong draft, chưa tự thêm mapping runtime cho chức năng chưa có; không đổi status của contract Auth/Wallet đã có.

UI refetch canonical terms/account/team khi conflict, giữ form input an toàn; không optimistic success cho hold/join. Thay terms/account selection buộc preview/confirm lại. Không hiển thị lịch/identity của người khác để giải thích conflict; trả reason code chung và own commitment summary được phép.

## 9. Exit gate trước mở create/join

- Contract/schema + executable selection/window/snapshot/eligibility tests pass; frontend/backend co-review và approved registry đồng bộ.
- Real PG/HTTP success paths: exact owned account + accepted immutable terms + reviewed free/sandbox paid pricing + no conflict → atomic one membership/reservation/hold/commitment; leave/cancel release đúng một lần.
- Missing/foreign/wrong-mode/server/stale-revision account; missing/cross-queue/stale/hash-tampered terms; future/expired/locking window; banned/unverified/stale rules; other-member restriction; legacy unknown facts đều deny trước tiền/membership.
- Last team/member slot races; same user hai queue overlapping; Player-vs-Operator concurrent reserve; current member-set change; queue lock/deadline race; cancellation/completion vs join; touching windows; different game vẫn conflict.
- Audit/outbox/ledger/snapshot/commitment failure rollback; receipt/key retry không duplicate; current IGN change không rewrite snapshot; runtime không sửa/xóa terms/acceptance/identity lịch sử.
- Gate không được mở bằng env flag, mocked provider/eligibility hoặc test fixture. Test account/funding/policy chỉ trong `*_test`. Chưa đạt tất cả → giữ REGISTRATION_CONTRACT_NOT_READY.

## 10. Bàn giao bước triển khai

Lượt contract không chạy migration hoặc tạo terms/policy pháp lý; không thay legacy create/join DTO để đánh lừa frontend rằng endpoint đã hỗ trợ. Implement additive schema/public ports → terms publish/read/accept → atomic admission + release/final-lock integration → real PG negative/race tests → mới gỡ gate local theo reviewed scope. Các bước này là implementation follow-up, không phải tính năng đã hoàn thành bởi proposal này.

## 11. Event handoff (proposal, chưa publish registry)

| Event v1 | Producer / atomic payload tối thiểu | Consumer / privacy |
| --- | --- | --- |
| TEAM_CREATED | Team: queue_id, team_id, registration revision, terms_snapshot_id; cùng transaction CreateTeam | Resource-authorized Realtime/Notification |
| TEAM_MEMBER_JOINED | Team: queue_id, team_id, member_id, registration revision; cùng transaction JoinTeam | Resource-authorized Realtime |
| PARTICIPATION_HOLD_CREATED | Wallet: hold_id, queue_id, user_id, amount_v/currency; chỉ fee >0 | Internal/owner-authorized consumer |

Hai dòng Team phục vụ Realtime/Notification đã resource-authorized; Wallet event chỉ đi internal/owner-authorized consumer, không broadcast tài chính của user khác. Không chứa full UID, IGN, team password, KYC/provider payload hoặc access token. Terms acceptance giữ Audit/receipt; chưa cần phát minh một bus event acceptance khi chưa có consumer. Schedule reservation là effect atomic của cùng command, không cần tự tạo event giả để cấp quyền.

Giữ envelope bootstrap hiện hành (event_id, type/version, aggregate id/type/version, occurred_at, correlation_id, data) cho proposal; shared registry vẫn chưa có business schema đã freeze. System gọi TEAM_CREATED, Backend có alias TOURNAMENT_TEAM_CREATED: proposal ưu tiên tên System và **không dual-emit**; cần review chính thức trước publish. Consumer dùng ProcessedEvent theo consumer+event_id, aggregate_version cho reorder/refetch; không dùng event receipt thay canonical eligibility/hold. Outbox retry không được tạo lại hold/membership/commitment.

## 12. Bằng chứng và giới hạn lượt contract — 21/10/2026

- **40 executable contract tests** đạt: strict selection/create/join, foreign account/revision/server/game, future/stale/cross-queue terms, published/accepted clock ordering, restrictions, cross-capability overlap/adjacency, malformed windows, free/paid amounts, insufficient balance, teammate/legacy unknown facts, snapshot immutability, provider evidence expiry/policy, canonical hash/NFC/key order, pricing/no-show disclosure conservation.
- **2 schema/authority tests** bổ sung: bắt buộc account/revision/terms, không nhận actor/fee/verification/window, preview không reservation, complete terms disclosures, publisher chỉ nhận approved source references, receipt không full UID/password; proposal không tự publish business OpenAPI.
- Full `npm test`: **180 Node tests** (153 API, 15 contracts, 5 migration runner, 5 Worker, 2 Realtime), không skip. API typecheck/build đạt. OpenAPI proposal lint đạt; không thêm warning ngoài 3 example-server warnings đã có.
- Workspace-wide typecheck chưa đạt do 3 prop errors ở Operator Web ngoài phạm vi thay đổi: `BrPlacementEditor.tsx` (2 chỗ) và `NoShowAdjudicationModal.tsx` truyền `loading`, trong khi LoadingButtonProps có `isLoading`. Không sửa/ghi đè các file giao diện đang thay đổi ở lượt contract.
- Chưa tạo migration/owner ports/publisher/acceptance persistence, chưa chạy thêm admission PG/race/worker integration, chưa cấu hình policy hoặc nội dung pháp lý. Không chạy lệnh vào database `tournament`. Không mở route mới, không đổi legacy DTO, không gỡ gate runtime.

Executable contract là specification chạy được trên trusted test facts, **không phải code lấy facts/authorization từ database**. Không deserialize body/preview thành RegistrationFacts để cấp quyền. Chỉ sau adapter + additive schema + real PG/race/recovery gates trong §9 mới được mở đăng ký.

## 13. Persistence/owner-port slice — 21/10/2026

Đã có migration additive 0024 cho complete terms/acceptance; strict document/hash/frame/scope reader và GET/POST read/accept adapters; Game-owned private account/revision/current-policy facts; Operations-owned Player reserve/release trên shared exclusion. Runtime không được INSERT publication hoặc cung cấp `accepted_at`; legal/config publisher chưa có nên không seed/fallback để mở API. Acceptance và effect ports không thay quyền admission.

Full Node tests **202** đạt; API typecheck/build đạt; Foundation + CCR-014 regression **15/15** + prerequisites **16/16** subcases trên PostgreSQL riêng đạt. Chưa có real full admission/withdrawal/lock/recovery test; chưa tạo registration identity/UID reservation storage hoặc nối đầy đủ Team/Wallet/restriction ports. Create/join vẫn khóa; eligibility preview/publisher vẫn pending. Không chạy migration vào `tournament`. §12 là snapshot lịch sử của lượt contract-only. [Chi tiết và cách kiểm thử](../../security/local-registration-prerequisites.md).
