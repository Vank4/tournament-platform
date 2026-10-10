# ĐẶC TẢ HỆ THỐNG & KIẾN TRÚC KỸ THUẬT

NỀN TẢNG TỔ CHỨC GIẢI ĐẤU CỘNG ĐỒNG / “AO LÀNG”

System Specification • Architecture • API • Database • Security • Implementation Guide

Phiên bản 1.4  |  10/10/2026

Mục đích: tài liệu nền tảng để đội phát triển bắt đầu xây dựng sản phẩm

## 0. Thông tin tài liệu

| Thuộc tính | Giá trị |
| --- | --- |
| Tên tài liệu | Tournament Platform – System Specification & Technical Architecture |
| Phiên bản | 1.4 |
| Ngày | 09/10/2026 |
| Trạng thái | Architecture Freeze v1.3 - baseline để triển khai MVP |
| Đối tượng sử dụng | Backend, Mobile, Web, QA, DevOps, Product, Operator/Admin |
| Kiến trúc nền | Modular Monolith + Domain Events + Transactional Outbox |
| CSDL | PostgreSQL; Redis cho cache/lock/presence; Object Storage cho media/evidence |
| Nguyên tắc tài chính | Double-entry ledger; không chỉnh balance trực tiếp |

Tài liệu này tổng hợp và chuẩn hóa toàn bộ đặc tả đã thống nhất cho nền tảng tổ chức giải đấu cộng đồng. Đây là tài liệu “source of truth” cấp hệ thống; khi implementation khác tài liệu, thay đổi phải được ghi bằng ADR/changelog và cập nhật lại đặc tả.

| Lưu ý: các chi tiết liên quan quy định pháp lý về tiền thật, rút tiền, độ tuổi, dữ liệu cá nhân và thanh toán tại Việt Nam phải được rà soát pháp lý riêng trước Production. Tài liệu này mô tả kiến trúc kỹ thuật, không thay thế tư vấn pháp lý. |
| --- |

## 0.1 Mục lục nội dung

1. Tầm nhìn, phạm vi và mục tiêu sản phẩm

2. Vai trò người dùng và quyền hạn

3. Kiến trúc domain và nguyên tắc thiết kế

4. Game, GameMode, Rule Version và GameAccount

5. Team, Tournament Team, Tournament Roster và CompetitionEntry

6. Tournament Template, Queue, Waitlist và Eligibility

7. Tournament & Match State Machines

8. Bracket, scheduling, check-in, no-show và operator

9. Match Room, lobby, result, evidence, dispute và appeal

10. Wallet, Payment, Tournament Fund, Prize và Withdrawal

11. Tournament Operations, Notification, Realtime và Mobile Companion

12. Social, Community và Moderation

13. System Architecture tổng thể

14. API Contract v1

15. Source Code Structure v1

16. PostgreSQL Physical Schema v1

17. Sequence Diagrams P0

18. Security Model & Threat Model

19. Non-functional requirements & vận hành

20. Test Strategy

21. MVP Roadmap / Vertical Slices

22. Open Decisions & cấu hình

23. Definition of Done

24. Phụ lục: enums, events, error codes, glossary

25. Checklist để đội phát triển bắt đầu

26. Team Selection, Membership & Transfer

27. Architecture Freeze - System Resolution

28. Frontend Platform, Visual Design & AI Development Tooling

29. Monorepo & Repository Architecture

## 1. Tầm nhìn, phạm vi và mục tiêu sản phẩm

Sản phẩm không chỉ là website tạo bracket. Mục tiêu là một “Community Tournament Operating System”: nền tảng vận hành giải từ khâu định danh người chơi, đăng ký, thu phí V, gom queue, kiểm tra điều kiện, check-in, tổ chức match/lobby, xác thực kết quả, xử lý tranh chấp, chia thưởng và lưu lịch sử; đồng thời có lớp community/social ở phía sau.

### 1.1 Luồng nghiệp vụ end-to-end

```text
USER → GAME ACCOUNT/UID → TOURNAMENT/QUEUE/TIME
→ TEAM MODE: CHỌN ĐỘI (TẠO ĐỘI hoặc THAM GIA ĐỘI)
→ XÁC NHẬN + QUEUE PARTICIPATION HOLD (V)
→ TOURNAMENT TEAM MEMBER ACTIVE → TEAM FORMING/READY
→ COMPETITION ENTRY VALID → QUEUE READY/LOCKED
→ TOURNAMENT CREATED → OPERATOR ASSIGNED → ROSTER LOCK
→ CHECK-IN → MATCH/LOBBY → RESULT/DISPUTE → FINAL
→ PRIZE/COMMISSION → WALLET → ARCHIVE
```

### 1.2 Mục tiêu MVP

- MVP phải chạy được một giải Liên Quân 5v5 16 đội từ đăng ký đến chia thưởng, với một Tournament Operator và captain-assisted hosting ở các vòng sớm.

- MVP hỗ trợ Free Fire Battle Royale một lobby do Operator vận hành để chứng minh engine không bị hard-code theo bracket.

- Các trường hợp bình thường phải tự động; Operator tập trung vào ngoại lệ: no-show, host timeout, lobby lỗi, result conflict, dispute.

- Wallet/ledger và tournament result phải có tính toàn vẹn cao, idempotent và audit được.

- Mobile App phục vụ player/captain; Operator/Admin ưu tiên Web Dashboard.

### 1.3 Ngoài phạm vi MVP ban đầu

- Double elimination phức tạp, round robin/league/season nâng cao

- AI matchmaking/recommendation nâng cao

- Tự động anti-cheat cấp engine nếu không có publisher integration

- Nhiều paid operator cho một giải thường

- Public livestream production studio

- Advanced ranking/Elo toàn nền tảng

- Microservices phân tán từ ngày đầu

## 2. Vai trò người dùng và quyền hạn

| Role | Trách nhiệm chính | Không được phép |
| --- | --- | --- |
| PLAYER | Join queue, check-in, xem room/lobby, báo issue, xem result | Không chat Match Room trừ khi là Captain; không finalize result; không sửa wallet |
| CAPTAIN | Quản team/roster, host khi được chỉ định, chat Match Room, submit/confirm result | Không DQ đối thủ, không finalize official result, không tạo Final lobby nếu Operator-hosted |
| TOURNAMENT_OPERATOR | Vận hành tournament, announcements, no-show flow, lobby Final/single-match, resolve result cấp L1 | Không sửa wallet, prize rule, global ban hoặc unrelated finance |
| MODERATOR | Review appeal/moderation, override theo workflow | Không tự ý sửa ledger |
| FINANCE | Withdrawal, reconciliation, financial review/adjustment workflow | Không thay đổi Tournament Result |
| SYSTEM_ADMIN | Cấu hình game/template/staff/system | Không có API chỉnh balance trực tiếp |
| SYSTEM/WORKER | Scheduled commands, event consumers | Phải đi qua domain guards và audit actor SYSTEM/WORKER |

### 2.1 Quyền theo ngữ cảnh

Quyền không chỉ dựa trên role toàn cục. Ví dụ Operator X chỉ quản lý Tournament Y khi có OperatorAssignment hợp lệ. Đây là RBAC + resource/attribute-based authorization. Mọi command nhạy cảm phải kiểm tra actor, resource, current state, assignment và conflict of interest.

## 3. Kiến trúc domain và nguyên tắc thiết kế

![Diagram](assets/system-specification-v1.4/image1.png)

> Hình 1 – Domain map cấp hệ thống

### 3.1 Domain ownership

| Module | Source of truth | Ví dụ entity |
| --- | --- | --- |
| Identity | Tài khoản/phiên/quyền hồ sơ | User, UserProfile, Session |
| Game | Game/rule/current game identity | Game, GameMode, RuleVersion, GameAccount |
| Team | Team xã hội hiện tại | Team, TeamMember, Invitation |
| Tournament | Trạng thái giải/match/result chính thức | Template, Queue, CompetitionEntry, Tournament, Match, Result, Dispute |
| Operations | Room/lobby/announcement/support/attention | TournamentRoom, MatchRoom, GameLobby, MatchIssue |
| Wallet | V/ledger/fund/prize/commission | Wallet, LedgerEntry, Hold, Tournament Revenue/Fund |
| Payment | Cổng tiền thật/in-out | PaymentIntent, PaymentEvent, Withdrawal |
| Notification | Push/in-app/companion delivery | NotificationEvent, Delivery |
| Media | Media/evidence storage metadata | MediaAsset, MatchEvidence |
| Social/Community | Friend/DM/feed | Friendship, Conversation, Post |
| Moderation | Report/restriction | ModerationCase, UserRestriction |
| Audit/Infra | Audit, outbox, idempotency | AuditLog, OutboxEvent, ProcessedEvent |

### 3.2 Các ranh giới bắt buộc

```text
Current Team ≠ Tournament Roster Snapshot
Current GameAccount ≠ Tournament Identity Snapshot
Queue Entry ≠ Tournament Entry
Result Submission ≠ Canonical Match Result
Match ≠ MatchGame trong BO3/BO5
Match Room ≠ Match State
Wallet Balance Cache ≠ Financial Ledger
Entry Fee Held ≠ Spent / Tournament Revenue
Tournament FINAL ≠ Prize already paid
```

## 4. Game, GameMode, Rule Version và GameAccount

### 4.1 Game và GameMode

Game là danh mục cấp cao (Liên Quân, Free Fire…). GameMode mô tả hình thức cụ thể và participant type. Không được giả định Tournament luôn là team.

| Ví dụ | Participant Type | Format / Result |
| --- | --- | --- |
| Liên Quân Solo 1v1 | SOLO | SINGLE_ELIMINATION / HEAD_TO_HEAD |
| Liên Quân 5v5 | TEAM | SINGLE_ELIMINATION / HEAD_TO_HEAD |
| Free Fire BR Solo | SOLO | BATTLE_ROYALE / PLACEMENT |
| Free Fire BR Squad | TEAM | BATTLE_ROYALE / PLACEMENT |
| Free Fire Clash Squad | TEAM | Bracket / HEAD_TO_HEAD |

### 4.2 Rule Versioning

GameModeRuleVersion là immutable versioned rule. TournamentTemplate tham chiếu một rule version; khi Tournament được tạo phải snapshot rule đó. Game update tạo version mới và chỉ áp dụng cho giải tương lai.

```text
GAME → GAME_MODE → GAME_MODE_RULE_VERSION → TOURNAMENT_TEMPLATE → TOURNAMENT SNAPSHOT
```

### 4.3 GameCapability / Adapter

- player lookup / UID verification

- result API / match history

- custom room API

- spectator/overlay/capture support

- server status

- manual fallback nếu publisher không cung cấp API

### 4.4 GameAccount

UID là identity chính; nickname/IGN chỉ là display. Unique toàn cục theo (game_id, server, UID). Một user có thể có nhiều account cùng game, nhưng một CompetitionEntry chọn một account cụ thể và Tournament snapshot UID/IGN/server.

| Tuyệt đối không yêu cầu hoặc lưu mật khẩu tài khoản game. |
| --- |

## 5. Team, Tournament Roster và CompetitionEntry

### 5.1 Team hiện tại

Team (community/social) là entity lâu dài và mutable. TournamentTeam là đội thi đấu tạm thời thuộc đúng một Queue; hai khái niệm không được dùng thay nhau. Người chơi trong TEAM mode chọn “Tạo đội” hoặc “Tham gia đội”. TournamentTeam có access_type OPEN hoặc PASSWORD_PROTECTED; người tạo là Captain và chỉ trở thành thành viên active sau khi xác nhận + Hold V thành công.

### 5.2 Tournament Roster Snapshot

TournamentRoster/TournamentRosterMember chỉ được snapshot khi TournamentTeam đã đủ số ACTIVE members, mọi required member có Queue Participation Hold hợp lệ và CompetitionEntry trở thành VALID. Sau ROSTER_LOCKED, không sửa trực tiếp UID/IGN/member; mọi thay đổi theo substitution/roster-change policy.

### 5.3 CompetitionEntry abstraction

| Entry type | Owner | Snapshot |
| --- | --- | --- |
| SOLO | User | EntryGameAccountSnapshot |
| TEAM | TournamentTeam | TournamentRoster + RosterMember |

CompetitionEntry là participant registration chung. Với SOLO, Entry có thể được tạo trực tiếp sau eligibility + Hold. Với TEAM, TournamentTeam tồn tại và thay đổi trong giai đoạn registration; khi registration_phase chuyển LOCKING, Backend mới snapshot các Team READY thành CompetitionEntry + TournamentRoster. TournamentEntry là participant thực tế sau khi Queue chuyển thành Tournament.

### 5.4 Reserve/Substitution

Rule cần cấu hình reserve_size, substitute window, max substitutions, prize eligibility và việc player đã thay ra có được quay lại hay không. Các trường này thuộc GameModeRule/Template policy, không hard-code trong Team.

## 6. Tournament Template, Queue, Waitlist và Eligibility

### 6.1 TournamentTemplate

Admin không tạo từng giải thủ công. Template định nghĩa game/mode, participant type, format, operation mode, capacity, entry fee, schedule policy, prize rule, rule version và operational policy. Chỉ template ACTIVE sinh queue.

### 6.2 Queue state

```text
OPEN → VALIDATING → READY → LOCKED → CONVERTED. FULL chỉ là derived flag/count, không phải Queue state.
  ↘ EXPIRED
  ↘ CANCELLED
```

Đối với TEAM mode, team_slots_claimed và ready_team_count là hai chỉ số khác nhau. Không được tạo quá required_entries TournamentTeam active trong một Queue; Team FORMING vẫn giữ một team slot nhưng chưa đủ điều kiện snapshot. CompetitionEntry TEAM chỉ sinh trong LOCKING. Team CANCELLED trả slot trong FORMATION_OPEN; Team chưa đủ ở hard close chuyển EXPIRED và Hold được release.

### 6.3 Eligibility Engine

| Check | Ý nghĩa |
| --- | --- |
| ACCOUNT_ACTIVE | Platform account hợp lệ |
| GAME_ACCOUNT_REQUIRED | Đã chọn UID/account đúng game |
| UID_UNIQUE | UID không trùng trong tournament/queue |
| ROSTER_VALID | Số starter/reserve đúng rule |
| NO_RESTRICTION | Không bị Tournament/Game ban |
| NO_SCHEDULE_CONFLICT | Không trùng giải/match theo policy |
| FEE_HELD | Phí V đã hold đầy đủ |
| TEMPLATE_ACTIVE | Template/rule vẫn sử dụng được |
| GAME_AVAILABLE | Game/server không đang suspended/maintenance theo policy |

### 6.4 Waitlist

State: WAITING → OFFERED → PROMOTED; nhánh DECLINED/EXPIRED/REMOVED. Khuyến nghị MVP: không hold V ngay khi WAITING; khi được OFFERED/PROMOTED mới tạo Hold. Promotion phải hoàn tất eligibility + V hold trước cutoff.

## 7. Tournament & Match State Machines

### 7.1 Tournament State Machine

```text
CREATED → WAITING_OPERATOR → WAITING_APPROVAL → ROSTER_LOCKED
→ CHECK_IN → READY → ACTIVE → PENDING_FINALIZATION
→ FINAL → COMPLETED → ARCHIVED

Exception: PAUSED | CANCELLED | FAILED
```

| State | Ý nghĩa / guard chính |
| --- | --- |
| CREATED | Đã snapshot template/rules/entries |
| WAITING_OPERATOR | Chờ operator assignment confirmed |
| WAITING_APPROVAL | Operator/Admin review |
| ROSTER_LOCKED | Identity/roster lịch sử đã khóa |
| CHECK_IN | Mở tournament check-in |
| READY | Đủ participant hợp lệ sau check-in/waitlist |
| ACTIVE | Entry Hold captured; fund lock; matches operational |
| PENDING_FINALIZATION | Final match xong, đang chờ dispute/final validation |
| FINAL | Winner/placement immutable trực tiếp; cho phép payout event |
| COMPLETED | Prize distribution created/completed + operator duties done |
| ARCHIVED | Read-only historical package |

### 7.2 Match State Machine

![Diagram](assets/system-specification-v1.4/image2.png)

> Hình 2 – Match lifecycle chính

Advancement chỉ xảy ra khi Match FINAL. RESULT_PENDING/PROVISIONAL/DISPUTED tuyệt đối không advance bracket.

### 7.3 Command-only transition

```text
Không UPDATE status tùy ý.
StartMatchCommand → authorization → state guard → aggregate.start() → repository.save() → outbox.
Các aggregate critical có version để optimistic locking.
```

## 8. Bracket, Scheduling, Check-in, No-show và Operator

### 8.1 Bracket dependency graph

Các match cùng round chạy song song. Match sau chỉ phụ thuộc parent match của nó, không chờ toàn round. MatchSlot source: DIRECT_ENTRY hoặc MATCH_RESULT(WINNER/LOSER).

```text
M01 winner ─┐
            ├→ M09
M02 winner ─┘

M03 winner ─┐
            ├→ M10
M04 winner ─┘
```

### 8.2 Scheduling

Template có schedule_type FIXED/TIME_WINDOW/FLEXIBLE; check_in_before, grace_period, match_window, expected duration và buffer. scheduled_at(match)=max(round earliest_start, dependency_ready_at) theo policy. BO1/BO3/BO5 ảnh hưởng expected duration.

### 8.3 Tournament vs Match Check-in

Tournament check-in xác nhận participant có mặt cho giải; Match check-in/Ready xác nhận sẵn sàng cho trận cụ thể. Không gộp hai khái niệm.

### 8.4 No-show protocol

```text
REGISTERED → CHECK_IN_OPEN → MISSING → NOTIFIED
→ CONTACT ATTEMPT 1 → 2 → 3 → GRACE_EXPIRED
→ NO_SHOW / DISQUALIFIED
```

Operator ghi log từng attempt. DQ chỉ được enable sau khi policy đủ điều kiện. NO_SHOW mặc định refund=0. Nếu participant chủ động late-withdraw thì không cần chuỗi gọi.

### 8.5 Operator assignment

MVP một primary Tournament Operator. Assignment: ASSIGNED → CONFIRMED → CHECKED_IN → ACTIVE → COMPLETED; nhánh DECLINED/NO_SHOW/CANCELLED. Backup operator hỗ trợ khi primary không check-in. Conflict of interest phải chặn operator là participant/captain hoặc team liên quan.

## 9. Match Room, Lobby, Result, Evidence, Dispute và Appeal

### 9.1 Liên Quân captain-assisted

Round16/QF/SF dùng CAPTAIN_HOSTED. Mỗi Match Room gồm 10 player + 1 Operator. Chỉ Captain A, Captain B và Operator được chat; 8 player còn lại read-only nhưng có structured actions như check-in/report issue/evidence.

### 9.2 Host fallback

```text
HOST_ASSIGNED → ACCEPTED → ROOM_CREATED
     ↘ TIMEOUT → BACKUP_HOST
                    ↘ TIMEOUT → OPERATOR_REQUIRED
```

### 9.3 Final

Final sử dụng OPERATOR_HOSTED: Operator tạo lobby, publish credentials, verify roster, start/monitor/finalize operational flow. Captain vẫn submit evidence/result nhưng không có Create Lobby permission.

### 9.4 Result model

| Object | Ý nghĩa |
| --- | --- |
| ResultSubmission | Khai báo append-only của captain/operator |
| MatchEvidence | Ảnh/video/screen record/system log liên kết match/submission |
| MatchResult | Canonical official result duy nhất của Match |
| BattleRoyaleResult | Placement/kills/score per entry cho BR |
| Dispute/Decision | Workflow tranh chấp và quyết định append-only |

### 9.5 Head-to-head verification

```text
Captain A submit ─┐
                  compare → MATCHED → PROVISIONAL → dispute window → FINAL
Captain B submit ─┘

Mismatch → RESULT_CONFLICT → DISPUTED → Operator decision → PROVISIONAL/appeal window → FINAL
```

### 9.6 Evidence & retention

Screenshot là bằng chứng, không phải “truth”. Evidence lưu private, signed access, type/size validation và retention. Recording optional, user consent, local temporary mặc định; chỉ upload đoạn cần thiết khi dispute.

### 9.7 Appeal

L1 Operator xử dispute. Appeal lên Moderator; người đã ra quyết định L1 không được xét appeal của chính mình. Sau FINAL nếu cần sửa phải dùng ResultCorrection/compensating workflow và audit, không rewrite lịch sử.

## 10. Wallet, Payment, Tournament Fund, Prize và Withdrawal

### 10.1 Quy ước V

| Quy ước sản phẩm hiện tại: 1 V = 1.000 VND. Tỷ lệ thuộc CurrencyConfig/version, không hard-code khắp backend. |
| --- |

### 10.2 Wallet balances

```text
AVAILABLE → tiền có thể chi
HELD → đã giữ cho entry, chưa chi
PENDING_WITHDRAW → đang chờ rút

Financial source of truth = LEDGER_ENTRY
WALLET_BALANCE chỉ là materialized/cache balance.
```

### 10.3 Entry fee lifecycle

```text
Team create/join thành công:
USER_AVAILABLE → USER_HELD (Queue Participation Hold, keyed by user + queue)

Đổi Team trong cùng Queue:
Hold giữ nguyên; chỉ atomic transfer membership, không refund rồi hold lại

Rời giải:
USER_HELD → USER_AVAILABLE

Team chưa đủ được cứu trong CONSOLIDATION trước hard deadline; sau hard deadline Team EXPIRED và Hold được RELEASED:
Hold vẫn ACTIVE, user → TEAM_MEMBER/FORMING (trong CONSOLIDATION); sau hard close incomplete team EXPIRED và participation Hold RELEASED
Nếu hết registration window vẫn chưa có Team:
USER_HELD → USER_AVAILABLE

Tournament starts:
USER_HELD → TOURNAMENT_FUND / allocations theo policy
```

### 10.4 Ledger

Mọi transaction có debit/credit cân bằng. Completed transaction không mutate/delete. Sai sót dùng reversal/refund/adjustment. Operator/Admin không có API SetBalance.

### 10.5 Tournament Fund

Entry capture tạo Tournament Revenue và phân thành Prize Allocation / Operating Allocation / Platform Allocation / Penalty-Refund Allocation. Commission lấy từ Operating Allocation, không lấy Prize Allocation. Fund SETTLED khi toàn bộ lượng V được phân bổ hợp lệ và remaining=0.

### 10.6 Team prize split

Prize team chia cho TournamentRosterMember có is_prize_eligible=true, không trả toàn bộ cho Captain. Ví dụ 400V/5 = 80V/người. Remainder policy phải cấu hình rõ, không random.

### 10.7 Top-up / Withdrawal

PaymentIntent snapshot v_amount, vnd_amount, currency config và provider reference. Webhook phải verify signature + event ID unique + expected amount/state. Withdrawal chuyển AVAILABLE → PENDING_WITHDRAW trước khi gọi payout provider; success thì settle, failure thì compensating transaction quay về AVAILABLE.

### 10.8 Financial invariants

- available/held/pending không âm

- không Hold nếu available < fee

- Captured Hold không Release; chỉ Refund

- Tournament Fund không âm

- Prize payout chỉ khi Tournament FINAL và không blocking dispute

- Duplicate final event không được trả thưởng hai lần

- Operator commission một assignment tối đa một canonical commission

- Completed ledger transaction append-only

## 11. Tournament Operations, Notification, Realtime và Mobile Companion

### 11.1 Tournament Room

Official operational room, không phải group chat. Player đọc announcement/participants/bracket/result và thực hiện structured actions. Operator/authorized staff post announcement. Critical announcement có read receipt.

### 11.2 Match Room

Room scope theo Match. LQ early rounds: CAPTAINS_OPERATOR. Free Fire BR: OPERATOR_ONLY. Room archive read-only sau match, không reuse cho round sau.

### 11.3 Lobby credentials

Room code/password không được để trôi trong chat, push preview, logs hoặc analytics. Lưu encrypted-at-rest, endpoint riêng chỉ participant/assigned staff được xem, expire/hide sau match.

### 11.4 Notification priority

| Priority | Kênh mặc định | Ví dụ |
| --- | --- | --- |
| NORMAL | In-app | Bracket cập nhật |
| IMPORTANT | In-app + Push | Check-in mở |
| CRITICAL | In-app + Push + Companion/Live Activity nếu có | Còn 5 phút check-in; Room ID thay đổi |

### 11.5 Realtime

WebSocket channels: user:{id}, tournament:{id}, match:{id}, conversation:{id}; authorization khi subscribe. Realtime chỉ là delivery; reconnect phải GET current resource vì PostgreSQL/domain là source of truth.

### 11.6 Mobile Companion

Android có bubble/overlay khi user cấp quyền; iOS dùng Push/Live Activity/Dynamic Island/deep-link. Companion chỉ là remote UI gọi backend commands, không tự xử business state. Overlay không phải eligibility requirement mặc định.

### 11.7 Offline

App cache critical match info và có Offline Outbox cho issue/result/evidence metadata phù hợp. Các action authority cao như Finalize/DQ/Override không chạy offline.

## 12. Social, Community và Moderation

### 12.1 Social

Friendship, block, Direct Message và Team social tách khỏi Tournament communication. Block ngăn friend/DM/invite nhưng không phá official Match Room nếu hai người bị ghép đấu.

### 12.2 Community

Post types: NORMAL, TEAM_RECRUITMENT, LOOKING_FOR_TEAM, TOURNAMENT_NEWS, TOURNAMENT_RESULT, LIVE_STREAM. Tournament FINAL có thể tự tạo official champion post qua event.

### 12.3 Moderation

```text
REPORT → MODERATION_CASE → REVIEW → ACTION / NO VIOLATION
Restriction scopes: CHAT | COMMUNITY | TOURNAMENT | GAME | PLATFORM
```

Community Report không thay thế Tournament Dispute. Vi phạm community thông thường không được tự động tịch thu Wallet hay thay đổi result.

### 12.4 Account deletion/history

Delete/deactivate user ẩn social/profile theo policy nhưng không phá roster snapshot, match result, prize/accounting và audit. Team disband cũng không xóa lịch sử tournament.

## 13. System Architecture tổng thể

![Diagram](assets/system-specification-v1.4/image3.png)

> Hình 3 – Kiến trúc triển khai logic

### 13.1 Quyết định kiến trúc

| Khuyến nghị MVP: Modular Monolith + Event-Driven Architecture. Không microservices từ ngày đầu. |
| --- |

Các module có boundary như microservice nhưng chạy trong một application/database cluster để đơn giản transaction, debug và DevOps. Khi traffic/risk đủ lớn có thể tách Notification, Community, Wallet/Payment, Tournament lần lượt.

### 13.2 Storage

| Thành phần | Vai trò |
| --- | --- |
| PostgreSQL | Source of truth: identity, tournament, wallet, payment, audit |
| Redis | Cache, rate limit, short-lived locks, presence, Pub/Sub |
| Object Storage | Avatar/logo/community media/evidence/recording |
| Outbox table + Worker | Reliable domain event delivery |
| Realtime Gateway | WebSocket fan-out, channel auth, presence |

### 13.3 Transactional Outbox

```text
Trong cùng DB transaction:
UPDATE tournament SET state='FINAL' ...
INSERT infra.outbox_event(event_type='TOURNAMENT_FINALIZED', ...)
COMMIT

Worker publish sau commit; consumer idempotent bằng processed_event.
```

### 13.4 Critical vs non-critical

Critical: Identity, Tournament, Operations, Wallet, Payment, Realtime Match. Non-critical/degradable: Feed, likes, recommendations, profile statistics. Khi quá tải phải ưu tiên check-in/lobby/result/wallet trước community.

### 13.5 External adapters

- GameAdapter: verifyPlayer/fetchProfile/verifyResult/createLobby/serverStatus theo capability

- PaymentProviderAdapter: createPayment/verifyWebhook/queryTransaction/requestPayout

- Notification adapter: push providers; domain không biết FCM/APNs trực tiếp

- Media adapter: signed upload/read URLs, processing/scanning

## 14. API Contract v1

### 14.1 Convention

```text
Base: /api/v1
Authorization: Bearer <access_token>
Mutation critical: Idempotency-Key + X-Request-Id
Response success: { success, data, meta.request_id }
Response error: { success:false, error:{code,message,details}, meta }
```

### 14.2 HTTP/error conventions

200/201/202/204 cho success; 400 malformed; 401 auth; 403 authorization; 404 resource; 409 conflict/version/idempotency; 422 business rule; 429 rate limit. Frontend phải xử theo error.code, không parse message.

### 14.3 Endpoint inventory P0/P1

| Method | Path | Actor | Purpose |
| --- | --- | --- | --- |
| POST | /auth/register | Public | Đăng ký |
| POST | /auth/login | Public | Đăng nhập |
| POST | /auth/refresh | Session | Rotate token |
| GET | /users/me | Player | Current profile |
| GET | /games | Public | Danh sách game |
| GET | /games/{id}/modes | Public | Game modes |
| POST | /users/me/game-accounts | Player | Link UID |
| POST | /game-accounts/{id}/verify | Player | Verify account |
| POST | /teams | Player | Tạo team |
| POST | /teams/{id}/invitations | Captain/Vice | Mời member |
| POST | /teams/{id}/transfer-captain | Captain | Chuyển captain |
| GET | /tournament-templates | Player | Discovery |
| GET | /queues/{id} | Player | Queue detail |
| POST | /queues/{id}/eligibility-check | Player/Captain | Preview eligibility |
| POST | /queues/{id}/entries/solo | Player | Join solo + Hold |
| POST | /entries/{id}/withdraw | Owner/Captain | Withdraw theo policy |
| GET | /tournaments/{id} | Participant/Public scoped | Tournament detail |
| GET | /tournaments/{id}/bracket | Public/Participant | Bracket |
| POST | /tournaments/{id}/check-in | Participant | Tournament check-in |
| GET | /matches/{id} | Participant/Staff | Match detail |
| POST | /matches/{id}/check-in | Participant | Match check-in |
| POST | /matches/{id}/ready | Captain/Participant policy | Ready |
| POST | /matches/{id}/lobby | Assigned Host/Operator | Create lobby |
| GET | /matches/{id}/lobby/credentials | Participant/Assigned Staff | Protected credentials |
| POST | /matches/{id}/lobby/confirm | Opponent Captain | Confirm lobby/settings/roster |
| POST | /matches/{id}/issues | Participant | Report issue |
| POST | /matches/{id}/result-submissions | Captain/Authorized | Submit immutable result |
| POST | /matches/{id}/disputes | Participant | Open dispute |
| POST | /operator/matches/{id}/resolve-result | Assigned Operator | Resolve conflict |
| POST | /operator/tournament-entries/{id}/disqualify | Assigned Operator | DQ with guards |
| POST | /operator/tournaments/{id}/finalize | Assigned Operator/System | Finalize tournament guards |
| GET | /wallet | User | Wallet balances |
| GET | /wallet/transactions | User | History |
| POST | /payments/top-up-intents | User | Create top-up |
| POST | /withdrawals | User | Request withdrawal |
| POST | /media/uploads | Authorized | Signed upload |
| POST | /media/uploads/{id}/complete | Authorized | Verify complete |
| GET | /notifications | User | Notifications |
| GET | /operator/tournaments/{id}/dashboard | Assigned Operator | Dashboard |
| GET | /operator/tournaments/{id}/attention | Assigned Operator | Exception queue |
| POST | /admin/tournament-templates | Admin | Template config |
| POST | /admin/tournaments/{id}/operator-assignments | Admin/System | Assign operator |
| GET | /queues/{id}/teams | Player | Danh sách đội đã tạo; access_type/status/member_count/can_join |
| POST | /queues/{id}/teams | Player | Tạo TournamentTeam + Hold V + Captain membership atomic |
| POST | /queues/{id}/teams/{teamId}/join | Player | Join OPEN team + Hold V atomic |
| POST | /queues/{id}/teams/{teamId}/join-password | Player | Verify password và join protected team |
| POST | /queues/{id}/team-transfer | Player | Atomic transfer sang đội khác, reuse Participation Hold |
| POST | /queues/{id}/withdraw | Player | Rời giải, rời đội và release Participation Hold |
| GET | /queues/{id}/participation/me | Player | Membership/Hold/status canonical |
| POST | /queues/{id}/teams/{teamId}/cancel | Captain/System | Cancel team theo policy; release slot; xử lý members |

### 14.4 API security rules

- Không tin user_id trong body nếu lấy được từ token

- Dedicated command endpoints thay vì mass-update entity

- Resource-level authorization cho từng match/tournament/evidence

- Lobby password endpoint riêng, không trả trong Match Detail mặc định

- Critical mutations idempotent; critical aggregates trả version

- OpenAPI 3.x là contract source of truth và generate client types

## 15. Source Code Structure v1

### 15.1 Monorepo

```text
tournament-platform/
├── apps/
│   ├── api/  worker/  realtime/
│   ├── player-mobile/  operator-web/  admin-web/
├── modules/
│   ├── identity/ game/ team/ tournament/
│   ├── tournament-operations/ wallet/ payment/
│   ├── notification/ social/ community/ moderation/ media/ audit/
├── shared/
├── infrastructure/
├── database/
├── tests/
└── docs/
```

### 15.2 Module layering

```text
presentation → application → domain
infrastructure implements ports/repositories defined by domain/application

domain MUST NOT import HTTP framework, PostgreSQL ORM, Redis, Firebase, payment SDK.
```

### 15.3 Tournament module example

```text
modules/tournament/
├── domain/
│   ├── aggregates/ entities/ value-objects/ policies/ events/ errors/ repositories/
├── application/
│   ├── commands/ queries/ handlers/ dto/ ports/
├── infrastructure/
│   ├── persistence/ repositories/ adapters/
└── presentation/
    ├── http/ realtime/
```

### 15.4 Aggregate behavior

```text
match.start()
match.submitResult()
match.finalize()
tournament.lockRoster()
wallet.captureHold()

Không có generic setState("FINAL") hoặc CommonUtils.updateStatus().
```

### 15.5 Testing directories

```text
tests/
├── unit/
├── integration/
├── contract/
├── e2e/
└── load/
```

## 16. PostgreSQL Physical Schema v1

### 16.1 Schema-per-domain

```text
identity | game | team | tournament | operation
wallet | payment | notification | media
social | community | moderation | audit | infra
```

### 16.2 Data types

| Loại | PostgreSQL | Ghi chú |
| --- | --- | --- |
| ID | UUID | App có thể sinh UUIDv7; DB vẫn UUID |
| V/VND | BIGINT | Không FLOAT/DOUBLE |
| Time | TIMESTAMPTZ | Lưu UTC/offset-aware, UI convert timezone |
| Dynamic snapshot/policy | JSONB | Không lạm dụng cho relational core |
| State code | VARCHAR + CHECK | Dễ migration hơn DB ENUM cứng |
| Version | BIGINT | Optimistic locking |

### 16.3 Bảng P0 và constraint trọng yếu

| Table | Key physical constraints |
| --- | --- |
| identity.users | username/email/phone unique; account status/version |
| game.game_account | unique(game, coalesce(server), UID); one primary/account/game/user |
| team.team_member | one active member/team/user; one active captain/team |
| tournament.tournament_queue | template + queue_number unique; Queue state + registration_phase; version |
| tournament.competition_entry | SOLO owner = user; TEAM source = tournament_team; unique participation/queue guards |
| tournament.tournament_roster_member | unique roster/user and roster/UID |
| tournament.tournament_game_identity | unique tournament/server/UID |
| tournament.matches | unique tournament/match_number; state/version |
| tournament.match_slot | source DIRECT_ENTRY XOR MATCH_RESULT |
| tournament.match_result | unique match_id canonical result |
| operation.operator_assignment | one active primary operator/tournament |
| operation.game_lobby | one lobby/match; encrypted password |
| wallet.wallet | one wallet/user |
| wallet.wallet_balance | nonnegative available/held/pending; version |
| wallet.queue_participation_hold | one active participation hold per user+queue |
| wallet.tournament_fund | one fund/tournament |
| wallet.operator_commission | one canonical commission/assignment |
| payment.payment_event | unique provider + provider_event_id |
| infra.outbox_event | reliable async event |
| infra.processed_event | consumer + event id unique |
| infra.idempotency_record | actor + operation + key unique |
| audit.audit_log | append-only sensitive history |
| tournament.tournament_team | queue FK; slot_number; captain; access_type OPEN\|PASSWORD_PROTECTED; password_hash nullable; member_limit; state/version; active slot uniqueness |
| tournament.tournament_team_member | team/user/game_account; ACTIVE membership; role CAPTAIN\|MEMBER\|SUBSTITUTE; unique active user per queue enforced transaction/constraint strategy |
| tournament.queue_participation | user+queue lifecycle: TEAM_MEMBER\|READY\|WITHDRAWN\|EXPIRED; one active participation per user/queue |

### 16.4 Representative DDL

```text
CREATE TABLE wallet.wallet_balance (
  wallet_id UUID PRIMARY KEY REFERENCES wallet.wallet(wallet_id),
  available_amount BIGINT NOT NULL DEFAULT 0,
  held_amount BIGINT NOT NULL DEFAULT 0,
  pending_withdraw_amount BIGINT NOT NULL DEFAULT 0,
  version BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (available_amount >= 0 AND held_amount >= 0 AND pending_withdraw_amount >= 0)
);

CREATE UNIQUE INDEX uq_tournament_game_uid
ON tournament.tournament_game_identity(
  tournament_id, COALESCE(server_code,''), game_uid
);

CREATE UNIQUE INDEX uq_match_active_host
ON operation.host_assignment(match_id)
WHERE state IN ('ASSIGNED','ACCEPTED','ROOM_CREATED');
```

### 16.5 Migration order

```text
001 extensions/schemas
010 identity
020 game
030 team
040 tournament config/queue/entry/roster
050 tournament/match/result/dispute
060 operation/operator/rooms/lobby/issues
070 media
080 wallet/ledger/hold/fund/prize
090 payment
100 notification
110 infra outbox/idempotency
120 audit
130 social/community/moderation
900 cross-schema foreign keys
```

### 16.6 Database invariants vs application invariants

DB enforce trực tiếp: unique UID, one canonical result, one fund/tournament, one active captain, owner XOR, nonnegative balance, duplicate webhook. Application + transaction enforce: debit=credit, fund allocations total, roster size, operator conflict, tournament FINAL guards, waitlist ordering, no-show policy, exactly-once business effects.

## 17. Sequence Diagrams P0

### 17.1 Join Queue + Hold V

![Diagram](assets/system-specification-v1.4/image4.png)

> Hình 4 – Atomic Join Queue / Wallet Hold

SOLO Join Queue: một DB transaction lock Queue, final eligibility, WalletBalance, tạo WalletTransaction+Ledger+ParticipationHold, CompetitionEntry+snapshot và Outbox; fail bất kỳ bước nào → rollback. TEAM mode dùng TournamentTeam trong registration và chỉ tạo CompetitionEntry tại LOCKING.

### 17.2 TEAM participation per-user Hold

```text
Player chọn Tạo đội hoặc Tham gia đội. Create/Join chỉ commit khi QueueParticipationHold thành công; TournamentTeamMember mới ACTIVE sau commit. Team đủ required_players + eligibility pass → READY; CompetitionEntry chỉ sinh khi registration_phase=LOCKING. Player đổi đội bằng atomic transfer và reuse Hold. Soft deadline chuyển sang CONSOLIDATION để gom người; hard deadline chuyển LOCKING, Team thiếu/ACTION_REQUIRED → EXPIRED và ParticipationHold được RELEASED.
```

### 17.3 Queue full → Tournament

```text
Hard close → registration LOCKING → validate READY TournamentTeams → create CompetitionEntries → Queue VALIDATING
guards pass → READY → LOCKED
Create Tournament + snapshots + TournamentEntries + identities + room
Queue → CONVERTED
TOURNAMENT_CREATED event → operator scheduler/notification/analytics
```

### 17.4 Tournament Start

```text
READY + operator/check-in/roster guards
→ one critical transaction:
Capture all Queue Participation Holds → create Tournament Revenue allocations
Tournament ACTIVE → create/generate matches → outbox
COMMIT
```

### 17.5 Match result conflict

```text
A submit result
B submit different result
→ submissions CONFLICTED
→ Match DISPUTED
→ Attention Event + Dispute
→ Operator views evidence/issues
→ DisputeDecision + canonical MatchResult + Audit
→ Match FINAL → bracket advance
```

### 17.6 Final → Prize

```text
Final Match FINAL → PENDING_FINALIZATION → dispute window
No unresolved dispute → Tournament FINAL + TOURNAMENT_FINALIZED outbox
Wallet consumer idempotent:
PrizeDistribution + PrizeRecipients + ledger payouts + commission + platform allocation
Fund → SETTLED
```

## 18. Security Model & Threat Model

### 18.1 Baseline

Security baseline: OWASP ASVS 5.x mindset, OWASP API Security Top 10, NIST SP 800-63-4. Các module tài chính/staff áp dụng kiểm soát nghiêm hơn consumer/social.

### 18.2 Authentication

- Password hash dùng Argon2id hoặc scheme hiện đại; không SHA/MD5 trực tiếp

- Access token ngắn hạn + rotating refresh token + token family reuse detection

- Staff Operator/Moderator/Finance/Admin bắt buộc MFA; ưu tiên passkey/WebAuthn, fallback TOTP

- Step-up auth cho withdrawal account, rút V, thay password, staff privilege, financial adjustment

### 18.3 Authorization

RBAC + resource/attribute authorization. BOLA test bắt buộc: participant Match A không được xem lobby/evidence của Match B. DTO allow-list chống mass assignment. Frontend không bao giờ gửi event kiểu MATCH_FINALIZED để backend tin trực tiếp.

### 18.4 Financial security

- Wallet spend dùng row lock/version; không double spend

- Ledger append-only; compensating transaction

- Webhook signature + event id + amount/reference validation

- Payout/withdraw/refund idempotent

- Maker-checker cho exceptional adjustment

- Finance role tách Tournament Operator/Admin

### 18.5 Sensitive data/media

- Lobby password/withdrawal identifier encrypted-at-rest; key ngoài DB

- Không log token/password/lobby password/payment secrets

- Evidence private bucket + signed short-lived URL

- Upload size/MIME/content validation; random storage key; malware scanning khi phù hợp

- PII principle: tournament snapshot không copy phone/email

### 18.6 Security threat register

| Threat | Impact | Priority | Primary controls |
| --- | --- | --- | --- |
| Account takeover | Identity + Wallet loss | Critical | MFA/passkey, token rotation, rate limits, session revocation |
| Admin takeover | Platform compromise | Critical | Mandatory MFA, least privilege, step-up, audit |
| Double payout / double spend | Financial loss | Critical | Ledger, row lock, idempotency, unique keys |
| Forged payment webhook | Financial loss | Critical | Signature, event dedupe, amount/reference checks |
| Result manipulation | Tournament integrity | Critical | 2-side submission, evidence, operator/mod workflow, audit |
| BOLA / secret leak | PII/lobby/evidence exposure | Critical | Resource authorization, dedicated credential endpoint |
| Malicious upload | Storage/backend risk | High | Signed upload, MIME/size validation, scanning, private storage |
| Queue bot abuse | Tournament disruption | High | Wallet hold, rate limit, account/device risk |
| Operator abuse | Integrity | High | Scoped assignment, conflict check, audit, appeal |
| Community spam | User safety | Medium/High | Rate limit, block/report/moderation |

### 18.7 Security gates before Alpha

- TLS/WSS

- strong password hashing/token rotation

- resource-level auth

- rate limits

- idempotency

- ledger integrity

- webhook verification

- private evidence/lobby secret protection

- least-privilege DB roles

- secrets management

- security/audit logging

- upload limits & validation

## 19. Non-functional requirements & vận hành

### 19.1 Reliability

- Core state stored PostgreSQL; Redis failure không mất tournament/wallet

- Outbox retries side effects; notification failure không rollback result

- Workers retry-safe, idempotent; dead-letter cho lỗi lặp

- Critical scheduled actions server-side, không dựa mobile timer

### 19.2 Observability

Structured logs với request_id, correlation_id, actor, module, resource, duration; metrics cho queue fill/no-show/dispute/payout/worker lag; tracing cho flow nhiều module; health /live và /ready.

### 19.3 Backup & DR

- Automated PostgreSQL backup + point-in-time recovery

- Object storage versioning/retention phù hợp

- Backup encrypted + access logged

- Restore test định kỳ

- RPO/RTO định nghĩa theo tier; financial/tournament/audit ưu tiên cao

### 19.4 Performance/scaling

API stateless, scale horizontally. WebSocket gateway scale qua Redis Pub/Sub/event transport. PostgreSQL primary trước, read replica khi cần. Không partition sớm; theo dõi high-volume tables như ledger/audit/notification/message/outbox.

### 19.5 Privacy/retention

| Data class | Retention intent |
| --- | --- |
| Tournament core/history | Long-term/immutable accounting history |
| Lobby password | Hide/delete access shortly after match |
| Match chat/support | Policy-defined |
| Evidence screenshot | Dispute retention |
| Full recording | Short retention by default |
| Financial ledger/audit | Long retention subject to policy/legal |
| Community content | User/moderation lifecycle |

## 20. Test Strategy

### 20.1 Test layers

| Layer | Mục tiêu |
| --- | --- |
| Domain unit | State guards, policy, bracket/result/wallet invariants không DB |
| Application | Use case/handler với fake repository/ports |
| Integration | PostgreSQL constraints, transaction, concurrency, outbox/ledger |
| Contract | OpenAPI == implementation; generated client compatibility |
| E2E | End-to-end tournament golden/failure paths |
| Load | Queue spike, realtime match, worker backlog, read-heavy bracket/feed |
| Security | BOLA, mass assignment, auth/token, upload, payment/wallet attack cases |

### 20.2 P0 business scenarios

1. Liên Quân 16 team normal end-to-end.

2. Tạo/tham gia TournamentTeam: Hold fail không tăng member_count; Team password sai; race slot thành viên cuối; expiry warnings; atomic transfer giữ nguyên Hold; CONSOLIDATION trước hard close; hard close release Hold của Team không đủ.

3. Hai user tranh slot queue cuối.

4. Waitlist thay participant trước start.

5. Operator decline/no-show → backup/reassign.

6. Tournament check-in missing → 3 contact attempts → DQ no refund.

7. Captain host timeout → opponent backup → operator required.

8. Hai captain submit cùng result → auto-final.

9. Hai captain submit khác → dispute/operator decision.

10. Disconnect/remake theo rule.

11. Final operator-hosted.

12. Free Fire 13 squad one-lobby result/dispute/final.

13. Tournament/system cancellation trước và sau fee capture.

14. Tournament FINAL event duplicate → payout exactly once.

15. Payment webhook duplicate/forged/changed amount.

16. Withdrawal success/failure/retry.

17. Backend/Redis/notification failure recovery.

### 20.3 Financial invariant tests

- Debit == Credit per transaction

- No negative available

- Captured hold cannot release

- Prize total <= prize allocation

- Fund settled with remaining zero

- No duplicate commission/payout

- Rollback leaves no orphan Entry/Hold

## 21. MVP Development Roadmap / Vertical Slices

Khuyến nghị xây theo vertical slice, không hoàn thành từng module cô lập rồi mới ghép. Mỗi slice phải chạy end-to-end trên staging và có migration/API/tests tương ứng.

| Phase | Vertical slice | Kết quả kiểm chứng |
| --- | --- | --- |
| 0 – Foundation | Monorepo, CI, PostgreSQL schemas, Redis, outbox, auth skeleton, logging | Build/deploy staging, migrations, health checks |
| 1 – Identity/Game/Wallet Core | Login, GameAccount, fake V wallet/ledger, Template/Queue discovery | User có UID + V và xem queue |
| 2 – Registration | Team Selection + Participation Hold: create/list/join OPEN/PASSWORD team, atomic Hold, team capacity, member slot race | Create/join chỉ thành công khi Hold thành công; team count/member count đúng khi concurrency |
| 3 – Tournament Core | Create tournament, operator assignment, roster lock, check-in/no-show, bracket | 16-team tournament chuẩn bị và ACTIVE |
| 4 – Match Operations | Match Room, captain host, lobby, ready, realtime, issues | Round 16 chạy song song |
| 5 – Result/Dispute | Result submissions, auto verify, conflict, operator decision, advancement | Bracket đi đến Final đúng |
| 6 – Final/Wallet Settlement | Operator-hosted Final, finalization, prize split, commission, fund settle | Liên Quân end-to-end hoàn chỉnh |
| 7 – Payment/Withdrawal | Provider adapter, top-up webhook, withdrawal/reconciliation/risk | V in/out production-ready sau compliance review |
| 8 – Free Fire BR | Single-match managed, placement result | Chứng minh engine multi-format |
| 9 – Social/Community | Friend/DM/team recruitment/feed/moderation | Ecosystem community sau core |
| 10 – Hardening | Load/security/DR/observability/UX polish | Beta/Production gate |

### 21.1 Alpha exit criteria

- Một giải Liên Quân 16 đội chạy end-to-end trên staging/sandbox

- No-show/result conflict/captain host fail được xử lý đúng

- Ledger balance/reconciliation tests pass

- No duplicate payout trong retry/crash simulations

- Operator Dashboard đủ vận hành ngoại lệ

- Critical security authorization tests pass

- Backup restore và outage runbook được thử

## 22. Open Decisions & cấu hình cần khóa trước Production

| Chủ đề | Khuyến nghị hiện tại / cần quyết định |
| --- | --- |
| Reserve fee | Xác định reserve có đóng entry fee không; cấu hình per template |
| Prize eligibility reserve | is_prize_eligible snapshot; cần rule cụ thể starter/substitute |
| Substitution | Window, max count, return-to-game, approval actor |
| Waitlist payment | Khuyến nghị hold khi OFFERED/PROMOTED, không hold suốt WAITING |
| Late withdrawal | Mặc định sau lock 0% refund; cấu hình RefundPolicy |
| Disconnect/remake | Decision table theo game/rule version; mốc started_at rõ |
| Result submit timeout | Một bên không submit → PENDING_OPERATOR_REVIEW |
| Appeal SLA | Deadline và cấp L2/L3 cần cấu hình |
| BR scoring | Formula versioned trong GameModeRule/Template snapshot |
| Queue cutoff | Không đủ người: cancel/reschedule/transfer; cấu hình template |
| Operator commission | MVP FIXED amount; replacement/no-show policy |
| Age/privacy | Feature eligibility/guardian/legal review trước public rollout |
| Real money compliance | Payment/withdrawal/KYC/tax/legal provider review trước Production |
| Phone contact | MVP scoped access + audit; tương lai masked calling |
| Recording | Optional, consent; retention/upload policy theo game/platform |

## 23. Definition of Done cho feature/module

Một feature không được coi là hoàn thành chỉ vì endpoint trả 200 hoặc UI chạy được. DoD tối thiểu:

- Domain rule/state transition được định nghĩa và test.

- Authorization/resource scope đã kiểm tra.

- Request validation + stable error codes.

- Idempotency/concurrency strategy cho mutation critical.

- Database migration + constraints/indexes cần thiết.

- Outbox/domain events nếu có side effects.

- Audit cho staff/finance/sensitive actions.

- Unit + integration + contract test; E2E nếu nằm trong golden path.

- Logging/metrics/tracing tối thiểu.

- Failure/retry/dependency-down behavior được xác định.

- Documentation/OpenAPI cập nhật.

- Security/privacy review nếu dùng PII, tiền, evidence hoặc privileged role.

## 24. Phụ lục

### 24.1 Core enums/states

| Domain | Values chính |
| --- | --- |
| Tournament | CREATED, WAITING_OPERATOR, WAITING_APPROVAL, ROSTER_LOCKED, CHECK_IN, READY, ACTIVE, PAUSED, PENDING_FINALIZATION, FINAL, COMPLETED, ARCHIVED, CANCELLED, FAILED |
| Match | CREATED, WAITING_PARTICIPANTS, CHECK_IN, PREPARING, READY, PLAYING, PAUSED, RESULT_PENDING, PROVISIONAL, DISPUTED, FINAL, ARCHIVED, CANCELLED, FAILED |
| Queue | OPEN, VALIDATING, READY, LOCKED, EXPIRED, CANCELLED, CONVERTED |
| Waitlist | WAITING, OFFERED, PROMOTED, DECLINED, EXPIRED, REMOVED |
| Wallet Hold | ACTIVE, CAPTURED, RELEASED |
| Payment Intent | CREATED, WAITING_PAYMENT, PROCESSING, SUCCESS, EXPIRED, FAILED, CANCELLED |
| Operator Assignment | ASSIGNED, CONFIRMED, CHECKED_IN, ACTIVE, COMPLETED, DECLINED, NO_SHOW, CANCELLED |
| Dispute | OPEN, UNDER_REVIEW, RESOLVED, REJECTED, APPEALED, CLOSED |
| TournamentTeam | FORMING, ACTION_REQUIRED, READY, LOCKED, EXPIRED, CANCELLED |
| QueueParticipation | TEAM_MEMBER, READY, WITHDRAWN, EXPIRED |
| Team access_type | OPEN, PASSWORD_PROTECTED |

### 24.2 Domain events P0

```text
ENTRY_REGISTERED
QUEUE_FILLED
TOURNAMENT_CREATED
TOURNAMENT_APPROVED
TOURNAMENT_CHECKIN_OPENED
ENTRY_NO_SHOW
TOURNAMENT_STARTED
MATCH_CREATED
MATCH_STARTED
RESULT_SUBMITTED
RESULT_CONFLICT
MATCH_FINALIZED
TOURNAMENT_FINALIZED
TOURNAMENT_CANCELLED

Financial/Integration:
PAYMENT_SUCCEEDED
ENTRY_FEE_HELD / CAPTURED / RELEASED
PRIZE_DISTRIBUTION_CREATED / PRIZE_PAID
OPERATOR_COMMISSION_EARNED
WITHDRAWAL_REQUESTED / COMPLETED
TEAM_CREATED
TEAM_MEMBER_JOINED
TEAM_STATE_CHANGED
TEAM_MEMBER_TRANSFERRED
TEAM_EXPIRY_WARNING
TEAM_EXPIRED
QUEUE_PARTICIPATION_WITHDRAWN
REGISTRATION_PHASE_CHANGED
```

### 24.3 Error codes tiêu biểu

```text
AUTH_INVALID_TOKEN
AUTH_STEP_UP_REQUIRED
GAME_ACCOUNT_DUPLICATE_UID
GAME_ACCOUNT_INVALID_UID
TEAM_NOT_CAPTAIN
ROSTER_SIZE_INVALID
QUEUE_FULL
ENTRY_ALREADY_EXISTS
ENTRY_WITHDRAWAL_NOT_ALLOWED
INSUFFICIENT_V_BALANCE
CHECKIN_NOT_OPEN
CHECKIN_CLOSED
MATCH_INVALID_STATE
MATCH_ROOM_CHAT_FORBIDDEN
RESULT_CONFLICT
DISPUTE_WINDOW_EXPIRED
RESOURCE_VERSION_CONFLICT
IDEMPOTENCY_KEY_REUSED
WITHDRAWAL_LIMIT_EXCEEDED
PAYMENT_SIGNATURE_INVALID
TEAM_CAPACITY_REACHED
TEAM_FULL
TEAM_PASSWORD_INVALID
ALREADY_IN_TOURNAMENT_TEAM
TARGET_TEAM_FULL
TEAM_TRANSFER_NOT_ALLOWED
TEAM_EXPIRED
REGISTRATION_CLOSED
PARTICIPATION_HOLD_REQUIRED
```

### 24.4 Glossary

| Thuật ngữ | Định nghĩa |
| --- | --- |
| CompetitionEntry | Đăng ký participant vào Queue; solo hoặc team |
| TournamentEntry | Participant thực tế đã được snapshot vào Tournament |
| TournamentRoster | Snapshot team roster cho một entry/tournament |
| Match Room | Không gian vận hành một match, tách Social Chat |
| Tournament Room | Không gian announcement/check-in/official operations toàn giải |
| Game Lobby | Phòng custom trong game, có credentials |
| Hold | V bị giữ nhưng chưa được capture/spent |
| Tournament Fund | Ledger-owned quỹ của một Tournament |
| Canonical MatchResult | Kết quả chính thức duy nhất của Match |
| Outbox | Bảng reliable event trong cùng DB transaction |
| Idempotency | Retry cùng business request không tạo effect lần hai |
| State Version | Optimistic concurrency version của aggregate |
| TournamentTeam | Đội thi đấu tạm thời thuộc một Queue; khác Team/Clan cộng đồng lâu dài. |
| Queue Participation Hold | Khoản V giữ theo user + queue; tái sử dụng khi đổi TournamentTeam trong cùng Queue. |
| EXPIRED | Hard close đã qua; user không còn Team và Participation Hold được release theo policy. |
| Consolidation Window | Khoảng từ soft deadline đến hard deadline: không tạo Team mới, nhưng vẫn cho Join/Transfer/Withdraw để gom các Team thiếu người. |

### 24.5 Tài liệu tham chiếu kỹ thuật

Security baseline tham khảo: OWASP ASVS 5.x; OWASP API Security Top 10 (2023); NIST SP 800-63-4. API contract nên được materialize thành OpenAPI 3.x và version-control cùng source code.

## 25. Checklist để đội phát triển bắt đầu

1. Tạo monorepo và CI pipeline theo Source Code Structure.

2. Tạo PostgreSQL schemas/migrations baseline; bật pgcrypto/citext nếu sử dụng.

3. Triển khai Shared Kernel: ID, Clock, DomainEvent, AggregateRoot, Result/Error, UnitOfWork.

4. Triển khai Identity/Auth + resource authorization skeleton.

5. Triển khai Game/GameAccount/RuleVersion và seed Liên Quân 5v5.

6. Triển khai Wallet/Ledger trước khi Join Queue.

7. Triển khai QueueTerms/QueueTeamSlot/TournamentTeam/QueueParticipationHold + RegistrationPhase; CompetitionEntry TEAM chỉ snapshot tại LOCKING.

8. Triển khai Tournament/Bracket/Match aggregates và state machines.

9. Triển khai Operator/Operations/Room/Realtime/Notification.

10. Triển khai Result/Evidence/Dispute + Finalization.

11. Triển khai Prize/Commission + end-to-end Liên Quân sandbox.

12. Sau golden path mới tích hợp payment thật/withdrawal và Free Fire BR.

13. Sau core ổn định mới mở rộng Social/Community/Moderation.

14. Trước Production thực hiện security/load/backup restore/compliance review.

| Điểm dừng thiết kế: tài liệu này đủ để tạo backlog kỹ thuật, migrations, OpenAPI và skeleton code. Các open decisions ở mục 22 phải được chuyển thành configuration/policy hoặc được Product khóa trước khi feature tương ứng lên Production. |
| --- |

## 26. Team Selection, Membership & Transfer – v1.2 aligned

> Contract fingerprint: TEAM-FORMATION-CONTRACT-1.2 / 2026-10-09. Phần này mô tả UX/member lifecycle và phải đọc cùng mục 27 Architecture Freeze v1.2.

### 26.1 Luồng TEAM chính thức

```text
GAME → GAME MODE → TOURNAMENT/QUEUE/TIME → CHỌN ĐỘI
├─ TẠO ĐỘI: OPEN hoặc PASSWORD_PROTECTED
└─ THAM GIA ĐỘI: chọn một đội đã tạo còn chỗ
→ XÁC NHẬN → HOLD V THÀNH CÔNG → MEMBER ACTIVE
→ đủ required_players + eligibility → Team READY → chờ registration LOCKING → CompetitionEntry snapshot
→ đủ required_entries VALID → Queue READY/LOCKED → Tournament
```

- Mỗi TournamentTeam active chiếm một trong required_entries team slots; khi active_team_count đạt capacity thì không cho tạo đội mới.

- Team chưa đủ người vẫn hiển thị sáng nếu can_join=true; Team đủ người/đóng/expired hiển thị disabled/mờ theo backend flags.

- OPEN join trực tiếp; PASSWORD_PROTECTED yêu cầu mật khẩu đội. Backend chỉ lưu password_hash và rate-limit thử mật khẩu.

- Member chỉ được tính vào member_count sau khi xác nhận và Queue Participation Hold thành công. Payment/Hold fail thì team không đổi.

### 26.2 Participation Hold và chuyển đội

```text
Participation Hold = USER + QUEUE, không gắn cứng vào Team hiện tại.
TRANSFER_TEAM thành công: old team -1, target team +1, Hold giữ nguyên.
TRANSFER_TEAM thất bại: old team, target team và Wallet đều không đổi.
WITHDRAW_FROM_QUEUE: rời team/giải + release Hold.
```

- Khi user chọn “Rời đội để chọn đội khác”, frontend chỉ mở danh sách; membership cũ vẫn giữ cho đến lúc target team được chọn và backend commit atomic transfer.

- Nếu target team vừa FULL hoặc password sai, user vẫn ở team cũ.

- Sau ROSTER_LOCKED/registration close, transfer thường bị chặn; thay đổi phải theo substitution/withdrawal policy.

### 26.3 Cảnh báo hết hạn và Consolidation

```text
Ví dụ configurable warnings: T-30 IMPORTANT, T-15 IMPORTANT, T-5 CRITICAL.
Chỉ gửi khi Team FORMING/ACTION_REQUIRED và chưa READY.
Soft deadline: FORMATION_OPEN → CONSOLIDATION; không tạo Team mới, vẫn Join/Transfer/Withdraw.
Hard deadline: CONSOLIDATION → LOCKING; Team chưa READY → EXPIRED, release ParticipationHold và không còn rescue window sau deadline.
User chọn team mới → reuse Hold.
User chọn bỏ giải hoặc đến registration close vẫn teamless → release Hold.
```

- Thông báo phải nói rõ số member hiện tại, deadline, hành động “Rủ đồng đội”, “Chọn đội khác”, “Tiếp tục chờ”.

- Khi Team READY, hủy các warning chưa gửi.

- Không tự động đẩy member sang Team khác; user chủ động chọn.

### 26.4 Invariants P0

- active TournamentTeam count <= Queue required_entries.

- TournamentTeam member_count <= member_limit.

- Một user không có hai active TournamentTeam memberships trong cùng Queue.

- Một user có tối đa một active Queue Participation Hold cho cùng Queue.

- Member ACTIVE ⇒ Participation Hold ACTIVE (trừ các policy miễn phí rõ ràng).

- Team READY ⇒ đủ required_players ACTIVE members, Hold hợp lệ và eligibility pass; FULL chỉ là derived member_count.

- Team READY ⇒ mọi required member eligible + Hold active. CompetitionEntry TEAM chỉ được tạo trong registration LOCKING.

- Atomic transfer là all-or-nothing và không tạo refund/hold mới.

- Team EXPIRED/CANCELLED trả team slot. Trước LOCKING chưa có CompetitionEntry TEAM để phải suspend; sau LOCKING roster đã snapshot và thay đổi theo policy riêng.

- Tournament chỉ được tạo/READY khi LOCKING đã tạo đủ CompetitionEntry hợp lệ từ các TournamentTeam READY.

### 26.5 API/Realtime contract bổ sung

| Nhóm | Contract |
| --- | --- |
| Team list | GET /queues/{id}/teams trả status, access_type, member_count, member_limit, can_join, can_create_team, registration_phase + soft/hard deadlines. |
| Create | POST /queues/{id}/teams; server lock Queue + wallet; create Team/Captain membership/Hold atomic. |
| Join | POST join OPEN hoặc join-password; lock target team + wallet; success mới tăng count. |
| Transfer | POST /queues/{id}/team-transfer; server suy source team từ current membership; client chỉ gửi target_team_id + optional password. |
| Withdraw | POST /queues/{id}/withdraw; release Hold và rời giải. |
| Realtime | TEAM_CREATED, TEAM_MEMBER_JOINED, TEAM_MEMBER_TRANSFERRED, TEAM_CAPTAIN_CHANGED, TEAM_STATE_CHANGED, REGISTRATION_PHASE_CHANGED, TEAM_EXPIRY_WARNING, TEAM_EXPIRED; client refetch canonical DTO sau reconnect. |

### 26.6 Timeline mẫu

```text
17:00  FORMATION_OPEN
18:20  Soft deadline → CONSOLIDATION (disable Create Team; keep Join/Transfer/Withdraw)
18:30  Hard deadline → LOCKING; incomplete/ACTION_REQUIRED teams EXPIRED + Holds RELEASED
18:35  Tournament check-in opens (nếu Queue/Tournament validation pass)
18:50  Check-in closes
19:00  Tournament starts; eligible Holds capture
```

## 27. Architecture Freeze - System Resolution v1.2

Phần này thay thế mọi mô tả v1.1 mâu thuẫn về Team Formation, Queue, Hold, CompetitionEntry, Match Result và finance. Khi có khác biệt, quy tắc tại mục 27 là nguồn chuẩn.

### 27.1 Boundary đăng ký TEAM

```text
Queue / QueueTerms
  ↓
TournamentTeam (mutable formation)
  ↓
QueueParticipationHold (User + Queue)
  ↓
Registration LOCKING
  ↓
CompetitionEntry + TournamentRoster snapshot (stable)
```

- TournamentTeam quản lý việc gom người, captain, OPEN/PASSWORD_PROTECTED, member_count và eligibility trong thời gian đăng ký.

- QueueParticipationHold là cam kết tài chính của User với Queue; không gắn cứng với đội hiện tại.

- TEAM CompetitionEntry không được tạo khi đội vừa đủ người. Nó chỉ sinh ở giai đoạn LOCKING từ TournamentTeam READY.

- Sau khi CompetitionEntry/TournamentRoster được snapshot, Tournament Core không còn phụ thuộc các thao tác create/join/transfer của Team Formation.

### 27.2 Registration Phase và deadline

| Phase | Cho phép | Không cho phép / mục tiêu |
| --- | --- | --- |
| FORMATION_OPEN | Create Team, Join, Transfer, Withdraw, đổi access | Gom đội tự do; team slot còn trống mới được Create |
| CONSOLIDATION | Join, Transfer, Withdraw | Không Create Team mới; gom người từ đội thiếu sang đội gần đủ |
| LOCKING | Backend validation/snapshot | Cấm Create/Join/Leave/Transfer/đổi access |
| CLOSED | Read-only registration | Chỉ các workflow Tournament/Operations tiếp tục |

- Soft deadline chuyển FORMATION_OPEN → CONSOLIDATION.

- Hard deadline chuyển CONSOLIDATION → LOCKING. Team chưa đủ hoặc ACTION_REQUIRED không khắc phục kịp sẽ EXPIRED và Hold được RELEASED.

- Không còn rescue window sau hard deadline; CONSOLIDATION chính là khoảng thời gian cứu/gom đội.

- Deadline, warning offset và server time là authoritative ở backend; notification failure không thay đổi deadline.

### 27.3 Team Slot và TournamentTeam

| Object | State / rule |
| --- | --- |
| QueueTeamSlot | AVAILABLE → CLAIMED → LOCKED; tạo sẵn theo required_entries |
| TournamentTeam | FORMING, ACTION_REQUIRED, READY, LOCKED, EXPIRED, CANCELLED |
| access_type | OPEN hoặc PASSWORD_PROTECTED; không dùng LOCKED làm access type |
| Captain | Creator mặc định; nếu captain rời và còn member, chuyển cho ACTIVE member có joined_at sớm nhất |
| Cancel | Captain chỉ cancel đơn phương khi là member duy nhất; team 0 member auto-cancel |

- Không cho Captain kick tùy ý một member đã Hold V trong MVP.

- Team READY khi đủ required ACTIVE members, mỗi member có Hold hợp lệ và eligibility pass. member_count==limit chỉ là derived full flag.

- Nếu đủ người nhưng có UID/restriction/schedule lỗi, Team chuyển ACTION_REQUIRED thay vì READY.

- Tên TournamentTeam nên unique case-insensitive trong Queue để Operator dễ phân biệt.

### 27.4 Create / Join / Transfer / Withdraw

```text
CREATE/JOIN
Lock slot/team → eligibility → accept QueueTerms → lock wallet → create/reuse Hold → membership ACTIVE → commit

TRANSFER
Lock source+target theo deterministic team_id order → validate target/password → move membership → no wallet change → commit

WITHDRAW
Lock team+membership+hold → remove membership → HELD→AVAILABLE → commit
```

- Transfer không gọi leave trước. Nếu target full/password sai/race fail thì user vẫn ở đội cũ.

- Lock source/target theo thứ tự deterministic để giảm deadlock khi hai user chuyển chéo đội.

- Một User chỉ có một active QueueParticipationHold cho mỗi Queue.

- Đội PASSWORD_PROTECTED lưu password_hash; password không được trả về API, log hoặc deep link.

### 27.5 QueueTerms và GameAccount snapshot

- Queue snapshot Entry Fee, Prize, refund/no-show, roster rule, schedule, GameModeRuleVersion và financial allocation ngay khi Queue được tạo/mở.

- QueueTerms immutable sau khi registration mở; Admin sửa Template chỉ áp dụng Queue tương lai.

- Mỗi Create/Join phải lưu TermsAcceptance(user, queue, terms_version, accepted_at).

- UID/IGN/server/verification snapshot tại thời điểm participation thành công. Đổi UID trong FORMATION/CONSOLIDATION phải qua explicit command + revalidation.

### 27.6 Queue state và insufficient teams

```text
Queue state: OPEN → VALIDATING → READY → LOCKED → CONVERTED
Exceptions: CANCELLED / EXPIRED
FULL = derived counts, không phải state.
```

- Hiển thị riêng team_slots_claimed và ready_team_count.

- Ở LOCKING, backend expire team không hợp lệ, release Hold, snapshot Team READY thành CompetitionEntry/TournamentRoster rồi mới chuyển Queue VALIDATING.

- Alpha Liên Quân: required_entries=16, minimum_entries_to_run=16, allow_bye=false. Thiếu đội sau hard close → CANCEL_REFUND hoặc RESCHEDULE theo QueueTerms.

- TEAM Waitlist hoãn khỏi MVP; SOLO có thể tiếp tục dùng Waitlist.

### 27.7 Match Result finality

```text
PLAYING → RESULT_PENDING → PROVISIONAL → FINAL
                         ↘ DISPUTED ↗
```

- Hai submission khớp chỉ tạo PROVISIONAL result, không FINAL ngay.

- Mỗi Match có short dispute window cấu hình trong Rule/Template. Chỉ sau khi hết window và không blocking dispute mới FINAL.

- Chỉ Match FINAL mới resolve WINNER_OF_MATCH/LOSER_OF_MATCH và advance bracket.

- Nếu một captain không submit trước deadline: notification → Operator Attention → operator/API verification workflow.

- Standard appeal phải kết thúc trước dependent Match start; sau finality boundary chỉ Exceptional Incident Workflow được phép.

- Khuyến nghị append-only MatchResultRecord + pointer CurrentResult thay vì rewrite FINAL result.

### 27.8 Check-in, no-show và captain

- Tournament check-in và Match check-in là hai cấp riêng; check-in theo từng Player, Captain không check-in thay.

- GameModeRule có required_players và minimum_players_to_start. Alpha Liên Quân: 5/5; thiếu sau grace → team no-show DQ.

- Nếu Captain vắng nhưng Team vẫn đủ điều kiện, gán Acting Captain cho Match theo deterministic rule.

- Host fallback: Captain A → Acting Captain A → Captain B → Acting Captain B → Operator. Final theo rule Operator-hosted.

- Reserve/Substitute tắt ở Alpha đầu (reserve_size=0) để giảm complexity; thiết kế policy riêng ở phase sau.

### 27.9 Operator model

| Entity/State | Quy tắc |
| --- | --- |
| operator_profile | Hồ sơ staff/operator |
| operator_game_qualification | Game/mode/level đủ điều kiện |
| operator_availability | Khung giờ khả dụng và conflict |
| assignment | OFFERED → CONFIRMED → CHECKED_IN → ACTIVE → COMPLETED; exceptions DECLINED/NO_SHOW/CANCELLED |
| parallel load | Template cấu hình max_parallel_matches hoặc wave_size |

- Operator NO_SHOW → backup assignment; nếu không có backup thì Tournament DELAYED/PAUSED, không auto-start.

### 27.10 Financial model v1.2

```text
Create/Join Team: AVAILABLE → HELD
Transfer Team: no wallet movement
Withdraw / incomplete team at hard close / system cancel pre-start: HELD → AVAILABLE
Tournament Start: HELD → CAPTURED → Tournament Revenue
Tournament Revenue → Prize Allocation + Operating Allocation + Platform Allocation + Penalty/Refund Allocation
```

- Operator Commission chỉ debit Operating Allocation.

- No-show/late-withdraw forfeiture đi theo Penalty/Operating policy đã snapshot, không tự tăng Prize.

- Prize remainder chia deterministic cho recipient đầu theo stable roster order để tổng payout đúng tuyệt đối.

- Reconciliation job kiểm tra Ledger debit=credit, WalletBalance projection, fund allocations, payouts, provider/withdrawal trạng thái; mismatch tạo FINANCE_ATTENTION, không auto sửa.

### 27.11 API Contract v1.2 - TEAM/Operations additions

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /queues/{queueId}/terms | QueueTerms snapshot + terms_version + deadlines/server_now |
| GET | /queues/{queueId}/teams | Team list + can_create_team/can_join/can_transfer_to |
| POST | /queues/{queueId}/teams | Create TournamentTeam + Terms acceptance + Hold |
| POST | /queues/{queueId}/teams/{teamId}/join | Join OPEN team + Hold |
| POST | /queues/{queueId}/teams/{teamId}/join-password | Join PASSWORD_PROTECTED team |
| POST | /queues/{queueId}/team-transfer | Atomic team transfer; reuse Hold |
| POST | /queues/{queueId}/withdraw | Leave queue + release Hold |
| POST | /teams/{teamId}/change-access | OPEN ↔ PASSWORD_PROTECTED when phase allows |
| POST | /teams/{teamId}/transfer-captain | Transfer captain |
| POST | /teams/{teamId}/cancel | Only when cancellation guard passes |
| POST | /operator/assignments/{id}/confirm | Confirm assignment |
| POST | /operator/assignments/{id}/check-in | Operator check-in |
| POST | /operator/tournament-entries/{id}/contact-attempts | No-show contact log |
| GET | /moderation/appeals | Moderator L2 work queue |
| POST | /moderation/disputes/{id}/decision | L2 appeal decision |

### 27.12 Event Registry v1.2

| Event | Producer | Consumer / intent |
| --- | --- | --- |
| TEAM_CREATED.v1 | Tournament | Realtime/Notification |
| TEAM_MEMBER_JOINED.v1 | Tournament | Realtime |
| TEAM_MEMBER_TRANSFERRED.v1 | Tournament | Realtime |
| TEAM_CAPTAIN_CHANGED.v1 | Tournament | Realtime/Notification |
| TEAM_STATE_CHANGED.v1 | Tournament | Realtime |
| REGISTRATION_PHASE_CHANGED.v1 | Tournament | Realtime/Notification |
| TEAM_EXPIRY_WARNING.v1 | Scheduler/Tournament | Notification |
| TEAM_EXPIRED.v1 | Tournament | Wallet/Notification/Realtime |
| MATCH_RESULT_PROVISIONAL.v1 | Tournament | Realtime/Notification |
| MATCH_FINALIZED.v1 | Tournament | Bracket/Operations/Notification |
| TOURNAMENT_FINALIZED.v1 | Tournament | Wallet/Community/Notification |

- Mọi event có event_version, aggregate_id, aggregate_version. Client bỏ stale version và refetch REST khi phát hiện version gap.

### 27.13 MVP scope freeze

- Alpha đầu dùng Sandbox/Fake V; chưa bật real-money withdrawal.

- Không Reserve/Substitute, Team Waitlist, AI/rank matchmaking, advanced reschedule hoặc full Community feed trong core Alpha.

- Alpha Liên Quân yêu cầu đủ 16 Team READY trước hard close; chưa dùng BYE.

- Các tính năng deferred vẫn giữ extension point trong Rule/Template nhưng không làm tăng complexity của core flow.

### 27.14 Stable Core acceptance

```text
16 Team Slots → Create/Join → Hold → Transfer → Consolidation → Hard Lock → CompetitionEntry snapshot → Tournament → Operator → Check-in/No-show → R16/QF/SF/Final → PROVISIONAL → Dispute Window → FINAL → Prize/Commission → Ledger Settled
```

- Phải test race slot đội cuối và member slot cuối.

- Phải test transfer chéo/deadlock, target vừa full, duplicate idempotent request.

- Phải test worker retry/duplicate final event không double payout.

- Phải test notification fail không thay deadline/state.

- Phải test một captain không submit result, result conflict và Operator no-show.

## 28. Frontend Platform, Visual Design & AI Development Tooling

> Frontend Visual Contract: FRONTEND-VISUAL-CONTRACT-1.0 / 2026-10-10. Phần này chuẩn hóa nền tảng client, phong cách giao diện và cách AI coding agent được phép hỗ trợ implementation. Nó không thay đổi business authority đã khóa ở mục 27.

### 28.1 Frontend platform strategy

- Player Mobile dùng Flutter + Dart, một codebase cho Android và iOS. Giai đoạn Alpha phát triển/test chính trên Android; build/sign iOS cuối cùng cần macOS + Xcode.

- Operator Web và Admin Web là web dashboard riêng, ưu tiên desktop/responsive. Khuyến nghị baseline: Next.js/React + TypeScript; cả hai chỉ consume API/realtime contract, không chứa business authority.

- Backend API/Worker/Realtime chạy độc lập với Flutter. Client không tự quyết wallet, eligibility, queue phase, result finality, bracket advancement hoặc authorization.

### 28.2 Player Mobile technology baseline

| Hạng mục | Baseline khuyến nghị | Mục đích |
| --- | --- | --- |
| Framework | Flutter + Dart | Android/iOS shared codebase |
| State | Riverpod | Predictable feature/client state |
| HTTP | Dio | REST client, interceptor, timeout/error mapping |
| Navigation | go_router | Typed/declarative route flow |
| Secure storage | flutter_secure_storage | Refresh/access token material theo policy |
| Realtime | WebSocket client | Tournament/Team/Match events + resync |
| Interactive motion | Rive | Game-like stateful animation/interactive assets |
| Packaged animation | Lottie (optional) | Loading/success/victory micro-sequences |
| Dev environment | VS Code + Codex; Android Studio SDK/Emulator | Code + AI agent + Android runtime/toolchain |

### 28.3 Visual design direction - Game/Esports

- Phong cách chính: Futuristic Esports / Game UI, Dark Neon, 3D Layered Cards, Dynamic Lighting, Glass/Metallic Surfaces và rich motion.

- Màu sắc phải nổi bật nhưng hài hòa: nền tối sâu; 1-2 accent chính/màn hình; electric blue/purple/cyan/magenta dùng có kiểm soát; success/warning/danger giữ semantic nhất quán.

- Ưu tiên chiều sâu bằng gradient, layered shadow, highlight, blur, perspective, parallax nhẹ và shader; không bắt buộc 3D engine thật cho mọi màn.

- Không dùng phong cách SaaS/dashboard phẳng, generic card grid hoặc neon dày đặc làm giảm khả năng đọc. Game feel phải phục vụ hierarchy và trạng thái nghiệp vụ.

- Các màn trọng tâm cần game feel cao: Home hero/event, Tournament Detail, Team Selection, Tournament Room, Match Room, Result/Victory và Prize.

### 28.4 Motion, loading và performance rules

```text
LEVEL 1 - Micro interaction: tap/press/card/status
LEVEL 2 - Screen transition: tournament/team/wallet
LEVEL 3 - Game event: match start/ready/victory/prize
```

- Animation mạnh chỉ dùng tại state transition quan trọng; background motion phải nhẹ, bounded và có fallback để không làm hao pin hoặc gây giật.

- Loading ưu tiên game-like loader, energy ring, shimmer/skeleton hoặc Rive animation nhưng luôn có text trạng thái nếu tác vụ kéo dài.

- Target UI mượt trên thiết bị tầm trung; tránh blur/shader/particle không giới hạn. Profile performance trên Android emulator + thiết bị thật trước khi merge feature giàu hiệu ứng.

- Hỗ trợ reduced-motion/accessibility fallback; trạng thái không được truyền đạt chỉ bằng màu hoặc animation.

### 28.5 Core visual component language

| Component | Game-style behavior | Business constraint |
| --- | --- | --- |
| TournamentCard | Hero art, depth, status glow, animated CTA | Status/CTA lấy capability từ API |
| TeamCard | Layered card, member slots, OPEN/PASSWORD badge | can_join authoritative từ backend |
| Primary CTA | Raised/beveled, press-depth, controlled glow | Disabled theo capability/error state |
| StatusBadge | Semantic color + icon + text | Không chỉ dựa màu |
| Countdown | Energy/progress treatment ở critical phase | server_now/deadline là authority |
| Loader/Skeleton | Shimmer/Rive/game emblem | Không che lỗi/timeout |
| Match VS panel | Symmetric teams, versus emblem, ready lighting | PROVISIONAL/FINAL phải phân biệt rõ |

### 28.6 AI Agent skill stack

- Ưu tiên Flutter official agent skills/plugins và Dart official skills cho coding conventions/tooling.

- UI/UX Pro Max và Game UI Design có thể dùng như reference skills bổ sung cho visual/UX; phải review nội dung, license và script trước khi cài.

- Dự án phải có custom skill authoritative: .agents/skills/tournament-game-ui/SKILL.md. Skill này khóa visual direction, component rules, motion rules và Flutter-specific implementation conventions của Tournament Platform.

- Third-party skill không được tự ý thay System Specification/OpenAPI/event registry. Nếu skill mâu thuẫn tài liệu dự án, tài liệu dự án thắng.

- Pin version/commit của external skills khi dùng trong team; không chạy script không review và không đưa secret/token vào prompt/skill files.

### 28.7 Custom Tournament Game UI skill structure

```text
TournamentPlatform/
└── .agents/skills/tournament-game-ui/
    ├── SKILL.md
    └── references/
        ├── colors.md
        ├── typography.md
        ├── motion.md
        ├── components.md
        ├── game-ui-style.md
        └── flutter-guidelines.md
```

### 28.8 Codex/AI implementation workflow

- Agent phải đọc System Specification + Frontend Work Package + OpenAPI/Event Registry + custom Tournament Game UI skill trước feature implementation.

- Không giao prompt “xây toàn bộ app”. Chia theo Vertical Slice; mỗi slice có contract, mock/fixture, implementation, test và visual QA.

- AI không được invent endpoint, enum, wallet calculation hoặc state transition. Field mới phải đi qua CCR/OpenAPI trước.

- Mỗi UI feature cần visual QA trên Android emulator và ít nhất một device class thực; trạng thái loading/empty/error/offline/reconnect phải được review cùng happy path.

- Screenshot/video QA không được lộ token, lobby password, PII hoặc evidence private.

## 29. Monorepo & Repository Architecture

> Repository Architecture Contract: REPOSITORY-ARCHITECTURE-CONTRACT-1.0 / 2026-10-10. Phần này khóa boundary thư mục cấp repository để Backend, Mobile, Operator Web, Admin Web, Worker, Realtime và tài liệu dùng cùng một cấu trúc. Không tạo dependency vòng hoặc import xuyên boundary chỉ vì file nằm cùng monorepo.

### 29.1 Monorepo root structure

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
│   ├── docker/
│   ├── local/
│   └── monitoring/
├── scripts/
├── .agents/skills/tournament-game-ui/
├── .github/workflows/
├── .env.example
├── CODEX.md
├── README.md
└── .gitignore
```

| Path | Trách nhiệm | Owner chính |
| --- | --- | --- |
| apps/player_mobile | Flutter/Dart Player App cho Android/iOS | Frontend |
| apps/api | NestJS HTTP API, domain/application transactions | Backend |
| apps/worker | Outbox consumer, scheduler, deadline/result/payout/reconciliation jobs | Backend |
| apps/realtime | WebSocket gateway, subscription auth, semantic event fan-out | Backend/Shared |
| apps/operator_web | Web vận hành Tournament/Match/Attention | Frontend |
| apps/admin_web | Admin/Moderator/Finance dashboard | Frontend |
| packages | Generated/shared contracts và TS tooling, không chứa business authority | Shared |
| database | Migration, seed, fixture có version | Backend |
| docs | OpenAPI/Event Registry/ADR/architecture/security source artifacts | Shared |
| tests | Cross-app E2E/contract/failure scenarios | Shared |
| infra | Local/dev/monitoring/container infrastructure | Backend/Platform |
| .agents | Project-authoritative AI skills/rules | Shared |

### 29.2 Player Mobile structure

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

- Player Mobile target chính là Android/iOS. linux/macos/web/windows do Flutter generator tạo có thể để tạm nhưng không nằm trong release scope; có thể dọn sau khi CI/release pipeline ổn.

- features chia theo business capability; core chứa cross-cutting client infrastructure. Không đặt wallet/result/eligibility authority trong Flutter.

- Generated API client/model phải sinh từ docs/api/openapi.yaml; không sửa generated model thủ công.

### 29.3 API modular structure

```text
apps/api/src/
├── main.ts
├── app.module.ts
├── modules/
│   ├── identity/
│   ├── game/
│   ├── team/
│   ├── tournament/
│   ├── tournament-operations/
│   ├── wallet/
│   ├── payment/
│   ├── notification/
│   ├── media/
│   ├── moderation/
│   └── audit/
├── shared/
│   ├── auth/
│   ├── database/
│   ├── events/
│   ├── errors/
│   ├── idempotency/
│   └── observability/
└── infrastructure/
    ├── postgres/
    ├── redis/
    ├── storage/
    └── messaging/
```

```text
modules/<module>/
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

- Không tổ chức toàn backend bằng các thư mục global controllers/services/repositories. Boundary cấp một phải là business module.

- Domain không phụ thuộc NestJS/PostgreSQL/Redis. Infrastructure implement application/domain ports; Presentation gọi Application.

- Module chỉ giao tiếp qua public application interface/event; không import repository/table nội bộ của module khác.

### 29.4 Worker and Realtime applications

```text
apps/worker/src/
├── main.ts
├── consumers/
├── jobs/
├── schedulers/
└── shared/

apps/realtime/src/
├── main.ts
├── gateways/
├── auth/
├── subscriptions/
└── shared/
```

- Worker xử các tác vụ không nên chạy trong HTTP transaction: outbox delivery, team warnings/deadlines, provisional result finalization, prize payout, reconciliation và retryable integrations.

- Realtime chỉ fan-out semantic events/notifications; không trở thành source of truth và không tự mutate business state.

- API/Worker/Realtime dùng chung domain/application contracts bằng package/library nội bộ có kiểm soát; không copy business logic thành ba phiên bản khác nhau.

### 29.5 Admin Web and Operator Web structure

```text
apps/admin_web/src/
├── app/
├── features/
├── components/
├── lib/
└── styles/

apps/operator_web/src/
├── app/
├── features/
├── components/
├── lib/
└── styles/
```

- Admin Web và Operator Web là hai deployable riêng dù có thể reuse generated API contracts/design tokens. Quyền phải được backend authorize theo resource/assignment.

- Admin Web phục vụ Games/Templates/Queues/Tournaments/Operators/Moderation/Finance/Audit/System Settings.

- Operator Web phục vụ Assignment/Check-in/Attention/Tournament Room/Match Room/Lobby/No-show/Result/Evidence/Announcement.

### 29.6 Shared contracts, database and test boundaries

- docs/api/openapi.yaml là source of truth API; packages/api-contracts chứa code generated cho TypeScript. Flutter generate Dart client từ cùng OpenAPI thay vì dùng TypeScript package.

- docs/events/event-registry.yaml là source of truth event schema/version; packages/event-contracts chỉ là generated/shared representation.

- database/migrations phải có thứ tự version rõ và thuộc owner module; migration không được âm thầm sửa dữ liệu lịch sử tài chính/result.

- tests/e2e chạy luồng xuyên app; integration test module/infrastructure; contract test kiểm OpenAPI/event; failure test race/retry/idempotency/outage.

- infra và scripts không chứa business rule. Secret không commit vào repository; dùng .env.example và secret management theo môi trường.

### 29.7 Dependency and repository rules

```text
Allowed:
Client → OpenAPI/Realtime Contract → API/Realtime
Presentation → Application → Domain
Infrastructure → implements Domain/Application ports
Worker → application commands/ports
Realtime → authenticated subscriptions + committed events

Forbidden:
Frontend → Database
Module A → Module B internal table/repository
Realtime → canonical state mutation bypassing API/Application
Worker → direct balance/result rewrite
Third-party AI skill → architecture/business contract override
```

- Không tạo hàng trăm file rỗng trước khi feature tồn tại. Chỉ tạo boundary folders cấp cao; chi tiết được tạo theo Vertical Slice.

- Mỗi app có README ngắn về local run/test/env. Root README mô tả bootstrap toàn monorepo.

- Root CODEX.md khóa source-of-truth order, architecture boundary, generated-code rules và AI guardrails cho toàn repository.

### 29.8 VSL-00 repository bootstrap gate

- Root folders apps, packages, database, docs, tests, infra, scripts, .agents, .github tồn tại và có owner rõ.

- apps/player_mobile chạy được trên Android Emulator; apps/api có health endpoint và test; worker/realtime có bootstrap tối thiểu hoặc placeholder README nếu chưa active.

- OpenAPI/Event Registry paths được tạo trước khi VSL business đầu tiên phát sinh contract.

- CI tối thiểu lint/test/build theo app thay đổi; không bắt build iOS trên Windows.

- Repository Architecture Contract được review trước khi merge thay đổi boundary lớn.
