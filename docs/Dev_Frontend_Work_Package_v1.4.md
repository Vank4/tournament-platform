# FRONTEND DEVELOPER WORK PACKAGE

Player Mobile • Operator Web • Admin Web • Realtime Client • Integration

Nguồn chuẩn: Tournament_Platform_System_Specification_v1.4.docx

Phiên bản 1.4 • 10/10/2026

| MỤC ĐÍCH<br>Tài liệu giao việc độc lập cho Frontend Developer. Các mã VSL/INT/EVT/CONTRACT trong tài liệu này phải khớp 100% với tài liệu của người còn lại. Không tự ý đổi contract ngoài quy trình Change Request. |
| --- |

## 0. Phạm vi và trách nhiệm

Frontend Developer là owner của trải nghiệm Player/Operator/Admin, client state, generated API client usage, realtime subscription/resync, platform-specific companion và UI handling cho toàn bộ error/state từ backend. Frontend không được tái tạo business engine ở client.

| Frontend sở hữu | Frontend không sở hữu |
| --- | --- |
| Player Mobile application | Tournament/Match state transition logic |
| Operator Web application | Wallet/Ledger calculation |
| Admin Web UI cần cho MVP | Prize calculation |
| Generated API client consumption | Eligibility authoritative decision |
| Realtime client & reconnect/resync | No-show/DQ authoritative decision |
| UI state/loading/error/offline | Final result authority |
| Android companion / iOS system presentation | Payment amount/rate authority |
| Frontend E2E & accessibility/security UX | Direct DB/schema dependency |

Shared contract fingerprint: TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09

## 1. Shared Integration Contract - bắt buộc giống tài liệu còn lại

| QUY TẮC SỐ 1<br>OpenAPI là hợp đồng duy nhất giữa Frontend và Backend. Frontend không tự đoán field; Backend không thay field đã publish mà không qua Contract Change Request. Frontend chỉ consume generated client/types. |
| --- |

### 1.1 Chuỗi source of truth

System Specification
    ↓
OpenAPI + Event Contract + Shared Enum Registry
    ↓
Backend Implementation      Frontend Mock/Generated Client
    ↓                               ↓
Contract Tests  ←──── Integration ────→  E2E Tests

### 1.2 Quy ước contract chung

| Mục | Chuẩn | Quy tắc |
| --- | --- | --- |
| API prefix | /api/v1 | Không đổi trong v1 |
| Auth | Authorization: Bearer <access_token> | User identity lấy từ token, không tin user_id trong body |
| ID | UUID/opaque string | Frontend không suy luận thứ tự từ ID |
| Time | ISO-8601/TIMESTAMPTZ | Server trả timestamp có offset/UTC; client format theo timezone |
| Money V | integer/BIGINT | Không float; client không tính số tiền authoritative |
| Error | {success:false,error:{code,message,details},meta:{request_id}} | Frontend xử lý theo error.code |
| Pagination | page/page_size cho MVP | Không hard-code total từ số item trả về |
| Mutation | Idempotency-Key cho flow nhạy cảm | Retry cùng key không tạo side effect lần hai |
| Concurrency | version / If-Match-Version | 409 RESOURCE_VERSION_CONFLICT → reload |
| Realtime | event + resource ref | Mất event → GET resource hiện tại; realtime không là source of truth |

### 1.3 Interface Register dùng chung

| ID | Interface | Provider | Consumer | Endpoint/Channel | Contract freeze |
| --- | --- | --- | --- | --- | --- |
| INT-001 | Authentication & Session | Backend | Frontend | /auth/register, /auth/login, /auth/refresh, /users/me | Access/refresh token, error envelope, session semantics |
| INT-002 | Game & GameAccount | Backend | Frontend | /games, /games/{id}/modes, /users/me/game-accounts | game_id, game_mode_id, verification_status |
| INT-003 | Tournament Discovery | Backend | Frontend | /tournament-templates, /queues/{id} | Template/Queue DTO, schedule, fee, capacity |
| INT-004 | Registration & Queue Participation Hold | Backend | Frontend | /queues/{id}/participation/*; solo registration | Hold keyed user+queue, idempotency, withdraw + phase/expiry state |
| INT-005 | Tournament Team Selection & Transfer | Backend | Frontend | /queues/{id}/teams, /team-transfer, /withdraw | OPEN/PASSWORD team, can_join, atomic create/join/transfer, soft-deadline consolidation + hard-close expiry |
| INT-006 | Tournament & Check-in | Backend | Frontend | /tournaments/{id}, /check-in, /bracket | Tournament state, current match, check-in |
| INT-007 | Match/Lobby/Ready | Backend | Frontend | /matches/{id}, /lobby, /ready | Permission flags, state version, secret endpoint |
| INT-008 | Result/Dispute | Backend | Frontend | /result-submissions, /disputes, operator resolve | Immutable submission, conflict/final states |
| INT-009 | Wallet/Payment | Backend | Frontend | /wallet, /transactions, /payments, /withdrawals | V integers, provider status, no client-calculated amount |
| INT-010 | Realtime & Notification | Backend | Frontend | wss + /notifications | event envelope, channel auth, resync rule |
| INT-011 | Media/Evidence | Backend | Frontend | /media/uploads, complete upload | signed upload, media_asset_id, access policy |
| INT-012 | Operator Dashboard | Backend | Frontend | /operator/tournaments/{id}/dashboard, /attention | attention types, counts, permissions |
| INT-013 | Team Lifecycle Realtime/Warnings | Backend | Frontend | wss user:{id}, queue:{id} + /notifications | TEAM_* + REGISTRATION_PHASE_CHANGED events, warning offsets, canonical refetch |

### 1.4 Event envelope dùng chung

{
  "event_id": "uuid",
  "event_type": "MATCH_STATE_CHANGED",
  "event_version": 1,
  "aggregate_type": "MATCH",
  "aggregate_id": "uuid",
  "occurred_at": "ISO-8601",
  "correlation_id": "uuid",
  "data": {}
}

### 1.5 Shared enum/state registry

| Nhóm | Giá trị tối thiểu v1 | Owner |
| --- | --- | --- |
| Tournament | CREATED, WAITING_OPERATOR, WAITING_APPROVAL, ROSTER_LOCKED, CHECK_IN, READY, ACTIVE, PAUSED, PENDING_FINALIZATION, FINAL, COMPLETED, ARCHIVED, CANCELLED, FAILED | Backend |
| Match | CREATED, WAITING_PARTICIPANTS, CHECK_IN, PREPARING, READY, PLAYING, PAUSED, RESULT_PENDING, PROVISIONAL, DISPUTED, FINAL, ARCHIVED, CANCELLED, FAILED | Backend |
| Queue | OPEN, VALIDATING, READY, LOCKED, EXPIRED, CANCELLED, CONVERTED | Backend |
| Notification | NORMAL, IMPORTANT, CRITICAL | Backend contract / Front render |
| Payment | UNPAID, HELD, CAPTURED, REFUNDED, FORFEITED | Backend |
| Realtime channels | user:{id}, tournament:{id}, match:{id} | Backend authorizes / Front subscribes |
| TournamentTeam | FORMING, ACTION_REQUIRED, READY, LOCKED, EXPIRED, CANCELLED | Backend |
| Team access_type | OPEN, PASSWORD_PROTECTED | Backend |
| QueueParticipation | TEAM_MEMBER, READY, WITHDRAWN, EXPIRED | Backend |

### 1.6 Contract Change Request (CCR)

1. Người cần đổi contract tạo CCR trong PR/issue: interface ID, lý do, field cũ, field mới, breaking hay non-breaking, vertical slice bị ảnh hưởng.

2. Người còn lại review CCR trước khi merge. Breaking change trong /api/v1 chỉ được chấp nhận nếu cả hai cập nhật trong cùng integration window hoặc tạo field mới tương thích ngược.

3. Backend cập nhật OpenAPI/event schema trước implementation. Frontend regenerate types/mock sau khi contract merge.

4. Không đổi tên enum/state âm thầm. Nếu cần đổi, tạo mapping/deprecation hoặc bump version event/API.

5. Mọi contract đã dùng trong E2E golden path được xem là FROZEN cho đến khi CCR được duyệt.

### 1.7 Quy tắc tránh xung đột Git/file ownership

| Path | Owner chính | Người còn lại |
| --- | --- | --- |
| modules/**, database/**, apps/api/**, apps/worker/** | Backend | Review; không sửa trực tiếp trừ PR phối hợp |
| apps/player-mobile/**, apps/operator-web/**, apps/admin-web/** | Frontend | Review; không sửa trực tiếp trừ PR phối hợp |
| docs/openapi/** | Backend publish, Frontend co-review | Mọi thay đổi qua CCR |
| shared/generated-api/** | Generated only | Không sửa tay |
| shared/contracts/** | Shared - PR bắt buộc 2 review | Chỉ schema/event/enum dùng chung |
| docker-compose / CI / env example | Shared | Thay đổi phải báo trong PR description |

| KHÔNG ĐƯỢC LÀM<br>Không cùng lúc sửa tay một file generated; không dùng branch dài hạn chứa contract riêng; không merge backend breaking API rồi mới báo frontend; không để frontend hard-code state hoặc error message thay cho error.code. |
| --- |

## 2. Cơ chế làm việc song song không chờ nhau

### 2.1 Contract-first cho từng vertical slice

1. Hai dev chọn vertical slice VSL-* tiếp theo và khóa interface INT-* liên quan.

2. Backend cập nhật OpenAPI + example payload + error codes + event contract. Chưa cần endpoint chạy thật.

3. Frontend regenerate client/types và chạy mock server từ contract để làm UI ngay.

4. Backend implement domain/database/API phía sau contract đã khóa.

5. Khi backend đạt Ready-for-Integration, frontend đổi base URL mock → staging mà không đổi model thủ công.

6. Chạy contract test + E2E của slice. Chỉ sau khi pass mới đánh dấu slice DONE.

### 2.2 Trạng thái handoff chuẩn

| Trạng thái | Ý nghĩa | Ai chịu trách nhiệm |
| --- | --- | --- |
| CONTRACT-DRAFT | Đang thiết kế request/response/event | Cả hai |
| CONTRACT-FROZEN | OpenAPI/examples/errors đã review | Cả hai |
| MOCK-READY | Frontend có thể làm độc lập | Frontend xác nhận |
| BE-READY | Backend API + migration + integration tests pass | Backend xác nhận |
| FE-READY | UI + states + mock tests pass | Frontend xác nhận |
| INTEGRATING | Đang chạy staging với backend thật | Cả hai |
| E2E-PASS | Golden path + failure path pass | Cả hai |
| DONE | Contract/docs/tests cập nhật, không còn blocker | Cả hai |

### 2.3 Vertical Slice Integration Board

| ID | Slice | Backend deliverable | Contract | Frontend deliverable | Exit gate |
| --- | --- | --- | --- | --- | --- |
| VSL-00 | Foundation | Repo + CI + Auth skeleton | Backend/API boots; OpenAPI lint | Front apps boot; mock client | Shared contract pipeline works |
| VSL-01 | Login → GameAccount → Wallet → Discovery | Identity/Game/Wallet read/Tournament discovery | INT-001/002/003/009 | Screens + generated client + states | Sandbox user can login and browse tournament |
| VSL-02 | Team Selection + Participation Hold | TournamentTeam create/list/join OPEN/PASSWORD + Hold + capacity/concurrency | INT-003/004/005 | Create/Join Team UX + payment/hold + disabled/full cards | Create/join success iff Hold succeeds; no >capacity team/member race |
| VSL-03 | Team Transfer + Consolidation/Hard Close | Atomic transfer, warnings, soft deadline→CONSOLIDATION, hard-close expiry/release Hold, no CompetitionEntry before LOCKING | INT-004/005/010/013 | Leave modal, browse while retaining old team, atomic transfer, warning/consolidation UX | Transfer never loses old team on failure; no refund/recharge; expiry flow deterministic |
| VSL-04 | Registration Lock → Tournament | LOCKING → CompetitionEntry/Roster snapshot → Tournament → Operator assignment | INT-006/012 | Tournament created + operator assignment UX | At hard close, only READY TournamentTeams become CompetitionEntries; insufficient-team outcome comes from QueueTerms |
| VSL-05 | Check-in + No-show | Check-in/grace/contact/DQ/waitlist | INT-006/012 | Player check-in + operator missing panel | 3 contact attempts + grace → DQ according policy |
| VSL-06 | Start + Bracket | Capture holds/Fund/Bracket/Match create | INT-006/010 | Bracket + realtime match cards | ACTIVE only when capture + bracket commit |
| VSL-07 | Captain-hosted Match | Match state/host/lobby permissions | INT-007/010 | Match Room/Lobby/Ready/Realtime | A host → B confirm → both ready → PLAYING |
| VSL-08 | Result + Auto verify | Submission/comparison/final/advance | INT-008/011 | Result form/evidence/wait state | Matching submissions → PROVISIONAL → dispute countdown → FINAL → bracket advance |
| VSL-09 | Conflict + Dispute | Dispute/decision/audit/correction | INT-008/012 | Conflict/evidence/operator decision | Mismatch blocks bracket until resolved |
| VSL-10 | Final + Tournament FINAL | Operator-hosted final/dispute window/finalize | INT-006/007/008 | Final UX + finalization view | No open dispute → Tournament FINAL |
| VSL-11 | Prize + Commission | Prize ledger/commission/fund settle | INT-009/010 | Prize/wallet/operator earnings views | Exactly-once payout; fund settles |
| VSL-12 | Free Fire BR | Battle Royale result/placement | INT-006/008/012 | BR standings/operator input | One-lobby tournament completes end-to-end |

### 2.4 Nhịp đồng bộ tối thiểu

- Đầu mỗi slice: 15 phút khóa contract, error codes, event và exit gate.

- Mỗi khi OpenAPI/event thay đổi: notify ngay trong PR và regenerate client trước merge.

- Ít nhất một lần/ngày trong giai đoạn integration: chạy staging golden path của slice hiện tại.

- Mỗi PR liên quan contract phải link INT-* và VSL-* tương ứng.

- Không để mock khác backend: mock được sinh từ OpenAPI/examples đã commit.

## 3. Frontend repository ownership

apps/
├── player-mobile/         OWNER
│   └── features/{auth,game-account,team,tournament,match,companion,wallet,notification,profile}
├── operator-web/          OWNER
│   └── features/{assignments,tournament-dashboard,checkin,match-monitor,attention,result,dispute,earnings}
└── admin-web/             OWNER UI

shared/generated-api/      GENERATED - consume only
shared/contracts/          Shared review
docs/openapi/              Review/consume; Backend publishes

### 3.1 Frontend architecture rules

- Feature-first structure; không dồn toàn app vào screens/components/services chung.

- Server resource state là authoritative; client chỉ quản lý loading/cached/offline/error quanh server state.

- UI permission dựa trên my_permissions/capabilities từ API và user context; ẩn action không đồng nghĩa backend bỏ authorization.

- Không hard-code 1V=1000VND trong nhiều nơi; dùng config/display payload từ backend.

- Không lưu lobby password lâu dài hoặc đưa vào analytics/logging/crash breadcrumbs.

- Realtime chỉ cập nhật nhanh; reconnect phải fetch resource hiện tại để resync.

- Generated models/types không sửa tay. UI view-model được map riêng nếu cần.

## 4. Player Mobile - feature backlog

| Feature | Deliverable | Contract |
| --- | --- | --- |
| Auth | Login/Register/Refresh/Logout; session expiry; logout all device entry point | INT-001 |
| Game Account | List/add/verify/set primary; UID/IGN/server status | INT-002 |
| Wallet | Available/Held/Pending withdraw; transaction history; top-up status | INT-009 |
| Tournament Discovery | Game/mode/time/fee filters; template/queue details | INT-003 |
| Join Queue | Eligibility preview, confirm fee, idempotent submit, state/result | INT-004 |
| Team | Chọn đội: Tạo đội hoặc Tham gia đội; OPEN/PASSWORD; card can_join; payment/Hold; leave/transfer; expiry warnings + consolidation/hard-close UX | INT-003/004/005/010/013 |
| Tournament | Detail, rules snapshot, check-in, bracket, announcements | INT-006/010 |
| Match | Match detail, check-in, ready, permissions, match room | INT-007/010 |
| Lobby | Credentials view only if authorized; confirm settings; expiry handling | INT-007 |
| Result | Captain submit score/evidence; partial/conflict/final status | INT-008/011 |
| Dispute | Create/view state/evidence/deadline | INT-008 |
| Notification | Normal/Important/Critical, deep link routing | INT-010 |
| Companion | Android bubble / iOS presentation; state-driven actions | INT-007/010 |

## 5. Operator Web - P0 screens

| Screen | P0 behavior | Contract |
| --- | --- | --- |
| My Assignments | ASSIGNED/CONFIRMED/CHECKED_IN, confirm/check-in | INT-012 |
| Tournament Dashboard | state, check-in counts, matches, needs-attention | INT-012 |
| Participants | roster/UID snapshot/status; no private data beyond scope | INT-006/012 |
| Check-in | checked/missing/grace; contact attempt actions | INT-006/012 |
| Match Monitor | parallel matches, state, host, delay, attention badges | INT-007/010/012 |
| Match Detail | participants, room/lobby, ready, issues, result | INT-007/008 |
| Needs Attention | NO_SHOW/HOST_TIMEOUT/RESULT_CONFLICT/ISSUE | INT-012 |
| Result Resolution | compare submissions/evidence/reason/audit-friendly action | INT-008/011 |
| Dispute | review/decision; operator cannot own-appeal | INT-008 |
| Final | operator-hosted lobby + ready + final monitor | INT-007/008 |
| Earnings | commission pending/earned/paid | INT-009 |

## 6. Frontend deliverables theo vertical slice

### VSL-00 - Frontend checklist

- App shells + environment config

- Generated API client pipeline

- Auth/session store skeleton

- Global error mapping + request_id display for support

- Mock server from OpenAPI/examples

### VSL-01 - Frontend checklist

- Login/logout/session expiry UX

- GameAccount list/add/status

- Wallet summary/history read

- Tournament/queue discovery screens

### VSL-02 - Frontend checklist

- Eligibility preview

- Join confirmation 10V

- Double-tap/retry safe UX using same Idempotency-Key

- QUEUE_FULL/INSUFFICIENT_V/DUPLICATE_UID state handling

### VSL-03 - Frontend checklist

- Team create/invite/members

- Roster selection

- Per-member confirm & payment state

- Captain sees 4/5 progress; timeout/invalid state

### VSL-04 - Frontend checklist

- Queue slots/READY counts + registration phase/locking UI

- Tournament created route

- Operator assignment/confirm screens

- Tournament dashboard shell

### VSL-05 - Frontend checklist

- Player tournament check-in

- Critical countdown/notification

- Operator missing list/contact attempt UI

- DQ confirmation and refresh/resync

### VSL-06 - Frontend checklist

- Tournament ACTIVE + bracket

- Match card creation via realtime

- Resync on reconnect

- No client-side bracket advancement

### VSL-07 - Frontend checklist

- Match Room

- Captain/operator chat permissions

- Host assignment accept

- Lobby create/view/confirm

- Ready and PLAYING state

### VSL-08 - Frontend checklist

- Captain result form

- Evidence upload signed URL flow

- Waiting opponent state

- Auto-final screen & bracket refresh

### VSL-09 - Frontend checklist

- Conflict UI

- Operator evidence comparison

- Decision reason

- Dispute/appeal state render

### VSL-10 - Frontend checklist

- Final mode UI (captain no create lobby)

- Operator-hosted final

- PENDING_FINALIZATION/dispute-window view

- Final result

### VSL-11 - Frontend checklist

- Prize received

- Wallet transaction detail

- Operator earnings

- Tournament completed/archive view

### VSL-12 - Frontend checklist

- Battle Royale lobby/check-in

- Operator standings input

- Placement leaderboard

- BR final/result screens

## 7. UI state matrix bắt buộc

| Resource | Loading | Success | Expected exceptional states |
| --- | --- | --- | --- |
| Queue | Skeleton | slots/fee/time | registration phase/slots/READY counts; LOCKED, EXPIRED, eligibility failure |
| Entry | Submitting | TEAM_MEMBER/READY or SOLO entry state | INSUFFICIENT_V, ACTION_REQUIRED, WITHDRAWN, DQ |
| Tournament | Skeleton | state/bracket/check-in | PAUSED, CANCELLED, FAILED |
| Match | Skeleton | permissions/state | HOST_TIMEOUT, DISPUTED, FAILED, archived |
| Wallet | Skeleton | 3 balances/history | FROZEN, insufficient, retry/pending |
| Payment | Processing | SUCCESS | FAILED, TIMEOUT, EXPIRED, late callback |
| Realtime | Connecting | Connected | Disconnected → cached + resync |
| Media | Uploading | ACTIVE | PROCESSING, REJECTED, retry |
| TournamentTeam | Skeleton/list | FORMING/ACTION_REQUIRED/READY; OPEN/PASSWORD_PROTECTED | EXPIRED, CANCELLED, can_join=false, password error, transfer race |
| Queue Participation | Loading | TEAM_MEMBER / READY | WITHDRAWN, EXPIRED after hard close; Hold released |

## 8. Realtime client contract

CONNECT → authenticate → SUBSCRIBE authorized channels → apply event to cache/view model → on gap/disconnect: GET canonical resource → resubscribe

| Event | Frontend action | Không được làm |
| --- | --- | --- |
| TOURNAMENT_STATE_CHANGED | Refresh tournament summary/actions | Tự suy state tiếp theo |
| MATCH_CREATED | Insert/refetch match card | Tự dựng match participants từ bracket guess |
| HOST_ASSIGNED | Refresh permissions/host card | Cho người không phải host create lobby |
| LOBBY_CREATED/UPDATED | Refetch credentials only if authorized | Đưa password vào notification/log |
| RESULT_SUBMITTED | Update waiting state | Tự quyết định winner |
| RESULT_CONFLICT | Open conflict status/operator attention | Advance bracket |
| MATCH_FINALIZED | Refetch match + bracket | Tự tính next match |
| TOURNAMENT_FINALIZED | Refetch result/prize state | Tự cộng wallet |
| TEAM_MEMBER_JOINED / TRANSFERRED | Update/refetch affected team cards and own participation | Tự tăng/giảm count trước server commit |
| TEAM_STATE_CHANGED | Disable/enable card according can_join returned by backend | Chỉ dựa members.length để quyết định |
| TEAM_EXPIRY_WARNING | Show important/critical alert with deadline + actions | Tự tính deadline policy |
| TEAM_EXPIRED | Refetch canonical queue/team/wallet; hiển thị Team expired + Hold release | Tự refund Hold hoặc auto-join team khác |

## 9. Generated API client & mock workflow

- Frontend build phải generate client/types từ docs/openapi/openapi.yaml hoặc artifact CI; nếu generation fail thì PR fail.

- Mock responses lấy từ OpenAPI examples/fixtures, không tạo schema riêng trong frontend.

- Nếu cần field UI mới: tạo CCR trước, không thêm optional any/map để “chữa cháy”.

- Frontend repository layer map generated DTO → view model; component không gọi HTTP trực tiếp.

- Khi staging backend ready, đổi data source từ mock sang real mà giữ cùng repository interface.

## 10. Frontend security & privacy obligations

- Token lưu qua secure storage phù hợp nền tảng; không log access/refresh token.

- Room password không lưu analytics/crash report, không hiện push preview, không persist lâu hơn cần thiết.

- Evidence/private media chỉ dùng signed URL và không cache công khai.

- UI ẩn action theo permission nhưng luôn xử lý 403 vì backend là authority.

- Không render arbitrary HTML từ chat/post; escape/sanitize theo component policy.

- Step-up auth flow phải xử lý được cho withdrawal/sensitive account changes khi backend yêu cầu.

## 11. Frontend tests bắt buộc

| Loại | Phạm vi |
| --- | --- |
| Unit/ViewModel | error code mapping, permission mapping, state-to-action mapping |
| Component | loading/error/empty/forbidden/critical alert |
| Contract/mock | generated client compiles; fixtures conform OpenAPI |
| Realtime | disconnect/reconnect, duplicate event, stale event/refetch |
| E2E Player | login → join → check-in → match → result → prize |
| E2E Operator | assignment → check-in monitor → host issue → conflict → final |
| Security UX | no secret in logs/notification, unauthorized resource handling |

## 12. Frontend Definition of Done

- ☐ Uses generated contract/types

- ☐ No hard-coded business state transition

- ☐ Loading/success/empty/error/forbidden covered

- ☐ All documented error.code mapped or safe fallback

- ☐ Permission-driven actions implemented

- ☐ Realtime + reconnect/resync tested if relevant

- ☐ Sensitive fields not logged/persisted improperly

- ☐ Mock and staging behavior match

- ☐ Unit/component/E2E tests updated

- ☐ Accessibility/basic responsive behavior checked

- ☐ Deep links/navigation state tested

- ☐ No direct dependency on DB/internal backend fields

## 13. Frontend PR / merge checklist

- PR title chứa VSL-* và INT-* liên quan.

- Generated API diff phải đến từ contract generation, không sửa tay.

- Nếu UI cần contract mới: CCR được merge trước hoặc cùng coordinated PR.

- Không merge mock behavior không thể xảy ra theo OpenAPI/state machine.

- Screenshot/video test không được lộ room password/token/PII.

- Các flow core phải chạy với staging backend trước DONE.

## 14. Frontend final acceptance - Alpha Liên Quân

Player: login → game account → wallet → team/queue → confirm hold → check-in → Match Room/lobby → result/evidence → tournament final → prize

Operator: assignment → confirm/check-in → dashboard → missing player/no-show → parallel match monitoring → conflict resolution → operator-hosted Final → finalization → earnings

| FRONTEND ALPHA GATE<br>Hai luồng Player và Operator phải chạy end-to-end trên staging bằng backend thật, đồng thời chịu được reconnect, stale version, unauthorized action, conflict result và critical notification. Mock pass một mình không đủ. |
| --- |

## 15. Frontend Team Selection, Transfer & Deadline UX – v1.2 aligned

Authoritative shared contract: TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09. Đồng bộ bắt buộc với Backend Work Package v1.2.

### 15.1 Player flow

```text
Game → GameMode → Tournament/Queue → CHỌN ĐỘI
├─ TẠO ĐỘI → OPEN hoặc PASSWORD_PROTECTED → Xác nhận → Hold V → Captain/member ACTIVE
└─ THAM GIA ĐỘI → browse cards → OPEN join trực tiếp / PASSWORD nhập mật khẩu → Hold V → member ACTIVE
```

- Không tăng member_count optimistic theo click; loading đến khi backend success.

- Card can_join=true: sáng/click được. READY/LOCKED/EXPIRED/CANCELLED hoặc can_join=false: mờ/disabled với label lý do.

- Hiển thị riêng “Đội đã tạo X/Y” và “Đội sẵn sàng A/Y”; không làm người dùng hiểu X/Y nghĩa là giải đã đủ điều kiện chạy.

- Sort mặc định team còn chỗ: 4/5 → 3/5 → 2/5 → 1/5; READY/không join được ở cuối hoặc filter riêng.

### 15.2 Rời đội

```text
RỜI ĐỘI modal:
1) “Rời đội và không tham gia giải” → confirm → POST /queues/{id}/withdraw → Hold release.
2) “Rời đội để chọn đội khác” → KHÔNG gọi leave API; navigate team list trong transfer mode; membership cũ giữ nguyên.
Chỉ sau khi user chọn target mới gọi POST /queues/{id}/team-transfer.
```

- Transfer OPEN: chọn team → confirm → backend atomic transfer.

- Transfer PASSWORD: nhập password; lỗi thì vẫn ở team cũ.

- TARGET_TEAM_FULL/race: toast/dialog + refresh list; tuyệt đối không chuyển UI sang NO_TEAM.

- Transfer success không hiển thị hoàn tiền/thanh toán lại; Wallet Held giữ nguyên.

### 15.3 Warning & Consolidation UX

```text
Ví dụ warning server gửi: T-30, T-15, T-5.
Thông báo phải hiển thị member_count, required_players, deadline và actions:
[Rủ đồng đội] [Chọn đội khác] [Tiếp tục chờ].
Trong CONSOLIDATION, user vẫn thuộc đội hiện tại và có thể chuyển sang đội khác; sau hard close, đội thiếu EXPIRED và Hold được release, không còn rescue/reselection window.
Nếu user không muốn tiếp tục → Withdraw và hoàn Hold ngay.
Registration close mà chưa có team → backend release Hold; UI cập nhật Wallet canonical.
```

### 15.4 Team card contract

| Field từ API | UI usage |
| --- | --- |
| status | FORMING/ACTION_REQUIRED/READY/LOCKED/EXPIRED/CANCELLED; không tự suy state |
| access_type | OPEN hoặc PASSWORD_PROTECTED; icon/text tương ứng |
| member_count / member_limit | Hiển thị x/y; không dùng một mình để quyết định permission |
| can_join | Nguồn chuẩn enable/disable Join |
| can_transfer_to | Nguồn chuẩn enable/disable trong transfer mode |
| can_create_team | Enable/disable nút Tạo đội khi active team slots đạt capacity |
| soft_deadline_at / hard_deadline_at | Hiển thị thời hạn; countdown UI chỉ presentation, server time authoritative |
| participation_status | TEAM_MEMBER/READY/WITHDRAWN/EXPIRED để route đúng màn hình |

### 15.5 Frontend tests P0

- Create Team success/fail/TEAM_CAPACITY_REACHED; Hold fail không xuất hiện team mới.

- Open Team join; Password Team success/wrong password/rate-limit state.

- 4/5 card nhận TEAM_STATE_CHANGED → refetch; nếu can_join=false thì mờ, nếu can_join=true thì sáng.

- Leave-to-transfer không gọi withdraw/leave trước khi target được chọn.

- Transfer failure giữ team cũ trên UI; transfer success không thay Wallet Held.

- Team expiry warning nhiều mức; soft deadline → Consolidation screen/banner; hard close → incomplete Team expired + Wallet balance refresh.

- Offline/reconnect: bỏ local guess và refetch /participation/me + /teams trước khi render actions.

## 16. Frontend Contract & UX Freeze v1.2

Phần này là contract UX authoritative cho Team Formation/Result v1.2. TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09

### 16.1 Registration phase UI

| Phase | UI behavior |
| --- | --- |
| FORMATION_OPEN | Hiện Tạo đội + Tham gia đội + chuyển đội + rời giải |
| CONSOLIDATION | Ẩn/disable Tạo đội; nhấn mạnh đội 4/5,3/5; cho Join/Transfer/Withdraw |
| LOCKING | Disable mọi mutation; hiển thị “Đang khóa danh sách và kiểm tra điều kiện” |
| CLOSED | Read-only registration; route sang Tournament/Check-in khi có |

- Dùng registration_phase và capability fields từ API; không suy phase từ đồng hồ client.

- Hiển thị soft/hard deadline bằng server clock offset; server_now từ API là chuẩn.

- Warning T-30/T-15/T-5 là hỗ trợ UX; nếu push không đến, màn hình Team/Queue vẫn phải hiện countdown/deadline.

### 16.2 Team List/Card v1.2

| Field | UI rule |
| --- | --- |
| status | FORMING/ACTION_REQUIRED/READY/LOCKED/EXPIRED/CANCELLED |
| access_type | OPEN hoặc PASSWORD_PROTECTED |
| member_count/member_limit | Chỉ display; không tự quyết can_join |
| can_join | Nguồn chuẩn bật nút Tham gia |
| can_transfer_to | Nguồn chuẩn trong transfer mode |
| can_create_team | Bật nút Tạo đội chỉ khi backend cho phép |
| registration_phase | Điều khiển action availability |
| hard_deadline_at + server_now | Countdown đúng server time |

- READY/LOCKED/full-derived team có can_join=false và card mờ/disabled theo backend.

- ACTION_REQUIRED hiển thị cảnh báo đội đủ người nhưng có thành viên/UID/eligibility cần xử lý.

- Trong CONSOLIDATION sort ưu tiên team còn 1 slot, rồi 2 slot... để gom người nhanh.

### 16.3 Create/Join UX và payment semantics

```text
Create/Join → xem QueueTerms → Xác nhận → backend Hold V → success mới route user thành TEAM_MEMBER.
Không optimistic member_count trước server commit.
```

- Payment/Hold thất bại: không tạo team/member UI giả.

- Đội PASSWORD_PROTECTED mở dialog nhập password; không lưu password local lâu dài, không analytics/log.

- QueueTerms hiển thị fee, refund/no-show, deadline, prize và terms_version trước confirm.

### 16.4 Transfer UX - không rời đội trước

```text
Rời đội → [Không tham gia giải] hoặc [Chọn đội khác]

Chọn đội khác → mở Team List ở transfer mode nhưng vẫn giữ membership cũ → chọn target → atomic transfer API → success mới cập nhật UI.
```

- TARGET_TEAM_FULL/password/race/error: đóng loading, refetch và giữ user ở source team.

- Không thực hiện refund/recharge UI khi transfer; Wallet Held giữ nguyên.

- Nếu Captain chuyển/rời, refetch team để hiển thị captain mới từ backend; client không tự chọn captain.

### 16.5 Consolidation UX

- Khi soft deadline đến, hiển thị banner “Giai đoạn gom đội: không thể tạo đội mới”.

- Team thiếu người nhận warnings; CTA: Rủ đồng đội, Chọn đội khác, Tiếp tục chờ.

- Share Team dùng deep link team/queue; không nhét team password vào URL.

- Sau hard close, Team thiếu chuyển EXPIRED và Hold release theo API; không còn giai đoạn reselection sau deadline.

### 16.6 Queue summary

| Metric | Display |
| --- | --- |
| team_slots_claimed | “Đã tạo X/16 đội” |
| ready_team_count | “Y đội sẵn sàng” |
| required_entries | Số đội cần để giải chạy |
| registration_phase | Badge Formation/Gom đội/Đang khóa/Đã đóng |

- Không dùng Queue FULL như một UI state. 16/16 slots vẫn có thể chỉ 10/16 READY.

### 16.7 Result UX v1.2

```text
Submit results match → PROVISIONAL → countdown dispute_deadline → FINAL → bracket update
```

- PROVISIONAL phải được hiển thị rõ là “Kết quả tạm thời”, chưa advance bracket.

- Nếu RESULT_CONFLICT: hiển thị DISPUTED và Operator Attention; không tự tính winner.

- Nếu một captain chưa submit: hiển thị waiting/deadline; sau deadline status lấy từ backend/operator workflow.

- MATCH_FINALIZED event mới là lúc refetch bracket để thấy next match.

### 16.8 Realtime versioning/resync

- Event payload có aggregate_version. Nếu incoming <= current: bỏ qua.

- Nếu version gap hoặc reconnect: refetch REST canonical DTO.

- REGISTRATION_PHASE_CHANGED, TEAM_STATE_CHANGED, TEAM_CAPTAIN_CHANGED và MATCH_RESULT_PROVISIONAL là event P0 mới.

- Không optimistic update member/team/result cho các transaction cạnh tranh; chỉ hiển thị submitting state rồi dùng response/refetch.

### 16.9 Operator/Admin UX additions

- Operator assignment: OFFERED/CONFIRMED/CHECKED_IN/ACTIVE/COMPLETED + no-show/backup state.

- Operator dashboard phải có provisional/dispute countdown và one-side-result-missing attention.

- Admin Queue view cần thấy registration phase, slots claimed, ready teams, hard deadline, insufficient-team outcome.

- Finance/Moderator console là phase P1 nhưng contract cần chừa route cho appeal/reconciliation.

### 16.10 Revised frontend E2E gates

- Create Team chỉ thành công sau Hold; failed Hold không tăng slots/member.

- 4/5 team race: người thắng vào 5/5; người thua nhận TEAM_FULL và không bị trừ V.

- Transfer race fail không làm mất source team.

- Soft deadline chuyển UI sang Consolidation; Create Team biến mất nhưng Join/Transfer còn dùng.

- Hard close disable mutation, incomplete team EXPIRED và Wallet Held refetch về Available.

- Matching results hiển thị PROVISIONAL countdown; bracket chỉ đổi sau MATCH_FINALIZED.

- Realtime stale/out-of-order event không rollback UI.

## 17. Frontend Technology Baseline & Development Environment – v1.3

Frontend Visual Contract: FRONTEND-VISUAL-CONTRACT-1.0 / 2026-10-10. TEAM-FORMATION-CONTRACT-1.2 vẫn giữ nguyên vì v1.3 này không thay business contract Team.

### 17.1 Player Mobile stack

| Layer | Technology | Rule |
| --- | --- | --- |
| Framework | Flutter + Dart | Shared Android/iOS codebase |
| State | Riverpod | Feature state; không chứa business authority |
| REST | Dio | Generated/API repository layer; centralized error/interceptor |
| Routing | go_router | Route guard/session/deep-link |
| Secrets | flutter_secure_storage | Token storage; không lưu team/lobby password lâu dài |
| Realtime | WebSocket | Event notification + canonical REST resync |
| Rich motion | Rive | Interactive/game-state animation |
| Animation assets | Lottie optional | Loading/success/victory sequences |

- Development chính trên Windows: VS Code + Codex để code; Android Studio cung cấp Android SDK, Device Manager và Emulator.

- Android Alpha test ưu tiên API 35 stable, test compatibility thêm API 36. iOS sử dụng cùng Flutter codebase nhưng build/sign cuối cần macOS + Xcode.

### 17.2 Operator/Admin Web baseline

- Operator Web và Admin Web là ứng dụng web riêng; khuyến nghị Next.js/React + TypeScript để dùng chung design tokens/API client patterns.

- Operator UI ưu tiên live operations/attention; Admin UI ưu tiên data table, filter, audit, configuration. Hai web có thể dùng cùng design tokens nhưng không copy game-heavy motion của Player Mobile một cách máy móc.

### 17.3 VSL-00 bổ sung bắt buộc

- Khởi tạo Flutter app shell theo feature-first structure: app/, core/, features/, shared/.

- Thiết lập Riverpod, Dio, go_router, secure storage abstraction và realtime abstraction trước business feature.

- Tạo design-token layer: colors, typography, spacing, radius, elevation/depth, motion duration/curve, semantic status colors.

- Tạo component primitives và demo/gallery nội bộ trước khi nhân rộng UI.

- Flutter analyze/test phải pass; app mẫu phải chạy trên Android Emulator trước khi merge VSL-00.

## 18. Game/Esports Visual Design Contract – v1.0

### 18.1 Visual identity

- Phong cách bắt buộc: Futuristic Esports / Game UI; màu sắc nổi bật, hiệu ứng phong phú, chiều sâu/3D và ánh sáng động nhưng tổng thể phải hài hòa, cao cấp.

- Base dark/deep background; accent ưu tiên electric blue, purple, cyan, magenta hoặc energy orange theo từng screen family. Không dùng tất cả accent cùng lúc.

- Surface có thể dùng gradient, glass, metallic texture, layered shadow, edge highlight, subtle glow và perspective. Không để decoration che text/status/action.

- Tránh generic SaaS UI, card trắng/phẳng, dashboard look quá hành chính hoặc neon/glow lạm dụng.

### 18.2 Motion hierarchy

```text
L1 MICRO: button press, card hover/tap, badge/state pulse
L2 SCREEN: route/hero transition, tournament/team/wallet transitions
L3 EVENT: team READY, match start, victory, prize, tournament lock
```

- L3 chỉ chạy khi business state thực sự chuyển và phải kết thúc rõ; không dùng infinite particle/animation nặng trong luồng thao tác.

- Có reduced-motion path và low-cost fallback cho thiết bị yếu. Animation không được là nguồn duy nhất thể hiện state.

### 18.3 Loading language

- Dùng shimmer/skeleton, energy ring, tournament emblem hoặc Rive loader thay spinner generic khi phù hợp.

- Loading > ngắn hạn phải có label như “Đang tải đội”, “Đang xác nhận Hold V”, “Đang đồng bộ trận đấu”. Không giả progress nếu backend không cung cấp.

- Retry/error state phải tách khỏi loading; không để animation chạy vô hạn khi request đã fail.

### 18.4 Core component set

| Component | Visual behavior | Required states |
| --- | --- | --- |
| AppGameButton | Beveled/depth, press animation, controlled glow | normal/loading/disabled/danger |
| TournamentCard | Hero art + layered surface + status accent | open/upcoming/active/final |
| TeamCard | Member slots + access badge + depth | joinable/password/ready/action-required/expired |
| StatusBadge | Icon + label + semantic color | all domain states |
| CountdownBadge | Progress/energy cue | normal/warning/critical/closed |
| WalletAmount | Resource-counter feel, clear AVAILABLE/HELD | available/held/change |
| MatchVsPanel | Symmetric 3D team presentation | preparing/ready/playing/provisional/final |
| LoadingState | Skeleton/Rive + explicit message | loading/retry/offline |

### 18.5 Performance & accessibility gate

- Không merge hiệu ứng chỉ vì đẹp: kiểm tra frame jank, rebuild scope, image size, shader/blur cost và memory trên Android device class mục tiêu.

- Text/status/action luôn có contrast tốt; semantic state không truyền bằng màu duy nhất; tap target đủ lớn; screen reader label cho action chính.

- Asset animation phải có fallback static và không chứa text bắt buộc phải localize bên trong bitmap nếu tránh được.

## 19. Codex / AI Agent Skills & UI Workflow

### 19.1 Skill stack

- Flutter official agent plugins/skills: nguồn ưu tiên cho Flutter conventions và tooling.

- Dart official skills: dùng cho Dart language/lint/package practices.

- UI/UX Pro Max và Game UI Design: optional reference cho UX/visual; review license/script/version trước khi đưa vào workspace.

- Project-authoritative skill: .agents/skills/tournament-game-ui/SKILL.md. Nếu external skill mâu thuẫn skill này hoặc System Spec, project rules thắng.

### 19.2 Custom skill files

```text
.agents/skills/tournament-game-ui/
├── SKILL.md
└── references/
    ├── colors.md
    ├── typography.md
    ├── motion.md
    ├── components.md
    ├── game-ui-style.md
    └── flutter-guidelines.md
```

### 19.3 AI implementation guardrails

- Codex phải đọc System Spec v1.3, Frontend Work Package v1.3, OpenAPI/Event Registry và project skill trước khi sửa feature lớn.

- Không prompt “xây toàn bộ app” một lần. Làm theo VSL: contract → mock → UI/component → integration → test → visual QA.

- Không invent endpoint/enum/state; không sửa generated model thủ công; không đưa wallet/result/authorization authority vào Flutter.

- Third-party skills phải pin version/commit khi team sử dụng; không chạy script lạ chưa review; không để secret/token/PII trong prompt hoặc repository skill.

- Mỗi feature game-heavy cần screenshot/video/emulator QA và kiểm tra cả loading/empty/error/offline/reconnect, không chỉ happy path.

### 19.4 Frontend visual Definition of Done bổ sung

- ☐ Component dùng design tokens; không hard-code palette/motion tùy màn.

- ☐ UI đúng FRONTEND-VISUAL-CONTRACT-1.0 và không rơi về generic SaaS style.

- ☐ Rich animation có reduced-motion/fallback và không che business state.

- ☐ Android Emulator/API 35 smoke test pass; compatibility API 36 được kiểm tra theo release gate.

- ☐ flutter analyze + unit/widget tests pass; visual regression/screenshot review cho màn quan trọng.

## 20. Frontend Repository Architecture – v1.4

Contract: REPOSITORY-ARCHITECTURE-CONTRACT-1.0 / 2026-10-10. Player Mobile, Operator Web và Admin Web là ba application boundary riêng. Chúng có thể dùng chung generated contracts/design tokens nhưng không share mutable UI state hoặc authorization assumptions.

### 20.1 Player Mobile feature-first layout

```text
apps/player_mobile/lib/
├── main.dart
├── app/
│   ├── app.dart
│   ├── router/
│   └── bootstrap/
├── core/
│   ├── api/
│   ├── auth/
│   ├── config/
│   ├── errors/
│   ├── realtime/
│   ├── storage/
│   ├── theme/
│   └── utils/
├── features/
│   ├── auth/
│   ├── game_account/
│   ├── tournament/
│   ├── queue/
│   ├── team/
│   ├── wallet/
│   ├── tournament_room/
│   ├── match_room/
│   ├── result/
│   ├── notification/
│   └── profile/
└── shared/
    ├── widgets/
    ├── animations/
    └── extensions/
```

- Feature code giữ model/repository/provider/view của capability đó gần nhau; core chỉ cho cross-cutting client infrastructure.

- shared/widgets chỉ chứa component thật sự generic và tuân design tokens; không biến shared thành nơi đổ business widget.

- Flutter-generated linux/macos/web/windows có thể tồn tại trong repo nhưng ngoài release scope v1.4; target chính vẫn Android/iOS.

### 20.2 Admin Web layout

```text
apps/admin_web/src/
├── app/
├── features/
│   ├── users/
│   ├── games/
│   ├── templates/
│   ├── queues/
│   ├── tournaments/
│   ├── operators/
│   ├── moderation/
│   ├── finance/
│   ├── audit/
│   └── settings/
├── components/
├── lib/
└── styles/
```

- Admin Web ưu tiên desktop/responsive data density; không reuse nguyên Player Mobile game lobby layout cho bảng quản trị.

- Finance/Moderator/Admin capability hiển thị theo permission từ backend; client route guard không thay server authorization.

### 20.3 Operator Web layout

```text
apps/operator_web/src/
├── app/
├── features/
│   ├── assignments/
│   ├── attention/
│   ├── tournament_room/
│   ├── checkin/
│   ├── match_room/
│   ├── lobby/
│   ├── no_show/
│   ├── results/
│   ├── evidence/
│   └── announcements/
├── components/
├── lib/
└── styles/
```

- Operator Web tối ưu tốc độ xử ngoại lệ, keyboard/desktop workflow và realtime attention; visual style có thể cùng brand nhưng ít decorative animation hơn Player App.

- Không gộp Operator Web vào Admin Web chỉ để reuse component; nếu cần reuse, tách design token/component package có API rõ.

### 20.4 Shared frontend contracts

- packages/api-contracts phục vụ TypeScript web clients; Player Mobile generate Dart client từ cùng docs/api/openapi.yaml.

- packages/event-contracts phục vụ event names/schema/version; Flutter giữ generated Dart representation tương ứng.

- Design tokens có thể chia sẻ bằng source JSON/token pipeline nhưng output phải native cho Flutter và Web; không hard-code palette/motion tùy app.

### 20.5 AI skill and design assets in repository

```text
.agents/skills/tournament-game-ui/
├── SKILL.md
└── references/
    ├── colors.md
    ├── typography.md
    ├── motion.md
    ├── components.md
    ├── game-ui-style.md
    └── flutter-guidelines.md
```

- External Flutter/Dart/UI skills là development aid; custom tournament-game-ui + Frontend Visual Contract là authority về visual direction.

- Rive/Lottie/images/fonts phải được quản lý dưới app asset directories và có license/source note nếu là third-party asset.

- Không commit downloaded AI skill script/binary chưa review; pin commit/version nếu team dùng cùng một external skill.

### 20.6 Frontend repository Definition of Ready

- ☐ player_mobile chạy Android Emulator và có app/core/features/shared boundary.

- ☐ admin_web/operator_web có scaffold riêng; không cần implement feature trước VSL tương ứng.

- ☐ generated contract pipeline hoặc placeholder command được xác định trước khi integration.

- ☐ .agents/skills/tournament-game-ui tồn tại trước khi giao Codex implement game-heavy screens.

- ☐ Root CODEX.md nêu rõ không invent endpoint/enum/state và không đặt business authority trong frontend.
