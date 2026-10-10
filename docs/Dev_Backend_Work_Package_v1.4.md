# BACKEND DEVELOPER WORK PACKAGE

Core Backend • Domain • Database • Wallet • Tournament • API

Nguồn chuẩn: Tournament_Platform_System_Specification_v1.4.docx

Phiên bản 1.4 • 10/10/2026

| MỤC ĐÍCH<br>Tài liệu giao việc độc lập cho Backend Developer. Các mã VSL/INT/EVT/CONTRACT trong tài liệu này phải khớp 100% với tài liệu của người còn lại. Không tự ý đổi contract ngoài quy trình Change Request. |
| --- |

## 0. Phạm vi và trách nhiệm

Backend Developer là owner của tính đúng đắn nghiệp vụ, database, API contract implementation, transaction, concurrency, idempotency, audit và các module tài chính. Frontend chỉ được dựa vào contract đã publish; Backend không được yêu cầu Frontend hiểu internal schema để tích hợp.

| Backend sở hữu | Backend không sở hữu |
| --- | --- |
| Identity/Auth/Session/Authorization | UI state/navigation |
| Game/GameMode/RuleVersion/GameAccount | Component styling |
| Team domain & roster rules | Mobile platform UI |
| Tournament/Queue/Match/Result/Dispute | Operator page layout |
| Wallet/Ledger/Fund/Prize/Payment/Withdrawal | Client-side business decisions |
| PostgreSQL migrations/constraints/indexes | Hard-coded mock khác OpenAPI |
| Transactional Outbox/Processed Event | Frontend generated types |
| Security, idempotency, concurrency, audit | Social UI trước khi core ổn định |

Shared contract fingerprint: TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09

## 1. Shared Integration Contract - bắt buộc giống tài liệu còn lại

| QUY TẮC SỐ 1<br>OpenAPI là hợp đồng duy nhất giữa Frontend và Backend. Frontend không tự đoán field; Backend không thay field đã publish mà không qua Contract Change Request. Backend phải publish contract trước khi code implementation của mỗi vertical slice. |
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
| VSL-03 | Team Transfer + Consolidation/Hard Close | Atomic transfer, warnings, soft deadline → CONSOLIDATION, hard close expiry/release Hold, atomic transfer reuse Hold | INT-004/005/010/013 | Leave modal, browse while retaining old team, transfer, warning/consolidation UX | Transfer never loses old team on failure; no refund/recharge; soft/hard deadline deterministic |
| VSL-04 | Registration Lock → Tournament | LOCKING → validate READY teams → create CompetitionEntries/Roster snapshots → Tournament → Operator assignment | INT-006/012 | Tournament created + operator assignment UX | At hard close, only READY teams become CompetitionEntries; Tournament creation requires configured minimum/required entries |
| VSL-05 | Check-in + No-show | Check-in/grace/contact/DQ/waitlist | INT-006/012 | Player check-in + operator missing panel | 3 contact attempts + grace → DQ according policy |
| VSL-06 | Start + Bracket | Capture holds/Fund/Bracket/Match create | INT-006/010 | Bracket + realtime match cards | ACTIVE only when capture + bracket commit |
| VSL-07 | Captain-hosted Match | Match state/host/lobby permissions | INT-007/010 | Match Room/Lobby/Ready/Realtime | A host → B confirm → both ready → PLAYING |
| VSL-08 | Result + Auto verify | Submission/comparison/provisional/dispute-window/final/advance | INT-008/011 | Result form/evidence/wait state | Matching submissions → PROVISIONAL → dispute window → FINAL → bracket advance |
| VSL-09 | Conflict + Dispute | Dispute/decision/audit/correction | INT-008/012 | Conflict/evidence/operator decision | Mismatch → DISPUTED; decision remains provisional until appeal/dispute window ends; only FINAL advances bracket |
| VSL-10 | Final + Tournament FINAL | Operator-hosted final/dispute window/finalize | INT-006/007/008 | Final UX + finalization view | No open dispute → Tournament FINAL |
| VSL-11 | Prize + Commission | Prize ledger/commission/fund settle | INT-009/010 | Prize/wallet/operator earnings views | Exactly-once payout; fund settles |
| VSL-12 | Free Fire BR | Battle Royale result/placement | INT-006/008/012 | BR standings/operator input | One-lobby tournament completes end-to-end |

### 2.4 Nhịp đồng bộ tối thiểu

- Đầu mỗi slice: 15 phút khóa contract, error codes, event và exit gate.

- Mỗi khi OpenAPI/event thay đổi: notify ngay trong PR và regenerate client trước merge.

- Ít nhất một lần/ngày trong giai đoạn integration: chạy staging golden path của slice hiện tại.

- Mỗi PR liên quan contract phải link INT-* và VSL-* tương ứng.

- Không để mock khác backend: mock được sinh từ OpenAPI/examples đã commit.

## 3. Backend repository ownership

modules/
├── identity/              OWNER
├── game/                  OWNER
├── team/                  OWNER
├── tournament/            OWNER
├── wallet/                OWNER
├── payment/               OWNER
├── tournament-operations/ CONTRACT SUPPORT / shared review
├── notification/          CONTRACT SUPPORT
├── media/                 CONTRACT SUPPORT
└── audit/                 OWNER CORE

apps/
├── api/                   OWNER
├── worker/                OWNER
└── realtime/              Interface contract shared

database/                 OWNER
docs/openapi/              OWNER publish / Front co-review

### 3.1 Module boundary bắt buộc

- Tournament không UPDATE wallet tables trực tiếp ngoài application transaction/port đã thiết kế.

- Wallet không quyết định winner/placement; chỉ consume trusted tournament state/event.

- Operations/Notification failure không rollback Tournament core transaction.

- Community/Social không là dependency bắt buộc của Tournament.

- Database table thuộc schema/module nào thì module đó là owner; cross-module access qua application port/event, không query tùy tiện.

## 4. Backend deliverables theo vertical slice

### VSL-00 - Backend checklist

- Monorepo backend skeleton; config; health endpoints

- PostgreSQL + migration tool + Redis

- Shared error envelope/request_id/correlation_id

- Auth skeleton; OpenAPI validation in CI

- Testcontainers/integration-test base

### VSL-01 - Backend checklist

- identity.users/session/token rotation

- game/game_mode/rule/game_account

- wallet read model + sandbox wallet seed

- tournament template/queue read APIs

- INT-001/002/003/009 contract + examples

### VSL-02 - Backend checklist

- Eligibility policy

- TournamentTeam creation capacity: Queue row-lock prevents active teams > required_entries; Team row-lock prevents member_count > member_limit

- CompetitionEntry + snapshots

- Queue Participation Hold keyed user+queue + balanced ledger/balance lock; reusable across team transfer

- API idempotency record + outbox

- Failure rollback integration tests

### VSL-03 - Backend checklist

- TournamentTeam aggregate/member/captain; access_type OPEN/PASSWORD_PROTECTED; community Team remains separate

- TournamentRoster draft + member snapshot

- QueueParticipationHold per User + Queue; membership chỉ ACTIVE sau Hold thành công

- Không có vòng confirm-payment sau khi Team full; Create/Join đã Confirm Terms + Hold ngay. Deadline xử bằng RegistrationPhase. & release

- Entry VALID only when all obligations satisfied

### VSL-04 - Backend checklist

- Queue state OPEN/VALIDATING/READY/LOCKED + registration phase FORMATION_OPEN/CONSOLIDATION/LOCKING/CLOSED

- Create Tournament transaction

- Template/rule/prize/schedule snapshots

- TournamentEntry + TournamentGameIdentity unique UID

- Operator assignment eligibility/conflict checks

### VSL-05 - Backend checklist

- Tournament check-in

- ContactAttempt numbering

- Grace/no-show/DQ command

- Waitlist promotion cutoff/policy

- ENTRY_NO_SHOW domain event + wallet reaction tests

### VSL-06 - Backend checklist

- StartTournament transaction

- Capture QueueParticipationHolds → Tournament Revenue allocations

- Bracket generator + MatchSlot dependencies

- MATCH_CREATED outbox events

- Exactly-once start/retry tests

### VSL-07 - Backend checklist

- Match aggregate/state guards/version

- Host policy & assignment authorization

- Lobby resource/secret access rules

- Ready/start conditions

- Realtime event publication contract

### VSL-08 - Backend checklist

- Immutable ResultSubmission

- Result comparison policy

- Canonical MatchResult

- Auto-final + bracket advancement atomicity

- Evidence reference validation

### VSL-09 - Backend checklist

- Dispute/Decision append-only

- Operator resource authorization

- Result correction/appeal guard

- Audit old/new/reason

- Blocking bracket/finalization until resolved

### VSL-10 - Backend checklist

- Final host policy

- PENDING_FINALIZATION

- Dispute window scheduler

- FinalizeTournament transaction + TOURNAMENT_FINALIZED outbox

### VSL-11 - Backend checklist

- PrizePool/Distribution/Recipient

- Team split from locked roster

- OperatorCommission

- Platform allocation

- ProcessedEvent/idempotency + fund settlement

- Duplicate final event / crash recovery tests

### VSL-12 - Backend checklist

- BattleRoyaleResult

- Placement/score validation

- Single-match-managed flow

- Dispute/finalization reuse without H2H submission assumptions

## 5. API & event delivery obligations cho Frontend

| BACKEND HANDOFF RULE<br>Mỗi endpoint được coi là handoff-ready khi OpenAPI đã frozen, example success/error có thật, authorization/state guard đã implement, migration chạy được, integration test pass và staging endpoint có sample data. Không giao endpoint chỉ vì “curl trả 200”. |
| --- |

| Interface | Backend phải bàn giao tối thiểu | Failure cases bắt buộc |
| --- | --- | --- |
| INT-001 | Token lifecycle + /users/me + auth errors | invalid/expired/reused refresh, forbidden |
| INT-004 | Join response + payment/entry state + idempotency | queue full, insufficient V, duplicate UID, reused key |
| INT-006 | Tournament detail/bracket/check-in + version | not open/closed, stale state, DQ |
| INT-007 | Match permissions/lobby credentials/ready | wrong host, final captain-host forbidden, stale version |
| INT-008 | Submission/conflict/final/dispute | wrong captain, already final, dispute expired |
| INT-009 | Balance/history/payment/withdrawal | duplicate webhook, limit, frozen wallet |
| INT-010 | WebSocket auth + event envelope | unauthorized channel, reconnect/resync |
| INT-011 | Signed upload + media state | size/type/unauthorized evidence |
| INT-012 | Dashboard/attention APIs | operator not assigned, resolved attention |

## 6. Database & migration rules

- Migration file chỉ append; không sửa migration đã chạy trên shared staging. Sửa bằng migration mới.

- Cross-schema FK thêm ở migration phase cuối khi cần tránh circular dependency.

- PostgreSQL FK không tự index: thêm index cho FK/query path thực tế.

- V/VND dùng BIGINT; thời gian dùng TIMESTAMPTZ; ID dùng UUID.

- Append-only: ledger_entry, audit_log, payment_event, dispute_decision, result_submission (không UPDATE nội dung nghiệp vụ).

- Không tạo database trigger chứa business workflow Tournament/Prize/Notification.

- Critical aggregate dùng version/locking theo thiết kế; queue slot và wallet spend phải có row lock/atomic guard.

### 6.1 Schema ownership

| Schema | Backend owner module | Frontend dependency |
| --- | --- | --- |
| identity | identity | INT-001 |
| game | game | INT-002 |
| team | team | INT-005 |
| tournament | tournament | INT-003/004/006/007/008 |
| wallet | wallet | INT-004/009 |
| payment | payment | INT-009 |
| operation | tournament-operations | INT-007/012 |
| notification | notification | INT-010 |
| media | media | INT-011 |
| infra/audit | platform core | indirect only |
| tournament (team formation) | tournament | INT-004/005/013 |
| wallet participation hold | wallet | INT-004/005 |

## 7. Backend test matrix bắt buộc

| Nhóm | Test bắt buộc |
| --- | --- |
| Unit domain | State guards, eligibility, no-show, host policy, result comparison, prize split |
| Integration DB | Unique UID, queue race, wallet concurrency, transaction rollback, outbox, processed event |
| Contract | OpenAPI response/error matches implementation |
| Security | BOLA/resource auth, mass assignment, staff scope, lobby/evidence access |
| Financial | Debit=Credit, no negative balance, duplicate payout/webhook, withdrawal retry |
| E2E support | Seed/fixtures để Frontend chạy golden path ổn định |

## 8. Mock & sample data Backend phải cung cấp

- OpenAPI examples đủ cho mock server: user, game account, wallet, template, queue, tournament, match, result conflict, operator dashboard.

- Sandbox seed: tối thiểu 80 users, 16 teams, 1 operator, wallet 100V/user, Liên Quân template 16 teams.

- Fake Payment Provider hỗ trợ SUCCESS/FAILED/TIMEOUT/DUPLICATE_CALLBACK.

- Deterministic fixture IDs trong staging/test để Frontend automation không phụ thuộc dữ liệu ngẫu nhiên.

## 9. Backend Definition of Done

- ☐ Contract frozen & OpenAPI updated

- ☐ Domain rule implemented in aggregate/policy

- ☐ Migration + constraint/index present

- ☐ Authorization & validation present

- ☐ Idempotency/concurrency handled where required

- ☐ Outbox/domain event emitted if specified

- ☐ Audit present for sensitive staff/finance action

- ☐ Unit + integration + contract tests pass

- ☐ Staging sample data available

- ☐ Frontend has no undocumented field dependency

- ☐ Logs/request_id/correlation_id usable

- ☐ No secret/PII leakage in logs or payload

## 10. Backend PR / merge checklist

- PR title chứa VSL-* và INT-* nếu chạm contract.

- Nếu API/event thay đổi: attach CCR và generated diff.

- Không commit generated client do sửa tay; generation phải reproducible.

- Migration chạy clean từ empty DB và upgrade staging snapshot.

- Không merge khi contract tests hoặc frontend integration fixture đang đỏ.

- Wallet/Payment/Result/Authorization PR bắt buộc Frontend dev review để phát hiện integration impact.

## 11. Backend final acceptance - Alpha Liên Quân

80 sandbox users → 16 teams → 80 holds → queue full → tournament → operator → check-in/no-show → R16/QF/SF → operator-hosted Final → result/dispute → Tournament FINAL → prize + commission → fund settled → archive

| BACKEND ALPHA GATE<br>Golden path trên phải pass cùng các failure test: last-slot race, insufficient V, duplicate request, host timeout, result conflict, duplicate final event, unauthorized access và worker retry. Chưa pass thì chưa mở payment thật/community. |
| --- |

## 12. Backend Team Formation Foundation – v1.2 aligned

Authoritative shared contract: TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09. Đồng bộ bắt buộc với Frontend Work Package v1.2.

### 12.1 Aggregate & ownership

- Tournament module owns TournamentTeam, TournamentTeamMember, QueueParticipation lifecycle và CompetitionEntry validity.

- Wallet module owns QueueParticipationHold. Business identity = user_id + queue_id. TEAM CompetitionEntry chưa tồn tại trước LOCKING; Hold không phụ thuộc team hiện tại.

- Frontend không gửi/trust member_count, source_team_id, wallet amount hoặc state transitions.

### 12.2 Transaction boundaries

```text
CREATE TEAM: lock Queue → capacity/basic eligibility → lock WalletBalance → create Hold → create TournamentTeam + Captain ACTIVE membership → outbox → commit.
JOIN TEAM: lock target Team → capacity/access/password/eligibility → lock WalletBalance → create Hold → create ACTIVE membership → recalc state → commit.
TRANSFER TEAM: lock teams theo deterministic ID order → validate target → move membership → reuse same Hold → recalc source/target/Entry validity → commit.
WITHDRAW: lock participation/team/hold → deactivate membership → release Hold → participation WITHDRAWN → commit.
HARD CLOSE TEAM: registration_phase → LOCKING; lock team → incomplete/ACTION_REQUIRED team → EXPIRED + release slot + release Participation Holds. CONSOLIDATION trước hard close là giai đoạn duy nhất để chuyển/gom đội.
```

### 12.3 DB invariants/indexes

- Unique active TournamentTeam slot per queue/slot_number; create capacity enforced transactionally with Queue lock.

- Unique active membership per user + queue.

- Unique active participation Hold per user + queue.

- Password stored hash only; no response/log contains plaintext.

- TournamentTeam.version for optimistic concurrency; row lock for last member slot/transfer.

- TEAM CompetitionEntry chưa tồn tại trước LOCKING. TournamentTeam mutable trong registration; CompetitionEntry chỉ snapshot từ READY team khi LOCKING.

### 12.4 Scheduler & events

- Configurable warning offsets; emit TEAM_EXPIRY_WARNING only for FORMING incomplete teams.

- Events: TEAM_CREATED, TEAM_MEMBER_JOINED, TEAM_MEMBER_TRANSFERRED, TEAM_CAPTAIN_CHANGED, TEAM_STATE_CHANGED, REGISTRATION_PHASE_CHANGED, TEAM_EXPIRY_WARNING, TEAM_EXPIRED, QUEUE_PARTICIPATION_WITHDRAWN.

- All notification events contain IDs/deadlines, not team password or sensitive data.

### 12.5 Backend failure/concurrency tests P0

- Two users create team when 15/16 → exactly one success.

- Two users join 4/5 team → exactly one success; loser not charged/held.

- Hold fails → no team/member created and no count changes.

- Wrong password → no membership/wallet changes; rate limit enforced.

- Transfer target becomes full concurrently → source membership/Hold unchanged.

- Transfer success → no new wallet transaction/hold; only membership changes.

- Soft deadline không expire team; chuyển sang CONSOLIDATION. Hard close mới expire incomplete/ACTION_REQUIRED team, trả slot và release Holds exactly once.

- At hard close, incomplete-team ParticipationHolds release exactly once; không có teamless rescue state sau deadline.

## 13. Backend Architecture Freeze v1.2

Quy tắc tại mục này thay thế các flow v1.1 mâu thuẫn. Fingerprint: TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09

### 13.1 Aggregate ownership và creation boundary

| Aggregate/Object | Owner | Boundary |
| --- | --- | --- |
| TournamentQueue + RegistrationPhase | Tournament | FORMATION_OPEN → CONSOLIDATION → LOCKING → CLOSED |
| QueueTeamSlot | Tournament | Capacity slot cho TournamentTeam |
| TournamentTeam | Tournament | Mutable trước LOCKING |
| QueueParticipationHold | Wallet | One ACTIVE/User/Queue |
| CompetitionEntry + TournamentRoster | Tournament | Tạo tại LOCKING từ Team READY |
| MatchResultRecord/Current | Tournament | PROVISIONAL → FINAL; append-only history |

### 13.2 Database changes bắt buộc

| Table | Change / constraint |
| --- | --- |
| tournament.tournament_queue | add registration_phase, soft_deadline_at, hard_deadline_at; Queue state không có FULL |
| tournament.queue_team_slot | queue_id, slot_number, state, team_id, version; unique(queue_id,slot_number) |
| tournament.tournament_team | slot_id, captain_user_id, access_type, password_hash, status, version |
| tournament.tournament_team_member | team_id,user_id,game identity snapshot,role,joined_at; unique active user+queue |
| tournament.queue_terms_snapshot | fee/prize/refund/no-show/roster/rule/schedule/allocation JSON/version immutable |
| tournament.queue_terms_acceptance | user_id,queue_id,terms_version,accepted_at |
| wallet.queue_participation_hold | wallet_id,user_id,queue_id,amount,state,version; partial unique active(user_id,queue_id) |
| tournament.competition_entry | TEAM source tournament_team_id; create in LOCKING only |
| operation.operator_profile / qualification / availability | support automatic operator assignment |
| tournament.match_result_record | append-only result revisions/corrections |
| tournament.match_result_current | match_id unique → current record pointer |

### 13.3 Transaction recipes

```text
CREATE TEAM
BEGIN → lock AVAILABLE QueueTeamSlot → validate FORMATION_OPEN → eligibility/terms → lock WalletBalance → create ParticipationHold → create Team+CaptainMembership → CLAIM slot → outbox → COMMIT
```

```text
JOIN TEAM
BEGIN → lock Team → can_join/password → eligibility/terms → lock WalletBalance → create/reuse Hold → insert ACTIVE member → recompute FORMING/ACTION_REQUIRED/READY → outbox → COMMIT
```

```text
TRANSFER TEAM
BEGIN → lock source+target in deterministic team_id order → lock membership → validate target/password → move membership → recompute both teams → outbox → COMMIT; Wallet unchanged
```

```text
HARD CLOSE
BEGIN → registration_phase=LOCKING → block mutations → expire incomplete/action-required teams + release holds → create CompetitionEntry/Roster snapshots for READY teams → Queue VALIDATING → COMMIT
```

### 13.4 Queue locking policy

- Soft deadline: FORMATION_OPEN → CONSOLIDATION; create-team disabled, join/transfer/withdraw remain allowed.

- Hard deadline: CONSOLIDATION → LOCKING; no mutation registration endpoints accepted.

- Queue FULL is not persisted state. Expose team_slots_claimed, ready_team_count, required_entries.

- Alpha Liên Quân: required=minimum=16, allow_bye=false. Insufficient READY teams → policy CANCEL_REFUND/RESCHEDULE.

### 13.5 Result finality implementation

```text
A/B submissions match → MatchResultRecord PROVISIONAL → set dispute_deadline → scheduler FinalizeMatchAfterWindowCommand → FINAL → resolve bracket dependencies
```

- Mismatch → DISPUTED; Operator decision creates provisional record, not direct final unless policy explicitly has no appeal window.

- Only FINAL emits MATCH_FINALIZED and resolves MatchSlot dependency.

- One-side missing submission at deadline → OperatorAttention; never trust one client report automatically unless GameAdapter API verifies.

- Dependent Match schedule must begin after parent dispute window.

### 13.6 Financial implementation

- Replace wallet_hold(entry_id) with queue_participation_hold(user_id,queue_id).

- Transfer Team must not touch ledger.

- Withdraw/incomplete hard-close/system cancel pre-start releases Hold via compensating ledger entry.

- Tournament start captures Hold and allocates Tournament Revenue into Prize/Operating/Platform/Penalty-Refund accounts.

- Operator commission debits Operating only.

- Add reconciliation worker; mismatch emits FINANCE_ATTENTION, never silent repair.

### 13.7 API removals/additions

- Remove legacy POST /queues/{id}/entries/team and POST /entries/{id}/members/me/confirm.

- TEAM registration source: /queues/{queueId}/teams, /join, /join-password, /team-transfer, /withdraw.

- Add GET /queues/{id}/terms; change-access; transfer-captain; guarded cancel.

- Add operator confirm/check-in/contact-attempt/announcement APIs and Moderator appeal APIs.

- Every critical mutation requires Idempotency-Key with request hash; same key + different payload → IDEMPOTENCY_KEY_REUSED.

### 13.8 Shared Event Registry v1.2

| Event | Required fields / rule |
| --- | --- |
| TEAM_STATE_CHANGED.v1 | aggregate_version, state, member_count, can_join |
| REGISTRATION_PHASE_CHANGED.v1 | queue_id, phase, hard_deadline_at |
| TEAM_EXPIRY_WARNING.v1 | team_id, deadline, severity |
| TEAM_EXPIRED.v1 | team_id, released_user_ids/reference ids |
| MATCH_RESULT_PROVISIONAL.v1 | match_id,result_record_id,dispute_deadline |
| MATCH_FINALIZED.v1 | match_id,current_result_record_id,winner_entry_id |
| TOURNAMENT_FINALIZED.v1 | tournament_id,placements/version |

### 13.9 Revised vertical slices

| Slice | Backend exit gate |
| --- | --- |
| VSL-02 Team Formation | Create/List/Join OPEN/PASSWORD + Hold + slot/member race tests |
| VSL-03 Transfer + Consolidation | Atomic transfer, deterministic lock order, warnings, soft/hard close |
| VSL-04 Registration Lock | Create CompetitionEntry/Roster snapshots only from READY teams |
| VSL-08 Result | Matching submissions produce PROVISIONAL; scheduler finalizes after dispute window |
| VSL-09 Dispute | Conflict/operator decision/appeal cannot advance bracket until FINAL |
| VSL-11 Finance | Revenue allocations + prize/operator settlement + reconciliation |

### 13.10 Backend must-pass tests

- Two users claim final team slot concurrently: exactly one succeeds.

- Two users join 4/5 team concurrently: exactly one becomes fifth member; loser is not charged/held.

- Two users transfer A↔B concurrently: no deadlock; deterministic lock ordering.

- Target fills during transfer: source membership and Hold unchanged.

- Hard close racing with transfer: either transfer commits before LOCKING or request is rejected; no half snapshot.

- Duplicate Join/Transfer/Withdraw idempotency does not double ledger or membership.

- Provisional result never resolves next bracket slot.

- Duplicate MATCH/TOURNAMENT final event never double pays.

- Notification/storage failure does not rollback canonical Tournament/Wallet state.

## 14. Backend Compatibility Note – Frontend Visual/AI Tooling v1.3

v1.3 bổ sung frontend platform, visual design và AI-agent workflow; không thay đổi TEAM-FORMATION-CONTRACT-1.2 hoặc business state/financial finality đã freeze ở v1.2.

- Backend vẫn là authority cho eligibility, wallet, registration_phase, can_join/capabilities, result finality, bracket và authorization. Rich/3D UI không được yêu cầu client tự suy business state.

- API nên trả semantic state/capability/deadline/server_now đủ rõ để Frontend render hiệu ứng mà không reverse-engineer business rules.

- Không thêm field chỉ để phục vụ animation nếu field đó có thể suy từ DTO presentation-safe hiện có; nếu cần contract mới, dùng CCR/OpenAPI như bình thường.

- Codex/AI agent phía backend cũng phải tuân System Spec/OpenAPI/ADR; third-party skill không có quyền thay transaction, ledger, authorization hoặc schema invariant.

- Frontend asset/Rive/Lottie failure không được ảnh hưởng canonical API/worker state. Backend notification/realtime vẫn gửi semantic event; client tự chọn presentation.

## 15. Repository & Backend Application Architecture – v1.4

Contract: REPOSITORY-ARCHITECTURE-CONTRACT-1.0 / 2026-10-10. Backend Developer chịu trách nhiệm giữ đúng boundary apps/api, apps/worker, apps/realtime, database, infra và backend side của shared contracts. Không chuyển business logic sang shared utility chỉ để reuse.

### 15.1 Backend deployables

| Deployable | Nhiệm vụ | Không được làm |
| --- | --- | --- |
| apps/api | HTTP/OpenAPI commands & queries; transaction boundary; authorization | Không chạy scheduler dài hoặc payout loop trong request |
| apps/worker | Outbox/consumer/jobs/schedulers/reconciliation/retry | Không bypass application command để sửa bảng trực tiếp |
| apps/realtime | WebSocket auth/subscription/fan-out committed events | Không trở thành source of truth hoặc mutate canonical state |

### 15.2 API module layout

```text
apps/api/src/modules/<module>/
├── domain/
│   ├── entities/
│   ├── value-objects/
│   ├── events/
│   └── repositories/
├── application/
│   ├── commands/
│   ├── queries/
│   ├── handlers/
│   └── ports/
├── infrastructure/
│   ├── persistence/
│   └── adapters/
└── presentation/
    ├── controllers/
    └── dto/
```

- Global shared chỉ chứa cross-cutting concerns: auth, errors, idempotency, observability, database primitives và event envelope. Không chứa Tournament/Wallet business rules.

- Repository interface thuộc domain/application boundary; PostgreSQL implementation thuộc infrastructure.

- Cross-module use case gọi module public application interface/port; transaction critical có thể atomic trong cùng PostgreSQL nhưng không truy cập table nội bộ tùy tiện.

### 15.3 Worker structure and ownership

```text
apps/worker/src/
├── main.ts
├── consumers/
├── jobs/
├── schedulers/
└── shared/
```

- Jobs ưu tiên issue application command với idempotency/correlation ID, không duplicate state-transition logic.

- Các job P0: outbox publish, Team warning/soft-hard deadlines, provisional result finalize, payment/provider retry, prize payout, reconciliation.

- processed_event/unique business keys phải chặn duplicate consumer và double payout.

### 15.4 Realtime structure and ownership

```text
apps/realtime/src/
├── main.ts
├── gateways/
├── auth/
├── subscriptions/
└── shared/
```

- Authorize subscribe theo user/resource/assignment; channel naming theo System Spec.

- Event phải có event_version + aggregate_version; client gap/out-of-order xử bằng refetch canonical REST.

- Lobby secret/evidence private data không broadcast ngoài audience được authorize.

### 15.5 Database and migrations

- database/migrations là canonical migration history. Migration đặt prefix/order và mô tả module owner.

- database/seeds chỉ dùng local/test/demo; database/fixtures phục vụ integration/contract/failure tests và phải deterministic.

- Financial/result history dùng additive/compensating migration; không rewrite immutable ledger/result history bằng seed/script.

### 15.6 Shared contracts and generated code

- docs/api/openapi.yaml → generated TypeScript client/types package và Dart client cho Player Mobile.

- docs/events/event-registry.yaml → event schema/version registry; producer/consumer tests phải validate payload.

- Không sửa generated contract files thủ công. Contract Change Request cập nhật source artifact trước rồi regenerate.

### 15.7 VSL-00 backend repository checklist

- ☐ apps/api bootstrap NestJS + health endpoint + global error/request-id pipeline.

- ☐ apps/worker và apps/realtime có entrypoint/build config hoặc README placeholder rõ nếu activation ở slice sau.

- ☐ database/migrations + local PostgreSQL/Redis config tồn tại.

- ☐ docs/api/openapi.yaml và docs/events/event-registry.yaml được version control.

- ☐ tests/contract, tests/integration, tests/failure skeleton tồn tại.

- ☐ root .env.example/CODEX.md/README không chứa secret và mô tả run commands.
