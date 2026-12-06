TOURNAMENT PLATFORM

BACKEND DEVELOPER<br>WORK PACKAGE

Implementation Specification • Domain Contracts • API • Events • Data • Workers • Security • Tests

| Thuộc tính | Giá trị |
| --- | --- |
| Phiên bản | 2.5 — Live Operations Backend Implementation Baseline |
| Ngày | 17/10/2026 |
| Nguồn nghiệp vụ | Tournament_Platform_System_Specification_v2.5 |
| Trạng thái | Backend Engineering Source of Truth |
| Kiến trúc | NestJS + TypeScript • Modular Monolith • PostgreSQL • Redis • Outbox/Worker • REST/WebSocket |
| Mục tiêu | Đủ chi tiết để một backend developer mới có thể triển khai mà không phải tự suy đoán business rule. |

| BACKEND AUTHORITY | Frontend/Realtime không có business authority. PostgreSQL + domain/application layer là canonical source of truth. Mọi mutation nhạy cảm phải đi qua authorization, invariant guard, transaction, idempotency và audit phù hợp. |
| --- | --- |

| PRODUCTION MONEY | MVP/Alpha dùng sandbox V. Real-money entry/payout giữ OFF ở server cho tới khi Legal/Payment/Tax/Publisher/Age/Privacy gates được duyệt. |
| --- | --- |

Internal Engineering Specification  •  Backend Team / QA / DevOps / Security

Executive Summary

Tài liệu này chuyển System Specification v2.5 từ “WHAT/WHY” thành contract triển khai backend “HOW”, bao gồm Readiness/No-show, Match Companion capture-to-thread, bracket/walkover, BR placement và penalty settlement. Mọi module, command, query, API, event, DB constraint, transaction, concurrency, worker, test và Definition of Done phải trace ngược business invariant đã chốt.

Backend được triển khai theo Modular Monolith; module boundary được thiết kế như service boundary nhưng giữ transaction local trong giai đoạn MVP/Alpha.

PostgreSQL là source of truth. Redis chỉ dùng cache/rate-limit/lock/presence/pub-sub và không được là nơi duy nhất giữ canonical state.

Critical mutations dùng Idempotency-Key; internal event processing dùng Transactional Outbox + ProcessedEvent để tạo exactly-once business effect trên at-least-once delivery.

Wallet/Finance sử dụng immutable double-entry ledger; không có API SetBalance và mọi correction là compensating transaction.

Tournament/Match chỉ phát kết quả competitive khi FINAL. Engagement/Leaderboard/Event không được sửa kết quả Tournament hay Wallet trực tiếp.

Concurrency được xử lý ở DB/application bằng unique/check constraint, row lock, version và lock ordering; không dựa vào UI disable.

Real-money production là capability server-side bị khóa; adapter payment/KYC/tax/provider không được làm thay đổi Tournament Domain contract.

| Backend deliverable | Bắt buộc |
| --- | --- |
| Source code | apps/api, apps/worker, apps/realtime + shared packages/adapters |
| Database | Migrations, seeds, fixtures, constraints/indexes, dedicated DB role |
| Machine-readable contracts | OpenAPI, Event Registry, WebSocket schema, Error Registry |
| Architecture proof | ADR, module ownership, transaction/concurrency decisions |
| Quality | Unit + application + integration + contract + E2E + failure/concurrency tests |
| Operations | Health/readiness, structured logs, metrics, attention queues, runbooks |

Document Control & Working Agreement

| Thuộc tính | Quy định |
| --- | --- |
| System source of truth | Tournament Platform — System Specification v2.5 |
| Backend source of truth | Dev_Backend_Work_Package_v2.5 (tài liệu này) |
| API source of truth | docs/api/openapi.yaml |
| Event source of truth | docs/events/event-registry.yaml |
| Database proof | database/migrations + automated integration tests |
| Change control | Thay đổi invariant/contract phải có ADR/CCR; không âm thầm đổi implementation rồi sửa tài liệu sau. |
| Conflict rule | System Spec > approved ADR > machine-readable contract > Backend Work Package > implementation. |

## 0.1 Normative language

| Keyword | Ý nghĩa |
| --- | --- |
| MUST / BẮT BUỘC | Invariant/contract không được bỏ qua trừ khi có ADR được duyệt. |
| MUST NOT / CẤM | Không được triển khai hành vi/dependency này. |
| SHOULD / NÊN | Mặc định thực hiện; khác đi cần lý do kỹ thuật rõ. |
| MAY / CÓ THỂ | Extension hoặc lựa chọn không bắt buộc trong MVP. |

## 0.2 Working agreement

Không invent enum, state, endpoint hoặc financial allocation ngoài contract; nếu thiếu phải mở ADR/CCR.

Business logic không đặt trong controller, WebSocket gateway, ORM hook hoặc frontend.

Provider SDK chỉ được gọi qua application port/adapter.

Migration và contract phải review trước khi dependent client merge.

Critical flow phải có failure/concurrency test tương ứng trước khi Done.

Table of Contents / Implementation Map

PART I — BACKEND ENGINEERING FOUNDATION

1. Mission, Scope & Backend Authority

2. Technology Baseline & Deployable Components

3. Repository, Module Layers & Dependency Rules

4. Domain Ownership & Cross-module Ports

5. Cross-cutting Application Contracts

6. Contract-first Workflow & ADR/CCR

PART II — DOMAIN IMPLEMENTATION CONTRACTS

7. Identity, Authentication & Rule Acceptance

8. Game, GameMode, RuleVersion & GameAccount

9. Tournament Template, Pricing, Scheduling & Instances

10. Registration, Team Formation & Participation Hold

11. Eligibility, Snapshots, Locking & CompetitionEntry

12. Tournament Lifecycle, Bracket, Check-in & No-show

13. Operator Workforce & Unified Schedule Conflict

14. Match, Lobby, Result, Dispute & Finality

15. Finance, Ledger, Fund Allocation & Settlement

16. Moderation, Sanction, Appeal & Account Enforcement

17. Social / Community Backend Boundary

18. Season System

19. Dynamic Event Engine

20. Competitive Statistics & Leaderboard Engine

21. Seasonal Prestige, Reward Fund & Entitlements

22. Production Compliance & Real-money Capability Gate

PART III — COMMANDS, API & AUDIT CONTRACTS

23. Command / Query Catalog & Handler Contract

24. REST API Contract & Endpoint Families

25. WebSocket / Realtime Contract

26. Error Code Registry

27. Audit & Administrative Action Contract

PART IV — EVENTS, OUTBOX & WORKERS

28. Domain Event Registry

29. Transactional Outbox & Consumer Idempotency

30. Worker / Scheduler Registry

31. Notification & Attention Processing

PART V — DATA, TRANSACTIONS & CONCURRENCY

32. PostgreSQL Physical Architecture

33. Entity/Table/Constraint Registry

34. Transaction Boundary Matrix

35. Concurrency, Lock Ordering & Versioning

36. Migrations, Seeds & Fixtures

37. Redis, Object Storage & Ephemeral Data

PART VI — EXTERNAL ADAPTERS & SECURITY

38. External Integration Ports & Adapters

39. Authentication, Authorization & Session Security

40. Financial, Secret & PII Security

41. Rate Limiting, Abuse Protection & Kill Switches

PART VII — RELIABILITY & OPERATIONS

42. Observability Contract

43. Reliability, Recovery & Disaster Recovery

44. Performance, Capacity & Scaling

45. Environment Configuration & Local Runtime

PART VIII — TESTING, DELIVERY & HANDOFF

46. Test Strategy & Coverage Matrix

47. Critical Failure / Concurrency Test Scenarios

48. Vertical Slice Delivery Plan

49. CI/CD & Local Developer Workflow

50. Definition of Done

51. Backend Handoff Checklist

APPENDICES

A. Core State Registry

B. Entity & Table Registry

C. Command / Query Register

D. Domain Event Register

E. REST Endpoint Register

F. Worker / Deadline Register

G. Error Code Register

H. Transaction & Concurrency Matrix

I. Pricing / Scheduling Presets

J. Acceptance Scenario Pack

PART I

BACKEND ENGINEERING FOUNDATION

Khóa authority, technology, module boundary, dependency và cross-cutting contracts trước khi viết domain feature.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# 1. Mission, Scope & Backend Authority

Backend là nơi thực thi business authority, consistency, audit và failure recovery của Tournament Platform.

| TRACEABILITY | System Spec v2.5 — System Introduction, Core Business Principles, Ch. 27–35. |
| --- | --- |

## 1.1 Mission

Cung cấp canonical REST/WebSocket state cho Player Mobile, Operator Web và Admin Web.

Bảo vệ invariant tournament, schedule, roster, result, finance, moderation và engagement trước retry, concurrency, provider failure và abuse.

Tạo audit trail đủ để điều tra dispute, financial mismatch, moderation và administrative override.

Giữ business logic độc lập provider/UI để có thể thay payment/KYC/storage/realtime transport mà không rewrite domain.

## 1.2 In scope / out of scope

| In scope backend | Out of scope / không được coi là authority |
| --- | --- |
| Auth/session, domain state, ledger, schedule, result, moderation, season/event/BXH, notification orchestration | UI animation/layout, client local state, render-only ranking names/theme |
| REST, WebSocket event fan-out, workers/deadlines, provider adapters | Game password/credential người chơi; không được yêu cầu/lưu |
| Schema/migration, audit, observability, reconciliation | Client-side calculation làm thay server state |
| Sandbox V Alpha; real-money adapter capability locked | Tự cung cấp ví điện tử/cash-out nếu chưa có legal/provider approval |

| INVARIANT | Không endpoint/gateway/job nào được bypass domain/application guard chỉ vì actor là Admin. Override phải là command riêng có authorization, reason và audit. |
| --- | --- |

# 2. Technology Baseline & Deployable Components

MVP dùng Modular Monolith nhưng deploy tách theo runtime responsibility để worker/realtime có thể scale độc lập.

| TRACEABILITY | System Spec v2.5 — Ch. 27 System Architecture. |
| --- | --- |

| Component | Baseline | Responsibility |
| --- | --- | --- |
| apps/api | Node.js + TypeScript + NestJS | HTTP REST; commands/queries; transaction boundary; authentication/authorization. |
| apps/worker | NestJS/TS worker process | Outbox publish/consume, deadlines, locks, finalization, payout, reconciliation, notification. |
| apps/realtime | NestJS/TS WebSocket | Auth subscription, fan-out, presence; MUST NOT own canonical mutation. |
| PostgreSQL | Primary source of truth | Domain state, ledger, audit, outbox, processed event, idempotency. |
| Redis | Non-authoritative | Rate limit, cache, distributed coordination/presence/pub-sub; rebuildable. |
| Object Storage | Private + signed URLs | Evidence/media; retention policy; never canonical result state. |

## 2.1 Version baseline

| Technology | Policy |
| --- | --- |
| Node.js | Current project-pinned LTS; version committed via .nvmrc/.tool-versions or package engines. |
| TypeScript | strict=true; noImplicitAny; exactOptionalPropertyTypes recommended. |
| NestJS | Module boundaries mirror domain ownership; no giant shared service. |
| PostgreSQL | Production-supported stable release; use timestamptz, UUID, BIGINT money. |
| Redis | Ephemeral only; startup/recovery must tolerate cache loss. |

# 3. Repository, Module Layers & Dependency Rules

Folder structure phải khiến ownership nhìn thấy được và ngăn domain phụ thuộc framework/provider.

| TRACEABILITY | System Spec v2.5 — Repository/Architecture decisions + backend delivery rules. |
| --- | --- |

| apps/api/src/modules/<module>/<br>  domain/<br>    entities/ value-objects/ services/ events/ errors/<br>  application/<br>    commands/ queries/ ports/ dto/ policies/<br>  infrastructure/<br>    persistence/ adapters/ messaging/<br>  presentation/<br>    http/ websocket/<br><br>packages/<br>  api-contracts/<br>  event-contracts/<br>  config/ observability/ test-support/<br> |
| --- |

## 3.1 Dependency direction

domain → không import NestJS/ORM/Redis/provider SDK.

application → import domain + ports; không biết adapter cụ thể.

infrastructure → implement ports; có thể import DB/provider SDK.

presentation → map request/auth context → application command/query; không chứa domain rule.

Cross-module communication ưu tiên application port hoặc domain event; CẤM query/update table của module khác trực tiếp.

## 3.2 Shared package rules

| Allowed shared | Forbidden shared |
| --- | --- |
| Identifiers, Clock, Money/V value objects, pagination, error envelope, auth primitives | Business entity dùng chung nhiều module |
| API/event generated types | “Utils” chứa business logic |
| Observability/config/test helpers | Direct repository/table access cross-module |

# 4. Domain Ownership & Cross-module Ports

Mỗi aggregate có một owner duy nhất; module khác chỉ tương tác qua command/query port hoặc event.

| TRACEABILITY | System Spec v2.5 — Ch. 28 Domain Architecture & Ownership. |
| --- | --- |

| Module | Owns / source of truth | Primary ports exposed |
| --- | --- | --- |
| Identity | User, credential/session, verified email, account status, rule acceptance | IdentityReadPort, AccountEligibilityPort, SessionRevocationPort |
| Game | Game, GameMode, RuleVersion, GameAccount, publisher capability | GameCatalogPort, GameAccountEligibilityPort |
| Tournament | Template, pricing/schedule snapshots, Queue/Instance, TournamentTeam, CompetitionEntry, Tournament, Match, Result/Dispute | TournamentQueryPort, RegistrationCommandPort, ResultFinalityPort |
| Operations | OperatorProfile/qualification/availability/assignment, room/lobby/issue | OperatorEligibilityPort, LobbyPort, OperationAttentionPort |
| Wallet/Finance | Wallet/ledger/Hold/Fund/prize/commission/reward entitlement | ParticipationHoldPort, SettlementPort, FinanceEligibilityPort |
| Payment | Provider payment/refund/payout/tax adapter state | PaymentPort, RefundPort, PayoutPort, TaxPort |
| Moderation | Report, ModerationCase, Violation, Sanction, Appeal | ModerationEligibilityPort, EnforcementPort |
| Engagement | Season, Event, Stats, Leaderboard, Prestige, seasonal reward policy | EngagementQueryPort, RewardEntitlementRequestPort |
| Notification | NotificationIntent/delivery/preferences | NotificationPort |
| Media | Evidence/media metadata | EvidenceStoragePort |
| Audit/Infra | AuditLog, Idempotency, Outbox, ProcessedEvent | AuditPort, IdempotencyPort, EventPublisherPort |
| IdentityVerificationPort | Start/consume provider verification; return identity/age state + opaque reference; no raw KYC business dependency. | AuditPort, IdempotencyPort, EventPublisherPort |

| CROSS-MODULE RULE | Engagement consumes FINAL tournament outcomes but MUST NOT write Tournament/Match/Wallet tables. Finance settles monetary entitlements; Tournament never directly edits wallet balances. |
| --- | --- |

# 5. Cross-cutting Application Contracts

Các concern này áp dụng đồng nhất cho mọi module và phải được scaffold từ VSL-00.

| TRACEABILITY | System Spec v2.5 — API, Event, Security, Reliability chapters. |
| --- | --- |

| Contract | Baseline |
| --- | --- |
| Clock | Inject Clock; domain không gọi Date.now() trực tiếp. |
| ID | Inject IdGenerator; UUIDv7 recommended, DB type UUID. |
| Money/V | BIGINT integer units; no FLOAT/DOUBLE. 1V=1000VND chỉ là Alpha display/accounting baseline. |
| Transaction | Application handler owns transaction boundary; repository không tự commit. |
| Idempotency | Critical external mutation uses Idempotency-Key + request hash + stored response/result. |
| Optimistic version | Aggregate version increments on committed mutation; event carries aggregate_version. |
| Audit | Sensitive/administrative mutation emits audit in same transaction or guaranteed outbox path. |
| Errors | Typed domain/application error → stable error.code → HTTP mapping. |
| Pagination | Cursor preferred for large logs/notifications; stable deterministic sort. |
| Time | Persist timestamptz UTC; convert at client boundary; date-only stored intentionally as date. |

# 6. Contract-first Workflow & ADR/CCR

Backend contract thay đổi trước implementation, không ngược lại.

| TRACEABILITY | System Spec v2.5 — Source-of-Truth policy + Definition of Done. |
| --- | --- |

Xác định business invariant và owner module.

Mở/ cập nhật ADR hoặc Contract Change Request nếu làm thay baseline.

Cập nhật OpenAPI/Event Registry/Error Registry/DB design trước dependent implementation.

Tạo migration + domain/application tests.

Implement adapter/controller cuối cùng.

Chạy contract/integration/E2E/failure tests.

Cập nhật operational metrics/runbook nếu feature có deadline/provider/finance risk.

PART II

DOMAIN IMPLEMENTATION CONTRACTS

Entity, state, command, query, transaction và event theo từng bounded module. Đây là phần backend developer dùng trực tiếp để code.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# 7. Identity, Authentication & Rule Acceptance

Một verified canonical email map tối đa một User. Operator là capability trên cùng User, không phải account đăng nhập riêng.

| TRACEABILITY | System Spec v2.5 — Actors/Identity, Governance, Security. |
| --- | --- |

## 7.1 Entities & tables

| Entity | Key fields / invariant | Table |
| --- | --- | --- |
| User | id, canonical_email UNIQUE, email_verified_at, status, version | identity.user_account |
| Credential | user_id, password_hash/identity_provider, credential_version | identity.credential |
| Session | user_id, refresh_token_hash, device/session metadata, expires/revoked | identity.session |
| EmailVerification | user_id/email, token_hash, expires_at, consumed_at | identity.email_verification |
| RuleDocument | rule_type, version, effective_from, content_ref, required | identity.rule_document |
| RuleAcceptance | UNIQUE(user_id, rule_type, rule_version), accepted_at | identity.rule_acceptance |

## 7.2 Canonical email policy

Lowercase + trim; Gmail may canonicalize plus alias/dot policy only when verified and documented. Do not generalize Gmail rules to arbitrary providers.

DB unique constraint on canonical_email is final guard. Application pre-check chỉ để UX tốt hơn.

Email uniqueness ≠ unique human. Multi-account/ban-evasion detection là moderation capability riêng, không thu thập fingerprint tràn lan ở MVP.

## 7.3 Core commands / queries

| Command / Query | Guards / effects | Events |
| --- | --- | --- |
| RegisterUser | canonical email unused; create user+credential+verification intent | USER_REGISTERED |
| VerifyEmail | token valid/not consumed; set verified_at | USER_EMAIL_VERIFIED |
| Login / RefreshSession | credential/session valid; account not banned; rotate refresh | SESSION_CREATED / SESSION_ROTATED |
| AcceptRuleVersion | rule required/current; append acceptance | RULE_ACCEPTED |
| SuspendAccount / PermanentBanAccount | privileged enforcement command + reason + audit | ACCOUNT_STATUS_CHANGED |
| GetMyIdentity | return capability/status/rule requirements | — |

| BAN ENFORCEMENT | PERMANENTLY_BANNED chặn login/new capability; financial obligations/appeal data không bị xóa. OperatorProfile chuyển REVOKED hoặc bị guard theo account status. |
| --- | --- |

## 7.4 UserProfile, Public Handle & Privacy

Identity module owns editable profile identity and privacy settings; it does not own competitive statistics, prestige ownership, GameAccount truth, wallet or Operator reputation. Public profile is assembled later through query composition.

| Entity / policy | Implementation contract |
| --- | --- |
| UserProfile | user_id PK/FK, display_name, public_handle, normalized_handle, bio, avatar_asset_id, version, timestamps. |
| ProfileVisibilitySettings | Field-level visibility for bio, CommunityTeam, tournament history, public GameAccount summary and optional social counters. |
| ProfilePolicy | Versioned validation/content policy delivered by backend; frontend consumes render-safe limits/capabilities. |
| Content moderation state | Profile UGC may be ACTIVE/PENDING_REVIEW/HIDDEN/REMOVED by moderation policy without changing canonical User identity. |

•  UpdateUserProfileCommand validates account capability, ProfilePolicy, media ownership/reference, normalized_handle uniqueness and expected version; transaction writes audit + outbox.

•  SetProfileVisibilityCommand updates allow-listed fields only; sensitive fields such as email/phone/KYC/wallet have no public toggle.

•  Avatar upload uses Media/ObjectStorage port; UserProfile stores reference only.

•  Account deactivation hides public profile according to policy but retains historical tournament/ledger/audit references.

# 8. Game, GameMode, RuleVersion & GameAccount

Game identity được snapshot vào CompetitionEntry; sửa profile sau lock không thay historical tournament identity.

| TRACEABILITY | System Spec v2.5 — Game/GameMode/Rules/Game Accounts. |
| --- | --- |

| Entity | Invariant |
| --- | --- |
| Game | Publisher + enabled state + compliance capability. |
| GameMode | Belongs to Game; participant type/roster profile referenced by template. |
| RuleVersion | Immutable once referenced by open registration; new rule = new version. |
| GameAccount | User ownership + game UID/nickname/server metadata; never game password. |
| PublisherPolicyProfile | commercial/branding/broadcast/approval flags, effective_from/version. |

## 8.1 Commands

| Command | Primary guards |
| --- | --- |
| CreateGameAccount | verified User; valid game/mode-specific identifier; duplicate ownership rules. |
| UpdateGameAccount | not mutate locked snapshot; rate-limit sensitive changes if needed. |
| VerifyGameAccount | adapter/manual verification state; audit verifier. |
| PublishRuleVersion | Admin; immutable content hash/version after publish. |

# 9. Tournament Template, Pricing, Scheduling & Instances

Template config is versioned; Queue/Instance snapshots immutable terms before registration. Dynamic instances use FILL_FIRST and no hard-coded maximum 3.

| TRACEABILITY | System Spec v2.5 — Tournament Template/Pricing/Weekly Scheduling. |
| --- | --- |

## 9.1 Entities

| Entity | Key fields / rule |
| --- | --- |
| TournamentTemplate | game_mode_id, participant_type, format, roster size, duration profile, operation mode, current version. |
| TournamentPricingPlan | fee_basis, fee_amount_v, required_entries, players_per_entry, platform_amount_v, operator_commission_v, funding_mode, version. |
| PrizeRulePosition | pricing_plan_id, rank, amount_v; sum + platform + operator == expected gross. |
| ScheduleTemplate | recurrence, registration_open_offset, warning, final_lock_offset, check-in offsets, fill strategy. |
| ScheduleSlot | concrete starts_at, opens_at, final_lock_at; immutable snapshot after publish. |
| TournamentInstance | slot_id, instance_no, capacity state, approval state, operator requirement. |
| QueueTermsSnapshot | fee/refund/no-show/roster/rules/schedule/financial allocation version. |
| QueuePricingSnapshot | expected gross, prize/platform/operator amounts, pricing version. |

## 9.2 Pricing invariant

| expected_gross = required_entries * players_per_entry * fee_per_player   // PER_PLAYER<br>allocation_total = prize_total + platform_amount + operator_commission + explicit_other_allocations<br>MUST: allocation_total == expected_gross<br> |
| --- |

| Preset | Capacity | Fee | Gross | Prize #1/#2/#3 | Platform | Operator |
| --- | --- | --- | --- | --- | --- | --- |
| Liên Quân 5v5 - 10K | 16×5=80 | 10V/player | 800V | 400/200/100V | 60V | 40V |
| FF BR Squad - 10K | 13×4=52 | 10V/player | 520V | 240/120/80V | 50V | 30V |
| FF Clash Squad - 10K | 16×4=64 | 10V/player | 640V | 320/160/80V | 40V | 40V |
| FF BR Squad - 50K | 13×4=52 | 50V/player | 2,600V | 1,200/600/400V | 250V | 150V |

## 9.3 Instance spawn algorithm

User chọn ScheduleSlot, không chọn instance number.

Assign vào oldest instance còn vacancy/eligible theo FILL_FIRST.

Khi instance đạt required READY entries: mark CAPACITY_FILLED, create ApprovalRequest, mở #n+1 nếu operational capacity cho phép.

Nếu instance cũ mất READY entry trước lock: backfill instance cũ trước khi tiếp tục instance mới.

T-3h worker validates roster/holds/conflict/operator/admin approval/game eligibility; fail → cancel/release/notify alternative slot.

APPROVAL ≠ LOCK: APPROVED chỉ cho phép instance tiếp tục; ROSTER_LOCKED chỉ xảy ra sau T-3h final validation.

# 10. Registration, Team Formation & Participation Hold

Registration phases và per-user hold phải atomic với team membership; transfer giữ nguyên hold và không tạo double-charge.

| TRACEABILITY | System Spec v2.5 — Registration/Team Formation/Participation Holds. |
| --- | --- |

## 10.1 States

| Concept | State baseline |
| --- | --- |
| RegistrationPhase | FORMATION_OPEN → CONSOLIDATION → LOCKING → CLOSED |
| TournamentTeamState | FORMING \| READY \| ACTION_REQUIRED \| LOCKED \| EXPIRED \| CANCELLED |
| QueueState | OPEN \| VALIDATING \| READY \| LOCKED \| CONVERTED \| EXPIRED \| CANCELLED |
| TeamAccess | OPEN \| PASSWORD_PROTECTED |

## 10.2 Entities

| Entity | Core invariant |
| --- | --- |
| QueueTeamSlot | One claimed slot per active forming team; prevents > required_entries active teams. |
| TournamentTeam | Unique normalized name per queue; creator captain; access/password hash. |
| TournamentTeamMember | One active membership per user+queue; ACTIVE only after Hold succeeds. |
| ParticipationHold | One active hold per user+queue; AVAILABLE→HELD; transfer no movement. |

## 10.3 Critical command contracts

| Command | Atomic effects | Primary errors |
| --- | --- | --- |
| CreateTeam | claim QueueTeamSlot + create team + creator member + Hold + outbox | QUEUE_FULL, INSUFFICIENT_V, REGISTRATION_LOCKED, SCHEDULE_CONFLICT |
| JoinTeam | lock target team + validate access/capacity + create member + Hold | TEAM_FULL, TEAM_PASSWORD_INVALID, ALREADY_REGISTERED |
| TransferTeam | lock source/target in deterministic id order; move member; preserve hold | TEAM_FULL, SOURCE_INVALID, TARGET_INVALID, SCHEDULE_CONFLICT |
| Withdraw | remove membership; if pre-start release Hold; captain succession oldest active; last member cancels team+slot | REGISTRATION_LOCKED |
| ChangeAccess | captain only; pre-lock; store password hash, never plaintext | FORBIDDEN, REGISTRATION_LOCKED |

MVP: captain không được unilateral kick/cancel team có >1 member; last member leaving mới auto-cancel.

# 11. Eligibility, Snapshots, Locking & CompetitionEntry

CompetitionEntry chỉ được tạo từ READY team/solo participant qua final lock; mọi identity/rule/roster/terms được snapshot.

| TRACEABILITY | System Spec v2.5 — Eligibility/Snapshots/Locking/Queue Conversion. |
| --- | --- |

| Validation at T-3h | Failure behavior |
| --- | --- |
| required entries/players READY | cancel/expire instance if fixed-capacity policy not satisfied |
| active ParticipationHolds valid | do not capture; release on cancellation |
| GameAccount/UID eligibility | ACTION_REQUIRED before lock; fail at lock → cancel participant/instance per policy |
| no ScheduleCommitment conflict | reject join earlier; final revalidate before lock |
| Operator CONFIRMED + qualified + no conflict | OPERATOR_REPLACEMENT_REQUIRED; no operator by lock → cancel MVP |
| Admin APPROVED | instance cannot lock/run |

## 11.1 Snapshots created

CompetitionEntry

TournamentRoster + roster members

TournamentGameIdentitySnapshot

QueueTermsSnapshot reference/content hash

Pricing/Schedule/Rule versions

Participant eligibility result + locked_at

## 11.2 Atomic lock flow

| BEGIN<br>  lock TournamentInstance / Queue<br>  revalidate capacity + approval + operator + commitments + holds<br>  create CompetitionEntry / Roster / Identity snapshots<br>  Queue READY -> LOCKED -> CONVERTED<br>  TournamentTeam READY -> LOCKED<br>  write audit + outbox<br>COMMIT<br> |
| --- |

## 11.3 T-3h Readiness Contract

After successful ROSTER_LOCKED, create readiness window + NotificationIntent exactly once. Member state PENDING | READY_CONFIRMED | ISSUE_REPORTED | NO_RESPONSE; readiness is not check-in.

ConfirmReadiness actor is the roster member only; Captain cannot confirm for another user. ReportReadinessIssue stores structured reason + optional bounded note.

Reminder scheduler uses ReadinessPolicy (T-2h/T-1h examples are config). PENDING/ISSUE can create Operator Attention/Team Risk; no DQ/penalty before actual check-in/contact adjudication.

# 12. Tournament Lifecycle, Bracket, Check-in & No-show

Bracket advancement is driven only by FINAL match result. Check-in is individual; captain cannot check-in others.

| TRACEABILITY | System Spec v2.5 — Tournament Lifecycle/Bracket/Check-in/No-show. |
| --- | --- |

| Aggregate/Entity | Rule |
| --- | --- |
| Tournament | Created from locked CompetitionEntries; references immutable template/rule/schedule/pricing snapshots. |
| Round/Match | Deterministic bracket slots; Match != Game in BO series. |
| PlayerCheckIn | Individual user; server timestamp; cannot proxy other member. |
| NoShowDecision | Policy-snapshotted consequence; audit reason and affected participant. |

## 12.1 Bracket formats MVP

Liên Quân 16-team single elimination: R16 → QF → SF → Final; add Bronze Match only when unique #3 payout requires it.

Free Fire Clash Squad uses bracket capability similar to Liên Quân with mode-specific roster/config.

Free Fire Battle Royale uses fixed-session/lobby placement; does not fake bracket semantics.

## 12.2 No-show

Check-in deadline is server-side job, not client timer authority.

No-show/DQ valid outcome breaks competitive streak as loss; system/tournament cancellation does not.

Financial consequence follows snapshotted no-show/refund policy; no arbitrary operator wallet edit.

## 12.3 Team Incomplete Roster / Forfeit / Walkover

ConfirmTeamForfeitCommand requires assigned Operator, expired check-in/grace/contact guards, locked roster snapshot and explicit responsibility classification. It never accepts arbitrary penalty amount.

SOLO PLAYER_FAULT no-show: participant DQ, entry fee forfeited, no team penalty.

TEAM: checked-in roster < minimum_players_to_start → Team FORFEIT; opponent canonical WALKOVER result. Forfeit/walkover is not a played-match win.

Each RESPONSIBLE_NO_SHOW total liability = TeamEntryFee; additional penalty = TeamEntryFee − individual_entry_fee_already_forfeited. Present eligible members receive individual fee refund.

K responsible no-shows → retained from responsible no-shows after refunds = K×TeamEntryFee; NO_SHOW_PENALTY_REVENUE = max(0,(K−1)×TeamEntryFee). Prize/operator allocations remain snapshotted; surplus rolls into Tournament Platform Revenue.

Only PLAYER_FAULT creates additional penalty. EXCUSED/SYSTEM_FAULT/GAME_PROVIDER_FAULT/UNRESOLVED routes to attention/appeal without automatic extra charge.

Walkover advances bracket/placement but does not emit normal MATCH_WIN/positive win-streak increment. Forfeit/no-show may emit loss/break-streak according competitive policy.

# 13. Operator Workforce & Unified Schedule Conflict

Operator là normal User + OperatorProfile, nhưng capability chỉ ACTIVE sau onboarding/verification/qualification phù hợp. Review/rating là reputation signal tách khỏi moderation; assignment vẫn dùng unified conflict engine.

| TRACEABILITY | System Spec v2.5 — Operator Workforce, Trust & Reputation, Scheduling conflict policy. |
| --- | --- |

| Entity | Rule |
| --- | --- |
| OperatorApplication | One active application/user; lifecycle DRAFT/SUBMITTED/UNDER_REVIEW/APPROVED/REJECTED/WITHDRAWN. |
| OperatorProfile | status ACTIVE/SUSPENDED/REVOKED; onboarding/trust tier; auto_assignment_enabled; reliability/reputation projections. |
| OperatorVerification | Provider/reference + identity/age/payout verification states; do not persist raw KYC payload by default. |
| OperatorGameQualification | Unique effective qualification per operator + Game/GameMode/version; expiry optional by policy. |
| OperatorQualificationAttempt | Attempt/score/rule_version/result; pass threshold comes from versioned policy. |
| OperatorAvailability | Weekly + date override; assignment must fit full busy window. |
| OperatorAssignment | source SELF_REGISTERED/AUTO_ASSIGNED/ADMIN_ASSIGNED; exactly one active official operator per instance. |
| OperatorReview | Participant-only 1–5 rating + optional comment; unique(assignment_id, reviewer_user_id); moderated state. |
| OperatorReliabilityEvent | Append-only objective operational signal (completed/no-show/late/on-time/quality/moderation outcome). |
| OperatorReputationSnapshot | Derived score/average/count/trust eligibility; rebuildable projection, never sole source of sanction. |
| ScheduleCommitment | PLAYER_TOURNAMENT/OPERATOR_TOURNAMENT reserved window; cross-game overlap check. |

## 13.1 Onboarding & application state machine

| Onboarding flow |
| --- |
| NOT_APPLIED → SUBMITTED → UNDER_REVIEW → VERIFICATION_REQUIRED → QUALIFICATION_REQUIRED → PROBATION → ACTIVE<br>Exceptions: REJECTED \| WITHDRAWN<br>OperatorProfileStatus remains ACTIVE \| SUSPENDED \| REVOKED. |
| OperatorOnboardingState |

Eligibility guards: verified email, account ACTIVE, required rule acceptance, no active sanction/revocation that blocks Operator capability.

Production real-money commission may require identity_verified + age_verified + payout_verified; verification adapter returns state/token/reference and never grants assignment directly.

Application approval creates/enables onboarding path but does not bypass Game/GameMode qualification, probation or assignment eligibility.

## 13.2 Qualification, probation & trust tier

| Tier | Assignment semantics |
| --- | --- |
| PROBATION | Low-risk self/admin assignment only as policy allows; no high-risk auto assignment. |
| QUALIFIED | Normal assignment when qualification/availability/conflict/reliability guards pass. |
| TRUSTED | High-trust tier; configurable minimum completed assignments + reliability + no serious active sanction/recent no-show. |

Qualification is per Game/GameMode. `minimum_operator_tier` is snapshotted by TournamentTemplate/OperatorPolicy. Promotion/demotion is idempotent and audit/event driven.

## 13.3 Reviews, reliability & reputation projection

| Rule | Implementation |
| --- | --- |
| Review eligibility | Tournament + OperatorAssignment COMPLETED; reviewer belongs to locked/eligible roster/CompetitionEntry; subject is actual completed operator. |
| Uniqueness | UNIQUE(operator_assignment_id, reviewer_user_id). Duplicate race resolves to deterministic OPERATOR_REVIEW_ALREADY_EXISTS. |
| Review edit | PATCH allowed only within configurable review_edit_window; comment moderation state can change later without rewriting original audit. |
| Moderation | Report review through generic moderation report/case; review count/rating never directly calls ApplySanction. |
| Reliability source | Append-only reliability events from assignment/match/moderation outcomes; snapshot rebuildable. |
| Rating influence | Versioned ReputationPolicy; baseline contribution capped at 10% with minimum-review/confidence rule. |

Recommended ReputationPolicy v1 weights: completion 35, no-show/late-cancel 20, on-time 15, operational quality 15, player rating 10, experience 5. Persist policy_version with snapshot/decision where relevant; score 0–100 is projection, not canonical evidence.

## 13.4 Assignment states

| Lifecycle |
| --- |
| OFFERED → CONFIRMED → LOCKED → CHECKED_IN → ACTIVE → COMPLETED<br>Exceptions: DECLINED \| CANCELLED \| LATE_CANCELLED \| NO_SHOW \| REPLACED \| REMOVED |

## 13.5 Timing baseline

| Milestone | Default |
| --- | --- |
| Normal voluntary cancel cutoff | T-8h recommended, configurable |
| Operator assignment lock | T-3h |
| Operator check-in | Earlier than player check-in when template requires setup |
| Commission earned | Only after COMPLETED/finalization policy; not on assignment |
| Review eligibility | After Tournament/Assignment COMPLETED; edit window configurable |

## 13.6 Conflict algorithm

| Overlap |
| --- |
| A.reserved_from < B.reserved_until && B.reserved_from < A.reserved_until |

BRACKET_VARIABLE reserves configured safe maximum busy block; no early release on elimination.

FIXED_SESSION uses configured session duration + buffers.

Operator busy window may start earlier/end later than player busy window.

## 13.7 Auto-assignment eligibility

AUTO_ASSIGNED requires account ACTIVE + OperatorProfile ACTIVE + trust tier allowed + current Game/GameMode qualification + availability covering busy window + no ScheduleCommitment conflict + reliability >= policy threshold + required verification. Admin assignment MUST NOT bypass hard suspension/revocation, qualification or schedule conflict; approved emergency override is reasoned/audited only for soft policy thresholds explicitly marked overridable.

# 14. Match, Lobby, Result, Dispute & Finality

Result history is append-only/revisioned. Only FINAL result advances bracket, stats and settlement.

| TRACEABILITY | System Spec v2.5 — Match Room/Lobby/Result/Dispute/Finality. |
| --- | --- |

| State | Meaning / allowed next |
| --- | --- |
| CREATED | Match exists; participants known or pending bracket dependency. |
| PREPARING | Lobby/host/setup. |
| READY | Participants/lobby ready. |
| PLAYING | Official match active. |
| RESULT_PENDING | Await submissions/evidence. |
| PROVISIONAL | Matching result or operator proposal; dispute window open. |
| DISPUTED | Mismatch/report; operator/moderation workflow. |
| FINAL | Immutable competitive outcome except privileged revision+reversal workflow. |
| CANCELLED | No competitive effect. |

## 14.0 Live Result Operation Principles

Happy path is automatic: matching captain submissions → PROVISIONAL → dispute deadline worker → FINAL; Operator does not manually pick winner for every match.

Only FINAL advances bracket. UI animation is downstream projection only; backend updates dependent MatchSlot from canonical FINAL winner.

## 14.1 Result entities

| Entity | Notes |
| --- | --- |
| ResultSubmission | actor, payload/result hash, submitted_at, evidence refs. |
| ResultRevision | append-only revision, previous revision ref, reason, actor. |
| EvidenceAsset | private object storage metadata + signed retrieval policy. |
| DisputeCase | L1 operator → L2 moderator → L3 senior admin; assigned actor and SLA/state. |
| Appeal | cannot be adjudicated by same actor for own prior decision in serious cases. |

## 14.2 Finality side effects

Advance bracket/dependent match.

Emit MATCH_FINALIZED / TOURNAMENT_FINALIZED.

Update competitive statistics asynchronously from FINAL event.

Settlement only after tournament finality conditions.

Historical correction creates compensating/rebuild events; never silently overwrite stats/ledger.

## 14.3 Match Companion Session & Evidence Capture

MatchCompanionSession is capability/platform scoped; EvidenceCapture source is unified MATCH_COMPANION_CAPTURE regardless whether current game screen is post-match summary or in-game match history. Manual evidence upload is fallback only.

StartMatchCompanionSession → CreateCaptureIntent → client captures → upload object → CompleteEvidenceCapture. Completion validates actor/match/session/size/MIME/hash and commits immutable evidence metadata + outbox.

After CompleteEvidenceCapture, backend creates idempotent structured OfficialMatchThreadMessage referencing evidence_id and emits RESULT_EVIDENCE_POSTED. No user manual upload step in normal flow.

Evidence immutable after COMPLETE. Recapture creates new record. Upload success + message-post retry must not duplicate evidence or messages.

Capture content is evidence only, not result truth. Insufficient image → RequestRecapture/MarkEvidenceInsufficient attention. Matching independent submissions can still proceed when ResultEvidencePolicy allows.

## 14.4 Head-to-head Operator Resolution

Mismatch creates DISPUTED + OperationAttention. ResolveHeadToHeadDispute command accepts exactly one winner entry_id, reason_code/note, reviewed evidence refs and expected result_version.

L1 decision creates new ResultRevision and PROVISIONAL/appeal state; same Operator cannot adjudicate own appeal.

## 14.5 Battle Royale Placement Editor Contract

BR placement draft contains every CompetitionEntry exactly once with integer placement 1..N. Application validates unique complete permutation; no gaps/duplicates.

SaveBattleRoyalePlacementDraft is editable/revisioned before submit; SubmitBattleRoyalePlacement creates PROVISIONAL result. CorrectBattleRoyalePlacement creates append-only revision.

FINAL BR result emits placement-specific statistics/prize/events; no bracket advancement event.

## 14.6 Official Match / Result Thread

Private operational thread is match/session scoped. System messages for evidence/result are structured types, not arbitrary user text; authorization follows tournament/match membership + assigned Operator.

# 15. Finance, Ledger, Fund Allocation & Settlement

Money is modeled as immutable double-entry ledger with explicit entitlements and reconciliation. No SetBalance API.

| TRACEABILITY | System Spec v2.5 — Finance & Settlement chapters 12–16. |
| --- | --- |

## 15.1 Core finance entities

Add PenaltyObligation (user_id, tournament_id, reason, principal, paid, remaining, status, policy_version), CompetitionRestriction reference, no-show settlement refs and ledger source NO_SHOW_PENALTY_REVENUE. Do not create a separate no-show/event reserve fund.

| Entity | Invariant |
| --- | --- |
| WalletAccount | User financial account; balance is derived/materialized from ledger with reconciliation. |
| LedgerTransaction | Immutable business transaction header, unique idempotency/business reference. |
| LedgerEntry | Debit/credit lines; transaction must balance. |
| ParticipationHold | AVAILABLE→HELD→CAPTURED or RELEASED; one active user+queue. |
| TournamentFund | Tracks captured revenue allocations and settlement state. |
| PrizeEntitlement | Per eligible player/recipient; not captain-only. |
| OperatorCommissionEntitlement | Earned only after operator COMPLETED. |
| SeasonRewardFund | 20% Eligible Net Platform Revenue after season reconciliation policy. |
| RewardEntitlement | Cash/reward payable record passed to tax/payout; separate from rank/prestige. |

## 15.2 Ledger flows

Team no-show settlement: refund present members; forfeit responsible member individual entry fee; settle additional penalty from AVAILABLE when policy permits; otherwise create UNPAID obligation + TOURNAMENT_PARTICIPATION_RESTRICTED; recognize base team revenue + penalty surplus exactly once.

No negative wallet. If AVAILABLE < additional penalty, obligation remaining stays due.

PenaltySurplus = max(0,(K−1)×TeamEntryFee). Record source separately, but roll-up directly into Tournament Platform Profit. Never increase Prize Allocation or Operator Commission from penalty.

Payment of obligation posts balanced ledger and clears restriction only after remaining=0 and no other blocking restriction.

| Flow | Debit / Credit conceptual effect |
| --- | --- |
| Participation hold | User AVAILABLE → User HELD |
| Pre-start release | User HELD → User AVAILABLE |
| Tournament start capture | User HELD → Tournament Revenue/Fund |
| Fund allocation | Tournament Revenue → Prize Allocation + Platform Revenue + Operator Commission (+ explicit policy buckets) |
| Prize payout | Prize payable → recipient available/payout payable |
| Operator commission | Operating/operator allocation → operator entitlement |
| Correction | New compensating transaction; never edit historical entry |

## 15.3 Team prize

Prize paid to eligible roster members, not only captain.

MVP split deterministic/equal unless template explicitly defines another approved policy.

Remainder units distributed deterministically (e.g., stable user ordering) and audit recorded.

## 15.4 Reconciliation

Ledger debit=credit; wallet projection phải khớp ledger; TournamentFund allocation phải khớp captured revenue; payout/provider mismatch → FINANCE_ATTENTION, không silent auto-fix.

# 16. Moderation, Sanction, Appeal & Account Enforcement

Competition restriction from unpaid no-show obligation is a financial/eligibility restriction, not an account ban. User remains able to authenticate, view reason/history/wallet, appeal and pay. Waiver/correction is audited and uses compensating finance records.

Player và Operator có code of conduct riêng nhưng enforcement dùng một moderation pipeline evidence-first.

| TRACEABILITY | System Spec v2.5 — Community Governance & Enforcement. |
| --- | --- |

| Entity | Rule |
| --- | --- |
| Report | Signal only; many reports MUST NOT auto-ban. |
| ModerationCase | Collect evidence/context/assignee/state. |
| Violation | Typed reason code + severity + source evidence. |
| Sanction | WARNING / FEATURE_RESTRICTION / TOURNAMENT_SUSPENSION / OPERATOR_SUSPENSION / TEMP_ACCOUNT_SUSPENSION / PERMANENT_BAN. |
| Appeal | Separate reviewer/escalation for serious sanctions. |

## 16.1 Reason code baseline

CHEATING

MATCH_FIXING

HARASSMENT

SPAM

NO_SHOW_ABUSE

MULTI_ACCOUNT_ABUSE

BAN_EVASION

OPERATOR_NO_SHOW

OPERATOR_LATE_CANCEL

OPERATOR_BIAS

OPERATOR_RESULT_MANIPULATION

OPERATOR_CREDENTIAL_LEAK

OPERATOR_ABANDONMENT

| PERMANENT BAN | Permanent ban requires reason, evidence refs, actor, audit and appeal policy. Do not implement a context-free “ban” button that directly flips a DB flag. |
| --- | --- |

# 17. Social / Community Backend Boundary

Community features are P1/P2 and must not compromise official tournament communication or competitive authority.

| TRACEABILITY | System Spec v2.5 — Social/Community Product Scope. |
| --- | --- |

| Capability | Backend rule / priority |
| --- | --- |
| CommunityTeam | Persistent team identity, distinct from TournamentTeam. Needed for long-term Team Leaderboard. P1. |
| Friend/Block/Mute | Social relation only; MUST NOT suppress official tournament/operator/admin messages required for competition. P1/P2. |
| DM/Conversation | Rate-limit/report/moderation hooks; deferred after core. |
| Feed/Recruitment/LFT | Projection/content modules; no business authority over tournament registration. |

## 17.1 Player Profile Read Model & Social Actions

•  GetPublicProfileQuery composes Identity + Game + Tournament + Engagement + Community + Operations projections via application ports; no cross-schema table joins from presentation layer.

•  Own view adds editable fields/visibility/capabilities; public view uses allow-list + viewer relation (self/friend/follow/block) + privacy policy.

•  GameAccount public output defaults to alias + masked identifier only when visibility allows; full identifier remains restricted to authorized tournament operations.

•  Follow/Friend/Message/Report/Block/Mute live in Social/Moderation modules and are surfaced as capability flags; profile query does not mutate those domains.

•  Optional PublicProfileProjection/cache is non-authoritative and must be rebuildable from canonical domains.

# 18. Season System

Season is 3-month competitive scope with controlled close/freeze/finalization lifecycle.

| TRACEABILITY | System Spec v2.5 — Season System. |
| --- | --- |

| Entity/State | Contract |
| --- | --- |
| Season | starts_at, ends_at, status, reward_policy_version, stats scope. |
| Lifecycle | SCHEDULED → ACTIVE → CLOSING → LEADERBOARD_FROZEN → FINALIZED → REWARDED → ARCHIVED. |
| Close guard | Pending FINAL results/disputes/moderation/reconciliation handled before final leaderboard/reward. |

## 18.1 Season commands/jobs

| Command/Job | Effect |
| --- | --- |
| CreateSeason | Draft/scheduled season with immutable policy references. |
| ActivateSeason | Exactly one active per configured competition scope if policy requires. |
| BeginSeasonClose | Stop new eligible activity at end boundary; enter CLOSING. |
| FreezeLeaderboards | Snapshot candidate ranks after pending competitive outcomes accounted. |
| FinalizeSeason | Anti-fraud/moderation/financial eligibility checks complete. |
| GrantSeasonRewards | Create prestige + reward entitlements idempotently. |

# 19. Dynamic Event Engine

Developer mở rộng capability; Admin tạo Campaign. Event content không hard-code trong Tournament Core hoặc mobile app.

| TRACEABILITY | System Spec v2.5 — Dynamic Event Engine. |
| --- | --- |

| Entity | Rule |
| --- | --- |
| EventTemplate | Reusable composition/defaults; not a live event. |
| EventCampaign | Concrete scheduled campaign; DRAFT→SCHEDULED→ACTIVE→ENDED→ARCHIVED, exceptions PAUSED/CANCELLED. |
| EventDefinitionVersion | Published competitive rules immutable; metadata-only edits may follow policy. |
| EventObjective | Capability + safe parameters/conditions + target. |
| EventProgress | Per subject/objective progress; idempotent source event processing. |
| EventReward | Typed reward definition; finance/profile/entitlement modules perform grant. |

## 19.1 Capability registry baseline

| Capability | Source event / parameters |
| --- | --- |
| TOURNAMENT_COMPLETED | TOURNAMENT_FINALIZED; game/mode/tier filters |
| TOURNAMENT_WON | TOURNAMENT_FINALIZED; placement == 1 |
| TOURNAMENT_PLACEMENT | TOURNAMENT_FINALIZED; comparison parameter |
| MATCH_WON | MATCH_FINALIZED; game/mode filters |
| CHECK_IN | PLAYER_CHECKED_IN |
| WIN_STREAK | Competitive stats event; bounded rule |

| RULE SAFETY | Admin Rule Builder chỉ lưu/evaluate whitelist capability + typed parameters. MUST NOT execute arbitrary JavaScript/SQL/Python. |
| --- | --- |

# 20. Competitive Statistics & Leaderboard Engine

Statistics are append-only/rebuildable from FINAL competitive outcomes; LeaderboardDefinition configures metric/name/eligibility/tiebreak without hard-code per game.

| TRACEABILITY | System Spec v2.5 — Competitive Statistics & Leaderboard Engine. |
| --- | --- |

| Entity | Rule |
| --- | --- |
| CompetitiveStatTransaction | subject PLAYER/COMMUNITY_TEAM, metric, delta/value, source id, season, reversal reference. |
| CompetitiveStatistic | Materialized current projection; rebuildable. |
| LeaderboardDefinition | game/mode/participant/season/metric/eligibility/tiebreak/display/rewarded flag. |
| LeaderboardEntry | Projection rank/value/secondary metrics. |
| LeaderboardSnapshot | Freeze/final historical leaderboard. |

## 20.1 Metric registry baseline

| Bracket/team/solo | Battle Royale |
| --- | --- |
| TOURNAMENT_CHAMPIONSHIPS | FIRST_PLACE_COUNT |
| MATCH_WINS | FIRST_PLACE_RATE |
| MAX_WIN_STREAK | AVERAGE_PLACEMENT |
| WIN_RATE (minimum_matches required) | SEASON_POINTS |
| SEASON_POINTS | Additional kill metric only when trusted verified source exists |

## 20.2 Streak semantics

Store current_win_streak and max_win_streak.

Valid LOSS/NO_SHOW/DQ breaks current streak.

System/tournament cancellation does not.

Historical result reversal triggers deterministic streak rebuild for affected subject/scope.

## 20.3 Forbidden leaderboard metrics

Do not create standalone TOP_2_FINISHES / TOP_3_FINISHES / TOP_5_FINISHES competitive boards.

Placement contribution should flow through season points/average placement/first-place metrics as defined per game.

# 21. Seasonal Prestige, Reward Fund & Entitlements

Top 1–3 rewarded leaderboards get cash allocation + non-purchasable prestige. Financial reward and prestige are separate entitlements.

| TRACEABILITY | System Spec v2.5 — Seasonal Prestige & Rewards. |
| --- | --- |

## 21.1 Reward policy

| Season duration = 3 months<br>SeasonRewardFund = 20% * ELIGIBLE_NET_PLATFORM_REVENUE<br>Per rewarded leaderboard = fund / eligible_rewarded_leaderboards<br>Rank #1 = 50%   #2 = 30%   #3 = 20%<br> |
| --- |

Prize Allocation and Operator Commission are excluded from season reserve base.

Only REWARDED_LEADERBOARD definitions locked from season start participate; insufficient-activity boards may be cash-ineligible and reallocation follows policy.

Amounts shown before reconciliation are ESTIMATED; FINAL only after season close/finance reconciliation.

## 21.2 Prestige grants

| Grant | Rule |
| --- | --- |
| SeasonalFrameGrant | Official #1/#2/#3 frame; NON_PURCHASABLE; active during next season by default. |
| SeasonalTitleGrant | Leaderboard display title + rank/season identity. |
| LegacyBadgeGrant | Permanent historical achievement; never removed by normal season rollover. |

## 21.3 Team reward split

CommunityTeam reward splits equally among eligible contributors in MVP.

Do not pay entire reward to captain.

Create per-user RewardEntitlement so tax/payout/audit apply to actual recipient.

# 22. Production Compliance & Real-money Capability Gate

Real money is not an environment assumption; it is an explicit server-enforced capability gate.

| TRACEABILITY | System Spec v2.5 — Production Governance & Compliance Part VII. |
| --- | --- |

| Gate | Production requirement |
| --- | --- |
| Skill/no-betting | No odds/side bets/viewer betting/random cash jackpot; prize table/skill competition policy reviewed. |
| Age | Production v1 baseline: under 18 free tournament/ranking/event/cosmetic only; paid-entry/cash-reward blocked. |
| Payment | Licensed/suitable provider adapter; signed webhook, reconciliation, refund/payout support. |
| V boundary | No self-operated deposit→V→transfer→cashout wallet unless separately compliant/approved. |
| Tax | TaxAssessment abstraction; no hard-coded tax assumption inside Tournament Domain. |
| Privacy/KYC | Data minimization; prefer provider verification state/token over storing raw identity docs. |
| Publisher | Publisher policy/version/approval capability checked for commercial tournament. |

| REAL_MONEY_ENTRY_ENABLED=false<br>REAL_MONEY_PAYOUT_ENABLED=false<br>LICENSED_PAYMENT_PROVIDER_REQUIRED=true<br>PUBLISHER_COMPLIANCE_REQUIRED=true<br>LEGAL_APPROVAL_REQUIRED=true<br>TAX_POLICY_REQUIRED=true<br> |
| --- |

PART III

COMMANDS, API & AUDIT CONTRACTS

Chuyển domain invariant thành handler contract, REST/WS schema, stable errors và auditable administrative actions.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# 23. Command / Query Catalog & Handler Contract

Mỗi command phải chỉ rõ actor, guard, transaction, lock, side-effect, event, audit và idempotency.

| TRACEABILITY | System Spec v2.5 — API/Domain ownership + all domain lifecycle chapters. |
| --- | --- |

## 23.1 Handler template

| Field | Required |
| --- | --- |
| Command name | Verb + aggregate intent, e.g. JoinTournamentTeam. |
| Actor context | user_id, roles/capabilities, assignment/resource scope. |
| Input DTO | Validated and allow-listed; no trusted user_id from body when token supplies it. |
| Preconditions | State + eligibility + time + policy guards. |
| Authorization | RBAC + resource/attribute check. |
| Idempotency | Required? scope + request hash. |
| Transaction/locks | Rows/aggregate lock order. |
| Effects | Aggregate, ledger, snapshot, audit. |
| Events | Semantic outcomes in outbox. |
| Errors | Stable error codes. |

## 23.2 P0 command catalog

ConfirmReadiness / ReportReadinessIssue / SendReadinessReminder

ConfirmPlayerNoShow / ConfirmTeamForfeit / FinalizeWalkover

StartMatchCompanionSession / CreateCaptureIntent / CompleteEvidenceCapture / RequestRecapture

ResolveHeadToHeadDispute / SaveBattleRoyalePlacementDraft / SubmitBattleRoyalePlacement / CorrectBattleRoyalePlacement

PayPenaltyObligation / ReconcileTournamentNoShowSettlement / ClearCompetitionRestriction

| Module | Commands |
| --- | --- |
| Identity | RegisterUser, VerifyEmail, Login, RefreshSession, AcceptRuleVersion, RevokeSession |
| Game | CreateGameAccount, UpdateGameAccount, VerifyGameAccount |
| Template/Schedule | PublishTemplateVersion, PublishPricingPlan, CreateScheduleSlot, SpawnTournamentInstance, ApproveInstance |
| Team/Queue | CreateTeam, JoinTeam, TransferTeam, WithdrawFromQueue, ChangeTeamAccess, ExpireIncompleteTeam |
| Lock | FinalLockInstance, CreateCompetitionEntries, CancelInstanceAndReleaseHolds |
| Operator | CreateOperatorApplication, SubmitOperatorApplication, ReviewOperatorApplication, RecordOperatorVerificationResult, RecordQualificationAttempt, GrantOperatorQualification, PromoteOperatorTrustTier, SubmitOperatorReview, EditOperatorReview, ModerateOperatorReview, RebuildOperatorReputation, SelfRegisterAssignment, AutoAssignOperator, ConfirmAssignment, CancelAssignment, ReplaceOperator, OperatorCheckIn, CompleteAssignment |
| Tournament | CreateTournament, PlayerCheckIn, ApplyNoShow, StartTournament, FinalizeTournament |
| Match/Result | PrepareLobby, StartMatch, SubmitResult, OpenDispute, ResolveDispute, AppealDecision, FinalizeMatch |
| Finance | CreateParticipationHold, ReleaseHold, CaptureTournamentRevenue, AllocateTournamentFund, CreatePrizeEntitlements, CreateOperatorCommission, ReconcileFund |
| Moderation | OpenModerationCase, RecordViolation, ApplySanction, SubmitAppeal, ResolveAppeal |
| Season/Event | ActivateSeason, PublishEventCampaign, ActivateEvent, EndEvent, FreezeLeaderboards, FinalizeSeason, GrantSeasonRewards |

## 23.3 P0 query catalog

GetTournamentReadinessBoard / GetCheckInNoShowReview / GetMatchEvidenceThread

GetBattleRoyalePlacementDraft / GetPenaltyObligations / GetTournamentPenaltyRevenueBreakdown

| Area | Queries |
| --- | --- |
| Identity | GetMe, GetRequiredRuleAcceptances |
| Tournament discovery | ListGames, ListModes, ListScheduleSlots, GetTournamentTemplate, GetQueueTerms |
| Team | ListTeamsForQueue, GetTeam, GetMyQueueParticipation |
| Tournament | GetTournament, GetBracket, GetCheckInStatus, GetMatch |
| Operator | GetMyOperatorProfile, GetOperatorApplication, GetOperatorQualificationStatus, GetOperatorPublicProfile, ListOperatorReviews, GetOperatorEligibility, ListOperatorOpportunities, GetOperatorAssignments, GetOperatorAvailability |
| Finance | GetWallet, ListLedgerTransactions, GetTournamentFundSummary |
| Engagement | GetCurrentSeason, ListActiveEvents, GetEventProgress, GetLeaderboard, GetMyRank, GetPrestigeHistory |

## 23.4 Player Profile Commands & Queries

| Type | Name | Key behavior |
| --- | --- | --- |
| Command | UpdateUserProfile | Validate ProfilePolicy + expected version + handle uniqueness; audit/outbox; no stats/wallet mutation. |
| Command | SetProfileVisibility | Allow-listed privacy fields only; safe defaults; invalidate public projection. |
| Command | EquipPrestige | Delegates to Engagement; entitlement must be owned/active/equippable. |
| Query | GetOwnProfile | Editable profile + visibility + capabilities; dedicated security/finance fields excluded. |
| Query | GetPublicProfile | Viewer-aware public-safe composition; block/privacy enforcement server-side. |
| Query | GetCareerStatistics | Filter by Game/GameMode/Season scope; projection from Engagement. |
| Query | ListPublicTournamentHistory | Paginated history from final tournament snapshots with privacy/redaction. |

# 24. REST API Contract & Endpoint Families

OpenAPI is machine-readable source of truth. Frontend handles error.code, never parses free-form message.

| TRACEABILITY | System Spec v2.5 — Ch. 29 API & Idempotency Contracts. |
| --- | --- |

## 24.1 Global convention

| Base: /api/v1<br>Authorization: Bearer <access_token><br>Critical mutation: Idempotency-Key + X-Request-Id<br>Success: { success:true, data, meta:{ request_id, server_now? } }<br>Error: { success:false, error:{ code,message,details }, meta:{ request_id } }<br> |
| --- |

| HTTP | Use |
| --- | --- |
| 200/201 | Successful query/create/update command result. |
| 202 | Accepted async workflow where canonical state is pending. |
| 204 | Success no content. |
| 400 | Malformed/schema error. |
| 401 | Unauthenticated/expired token. |
| 403 | Authenticated but unauthorized/resource scope denied. |
| 404 | Resource absent or intentionally hidden. |
| 409 | Version/state/idempotency conflict. |
| 422 | Business rule/eligibility failure. |
| 429 | Rate limit. |

## 24.2 Endpoint families

Readiness: POST /tournaments/{id}/readiness; POST /tournaments/{id}/readiness-issue; operator GET readiness/check-in board; POST /operator/tournaments/{id}/confirm-no-show|team-forfeit.

Companion/Evidence: POST /matches/{id}/companion-sessions; POST /matches/{id}/evidence/capture-intents; POST /evidence/{id}/complete; GET /matches/{id}/evidence-thread; POST /evidence/{id}/request-recapture.

Result: POST /matches/{id}/resolve-dispute; GET/PUT /matches/{id}/br-placement-draft; POST /matches/{id}/br-placement-submit; POST /matches/{id}/br-placement-corrections.

Penalty: GET /users/me/penalty-obligations; POST /penalty-obligations/{id}/pay; admin/finance tournament penalty-revenue read endpoints.

| Area | Representative contract |
| --- | --- |
| Auth/Identity | POST /auth/register; POST /auth/login; POST /auth/refresh; POST /auth/verify-email; GET /users/me; POST /users/me/rule-acceptances |
| Games | GET /games; GET /games/{id}/modes; GET/POST/PATCH /users/me/game-accounts |
| Schedule/Discovery | GET /schedule-slots; GET /schedule-slots/{id}; GET /queues/{id}/terms |
| Team/Queue | GET /queues/{id}/teams; POST /queues/{id}/teams; POST /teams/{id}/join; POST /queues/{id}/transfer-team; DELETE /queues/{id}/participation |
| Tournament | GET /tournaments/{id}; GET /tournaments/{id}/bracket; POST /tournaments/{id}/check-in |
| Match | GET /matches/{id}; POST /matches/{id}/result-submissions; POST /matches/{id}/disputes; POST /disputes/{id}/appeals |
| Operator | POST /operator/applications; GET /operator/me/profile\|application\|qualifications; GET /operators/{id}; GET /operators/{id}/reviews; POST /tournaments/{id}/operator-review; PATCH /operator-reviews/{id}; GET /operator/opportunities; assignment confirm\|decline\|cancel\|check-in; admin review/qualification/trust endpoints. |
| Wallet | GET /wallet; GET /wallet/ledger; GET /finance/tournaments/{id}/fund-summary (staff scope) |
| Season/Event/BXH | GET /seasons/current; GET /events; GET /events/{id}; GET /leaderboards; GET /leaderboards/{id}; GET /users/me/prestige |
| Admin | Template/pricing/schedule/event/leaderboard/moderation/finance endpoints under scoped admin authorization. |

| OPENAPI RULE | Every endpoint used by frontend MUST be defined with request/response/error examples before frontend client generation. Hand-written duplicate DTO types across apps are prohibited. |
| --- | --- |

## 24.3 Player Profile Endpoint Family

| Method/path | Notes |
| --- | --- |
| GET /api/v1/users/{id}/profile | Public-safe profile + capabilities; privacy/deactivation aware. |
| GET /api/v1/users/me/profile | Own profile/editor state. |
| PATCH /api/v1/users/me/profile | Expected version; UpdateUserProfileCommand. |
| PUT /api/v1/users/me/profile/privacy | SetProfileVisibilityCommand. |
| GET /api/v1/users/{id}/career | Career/season statistics filters. |
| GET /api/v1/users/{id}/tournaments | Paginated public history. |
| GET /api/v1/users/{id}/prestige | Prestige collection. |
| PUT /api/v1/users/me/prestige/equipped | Equip frame/title; Engagement authority. |

# 25. WebSocket / Realtime Contract

Live ops events include readiness updates, result evidence posted/recapture requested, team forfeit/walkover, BR placement state and penalty/restriction capability changes. Realtime carries IDs/status/version, never private evidence bytes or lobby secret.

Realtime is notification/fan-out, not source of truth. Gap/reconnect triggers canonical REST refetch.

| TRACEABILITY | System Spec v2.5 — Notification & Realtime / Offline-Reconnect. |
| --- | --- |

| Channel | Audience / auth | Examples |
| --- | --- | --- |
| user:{userId} | self only | notification.created, wallet.updated, sanction.updated, event.progress.updated |
| tournament:{id} | eligible participant/operator/staff | tournament.state.changed, bracket.updated, announcement.created |
| match:{id} | match participants/operator/staff | match.state.changed, lobby.updated, result.updated, dispute.updated |
| conversation:{id} | authorized members | message.created (P1/P2) |

Every event includes event_id/event_type/event_version/aggregate_id/aggregate_version/occurred_at.

Client ignores stale aggregate_version.

If version gap detected or reconnect after offline: refetch REST aggregate before trusting subsequent UI state.

Sensitive lobby credentials delivered only to authorized channel/REST response; never public tournament channel.

# 26. Error Code Registry

Add stable errors: READINESS_WINDOW_CLOSED, READINESS_ALREADY_CONFIRMED, CHECKIN_STILL_OPEN, NO_SHOW_GUARD_NOT_MET, TEAM_ROSTER_STILL_VALID, NO_SHOW_RESPONSIBILITY_UNRESOLVED, MATCH_COMPANION_UNAVAILABLE, CAPTURE_SESSION_INVALID, EVIDENCE_ALREADY_COMPLETED, EVIDENCE_CAPTURE_FAILED, RESULT_EVIDENCE_INSUFFICIENT, BR_PLACEMENT_INVALID, BR_PLACEMENT_DUPLICATE, PENALTY_OBLIGATION_ALREADY_PAID, PENALTY_PAYMENT_INSUFFICIENT_AVAILABLE, TOURNAMENT_PARTICIPATION_RESTRICTED.

Stable error.code is part of product contract and must be testable.

| TRACEABILITY | System Spec v2.5 — Representative Error Codes + domain rules. |
| --- | --- |

| Code | HTTP | Meaning | Retry/Action |
| --- | --- | --- | --- |
| ACCOUNT_EMAIL_ALREADY_EXISTS | 409 | Canonical email already mapped. | No |
| EMAIL_NOT_VERIFIED | 422 | Capability requires verified email. | After verification |
| REQUIRED_RULE_NOT_ACCEPTED | 422 | Missing current rule acceptance. | After acceptance |
| ACCOUNT_SUSPENDED | 403 | Temporary suspension. | After expiry/admin |
| ACCOUNT_BANNED | 403 | Permanent ban. | Appeal only |
| INSUFFICIENT_V | 422 | Not enough AVAILABLE for hold. | After funding/policy |
| QUEUE_FULL | 409 | No queue/team capacity. | Maybe alternative instance |
| TEAM_SLOT_UNAVAILABLE | 409 | QueueTeamSlot race/capacity. | Yes re-read |
| TEAM_PASSWORD_INVALID | 422 | Protected team credential invalid. | Yes |
| TEAM_FULL | 409 | No member slot. | Alternative team |
| TEAM_SCHEDULE_CONFLICT | 422 | One or more members overlap. | Choose other slot |
| SCHEDULE_CONFLICT | 422 | User player/operator commitment overlap. | Choose other slot |
| REGISTRATION_LOCKED | 409 | Past final lock/LOCKING. | No |
| OPERATOR_REQUIRED | 422 | No valid operator at final validation. | Replacement/admin |
| OPERATOR_SCHEDULE_CONFLICT | 422 | Operator overlap. | Choose another operator |
| IDEMPOTENCY_KEY_REUSED | 409 | Same key, different request hash. | Use new key |
| RESULT_CONFLICT | 409 | Submissions mismatch / revision conflict. | Dispute flow |
| DISPUTE_WINDOW_CLOSED | 409 | Normal dispute window elapsed. | Escalation policy only |
| PRICING_PLAN_OVER_ALLOCATED | 422 | Allocation total != expected gross. | Fix config |
| REAL_MONEY_CAPABILITY_DISABLED | 403 | Production gate not enabled. | No bypass |

# 27. Audit & Administrative Action Contract

Audit no-show confirmation stores roster snapshot, contact attempts, responsibility classification, Operator actor, policy version and derived consequence amounts. Audit result resolution stores evidence refs + chosen winner/placement revision. Operator never supplies arbitrary financial amount.

Audit records explain who changed what, why and through which request/correlation chain.

| TRACEABILITY | System Spec v2.5 — Governance, Security, Finance, Production controls. |
| --- | --- |

| Must audit | Minimum payload |
| --- | --- |
| Template/pricing/schedule publish | actor, old/new version, reason/change request, timestamp |
| Admin approval/cancel tournament | instance/tournament, reason, affected participants |
| Operator replacement/removal | assignment, source, actor, reason |
| DQ/result/dispute decision | match, revision/evidence refs, actor, reason |
| Sanction/appeal | case, violation, sanction before/after, reviewers |
| Finance finalize/reversal/payout | entitlement/fund/transaction refs, amounts, actor/system |
| Season freeze/finalize/reward | season, leaderboard snapshots, fund/reward policy version |
| Kill switch/compliance gate change | capability, old/new, actor, reason/evidence ref |

| PII/SECRET | Audit can store identifiers/references needed for investigation but MUST NOT log password, token, lobby secret, full sensitive payment/KYC payload. |
| --- | --- |

PART IV

EVENTS, OUTBOX & WORKERS

Semantic domain events, at-least-once delivery, exactly-once business effect, timers và operational attention.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# 28. Domain Event Registry

Events describe business outcomes, not raw table changes.

| TRACEABILITY | System Spec v2.5 — Domain Events & Transactional Outbox. |
| --- | --- |

| {<br>  event_id, event_type, event_version,<br>  aggregate_id, aggregate_version,<br>  occurred_at, actor, correlation_id,<br>  payload<br>}<br> |
| --- |

| Producer domain | Events (representative P0/P1) |
| --- | --- |
| Identity | USER_REGISTERED, USER_EMAIL_VERIFIED, RULE_ACCEPTED, ACCOUNT_STATUS_CHANGED |
| Team/Queue | TOURNAMENT_TEAM_CREATED, TEAM_MEMBER_JOINED, TEAM_MEMBER_TRANSFERRED, PARTICIPATION_WITHDRAWN, TEAM_EXPIRED |
| Schedule/Lock | INSTANCE_CAPACITY_FILLED, INSTANCE_APPROVED, INSTANCE_CANCELLED, COMPETITION_ENTRY_LOCKED |
| Operator | OPERATOR_APPLICATION_SUBMITTED, OPERATOR_APPLICATION_APPROVED/REJECTED, OPERATOR_VERIFICATION_CHANGED, OPERATOR_QUALIFICATION_GRANTED/EXPIRED, OPERATOR_TRUST_TIER_CHANGED, OPERATOR_REVIEW_SUBMITTED/MODERATED, OPERATOR_RELIABILITY_EVENT_RECORDED, OPERATOR_REPUTATION_UPDATED, OPERATOR_ASSIGNMENT_OFFERED/CONFIRMED/LOCKED/CHECKED_IN/COMPLETED, OPERATOR_REPLACEMENT_REQUIRED |
| Tournament | TOURNAMENT_CREATED, PLAYER_CHECKED_IN, PLAYER_NO_SHOW, TOURNAMENT_STARTED, TOURNAMENT_FINALIZED |
| Match/Result | MATCH_STARTED, RESULT_SUBMITTED, MATCH_PROVISIONAL, DISPUTE_OPENED, MATCH_FINALIZED |
| Finance | PARTICIPATION_HOLD_CREATED, HOLD_RELEASED, HOLD_CAPTURED, TOURNAMENT_FUND_ALLOCATED, PRIZE_ENTITLEMENT_CREATED, OPERATOR_COMMISSION_CREATED, FUND_RECONCILED |
| Moderation | MODERATION_CASE_OPENED, SANCTION_APPLIED, APPEAL_RESOLVED |
| Engagement | SEASON_ACTIVATED, EVENT_ACTIVATED, EVENT_PROGRESS_UPDATED, LEADERBOARD_FROZEN, SEASON_FINALIZED, SEASON_REWARD_GRANTED |

## 28.1 Live Operations & Penalty Events

READINESS_REQUESTED, READINESS_CONFIRMED, READINESS_ISSUE_REPORTED, PLAYER_NO_SHOW_CONFIRMED, TEAM_FORFEITED, MATCH_WALKOVER_FINALIZED, MATCH_COMPANION_SESSION_STARTED, RESULT_EVIDENCE_CAPTURED, RESULT_EVIDENCE_POSTED, RESULT_RECAPTURE_REQUESTED, BR_PLACEMENT_PROVISIONAL, PENALTY_OBLIGATION_CREATED, PENALTY_OBLIGATION_PAID, TOURNAMENT_PARTICIPATION_RESTRICTED, TOURNAMENT_PARTICIPATION_RESTRICTION_CLEARED, NO_SHOW_PENALTY_REVENUE_RECOGNIZED.

## 28.2 Versioning

Non-breaking additive payload can keep event_version when consumers tolerate unknown fields; breaking semantic/schema change requires new version.

Consumer must not infer DB schema from event payload.

Event type should be past-tense semantic outcome.

## 28.3 Player Profile Events

| Event | Producer / consumers |
| --- | --- |
| USER_PROFILE_UPDATED | Identity → profile cache/search/social invalidation. |
| PROFILE_VISIBILITY_UPDATED | Identity → public projection/cache invalidation. |
| PRESTIGE_EQUIPPED | Engagement → profile/UI projection refresh. |
| PROFILE_CONTENT_MODERATION_CHANGED | Moderation/Identity → public projection visibility update. |

# 29. Transactional Outbox & Consumer Idempotency

Business state and outbox event commit together; publishing happens after commit.

| TRACEABILITY | System Spec v2.5 — Transactional Outbox contract. |
| --- | --- |

| BEGIN<br>  mutate aggregate + version<br>  write ledger/audit where applicable<br>  INSERT infra.outbox_event(...)<br>COMMIT<br><br>worker publishes -> consumer checks infra.processed_event(consumer,event_id)<br> |
| --- |

| Component | Required behavior |
| --- | --- |
| outbox_event | status/attempts/next_attempt_at; payload immutable; correlation id. |
| publisher | Batch claim with SKIP LOCKED; exponential retry; dead-letter/attention threshold. |
| processed_event | UNIQUE(consumer_name,event_id); insert in same transaction as consumer business effect. |
| consumer | Idempotent; duplicate event returns success/no second effect. |

# 30. Worker / Scheduler Registry

T-3h Readiness Request Worker + reminder worker: idempotent per roster/member/window.

Check-in/No-show Deadline Worker creates attention; final PLAYER_FAULT classification remains guarded policy command.

Evidence Delivery/Thread Worker retries structured message without duplicates.

Result Finality Worker: provisional/appeal deadline → FINAL exactly once; dependent bracket slot only after FINAL.

Penalty Settlement/Reconciliation Worker: refunds, obligation/collection, NO_SHOW_PENALTY_REVENUE and restriction state idempotently.

All deadlines are server-side and retry-safe. Jobs must be observable and idempotent.

| TRACEABILITY | System Spec v2.5 — Scheduling, Operator, Match, Season, Finance. |
| --- | --- |

| Worker | Trigger | Effect | Concurrency/idempotency |
| --- | --- | --- | --- |
| OutboxPublisher | continuous/short interval | claim pending outbox → publish | SKIP LOCKED + retry |
| RegistrationOpener | hourly or slot-driven | open rolling ~7-day slots/queues | unique slot/window |
| CapacityWarning | config previous-day offset | warn incomplete instance + alternatives | job key instance+warning_version |
| FinalLockWorker | T-3h exact | final validate + lock or cancel/release | instance row lock |
| OperatorOffer/Replacement | on capacity filled / cancellation | find qualified available no-conflict operator | assignment uniqueness + commitment lock |
| CheckInDeadline | template time | apply no-show policy | participant+deadline idempotency |
| ProvisionalExpiry | dispute window end | PROVISIONAL→FINAL if no dispute | match version lock |
| AppealExpiry | appeal deadline | close/finalize eligible decision | case lock |
| EventLifecycle | scheduled timestamps | SCHEDULED→ACTIVE→ENDED | campaign version/status |
| SeasonCloser | season end | CLOSING/freeze/finalization orchestration | season advisory/row lock |
| LeaderboardRebuilder | on correction / scheduled | recompute projection/streak | scope lock/version |
| PayoutWorker | eligible entitlement | tax/payout adapter | payout idempotency key |
| ReconciliationWorker | daily + tournament/season close | ledger/fund/provider checks | attention on mismatch |
| NotificationDelivery | async | deliver intent to push/email/in-app | dedupe delivery key |
| OperatorReputationProjector | assignment/review/moderation events | append reliability event / rebuild score, rating count, trust eligibility | processed_event + operator scope lock |
| OperatorProbationEvaluator | assignment COMPLETED / qualification change | evaluate PROBATION→QUALIFIED/TRUSTED policy | operator profile row lock + policy_version |

## 30.1 Profile Projection & Moderation Jobs

| Job | Trigger / semantics |
| --- | --- |
| profile_projection_invalidate | Profile/prestige/team/stats/operator events; invalidate cache/non-authoritative projection idempotently. |
| profile_content_moderation | Changed bio/avatar/display name when moderation policy enabled; flagged content updates moderation state, never silently deletes User. |

# 31. Notification & Attention Processing

T-3h readiness request/reminders, check-in critical alerts, evidence posted/recapture, mismatch/placement dispute, team-risk/no-show and unpaid obligation restriction are first-class notification/attention intents. Operator attention must not display platform profit as an incentive.

Notification failure must not roll back canonical tournament/finance result. Critical operational failures create attention records.

| TRACEABILITY | System Spec v2.5 — Notifications/Realtime + Reliability. |
| --- | --- |

| Priority | Default | Examples |
| --- | --- | --- |
| NORMAL | In-app | Bracket update, routine state change. |
| IMPORTANT | In-app + Push | Check-in open, capacity warning, assignment offer. |
| CRITICAL | In-app + Push (+ staff surface) | T-5 check-in, lobby changed, T-3h cancellation, operator incident, finance mismatch. |

Store NotificationIntent before provider delivery when important for audit/retry.

Provider outage → delivery retry/attention; do not mutate tournament state.

Official tournament messages bypass social block/mute where product policy requires mandatory communication.

PART V

DATA, TRANSACTIONS & CONCURRENCY

Physical PostgreSQL design, constraints, atomic boundaries, lock order, migrations và ephemeral storage.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# 32. PostgreSQL Physical Architecture

Schema-per-domain with strict foreign-key/unique/check constraints as final invariant guard.

| TRACEABILITY | System Spec v2.5 — PostgreSQL Data Architecture. |
| --- | --- |

| Schema | Representative tables |
| --- | --- |
| identity | user_account, credential, session, email_verification, rule_document, rule_acceptance |
| game | game, game_mode, rule_version, game_account, publisher_policy |
| tournament | template, pricing_plan, prize_rule, schedule_template, schedule_slot, instance, queue, queue_team_slot, tournament_team, team_member, competition_entry, roster, tournament, match, result_revision, dispute |
| operation | operator_application, operator_profile, operator_verification, operator_game_qualification, operator_qualification_attempt, operator_availability, operator_assignment, schedule_commitment, operator_review, operator_reliability_event, operator_reputation_snapshot, tournament_room, lobby_secret, operation_issue |
| wallet | wallet_account, ledger_transaction, ledger_entry, participation_hold, tournament_fund, prize_entitlement, operator_commission_entitlement, season_reward_fund, reward_entitlement |
| payment | payment_intent, refund_intent, payout_intent, provider_webhook, tax_assessment |
| moderation | report, moderation_case, violation, sanction, appeal |
| engagement | season, event_template, event_campaign, event_definition_version, objective, progress, competitive_stat_tx, competitive_stat, leaderboard_definition, leaderboard_entry, snapshot, prestige_grant |
| notification/media/audit/infra | notification_intent, evidence_asset, audit_log, idempotency_record, outbox_event, processed_event |

## 32.1 Type rules

| Concept | PostgreSQL | Rule |
| --- | --- | --- |
| ID | UUID | UUIDv7 may be app-generated; never sequential business IDs as authorization secret. |
| Money/V | BIGINT | Integer units only; checked non-negative where applicable. |
| Time | TIMESTAMPTZ | UTC canonical. |
| Business date | DATE | Use only where timezone shift must not change calendar day. |
| State | TEXT/check or enum strategy | Migration-safe; stable contract mapping. |
| Version | BIGINT/INTEGER | Increment on aggregate mutation. |
| JSONB | Limited | Provider raw/metadata or versioned config only; not excuse to skip relational constraints. |

# 33. Entity/Table/Constraint Registry

Database constraints backstop application logic and make race conditions safe.

| TRACEABILITY | System Spec v2.5 — all domain invariants; Appendix state/entity registries. |
| --- | --- |

| Table | Constraint | Purpose | Priority |
| --- | --- | --- | --- |
| identity.user_account | UNIQUE(canonical_email) | One canonical verified email mapping. | Critical |
| tournament.tournament_team | UNIQUE(queue_id, normalized_name) WHERE active | Unique team name per queue. | High |
| tournament.team_member | UNIQUE(queue_id,user_id) WHERE active | One active membership per queue. | Critical |
| wallet.participation_hold | UNIQUE(user_id,queue_id) WHERE active | One active participation hold. | Critical |
| tournament.queue_team_slot | UNIQUE(queue_id,slot_no); claimed team unique | Capacity slot ownership. | Critical |
| operation.operator_assignment | One active official assignment per tournament_instance | Exactly one operator. | Critical |
| operation.schedule_commitment | No simple exclusion across arbitrary states unless modeled; application row locks + overlap query; optional GiST range exclusion if adopted via ADR | Prevent double booking. | Critical |
| infra.idempotency_record | UNIQUE(actor_scope,operation,key) | Same key maps one request hash/result. | Critical |
| infra.processed_event | UNIQUE(consumer,event_id) | Deduplicate event effect. | Critical |
| wallet.ledger_entry | Transaction balancing validated before commit; transaction immutable | Double-entry invariant. | Critical |
| engagement.leaderboard_definition | Unique logical board key per season/scope | No duplicate rewarded board. | High |
| operation.operator_application | One active submitted/reviewable application per user | Prevent duplicate onboarding races. | High |
| operation.operator_game_qualification | Unique effective operator+game+mode qualification | Assignment qualification authority. | Critical |
| operation.operator_review | UNIQUE(operator_assignment_id, reviewer_user_id) | One participant review per completed assignment. | High |
| operation.operator_reputation_snapshot | UNIQUE(operator_id) | Single rebuildable reputation projection. | Medium |

## 33.1 Live Operations / Evidence / Penalty Tables

tournament_member_readiness UNIQUE(tournament_id,user_id); match_companion_session; evidence_capture; official_match_thread_message; battle_royale_placement_revision; penalty_obligation; competition_restriction; team_no_show_settlement.

evidence_capture COMPLETE is immutable; unique client/idempotency reference prevents duplicate complete; object hash stored.

BR placement revision stores one entry per revision; application validates complete permutation 1..N.

penalty_obligation remaining >= 0, paid <= principal; one canonical active obligation per user+tournament+reason occurrence.

## 33.2 Player Profile Tables & Constraints

| Table | Required constraints/indexes |
| --- | --- |
| identity.user_profile | PK user_id; UNIQUE(normalized_handle); FK avatar_asset_id nullable; version >= 0; one profile/User. |
| identity.profile_visibility_settings | PK/FK user_id; allow-listed visibility enum values; policy_version; one settings row/User. |

•  No raw KYC, payout/bank, wallet balance, sanctions or competitive aggregates in user_profile.

•  Concurrent handle claim resolved by DB unique constraint, not pre-check alone.

•  Public-profile serialization MUST use dedicated DTO/query projection; never expose ORM entity wholesale.

# 34. Transaction Boundary Matrix

Critical multi-aggregate effects must either commit atomically inside one DB transaction or use explicit saga/entitlement boundaries.

| TRACEABILITY | System Spec v2.5 — team/hold, lock, result, finance, season rules. |
| --- | --- |

| Use case | Atomic set | Boundary | Failure invariant |
| --- | --- | --- | --- |
| Create Team | QueueTeamSlot + TournamentTeam + creator member + Hold + audit + outbox | One DB transaction | Rollback all if Hold fails |
| Join Team | target team/member + Hold + audit + outbox | One DB transaction | member not ACTIVE without Hold |
| Transfer Team | source+target membership, preserve Hold, audit+outbox | One DB transaction | failure leaves source unchanged |
| Withdraw pre-start | membership + release Hold + captain succession/team slot | One DB transaction | deterministic succession |
| Final lock | instance/queue + snapshots + CompetitionEntries + commitments + outbox | One DB transaction where feasible | cancel path separate atomic command |
| Finalize Match | result revision/state + bracket dependency + outbox | One DB transaction | stats async from event |
| Capture start | all participant holds → tournament fund capture | Batch transaction/controlled chunk per policy | no partial invisible capture; reconciliation required |
| Allocate fund | tournament revenue → prize/platform/operator buckets | One finance transaction | allocation == captured revenue |
| Season reward finalize | snapshot ranks + fund allocation + reward entitlements | Orchestrated with finance port; each step idempotent | do not pay before eligibility final |

## 34.1 Team No-show Settlement Boundary

Lock Tournament/Match + roster/check-in → validate Operator/policy → canonical no-show/forfeit/walkover → refunds + forfeiture/penalty collection or obligation + platform revenue → restriction + audit + outbox. DB-owned effects commit atomically; external provider is saga/entitlement boundary.

## 34.2 Evidence Completion Boundary

Complete EvidenceCapture + metadata + structured thread message/outbox in one DB transaction where message is DB-backed; object upload occurs before finalize and orphan cleanup handles unreferenced upload.

## 34.3 Player Profile Transaction Boundaries

| Flow | Atomic scope |
| --- | --- |
| Update profile | Version-check user_profile → validate handle/media/policy → update row → audit → outbox. |
| Update visibility | Version-check settings → update allow-listed visibility → audit → outbox. |
| Equip prestige | Engagement entitlement check + equipped state update + audit/outbox; Profile receives projection refresh. |

# 35. Concurrency, Lock Ordering & Versioning

UI disable is not concurrency control. All high-contention paths require deterministic DB/application coordination.

| TRACEABILITY | System Spec v2.5 — Reliability/Performance concurrency hotspots. |
| --- | --- |

## 35.1 Canonical lock order

ScheduleSlot / TournamentInstance / Queue (when capacity or lock state changes).

TournamentTeam rows — when multiple teams, ascending UUID.

User queue participation / ScheduleCommitment rows — deterministic user UUID order for team validation.

WalletAccount / ParticipationHold rows — ascending account/user UUID.

Tournament / Match aggregate.

Finance fund/entitlement rows.

| DEADLOCK PREVENTION | Every command touching the same resource classes MUST follow the canonical lock order or document a justified ADR. PostgreSQL deadlock retry may exist, but is not the primary correctness strategy. |
| --- | --- |

## 35.2 Hotspot strategy

ConfirmTeamForfeit retry/concurrency locks tournament/match + roster + finance rows deterministically; only one canonical walkover and one obligation per responsible player.

Evidence capture completion uses idempotency/session+capture nonce; thread post unique by evidence_id/message_type.

BR placement submit/correction uses match/result expected_version; concurrent drafts cannot overwrite canonical revision.

| Hotspot | Strategy |
| --- | --- |
| Last QueueTeamSlot | Lock queue/slot + unique constraint; loser gets TEAM_SLOT_UNAVAILABLE. |
| Last Team member slot | Lock team row, count active within transaction, insert unique member. |
| Dynamic instance spawn | Lock ScheduleSlot/active tail instance; unique(slot_id,instance_no). |
| Schedule overlap | Lock relevant user commitment scope; overlap query + insert commitment. |
| Participation hold | Unique active user+queue + wallet row lock + ledger transaction. |
| Match finalization | Match row lock/version; only valid transition to FINAL once. |
| Payout | Unique entitlement/provider idempotency key; status compare-and-set. |

Operator review duplicate race: DB UNIQUE(assignment_id, reviewer_user_id) is final guard; application maps unique violation to OPERATOR_REVIEW_ALREADY_EXISTS.

Reputation rebuild/promotion uses per-operator row/advisory lock + processed_event to avoid double increments or duplicate tier promotion.

## 35.3 Player Profile Concurrency Rules

•  Handle claim uses normalized key + unique index; two concurrent claims produce one success and one HANDLE_TAKEN.

•  Profile edit uses optimistic version/If-Match equivalent; stale edit returns PROFILE_VERSION_CONFLICT rather than last-write-wins.

•  Projection invalidation is idempotent/eventually consistent; privacy authorization checks use canonical settings or fail-safe cache semantics.

# 36. Migrations, Seeds & Fixtures

Database evolution is code-reviewed, forward-applied and reproducible; no manual production table edits.

| TRACEABILITY | System Spec v2.5 — PostgreSQL/Migrations + Definition of Done. |
| --- | --- |

Every schema change has migration and rollback/forward-fix strategy documented; production prefers forward repair over destructive rollback for data migrations.

Migration test: clean DB → latest; prior baseline snapshot → latest; rerun safety where framework supports.

Seed contains stable reference data only (games/modes/policies in dev); fixtures contain scenario data for tests.

Do not seed real credentials/PII/provider secrets.

## 36.1 Required fixtures

lq_team_no_show_1_of_5_10v: 4 present refunds, 1×50V total liability, 0 surplus.

lq_team_no_show_2_of_5_10v: 3 present refunds, 2×50V liability, 50V NO_SHOW_PENALTY_REVENUE.

readiness_no_response_then_checkin: proves readiness ≠ attendance.

companion_capture_postmatch_and_history: same capture API/source + immutable evidence revisions.

br_13_squad_placement_duplicate: invalid placement rejection + correction/final path.

| Fixture | Purpose |
| --- | --- |
| lq_16_team_full | Golden Liên Quân 16-team bracket end-to-end. |
| ff_br_13_squad | Fixed-session BR placement path. |
| last_slot_race | Concurrent create/join capacity tests. |
| operator_replacement | Late cancel/replacement/T-3h lock scenario. |
| result_dispute | Mismatch→DISPUTED→appeal→FINAL. |
| ledger_reversal | Hold/capture/refund/compensating transaction. |
| season_top3 | Leaderboard freeze + Top1/2/3 prestige/reward. |
| operator_trust_lifecycle | Applicant→verified→qualified→probation→trusted with completed assignments/reviews. |
| operator_review_abuse | Outsider/duplicate review, report moderation and low-rating-no-auto-sanction cases. |

## 36.2 Player Profile Fixtures

| Fixture | Purpose |
| --- | --- |
| profile_public_full | Public bio/team/history/game alias + prestige. |
| profile_private | All optional public fields private; validates redaction. |
| profile_blocked_viewer | Viewer blocked; social capabilities/profile exposure restricted. |
| profile_operator_capable | Player profile with safe Operator trust card; no KYC/payout leakage. |
| profile_handle_race | Concurrent normalized handle claim. |

# 37. Redis, Object Storage & Ephemeral Data

Match Companion evidence assets use private object storage, short-lived signed access, content validation, retention class and orphan cleanup. Redis may signal presence/upload progress but must not own evidence/result state.

Redis and object storage improve runtime but must not become hidden canonical business state.

| TRACEABILITY | System Spec v2.5 — Cache/Realtime/Object Storage. |
| --- | --- |

| Storage | Allowed | Forbidden |
| --- | --- | --- |
| Redis | rate limit, cache, distributed job coordination, presence, pub/sub | sole queue/tournament/wallet/result truth |
| Object Storage | evidence/media blobs; signed URL; retention/versioning | result state or authorization metadata only in object tags |
| PostgreSQL | canonical metadata/state/reference to object | large binary media unless explicit justified |

PART VI

EXTERNAL ADAPTERS & SECURITY

Provider ports, authentication/authorization, finance/PII protection, abuse controls và incident kill switches.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# 38. External Integration Ports & Adapters

Provider SDK lives behind ports; provider callback never bypasses domain validation.

| TRACEABILITY | System Spec v2.5 — External Integrations & System Boundaries. |
| --- | --- |

| Port | Methods / contract intent | Failure behavior |
| --- | --- | --- |
| PaymentPort | create/confirm entry payment, query provider reference | PENDING/FAILED; signed webhook + reconciliation |
| RefundPort | request/query refund idempotently | Do not mark refunded until provider/internal policy confirms |
| PayoutPort | create/query payout with idempotency key | Retry-safe; attention on ambiguous state |
| TaxPort | assess(gross, recipient, classification, rule_version) | Return gross/tax/net; never tournament-hardcode tax |
| IdentityVerificationPort | verify age/payout eligibility; return verification state/token | Minimize raw document storage |
| EmailPort / PushPort | send templated notification intent | Delivery failure does not rollback domain |
| ObjectStoragePort | put evidence, signedGetUrl, retention/delete policy | Private by default |
| Clock / IdGenerator | now(), newId() | Deterministic tests |

## 38.1 Webhook rules

Verify signature + event id + amount/currency/reference + timestamp/replay policy.

Persist provider event before/with processing; dedupe by provider_event_id.

Map callback → application command; never directly update wallet/registration table from controller.

# 39. Authentication, Authorization & Session Security

RBAC alone is insufficient; every sensitive access checks resource/assignment/attribute scope.

| TRACEABILITY | System Spec v2.5 — Security & Authorization. |
| --- | --- |

| Area | Baseline |
| --- | --- |
| Password | Argon2id parameters configurable; rate-limit login; no plaintext/logging. |
| Access token | Short-lived; user/session/capability claims; resource authorization still DB/application based. |
| Refresh token | Rotating, hashed at rest, family/session revocation, replay handling. |
| Staff | MFA/passkey/step-up for sensitive finance/moderation/system controls. |
| Authorization | RBAC + ABAC/resource scope; Operator must be assigned to exact tournament. |
| BOLA | Explicit integration tests for cross-user/team/match/lobby/evidence access. |

# 40. Financial, Secret & PII Security

Do not put evidence image bytes/URLs, capture screen content, penalty free-text, lobby secrets or financial obligation details into analytics/push preview. Operator result/no-show commands require assignment/resource authorization + audit.

Sensitive data is minimized, encrypted where needed and excluded from logs/notifications.

| TRACEABILITY | System Spec v2.5 — Security, Privacy/KYC, Finance. |
| --- | --- |

Lobby passwords/withdrawal/provider sensitive identifiers encrypted-at-rest; encryption key outside DB.

Evidence private bucket, random object key, MIME/size/content validation, signed short-lived URL.

Never log access/refresh tokens, password hashes/plaintext, lobby password, full KYC documents, full payment credentials.

Dedicated least-privilege DB role per runtime/environment; backend must not run as postgres superuser.

Secrets loaded from environment/secret manager; .env ignored and only .env.example committed.

## 40.1 Public Profile Data Minimization

•  Public profile DTO is explicit allow-list. Never serialize UserAccount/OperatorProfile/GameAccount/KYC/Wallet ORM objects directly.

•  Bio/display name/avatar upload have rate limit + content abuse controls. Flagged edits keep prior safe public value or pending state per policy.

•  Full Game UID, email, phone, DOB, KYC/provider refs, bank/payout, wallet, private sanctions/evidence and lobby secrets are never public profile fields.

# 41. Rate Limiting, Abuse Protection & Kill Switches

Abuse controls protect authentication, team password, reports, result submissions and provider surfaces.

| TRACEABILITY | System Spec v2.5 — Threat Model + Production controls. |
| --- | --- |

| Surface | Control |
| --- | --- |
| Login/verification | IP + account progressive rate limit; generic auth failure response. |
| Team password | Per user/team rate limit; password hash compare; no password leak in invite URL. |
| Result/evidence | Per match/actor limit; size/type quotas; duplicate request idempotency. |
| Reports/moderation | Rate limit + abuse scoring; reports do not auto-ban. |
| Admin/finance | Step-up/MFA + audit + optional maker-checker. |

## 41.1 Kill switches

Suspend template/game registration.

Stop real-money payment/payout adapter.

Disable auto-assignment.

Pause payout worker.

Freeze sensitive capability by config/incident command.

All kill-switch changes audit actor/reason and never rewrite committed ledger/result history.

PART VII

RELIABILITY & OPERATIONS

Backend phải đúng khi crash/retry/provider outage, có thể quan sát, phục hồi và scale theo hotspot thực tế.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# 42. Observability Contract

Logs/metrics/traces phải giải thích được request, job, event và finance flow mà không leak secret/PII.

| TRACEABILITY | System Spec v2.5 — Reliability, Observability, Performance & DR. |
| --- | --- |

| Signal | Minimum |
| --- | --- |
| Structured log | timestamp, level, service, module, request_id/correlation_id, actor_id (safe), resource, operation, duration, result/error_code. |
| API metrics | request count/latency/error by route family; auth/rate-limit failures. |
| Business metrics | queue fill, instance spawn, T-3h cancellation, operator availability/no-show, check-in/no-show, dispute rate. |
| Finance metrics | hold/capture/release counts, reconciliation mismatch, payout pending/failure, fund settlement. |
| Worker metrics | outbox lag, queue depth, attempts, dead-letter/attention count, job duration. |
| Realtime | connections, reconnect, fan-out failure, version-gap/refetch telemetry if available. |

## 42.1 Health

/live: process alive, no deep dependency check.

/ready: required DB connectivity/migrations/runtime dependencies; Redis degradation policy should not mark core API dead if feature can degrade.

# 43. Reliability, Recovery & Disaster Recovery

PostgreSQL core state survives Redis/realtime/provider outages; workers are retry-safe and failures become visible attention.

| TRACEABILITY | System Spec v2.5 — Reliability/DR. |
| --- | --- |

| Failure | Expected behavior |
| --- | --- |
| Redis unavailable | Canonical REST/tournament/wallet remains; cache/presence/rate-limit fallback policy; no data loss. |
| Worker crash after commit | Outbox remains pending; another worker publishes; consumer dedupes. |
| Object storage outage | Evidence upload WAITING/RETRY/ATTENTION; match canonical state remains consistent. |
| Payment provider ambiguous | Keep internal PENDING/ATTENTION; query/reconcile; do not assume success/failure. |
| Notification provider down | Retry delivery; no rollback of result/deadline. |
| DB outage | Fail closed for mutation; runbook/restore/failover; no Redis write-as-truth workaround. |

## 43.1 Backup/DR

Automated encrypted PostgreSQL backup + PITR.

Periodic restore drill, not backup-only checkbox.

Object storage retention/versioning by evidence/media class.

RPO/RTO values must be approved before Production; finance/tournament/audit highest priority.

# 44. Performance, Capacity & Scaling

Scale stateless runtimes horizontally; optimize measured hotspots before service decomposition.

| TRACEABILITY | System Spec v2.5 — Performance & Scaling. |
| --- | --- |

| Concern | Baseline strategy |
| --- | --- |
| API | Stateless horizontal replicas; DB connection pool budget per replica. |
| WebSocket | Scale nodes with Redis/event transport; subscription authorization remains server-side. |
| PostgreSQL | Primary first; indexes/query plans; read replica only for read-heavy non-authoritative projection when justified. |
| Ledger/audit/outbox | Monitor growth; partition/archive only after measured need. |
| Leaderboard/event | Projection/cache may split read service before transaction core microservice extraction. |

## 44.1 Performance budgets to define in implementation

P95/P99 API latency per endpoint family.

T-3h lock completion deadline for maximum expected instance count.

Outbox publication lag SLO.

Leaderboard top-N query/update SLO.

Reconciliation completion window after tournament/season close.

# 45. Environment Configuration & Local Runtime

Local/test/staging/prod config must be explicit, validated on startup and never silently default to unsafe production values.

| TRACEABILITY | System Spec v2.5 — Repository bootstrap + security. |
| --- | --- |

| Env group | Examples |
| --- | --- |
| Runtime | NODE_ENV, SERVICE_NAME, PORT, LOG_LEVEL |
| Database | DATABASE_URL or HOST/PORT/NAME/USER/PASSWORD, pool size, statement timeout |
| Redis | REDIS_URL, feature toggles for cache/pubsub/rate-limit |
| Auth | ACCESS_TOKEN_TTL, REFRESH_TOKEN_TTL, signing key refs, Argon2 parameters |
| Storage | OBJECT_STORAGE_ENDPOINT/BUCKET/key refs, signed URL TTL |
| Feature gates | REAL_MONEY_ENTRY_ENABLED=false, REAL_MONEY_PAYOUT_ENABLED=false, AUTO_ASSIGNMENT_ENABLED, etc. |
| Provider | PAYMENT_PROVIDER_MODE=sandbox/off, webhook secret refs; KYC/email/push adapter config |

| FAIL CLOSED | Production must not start with missing critical secrets/compliance config. Real-money toggles default false and cannot be enabled only by frontend/env without server validation of required approval state. |
| --- | --- |

PART VIII

TESTING, DELIVERY & HANDOFF

Feature chỉ Done khi invariants, concurrency, contract, failure recovery và observability đều có bằng chứng.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# 46. Test Strategy & Coverage Matrix

Testing maps directly to business risk, not only code coverage.

| TRACEABILITY | System Spec v2.5 — Testing Strategy. |
| --- | --- |

| Layer | Scope | Examples |
| --- | --- | --- |
| Domain unit | Pure rules/state guards | pricing allocation equality, state transition, streak/no-show semantics; operator application/qualification/probation/reputation policy |
| Application | Handler with fake ports/repositories | join team guard order, final lock orchestration |
| Integration | Real PostgreSQL transaction/constraints/concurrency/outbox/ledger | last slot race, hold atomicity, processed_event |
| Contract | OpenAPI/event/ws schema vs implementation | generated client compatibility |
| E2E | Golden user/operator/admin flows | 16-team LQ tournament → prize |
| Failure | Crash/retry/provider outage/reversal | worker crash after commit, ambiguous payout |
| Load | Hot paths and deadline batches | discovery/leaderboard reads, T-3h locks, WS fan-out |

## 46.1 Live Operations & Finance Coverage

Unit: liability/surplus formula; responsibility classification; readiness state guard; BR placement permutation validator.

Integration: no-show transaction/ledger/restriction; evidence completion idempotency; walkover bracket slot; BR revision uniqueness.

E2E: T-3h readiness → check-in → 1/2 no-show variants; Match Companion capture auto-post → result; mismatch L1; BR placement → provisional → final.

Security: Operator cannot set amount/waive penalty/access other Tournament evidence; participant cannot forge match_id/thread scope; public APIs never expose evidence asset directly.

## 46.2 Required test data principles

Use deterministic Clock/Id.

No test depends on wall-clock sleeps when deadline can be advanced by fake clock.

Financial assertions compare ledger entries/balance projection, not only returned DTO.

Concurrency tests use real DB and parallel transactions, not mocked repository.

## 46.3 Player Profile Test Matrix

•  Unit: ProfilePolicy normalization/visibility mapping; prestige equip guard; masked GameAccount policy.

•  Integration: case-insensitive handle uniqueness race; optimistic version conflict; public DTO redaction.

•  Contract: own/public profile schemas never add sensitive fields without explicit version/review.

•  E2E: edit profile → public view; privacy toggle → viewer redaction; block → social capabilities restricted; deactivation → history preserved.

•  Security: alternate endpoint/query params cannot bypass field privacy or block relation.

# 47. Critical Failure / Concurrency Test Scenarios

Readiness reminder retry sends one semantic notification per scheduled key; no-response then valid check-in is not penalized.

Two concurrent ConfirmTeamForfeit calls do not double-refund, double-obligate or double-advance bracket.

Capture upload ack lost → client status query recovers same evidence; no duplicate thread message.

K=2 5×10V formula produces retained 100V / base 50V / surplus 50V and one revenue recognition.

Các case này là release-blocking cho module tương ứng.

| TRACEABILITY | System Spec v2.5 — Failure Scenarios + financial/scheduling invariants. |
| --- | --- |

| ID | Scenario | Expected |
| --- | --- | --- |
| C01 | 2 users claim final QueueTeamSlot concurrently | Exactly one team created; one TEAM_SLOT_UNAVAILABLE; no orphan hold. |
| C02 | 2 users join final member slot concurrently | Exactly one member active; no double count/charge. |
| C03 | Team transfer target fills mid-transaction | Transfer fails and source membership+hold remain unchanged. |
| C04 | Same Idempotency-Key same payload retried | Same stored result; one business effect. |
| C05 | Same key different payload | IDEMPOTENCY_KEY_REUSED; no mutation. |
| C06 | Worker crashes after domain commit before publish | Outbox eventually publishes; consumer effect once. |
| C07 | Duplicate MATCH_FINALIZED delivery | Stats/leaderboard increment once. |
| C08 | Historical FINAL result reversed | Compensating stats + streak rebuild + leaderboard corrected. |
| C09 | Operator late cancel | Assignment LATE_CANCELLED; replacement search; tournament not immediately cancelled before T-3h. |
| C10 | No operator at T-3h | Instance fails final validation/cancels per MVP; holds released. |
| C11 | Redis unavailable | Core REST mutation/read remains correct; presence/cache degraded only. |
| C12 | Payment webhook duplicate/replayed | Provider event deduped; no double ledger/payout effect. |
| C13 | Ledger reconciliation mismatch | FINANCE_ATTENTION; no silent balance rewrite. |
| C14 | Top #1 disqualified before season final | Ranks promote #2→#1 etc; reward/prestige granted only after final snapshot. |
| C15 | Under-18 attempts paid-entry/cash reward in Production config | Server blocks capability; no client bypass. |
| C16 | Outsider or non-completed participant submits Operator review | OPERATOR_REVIEW_NOT_ELIGIBLE; no review/reputation mutation. |
| C17 | Same participant submits review twice concurrently | Exactly one row; loser OPERATOR_REVIEW_ALREADY_EXISTS. |
| C18 | Operator receives many 1-star reviews without evidence | Rating/reputation may change within policy; no automatic sanction/account state mutation. |
| C19 | Duplicate assignment-completed event reaches reputation projector | Reliability/experience effect exactly once; trust promotion idempotent. |
| C20 | Raw KYC provider payload callback contains sensitive document fields | Adapter stores only approved state/reference fields; logs/audit redact sensitive payload. |

## 47.1 Player Profile Critical Scenarios

•  Concurrent handle claim returns deterministic conflict without duplicate normalized handle.

•  Profile projection/cache stale after privacy update MUST fail safe: private field is not exposed while invalidation catches up.

•  Media/avatar upload succeeds but profile transaction fails → orphan media handled by cleanup; profile remains unchanged.

•  Prestige entitlement expires between view and equip command → command rejects and current equipped state remains canonical.

# 48. Vertical Slice Delivery Plan

v2.5 scope: Lock slice adds Readiness; Operator/Tournament slice adds Team No-show/Walkover; Match slice adds Match Companion/Official Thread + bracket resolution + BR Placement; Settlement adds PenaltyObligation/Restriction/NO_SHOW_PENALTY_REVENUE. Implement end-to-end, not as isolated utilities.

Build end-to-end slices; do not prebuild all tables/entities without running product flow.

| TRACEABILITY | System Spec v2.5 — MVP/Alpha Roadmap. |
| --- | --- |

| Slice | Scope | Exit proof |
| --- | --- | --- |
| VSL-00 Foundation | NestJS bootstrap/config/health; Postgres migration; error envelope; idempotency; outbox; audit; OpenAPI/Event Registry skeleton. | API health + migration + outbox smoke test. |
| VSL-01 Identity | Auth, verified email, sessions, rule acceptance, GameAccount, fake wallet account. | Register→verify→login→accept rules→create GameAccount. |
| VSL-02 Template/Schedule/Pricing | Game/mode, template version, pricing, schedule template/slot, instance spawn. | Admin publishes slot; player sees snapshotted terms. |
| VSL-03 Team/Hold/Queue | Create/join/transfer/withdraw, QueueTeamSlot, ParticipationHold. | Concurrent last-slot tests pass. |
| VSL-04 Deadlines/Lock | Warnings, Consolidation/Locking, conflict, CompetitionEntry/Roster snapshot. | T-3h pass/fail paths E2E. |
| VSL-05 Operator/Tournament | Operator application/verification, qualification attempt, probation/trust, availability/assignment/replacement; tournament create, check-in/no-show. | Apply→verify→qualify→probation + one operator/instance + conflict tests; invalid/suspended user cannot bypass. |
| VSL-06 Match/Realtime | Match Room/lobby/ws/reconnect. | Authorized channel + REST refetch gap. |
| VSL-07 Result/Dispute/Bracket | Submission, PROVISIONAL/DISPUTED/FINAL, appeal, bracket advancement. | Only FINAL advances. |
| VSL-08 Settlement | Capture, fund allocation, prize, commission, reconciliation. | Ledger balanced + retry safe. |
| VSL-09 Governance | Moderation/sanction/appeal/account/operator restriction + participant-only Operator review/report + reliability/reputation projection. | Permanent ban + review moderation + duplicate/outsider review + low-rating-no-auto-sanction tests. |
| VSL-10 Season/Stats/BXH | Season, stats tx, leaderboard projection/freeze. | Win/streak/rate corrections tested. |
| VSL-11 Dynamic Event/Prestige | Campaign engine, progress, reward entitlements, frames/titles/badges. | No hard-coded event; duplicate event idempotent. |
| VSL-12 Production Integration | Payment/KYC/tax/payout adapters and compliance gate. | Real money remains OFF until all gates pass. |

# 49. CI/CD & Local Developer Workflow

A new backend developer must bootstrap, migrate, test and run all runtimes from documented commands.

| TRACEABILITY | System Spec v2.5 — Repository Bootstrap Readiness. |
| --- | --- |

## 49.1 Expected commands

| pnpm install<br>pnpm db:migrate<br>pnpm db:seed<br>pnpm dev:api<br>pnpm dev:worker<br>pnpm dev:realtime<br>pnpm test<br>pnpm test:integration<br>pnpm test:contract<br>pnpm test:e2e<br>pnpm lint<br>pnpm build<br> |
| --- |

## 49.2 CI gates

Typecheck + lint.

Unit/application tests.

Migration from clean DB + integration tests with PostgreSQL.

OpenAPI/Event contract validation.

E2E/failure tests for changed critical module.

Build api/worker/realtime.

Secret scan/dependency/security checks per project policy.

# 50. Definition of Done

For live-operation features, DoD additionally requires deterministic server-time/readiness/no-show guards, capability-safe capture fallback, append-only evidence/result revisions, idempotent refund/penalty revenue, authorization tests and frontend attention/error mapping.

A backend feature is Done only when contract, implementation, evidence and operations are aligned.

| TRACEABILITY | System Spec v2.5 — Definition of Done. |
| --- | --- |

| Category | Done when |
| --- | --- |
| Business | Invariant/state transition traced to System Spec/ADR. |
| Contract | OpenAPI/event/error/ws schema updated before dependent client merge. |
| Data | Migration + constraints/indexes; no manual DB edit required. |
| Security | Authorization/BOLA/idempotency/rate limit/audit where applicable. |
| Finance | Balanced ledger + reversal/reconciliation path if money-affecting. |
| Concurrency | Race test for capacity/hold/finalization/payout hotspots. |
| Tests | Unit/application/integration/contract/E2E/failure tests appropriate to risk. |
| Observability | Logs/metrics/attention/runbook for operational failure. |
| Privacy | No secret/PII leak in logs/errors/notification. |
| Docs | README/ADR/contract/registry updated. |

# 51. Backend Handoff Checklist

Checklist để một dev/team khác nhận codebase và tiếp tục mà không cần reverse-engineer hidden rules.

| TRACEABILITY | This package — final delivery contract. |
| --- | --- |

| Deliverable | Required handoff evidence |
| --- | --- |
| Source | api/worker/realtime compile and run; module owners documented. |
| Database | All migrations/seeds/fixtures; ERD/table registry; dedicated role. |
| Contracts | OpenAPI/Event/Error/WS registries generated/validated. |
| Architecture | ADR + domain ownership + transaction/concurrency notes. |
| Tests | Passing reports for unit/integration/contract/E2E/failure; critical scenarios documented. |
| Operations | Health endpoints, dashboards/metrics list, attention queues, runbooks. |
| Configuration | .env.example + startup validation + safe feature-gate defaults. |
| README | One-command/clear local bootstrap + troubleshooting. |

PART A–J

IMPLEMENTATION REGISTRIES

Compact registries dùng chung bởi Backend, Frontend, QA và DevOps. Khi conflict, chapter contract + System Spec/ADR có precedence.

| BACKEND IMPLEMENTATION CONTRACT |
| --- |

# A. Core State Registry

| Concept | Values / baseline |
| --- | --- |
| ParticipantType | SOLO \| TEAM |
| TeamAccess | OPEN \| PASSWORD_PROTECTED |
| RegistrationPhase | FORMATION_OPEN \| CONSOLIDATION \| LOCKING \| CLOSED |
| TournamentTeamState | FORMING \| READY \| ACTION_REQUIRED \| LOCKED \| EXPIRED \| CANCELLED |
| QueueState | OPEN \| VALIDATING \| READY \| LOCKED \| CONVERTED \| EXPIRED \| CANCELLED |
| DurationMode | BRACKET_VARIABLE \| FIXED_SESSION |
| AssignmentSource | SELF_REGISTERED \| AUTO_ASSIGNED \| ADMIN_ASSIGNED |
| OperatorAssignmentState | OFFERED \| CONFIRMED \| LOCKED \| CHECKED_IN \| ACTIVE \| COMPLETED \| DECLINED \| CANCELLED \| LATE_CANCELLED \| NO_SHOW \| REPLACED \| REMOVED |
| MatchState | CREATED \| PREPARING \| READY \| PLAYING \| RESULT_PENDING \| PROVISIONAL \| FINAL \| DISPUTED \| CANCELLED |
| AccountStatus | ACTIVE \| RESTRICTED \| TEMPORARILY_SUSPENDED \| PERMANENTLY_BANNED |
| OperatorProfileStatus | ACTIVE \| SUSPENDED \| REVOKED |
| SanctionState | DRAFT \| ACTIVE \| APPEALED \| UPHELD \| REDUCED \| REVOKED \| EXPIRED |
| EventCampaignState | DRAFT \| SCHEDULED \| ACTIVE \| ENDED \| ARCHIVED \| PAUSED \| CANCELLED |

# B. Entity & Table Registry

| Schema/domain | Tables / entities |
| --- | --- |
| identity | user_account, credential, session, email_verification, rule_document, rule_acceptance |
| game | game, game_mode, rule_version, game_account, publisher_policy |
| tournament | tournament_template, pricing_plan, prize_rule_position, schedule_template, schedule_slot, tournament_instance, queue, queue_terms_snapshot, queue_pricing_snapshot, queue_team_slot, tournament_team, tournament_team_member, competition_entry, tournament_roster, tournament_game_identity_snapshot, tournament, round, match, result_submission, result_revision, dispute_case, appeal |
| operation | operator_application, operator_profile, operator_verification, operator_game_qualification, operator_qualification_attempt, operator_availability, operator_assignment, schedule_commitment, operator_review, operator_reliability_event, operator_reputation_snapshot, tournament_room, lobby_secret, operation_issue |
| wallet | wallet_account, ledger_transaction, ledger_entry, participation_hold, tournament_fund, prize_entitlement, operator_commission_entitlement, season_reward_fund, reward_entitlement |
| payment | payment_intent, refund_intent, payout_intent, provider_webhook_event, tax_assessment |
| moderation | report, moderation_case, violation, sanction, appeal |
| engagement | season, event_template, event_campaign, event_definition_version, event_objective, event_progress, event_reward, competitive_stat_transaction, competitive_statistic, leaderboard_definition, leaderboard_entry, leaderboard_snapshot, seasonal_frame_grant, seasonal_title_grant, legacy_badge_grant |
| infra | idempotency_record, outbox_event, processed_event, audit_log |
| notification/media | notification_intent, notification_delivery, evidence_asset |

## B.1 Live Operations / Evidence / Penalty Entities

TournamentMemberReadiness; MatchCompanionSession; EvidenceCapture; OfficialMatchThreadMessage; BattleRoyalePlacementRevision; PenaltyObligation; CompetitionRestriction; TeamNoShowSettlement.

## B.2 Player Profile Entities

| Entity | Owner |
| --- | --- |
| UserProfile | Identity |
| ProfileVisibilitySettings | Identity |
| PublicProfileProjection (optional) | Read/cache only |

# C. Command / Query Register

| Domain | Commands | Queries |
| --- | --- | --- |
| Identity | Register, VerifyEmail, Login/Refresh, AcceptRule, Suspend/Ban | GetMe, RequiredRules, Sessions |
| Game | Create/Update/VerifyGameAccount, PublishRule | ListGames/Modes, GetGameAccount |
| Tournament config | PublishTemplate/Pricing/Schedule, Spawn/ApproveInstance | ListSlots, GetTerms, GetInstance |
| Registration | Create/Join/Transfer/Withdraw Team, ChangeAccess | ListTeams, GetParticipation |
| Operator | Offer/Confirm/Cancel/Replace/CheckIn/Complete | Opportunities, Assignment, Availability |
| Match | Prepare/Start, SubmitResult, Dispute/Appeal/Finalize | Match/Result/Dispute detail |
| Finance | Hold/Release/Capture/Allocate/Entitle/Reconcile/Payout | Wallet/Ledger/Fund/Entitlement |
| Engagement | Season/Event lifecycle, Freeze/Finalize, GrantReward | Season/Event/Leaderboard/Prestige |

## C.1 Live Operations Commands / Queries

ConfirmReadiness; ReportReadinessIssue; ConfirmPlayerNoShow; ConfirmTeamForfeit; StartMatchCompanionSession; CreateCaptureIntent; CompleteEvidenceCapture; RequestRecapture; ResolveHeadToHeadDispute; Save/Submit/CorrectBattleRoyalePlacement; PayPenaltyObligation; GetReadinessBoard; GetEvidenceThread; GetPenaltyObligations.

## C.2 Player Profile Commands / Queries

| Kind | Name |
| --- | --- |
| Command | UpdateUserProfile |
| Command | SetProfileVisibility |
| Command | EquipPrestige |
| Query | GetOwnProfile |
| Query | GetPublicProfile |
| Query | GetCareerStatistics |
| Query | ListPublicTournamentHistory |

# D. Domain Event Register

| Event | Producer | Primary consumers |
| --- | --- | --- |
| MATCH_FINALIZED | Tournament | Bracket, Engagement, Notification, Audit |
| TOURNAMENT_FINALIZED | Tournament | Finance, Engagement, Notification |
| PARTICIPATION_HOLD_CREATED | Wallet | Tournament/Notification projection |
| TOURNAMENT_FUND_ALLOCATED | Wallet | Finance/Notification/Audit |
| OPERATOR_REPLACEMENT_REQUIRED | Operations | Assignment worker, Admin attention, Notification |
| SANCTION_APPLIED | Moderation | Identity/Operations/Notification |
| EVENT_PROGRESS_UPDATED | Engagement | Realtime/Notification |
| LEADERBOARD_FROZEN | Engagement | Season finalizer/Reward |
| SEASON_REWARD_GRANTED | Engagement/Finance | Notification/Profile |

## D.1 Live Operations Events

READINESS_REQUESTED; READINESS_CONFIRMED; PLAYER_NO_SHOW_CONFIRMED; TEAM_FORFEITED; MATCH_WALKOVER_FINALIZED; RESULT_EVIDENCE_CAPTURED/POSTED; RESULT_RECAPTURE_REQUESTED; BR_PLACEMENT_PROVISIONAL; PENALTY_OBLIGATION_CREATED/PAID; NO_SHOW_PENALTY_REVENUE_RECOGNIZED; TOURNAMENT_PARTICIPATION_RESTRICTION_*

## D.2 Player Profile Events

•  USER_PROFILE_UPDATED

•  PROFILE_VISIBILITY_UPDATED

•  PRESTIGE_EQUIPPED

•  PROFILE_CONTENT_MODERATION_CHANGED

# E. REST Endpoint Register

| Method/path family | Auth / idempotency | Notes |
| --- | --- | --- |
| POST /auth/* | mixed | Register/login/refresh/verify; rate-limited. |
| GET /schedule-slots | user/anonymous policy | Discovery projection. |
| POST /queues/{q}/teams | user + idempotent | Create team + hold atomic. |
| POST /teams/{id}/join | user + idempotent | Password optional; join + hold. |
| POST /queues/{q}/transfer-team | user + idempotent | Preserve hold. |
| DELETE /queues/{q}/participation | user + idempotent | Pre-lock withdraw/release. |
| POST /tournaments/{id}/check-in | user + idempotent | Self only. |
| POST /matches/{id}/result-submissions | participant/operator + idempotent | Append submission. |
| POST /matches/{id}/disputes | eligible + idempotent | Window guard. |
| GET /leaderboards/{id} | read | Projection + my rank. |
| Admin families | staff scoped + audit | Template/schedule/moderation/finance/engagement. |

## E.1 Live Operations Endpoints

Readiness/no-show; match companion/capture/evidence thread; head-to-head resolution; BR placement; penalty obligation payment/finance reads as specified in Ch.24.

## E.2 Player Profile Endpoints

•  GET /users/{id}/profile; GET/PATCH /users/me/profile; PUT /users/me/profile/privacy

•  GET /users/{id}/career; GET /users/{id}/tournaments; GET /users/{id}/prestige; PUT /users/me/prestige/equipped

# F. Worker / Deadline Register

ReadinessRequestWorker; ReadinessReminderWorker; CheckInNoShowAttentionWorker; EvidenceDeliveryWorker; ResultFinalityWorker; PenaltySettlementReconciliationWorker.

| Worker | Default timing | Must be idempotent on |
| --- | --- | --- |
| RegistrationOpener | rolling horizon ≈7 days | slot/template version |
| CapacityWarning | config previous-day | instance + warning policy version |
| FinalLock | T-3h | instance + lock timestamp |
| Operator cancel policy | T-8h normal cutoff; T-3h hard lock | assignment |
| Player check-in deadline | template-specific e.g. T-30m | participant+tournament |
| Provisional finalizer | after dispute window | match+result revision |
| Event lifecycle | campaign start/end | campaign+definition version |
| Season close | 3-month end | season version |
| Payout/Reconcile | entitlement / scheduled | entitlement/provider reference |

# G. Error Code Register

Live-ops errors include readiness/no-show guards, capture/evidence state, BR placement validation, penalty payment/restriction codes defined in Ch.26.

| Category | Codes |
| --- | --- |
| Identity | ACCOUNT_EMAIL_ALREADY_EXISTS, EMAIL_NOT_VERIFIED, REQUIRED_RULE_NOT_ACCEPTED, ACCOUNT_SUSPENDED, ACCOUNT_BANNED |
| Registration | QUEUE_FULL, TEAM_SLOT_UNAVAILABLE, TEAM_PASSWORD_INVALID, TEAM_FULL, TEAM_SCHEDULE_CONFLICT, REGISTRATION_LOCKED |
| Schedule/Operator | SCHEDULE_CONFLICT, OPERATOR_REQUIRED, OPERATOR_SCHEDULE_CONFLICT, OPERATOR_SUSPENDED |
| Finance | INSUFFICIENT_V, HOLD_NOT_ACTIVE, LEDGER_RECONCILIATION_FAILED, PAYOUT_ATTENTION |
| Result | RESULT_CONFLICT, DISPUTE_WINDOW_CLOSED, RESULT_ALREADY_FINAL |
| Contract | IDEMPOTENCY_KEY_REUSED, VERSION_CONFLICT, INVALID_STATE_TRANSITION |
| Compliance | REAL_MONEY_CAPABILITY_DISABLED, AGE_NOT_ELIGIBLE, PUBLISHER_COMPLIANCE_REQUIRED |
| OPERATOR_APPLICATION_NOT_ELIGIBLE | User/account/rule/sanction state does not allow Operator application. |
| OPERATOR_VERIFICATION_REQUIRED | Required verification state missing for onboarding/assignment/payout. |
| OPERATOR_QUALIFICATION_REQUIRED | No valid qualification for requested Game/GameMode. |
| OPERATOR_PROBATION_RESTRICTED | Requested assignment requires higher trust tier. |
| OPERATOR_REVIEW_NOT_ELIGIBLE | Reviewer was not eligible participant or assignment not completed. |
| OPERATOR_REVIEW_ALREADY_EXISTS | One review already exists for reviewer+assignment. |
| OPERATOR_REVIEW_WINDOW_CLOSED | Configured review edit window expired. |

## G.1 Player Profile Errors

| Code | Meaning |
| --- | --- |
| HANDLE_TAKEN | Normalized public handle already claimed. |
| PROFILE_VERSION_CONFLICT | Stale profile/settings version. |
| PROFILE_CONTENT_REJECTED | Content violates profile moderation/validation policy. |
| PROFILE_FIELD_PRIVATE | Requested field is not visible to viewer. |
| PRESTIGE_NOT_EQUIPPABLE | Not owned, expired or incompatible entitlement. |

# H. Transaction & Concurrency Matrix

Live-ops critical transactions: Readiness confirmation; Team Forfeit/Walkover + refund/penalty; Evidence completion/thread message; BR placement submit/correction; Penalty payment/restriction clear.

| Flow | Lock order / guard | Concurrency expected |
| --- | --- | --- |
| Create/Join Team | Queue/Team → user participation → wallet/hold | one winner for final slot |
| Transfer | source/target Team sorted UUID → user → commitment/hold | all-or-nothing |
| Instance spawn | ScheduleSlot → tail instance | unique instance_no |
| Final lock | Instance/Queue → teams/users → commitments/holds | single lock execution |
| Match final | Match/version → bracket dependency | one FINAL revision |
| Payout | RewardEntitlement → provider idempotency | one payout effect |
| Approve Operator Application | lock application + user/operator profile; verify eligibility/current verification; set approved/onboarding state; write audit+outbox; no assignment created. | one payout effect |
| Submit Operator Review | lock assignment/reviewer eligibility scope; validate completed participation + edit policy; insert review; outbox; duplicate unique conflict maps deterministic error. | one payout effect |
| Rebuild Operator Reputation | read canonical assignment/reliability/review facts; replace/update projection under operator scope lock; canonical history remains append-only. | one payout effect |

## H.1 Player Profile Transactions / Races

•  Update profile: version + normalized handle uniqueness + audit/outbox in one transaction.

•  Visibility update: canonical privacy write before projection invalidation.

•  Handle race: DB unique constraint resolves winner.

•  Equip prestige: Engagement transaction owns entitlement/equipped state.

# I. Pricing / Scheduling Presets

| Setting | Baseline |
| --- | --- |
| registration_open_offset | ≈ 7 days / rolling horizon |
| capacity_warning | Configurable, usually previous-day |
| operator_normal_cancel_cutoff | T-8h recommended |
| final_roster/operator_lock | T-3h |
| player_checkin | Template-specific, e.g. T-30m |
| operator_checkin | May start earlier than player |
| overflow | FILL_FIRST next instance only when operational capacity exists |

| Preset | Capacity | Fee | Gross | Prize #1/#2/#3 | Platform | Operator |
| --- | --- | --- | --- | --- | --- | --- |
| LQ 5v5 | 16×5 | 10V | 800V | 400/200/100 | 60 | 40 |
| FF BR | 13×4 | 10V | 520V | 240/120/80 | 50 | 30 |
| FF Clash | 16×4 | 10V | 640V | 320/160/80 | 40 | 40 |
| FF BR | 13×4 | 50V | 2,600V | 1,200/600/400 | 250 | 150 |

# J. Acceptance Scenario Pack

| Scenario | Acceptance outcome |
| --- | --- |
| A01 | Liên Quân 16 teams fill instance #1; #2 opens; admin approves #1; operator confirmed; T-3h lock passes; tournament runs to FINAL; prize/commission/platform reconcile. |
| A02 | Instance incomplete at T-3h; cancel; all HELD released; notify alternative slot; no CompetitionEntry remains. |
| A03 | Operator cancels after T-8h but before T-3h; late-cancel reliability impact; replacement succeeds; tournament proceeds. |
| A04 | Two captains submit same result → PROVISIONAL → no dispute → FINAL → bracket advances. |
| A05 | Mismatched result → DISPUTED → operator/moderator decision → appeal window → FINAL. |
| A06 | Season event consumes TOURNAMENT_FINALIZED once; progress/leaderboard updates; duplicate event has no second effect. |
| A07 | Season end freezes leaderboard; #1 cheating case disqualifies; #2/#3/#4 promote; reward fund reallocated; frame/title/badge granted to final Top3. |
| A08 | Production real-money flags false; paid entry/cash payout endpoint returns capability disabled regardless client request. |

END OF BACKEND IMPLEMENTATION BASELINE

Tài liệu này phải được đọc cùng Tournament_Platform_System_Specification_v2.5 và các machine-readable contracts. Khi implementation phát hiện ambiguity, backend developer không tự invent business rule; phải mở ADR/CCR và cập nhật source of truth trước khi merge.

| RELEASE PRINCIPLE | Backend được xem là professional khi correctness không phụ thuộc thao tác “đúng” của frontend hoặc staff: invariant phải được giữ ở server/DB, retry phải an toàn, financial effect phải audit được và failure phải phục hồi được. |
| --- | --- |
