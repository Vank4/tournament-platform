TOURNAMENT PLATFORM

SYSTEM SPECIFICATION<br>& TECHNICAL ARCHITECTURE

Nền tảng vận hành và hệ sinh thái cạnh tranh cho esports cộng đồng

Community Tournament Operating System

| PHIÊN BẢN | 2.5 — Live Match Operations & No-show Baseline |
| --- | --- |
| NGÀY | 17/10/2026 |
| TRẠNG THÁI | Architecture & Product Specification — Source of Truth |
| PHẠM VI | Product • Tournament Core • Finance • Community • Season/Event/Ranking • Architecture • Compliance • Delivery |

| POSITIONING | “Hệ điều hành cho giải đấu esports cộng đồng”: hợp nhất discovery, đăng ký, đội hình, lịch, vận hành trận đấu, tài chính, kết quả, tranh chấp, cộng đồng và cạnh tranh theo mùa trên một nguồn dữ liệu có audit. |
| --- | --- |

Tài liệu nội bộ • Consolidated baseline triển khai MVP/Alpha và định hướng Production

Executive Summary

Tournament Platform được thiết kế để thay thế quy trình tổ chức giải esports cộng đồng đang phân mảnh giữa mạng xã hội, biểu mẫu, bảng tính, chuyển khoản, công cụ bracket và trao đổi thủ công. Hệ thống cung cấp một luồng end-to-end có kiểm soát từ lúc người chơi khám phá giải cho đến đăng ký, lập đội, giữ phí tham gia, khóa đội hình, check-in, thi đấu, xác minh kết quả, xử lý tranh chấp, phân phối giải thưởng và lưu lịch sử.

| Trụ cột | Mục tiêu hệ thống |
| --- | --- |
| Tournament Core | Chuẩn hóa Template → Slot → Instance → Queue → CompetitionEntry → Match → Result → Final. |
| Operations | Một Operator/instance; qualification, availability, conflict, lock T-3h, replacement và audit. |
| Finance | Participation Hold, immutable double-entry ledger, prize/operator/platform allocation, reconciliation. |
| Governance | Verified identity, Player/Operator rules, evidence-first moderation, appeal, sanction đến permanent ban. |
| Competitive Ecosystem | Season 3 tháng, Dynamic Event Engine, statistics, leaderboard, prestige và seasonal reward. |
| Architecture | Modular Monolith + PostgreSQL + Redis + Outbox/Worker + REST/WebSocket; backend authoritative. |
| Production | Real-money disabled by default; chỉ bật khi legal/payment/tax/publisher/age/privacy gates đạt. |

| SOURCE OF TRUTH | v2.5 thay thế các System Specification trước đó khi có xung đột. Backend/Frontend Work Package là kế hoạch thực thi và không được override business invariants trong tài liệu này. |
| --- | --- |

## Product operating loop

| DISCOVER → REGISTER → CREATE/JOIN TEAM → HOLD → LOCK → CHECK-IN → COMPETE → FINAL RESULT<br>→ PRIZE / STATISTICS → LEADERBOARD / EVENT → SEASON PRESTIGE → NEXT COMPETITION |
| --- |

## MVP/Alpha focus

•  Liên Quân 5v5: 16 đội × 5 người, single elimination, end-to-end từ team formation đến settlement.

•  Free Fire: Battle Royale Squad và Clash Squad để chứng minh engine không hard-code một format.

•  Fake/Sandbox V trong Alpha; không top-up/rút tiền thật.

•  Stable core ưu tiên correctness, audit, idempotency, deadline semantics và failure recovery trước tính năng mở rộng.

Table of Contents

Mục lục được cấu trúc theo luồng đọc từ sản phẩm → vận hành giải → tài chính → hệ sinh thái cạnh tranh → client → kiến trúc → compliance → delivery.

PART I — SYSTEM INTRODUCTION & PRODUCT FOUNDATION

    1. System Introduction    6

    2. Actors, Identity & Access Model    10

    3. Community Governance & Rule Acceptance    12

    4. Core Business Principles & System Invariants    14

PART II — TOURNAMENT & COMPETITION OPERATIONS

    5. Game, GameMode & Game Account    16

    6. Tournament Template, Pricing & Scheduling    17

    7. Registration & Team Formation    19

    8. Eligibility, Snapshots & Locking    21

    9. Tournament Lifecycle & Bracket    23

    10. Operator Workforce    25

    11. Match Room, Lobby, Result & Dispute    28

PART III — FINANCE & SETTLEMENT

    12. Financial Model & Currency    31

    13. Wallet & Double-entry Ledger    32

    14. Tournament Fund Allocation    33

    15. Prize, Operator Commission & Platform Revenue    34

    16. Refund, Reversal & Reconciliation    35

PART IV — COMMUNITY & COMPETITIVE ECOSYSTEM

    17. Social & Community    36

    18. Season System    38

    19. Dynamic Event Engine    39

    20. Competitive Statistics    41

    21. Leaderboard Engine    42

    22. Seasonal Prestige & Rewards    44

PART V — COMMUNICATION & USER EXPERIENCE

    23. Tournament Room    46

    24. Notification & Realtime    47

    25. Offline & Reconnect Behavior    48

    26. Client Platform Contract    49

PART VI — SYSTEM & TECHNICAL ARCHITECTURE

    27. System Architecture    51

    28. Domain Architecture & Ownership    52

    29. API & Idempotency Contracts    55

    30. Domain Events & Transactional Outbox    57

    31. PostgreSQL Data Architecture    58

    32. Cache, Realtime & Object Storage    61

    33. External Integrations & System Boundaries    62

    34. Security & Authorization    63

    35. Reliability, Observability, Performance & DR    65

PART VII — PRODUCTION GOVERNANCE & COMPLIANCE

    36. Production Compliance Model    67

    37. Skill Competition / No-Betting Boundary    68

    38. Age & Minor Policy    69

    39. Payment & Real-money Boundary    70

    40. Tax & Payout    71

    41. Privacy, KYC & Data Protection    72

    42. Consumer Protection    73

    43. Publisher Compliance    74

    44. Production Launch Gate    75

PART VIII — DELIVERY & QUALITY

    45. Testing Strategy    77

    46. Failure & Recovery Scenarios    79

    47. MVP / Alpha Vertical Slice Roadmap    80

    48. Production Readiness & Open Decisions    81

    49. Definition of Done    82

APPENDICES

    Appendix A. Glossary    82

    Appendix B. Core States & State Machines    83

    Appendix C. Domain Event Registry    84

    Appendix D. Representative Error Codes    85

    Appendix E. Critical Sequence Flows    87

    Appendix F. Pricing Presets    89

    Appendix G. Scheduling Presets    90

    Appendix H. Compliance Reference Register    91

    Appendix I. ADR / Decision Index    92

Document Control

| Thuộc tính | Giá trị |
| --- | --- |
| Tên tài liệu | Tournament Platform — System Specification & Technical Architecture |
| Phiên bản | 2.4 |
| Ngày | 17/10/2026 |
| Trạng thái | Consolidated Architecture Baseline / Source of Truth |
| Đối tượng | Product, Backend, Mobile, Web, QA, DevOps, Operator/Admin, Finance/Compliance, Security |
| Kiến trúc | Modular Monolith + Domain Events + Transactional Outbox |
| Dữ liệu | PostgreSQL source of truth; Redis non-authoritative; Object Storage cho media/evidence |
| Tài chính | Immutable double-entry ledger; không có API SetBalance |
| MVP tiền | Sandbox/Fake V; real-money production bị khóa server-side cho tới khi compliance gates đạt |

## Normative language

| Từ khóa | Ý nghĩa |
| --- | --- |
| MUST / BẮT BUỘC | Invariant hoặc requirement không được bỏ qua nếu chưa có ADR được duyệt. |
| MUST NOT / CẤM | Hành vi/dependency bị cấm ở cấp hệ thống. |
| SHOULD / NÊN | Khuyến nghị mặc định; khác đi phải có lý do rõ và được review. |
| MAY / CÓ THỂ | Extension point hoặc lựa chọn không bắt buộc trong MVP. |

## Source-of-truth hierarchy

1. System Specification v2.5 — business invariants, lifecycle, live match operations, Match Companion/evidence, no-show/penalty settlement, architecture và product policy.

2. docs/api/openapi.yaml + docs/events/event-registry.yaml — machine-readable API/event contracts.

3. ADR trong docs/decisions — quyết định thay đổi có chủ đích sau baseline.

4. Database migrations + automated tests — implementation proof; không được âm thầm thay contract.

5. Backend/Frontend Work Package — kế hoạch thực thi; không override System Specification.

## Consolidated decision history

| Baseline | Nội dung đã khóa |
| --- | --- |
| v1.2 | Team Selection, Participation Hold, registration phases, result finality. |
| v1.4 | Frontend visual contract, Flutter/Next.js baseline, repository architecture. |
| v1.5 | Pricing Plan, weekly scheduling, dynamic instances, T-3h lock, Operator workforce. |
| v1.6 | Verified email uniqueness, Community/Player/Operator rules, sanction & appeal. |
| v2.1 | Season, Dynamic Event, Leaderboard, Seasonal Prestige/Reward, Production Compliance. |
| v2.3 | Full information-architecture rewrite; System Introduction, finance/ecosystem/compliance separation, external integration boundary. |
| v2.5 | Player Profile & Privacy baseline: public/own profile contract, field visibility, profile composition, GameAccount exposure, prestige equip, social actions and backend/frontend handoff. |

| COMPLIANCE | Tài liệu mô tả control kỹ thuật/sản phẩm. Tiền thật, thuế, dữ liệu cá nhân, độ tuổi, publisher và mô hình giải có thưởng phải được xác minh lại với chuyên gia/provider theo thị trường trước Production. |
| --- | --- |

PART I

SYSTEM INTRODUCTION & PRODUCT FOUNDATION

Giải thích hệ thống là gì, vì sao tồn tại, dành cho ai, ranh giới sản phẩm và các nguyên tắc cốt lõi trước khi đi vào nghiệp vụ chi tiết.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# 1. System Introduction

## 1.1 Background & Current Problems

Giải esports cộng đồng thường được vận hành bằng nhiều công cụ rời rạc. Mỗi công cụ giải quyết một bước nhỏ nhưng không có một nguồn dữ liệu chung để xác định ai đã đăng ký, tiền đang ở đâu, đội hình nào được khóa, kết quả nào là chính thức và ai có quyền ra quyết định.

| Công đoạn phổ biến | Cách làm thủ công | Rủi ro chính |
| --- | --- | --- |
| Discovery / thông báo | Facebook, Discord, Messenger | Thông tin trôi, khó tìm lịch và điều lệ chính thức. |
| Đăng ký | Google Form / tin nhắn | Trùng dữ liệu, khó kiểm tra capacity/eligibility. |
| Đội hình | Excel / chat | Thay đổi roster thiếu audit, khó lock đúng deadline. |
| Phí tham gia | Chuyển khoản thủ công | Đối soát chậm, refund/prize không có ledger chuẩn. |
| Bracket / lịch | Website bracket riêng | Không kết nối check-in, result, operator và wallet. |
| Kết quả / evidence | Ảnh chụp màn hình | Tranh chấp khó truy lịch sử và xác định finality. |
| Moderation | Quản trị viên xử lý tay | Không có case/evidence/appeal/sanction nhất quán. |
| Giữ chân người chơi | Giải rời rạc | Không có Season, Event, BXH, prestige và career history. |

## 1.2 What is Tournament Platform?

Tournament Platform là Community Tournament Operating System: một nền tảng thống nhất để tổ chức, vận hành, kiểm soát và lưu lịch sử giải đấu esports cộng đồng. Hệ thống không chỉ tạo bracket mà quản lý cả identity, team formation, schedule, operator, wallet/ledger, result/dispute, moderation, realtime, community và competitive ecosystem.

| PRODUCT DEFINITION | Một giải đấu trên nền tảng là một workflow có trạng thái và audit trail; không phải một trang bracket độc lập. |
| --- | --- |

## 1.3 Vision & Mission

| Vision | Trở thành hạ tầng vận hành và hệ sinh thái cạnh tranh cho esports cộng đồng, nơi người chơi có thể bắt đầu từ giải nhỏ và xây dựng danh tiếng thi đấu lâu dài trên cùng một nền tảng. |
| --- | --- |
| Mission | Chuẩn hóa các quy trình vốn thủ công; giảm gian lận và tranh cãi; tự động hóa happy path; làm rõ quyền hạn; tạo động lực quay lại bằng Season/Event/Leaderboard/Prestige. |

## 1.4 Product Objectives

•  Một nguồn dữ liệu chuẩn cho đăng ký, roster, schedule, match, result, finance và moderation.

•  Backend authoritative cho mọi state transition có ảnh hưởng tới quyền lợi hoặc tài chính.

•  Tự động hóa happy path nhưng luôn có attention queue, audit và human override theo policy.

•  Cho phép thêm game, mode, event, leaderboard và pricing bằng configuration/capability thay vì hard-code từng trường hợp.

•  Xây cộng đồng cạnh tranh văn minh bằng rules, sanction, appeal, prestige và lịch sử minh bạch.

## 1.5 Target Users

| Nhóm | Nhu cầu chính | Surface |
| --- | --- | --- |
| Player | Tìm giải, đăng ký, lập đội, thi đấu, nhận thưởng, xem lịch sử, Event/BXH. | Flutter Mobile |
| Captain | Quản TournamentTeam, roster, host khi được giao, submit result. | Flutter Mobile |
| Operator | Phụ trách một tournament instance, check-in, lobby, result exception, handover. | Operator Web |
| Moderator | Xử lý report, sanction, appeal và conflict-of-interest. | Admin Web |
| Finance | Reconciliation, payout, adjustment, financial attention. | Admin Web |
| System Admin | Game/template/schedule/staff/config/feature controls. | Admin Web |
| System/Worker | Deadline, outbox consumers, reconciliation, notification, projections. | Backend |

## 1.6 Value Proposition

| Giá trị | Mô tả |
| --- | --- |
| Unified Operation | Thay thế chuỗi Facebook + Form + Excel + chuyển khoản + bracket + screenshot bằng một workflow. |
| Fairness & Traceability | Rule snapshot, evidence, result finality, immutable ledger, moderation/appeal và audit. |
| Operational Automation | Schedule instances, deadlines, operator assignment, bracket progression, notification, reconciliation. |
| Long-term Competition | Season, Dynamic Event, Leaderboard, title/frame/badge và career history. |
| Extensibility | Configuration/capability-driven; engine ổn định, content và policy có version. |

## 1.7 Product Ecosystem

| TOURNAMENT PLATFORM<br>├─ Tournament Operating System<br>├─ Team & Community System<br>├─ Operator Workforce<br>├─ Finance & Ledger<br>├─ Moderation & Governance<br>└─ Competitive Ecosystem<br>   ├─ Season<br>   ├─ Dynamic Events<br>   ├─ Competitive Statistics<br>   ├─ Leaderboards<br>   └─ Seasonal Prestige & Rewards |
| --- |

## 1.8 Product Surfaces

| Surface | Vai trò | Authority |
| --- | --- | --- |
| Player Mobile | Discovery, registration, team, room, match, profile, season/event/BXH. | Không có business authority; consume REST/realtime. |
| Operator Web | Assignment, check-in, lobby, attention, result operation. | Chỉ command trong assignment scope. |
| Admin Web | Template, schedule, moderation, finance, event, leaderboard, compliance. | Privileged commands có RBAC/ABAC + audit. |
| API | Canonical command/query boundary. | Business authority. |
| Worker | Deadline, outbox consumer, reconciliation, projections. | Guarded system actor. |
| Realtime | WebSocket fan-out/presence/pubsub. | Không phải source of truth. |

## 1.9 System Context & Boundaries

| CLIENTS → API / REALTIME → DOMAIN MODULES → POSTGRESQL<br>                    ↘ OUTBOX → WORKER → NOTIFICATION / PROJECTION / RECONCILIATION<br>EXTERNAL: Payment Provider • Email/Push • Object Storage/CDN • KYC/Identity • Game Publisher policy |
| --- |

PostgreSQL là source of truth. Redis chỉ dùng cho cache, rate limit, locks, presence và pub/sub. Object Storage giữ evidence/media. Payment/KYC/provider bên ngoài không được biến thành nguồn authoritative cho state nghiệp vụ nếu chưa qua webhook validation và application command.

## 1.10 End-to-End User Journey

| DISCOVER → VERIFY IDENTITY/GAME ACCOUNT → SELECT SLOT → CREATE/JOIN TEAM → HOLD<br>→ CAPACITY FILLED → ADMIN APPROVAL → OPERATOR → T-3H LOCK → CHECK-IN<br>→ MATCH/LOBBY → RESULT → PROVISIONAL/DISPUTE → FINAL → PRIZE/COMMISSION<br>→ STATISTICS → LEADERBOARD/EVENT → SEASON PRESTIGE → HISTORY |
| --- |

## 1.11 MVP / Alpha Scope

•  Liên Quân 5v5: chạy end-to-end một giải 16 đội, 5 người/đội, single elimination, một Operator/giải, captain-assisted ở vòng sớm và Operator-hosted Final.

•  Free Fire: hỗ trợ ít nhất Battle Royale Squad một lobby để chứng minh engine không hard-code bracket; Clash Squad/Tử chiến dùng bracket tương tự Liên Quân.

•  Team formation, schedule instances, T-3h lock, schedule conflict, operator assignment và result/dispute phải chạy bằng backend authority.

•  Wallet/ledger, prize, commission và result phải idempotent, append-only/audit-friendly và chịu được retry/crash.

•  Player sử dụng Flutter mobile; Operator/Admin sử dụng web dashboard riêng.

## 1.12 Out of Scope / Deferred

| Deferred | Lý do |
| --- | --- |
| Real-money withdrawal/top-up production | Chờ legal/provider/age/compliance review; Alpha dùng sandbox/fake V. |
| Reserve/Substitute | MVP reserve_size=0 để giảm complexity roster/prize. |
| TEAM waitlist | MVP dùng fill-first instances + alternative slot; không queue waitlist phức tạp. |
| Double elimination / league / season / Swiss | Sau stable single-elimination + BR. |
| AI matchmaking / advanced ranking | Không cần cho core operating system. |
| Advanced reschedule | MVP fixed-slot: thiếu điều kiện ở T-3h thì cancel + mời chọn slot khác. |
| Microservices phân tán | Modular Monolith giảm transaction/DevOps complexity giai đoạn đầu. |
| Full community/feed/livestream studio | P1/P2 sau tournament core. |

## 1.13 Long-term Vision

•  Mở rộng nhiều game/mode/format nhưng giữ cùng operating model và audit standards.

•  Community Team, recruitment/LFT, feed/news/streams, achievement và sponsor campaigns sau stable core.

•  Real-money chỉ là capability có kiểm soát; không phải điều kiện để Tournament Core/Season/BXH hoạt động.

•  Có thể tách service khi bounded context đạt scale/ownership cần thiết; không microservice hóa sớm.

# 2. Actors, Identity & Access Model

## 2.1 Unified User Account

Một User là identity gốc của nền tảng. Player là capability mặc định; Operator là capability nâng cấp trên cùng User, không tạo account tách biệt. Moderator, Finance và System Admin là privileged roles riêng và phải có MFA/least privilege.

| Actor | Trách nhiệm chính | Giới hạn bắt buộc |
| --- | --- | --- |
| PLAYER | Discovery, join/withdraw, check-in, xem room, report issue/result. | Không finalize official result; không sửa wallet; không chat Match Room nếu không có permission. |
| CAPTAIN | Quản TournamentTeam, host khi được chỉ định, chat, submit result. | Không DQ đối thủ; không finalize result; không tạo Final lobby nếu Operator-hosted. |
| TOURNAMENT_OPERATOR | Vận hành tournament, check-in/no-show, Final/lobby, L1 result resolution. | Không sửa wallet/prize rule/global ban; không operate giải mình tham gia. |
| MODERATOR | Moderation + L2 appeal/dispute theo policy. | Không sửa ledger; không review case có conflict of interest. |
| FINANCE | Reconciliation, withdrawal, financial adjustment workflow. | Không thay Tournament Result. |
| SYSTEM_ADMIN | Game/template/staff/system config. | Không có SetBalance; permanent ban phải theo maker-checker policy. |
| SYSTEM/WORKER | Deadline jobs, event consumers, reconciliation. | Phải dùng application/domain guard và actor audit. |

## 2.2 Verified Email Uniqueness

•  MVP MUST enforce one verified email address → one User bằng UNIQUE(normalized/canonical email key).

•  Đăng ký bằng email đã tồn tại trả ACCOUNT_EMAIL_ALREADY_EXISTS; concurrent signup cùng email chỉ tạo đúng một User.

•  Với gmail.com/googlemail.com: canonical key lowercase, normalize domain về gmail.com, bỏ plus-tag và dấu chấm trong local-part để chặn duplicate cùng mailbox.

•  Email verification phải hoàn tất trước ACTIVE hoặc trước capability nhạy cảm theo policy.

•  Permanent ban gắn với User/identity history; cùng canonical mailbox không được tạo account mới để lách sanction.

| GIỚI HẠN DANH TÍNH  “1 email = 1 account” không đồng nghĩa “1 con người = 1 account”. MVP không thu thập fingerprint/PII quá mức để suy đoán danh tính; multi-mailbox suspicion chỉ tạo risk/moderation review theo privacy policy. |
| --- |

## 2.3 Authentication & Session

•  Password hash Argon2id hoặc scheme hiện đại; access token ngắn hạn + rotating refresh token + reuse detection.

•  Operator/Moderator/Finance/Admin bắt buộc MFA; ưu tiên passkey/WebAuthn, fallback TOTP.

•  Step-up auth cho password/account security, financial adjustment, withdrawal và privilege escalation.

•  Session revocation/logout-all phải có audit và không phụ thuộc client xóa token đơn thuần.

## 2.4 Capability & Role Model

•  Player capability là mặc định cho User hợp lệ.

•  Operator là optional capability trên cùng User và chỉ được kích hoạt sau application + eligibility + required verification + Game/GameMode qualification; onboarding/trust state tách khỏi OperatorProfileStatus để suspension/revocation không làm mất lịch sử.

•  Moderator/Finance/System Admin là privileged roles và bắt buộc MFA, least privilege, audit.

•  Authorization sử dụng RBAC + ABAC: role chỉ là điều kiện đầu; object ownership, assignment, tournament/queue state và sanction vẫn phải được kiểm tra.

## 2.5 Versioned Rule Acceptance

| Rule document | Ai phải đồng ý | Khi nào |
| --- | --- | --- |
| COMMUNITY_RULES | Mọi User | Đăng ký/activation và khi có material version mới. |
| PLAYER_CODE_OF_CONDUCT | User tham gia tournament | Trước join/participation capability. |
| OPERATOR_CODE_OF_CONDUCT | Operator | Khi nâng cấp và trước assignment nếu current version chưa accept. |
| QUEUE_TERMS / TOURNAMENT_TERMS | Participant của Queue cụ thể | Trước create/join/entry; snapshot per Queue. |

RuleAcceptance lưu user_id, rule_type, rule_version, content/hash reference, accepted_at và context. Published RuleDocument là immutable; thay đổi tạo version mới.

## 2.6 Player Profile Identity & Privacy

Player Profile là lớp identity/public presentation của User, nhưng không được trở thành “mega aggregate” sở hữu thống kê thi đấu, ví tiền, Operator reputation hoặc lịch sử Tournament. Mỗi domain vẫn giữ source of truth riêng; profile public chỉ compose dữ liệu qua application/query ports.

| Nhóm dữ liệu | Contract hiển thị |
| --- | --- |
| Public identity | display_name, public_handle, avatar_asset và bio theo ProfilePolicy; handle unique case-insensitive, thay đổi không đổi canonical user_id. |
| Prestige | Equipped frame/title chỉ reference entitlement hợp lệ từ Engagement; profile không tự cấp quyền sở hữu. |
| Configurable visibility | Bio, CommunityTeam, tournament-history summary, GameAccount alias/masked identifier và social counters theo field-level privacy policy. |
| Never public | Email, phone, ngày sinh đầy đủ, raw KYC, địa chỉ, payout/bank, wallet balance/transactions, private moderation evidence, lobby secret. |

•  ProfilePolicy MUST versioned/configurable cho display name, public handle, bio, avatar/content moderation và update limits; client không hard-code policy như business authority.

•  GameAccount full identifier phục vụ eligibility/operations theo authorization; public profile mặc định chỉ hiển thị display alias và masked identifier khi User cho phép.

•  Display name, bio và avatar là user-generated content: phải đi qua validation/moderation policy; content bị flag có thể PENDING_REVIEW/HIDDEN mà không xóa canonical User.

•  Account deactivation/ban có thể ẩn public profile nhưng MUST NOT phá roster snapshot, final result, ledger, prize, sanction/audit hoặc historical attribution.

# 3. Community Governance & Rule Acceptance

## 3.1 Player Code of Conduct

•  Không cheat/hack, tool trái phép, khai thác lỗi để tạo lợi thế; không match-fixing, thông đồng hoặc thao túng kết quả.

•  Không dùng UID/GameAccount giả, mạo danh, chiếm slot bằng account không hợp lệ hoặc dùng account khác để lách sanction.

•  Không quấy rối, đe dọa, xúc phạm, spam hoặc phá hoạt động thi đấu/community; không lạm dụng report/dispute.

•  Không cố ý no-show/abandon lặp lại để phá queue; phải tuân thủ check-in, schedule commitment và Tournament Terms.

•  Không tiết lộ lobby credential/evidence private hoặc dữ liệu cá nhân của người khác trái policy.

•  Canonical result/final appeal decision phải được tuân thủ; disagreement đi qua dispute/appeal, không tự phá giải.

## 3.2 Operator Code of Conduct

•  Check-in đúng hạn; không nhận assignment overlap; không thi đấu trong giải mình phụ trách; không bỏ giải sau Operator Lock trừ emergency workflow.

•  Không thiên vị, thông đồng, ưu tiên bạn bè/team quen; conflict of interest phải khai báo và hệ thống phải chặn khi xác định được.

•  Không sửa Wallet/Prize/Result ngoài capability; DQ, result resolution, override và emergency action phải có reason + audit/evidence khi policy yêu cầu.

•  Bảo mật lobby credentials, evidence và thông tin vận hành; không đưa secret vào push/log/chat công khai.

•  Phải hoàn thành handover/finalization; late cancel/no-show/abandonment ảnh hưởng reliability và có thể dẫn tới Operator suspension.

•  Không được ép buộc, mua chuộc, trả đũa hoặc thao túng đánh giá của người chơi. Review/rating là feedback cộng đồng, không phải công cụ để Operator gây áp lực lên participant.

•  Rating thấp hoặc comment tiêu cực không tự động tạo sanction; chỉ report/evidence hợp lệ mới mở ModerationCase. Review có thể bị ẩn/xóa khi vi phạm Community Rules nhưng lịch sử moderation vẫn được audit.

## 3.3 Moderation Case & Evidence-first Enforcement

Moderation lifecycle

| REPORT / AUTOMATED SIGNAL<br>→ MODERATION_CASE<br>→ EVIDENCE REVIEW + CONFLICT-OF-INTEREST CHECK<br>→ VIOLATION DECISION or NO_VIOLATION<br>→ SANCTION (if applicable)<br>→ APPEAL WINDOW<br>→ UPHELD / REDUCED / REVOKED / EXPIRED |
| --- |

•  Report count không auto-ban. Automated detection/risk score chỉ là signal ưu tiên review, không phải canonical truth.

•  Violation cần violation_type/reason_code, severity, subject_user_id, scope, occurred_at, evidence_refs, source_case_id và decision actor.

•  History append-only; correction bằng decision/reversal record, không xóa lịch sử để làm mất dấu.

## 3.4 Sanction Ladder

| Mức | Sanction | Phạm vi / nguyên tắc |
| --- | --- | --- |
| 0 | WARNING | Cảnh báo/ghi nhận vi phạm nhẹ; không tự leo thang chỉ vì nhiều report. |
| 1 | FEATURE_RESTRICTION | Khóa capability cụ thể như chat/report khi phù hợp reason. |
| 2 | TOURNAMENT_SUSPENSION | Cấm tham gia giải theo thời hạn; account có thể vẫn truy cập chức năng khác. |
| 3 | OPERATOR_SUSPENSION | Đình chỉ/revoke OperatorProfile; Player capability có thể vẫn ACTIVE. |
| 4 | ACCOUNT_TEMP_SUSPENSION | Khóa toàn account trong thời gian xác định. |
| 5 | ACCOUNT_PERMANENT_BAN | Mức cao nhất; evidence + reason + senior review/maker-checker + appeal path. |

| KHÔNG TỊCH THU ÂM THẦM  Ban/suspension không được sửa/xóa ledger, prize history hoặc canonical result. Xử lý số dư/rút tiền khi account bị sanction thuộc Finance/Legal policy riêng. |
| --- |

## 3.5 Appeal, Maker-checker & Finality

•  Sanction state tối thiểu: DRAFT, ACTIVE, APPEALED, UPHELD, REDUCED, REVOKED, EXPIRED.

•  Người ra decision ban đầu không tự xử appeal nghiêm trọng của chính mình; permanent ban/critical operator manipulation cần cấp review cao hơn.

•  Appeal không tự hủy sanction trừ policy cho phép stay; mọi thay đổi tạo event + audit, không mutate quyết định cũ.

•  User được xem reason ở mức an toàn, scope, effective/expires time và appeal deadline; evidence nhạy cảm không công khai.

| GOVERNANCE | Report count không tự động đồng nghĩa guilt. Sanction phải dựa trên evidence/canonical history và actor có thẩm quyền; permanent ban phải có lý do, audit, review và appeal policy. |
| --- | --- |

# 4. Core Business Principles & System Invariants

## 4.1 System Principles

•  Backend authoritative: client không tự quyết eligibility, wallet, queue phase, bracket advancement, result finality hoặc authorization.

•  Snapshot immutable policy trước khi người dùng cam kết: QueueTerms, Pricing, SchedulingProfile, GameAccount identity và rules version không đổi âm thầm.

•  Command-driven state transitions: không generic setState() cho aggregate critical.

•  Financial and result history are append-only: sửa sai bằng reversal/correction/compensating records.

•  Realtime là delivery, không phải source of truth; reconnect phải refetch REST canonical state.

•  Human review tập trung ngoại lệ; happy path được tự động hóa nhưng có audit và kill-switch.

## 4.2 Cross-domain Invariants

| Invariant | Rule |
| --- | --- |
| Backend authority | Client không tự quyết eligibility, wallet, queue phase, bracket advancement, finality hoặc authorization. |
| Snapshot before commitment | QueueTerms/Pricing/Scheduling/GameAccount/Rules được snapshot trước khi người dùng cam kết. |
| Immutable history | Ledger/result/moderation/statistics sửa bằng reversal/correction, không overwrite âm thầm. |
| Idempotent side effects | Payment, holds, payout, events, deadlines và consumers chịu được retry/duplicate. |
| Realtime non-authoritative | WS chỉ delivery; reconnect/gap phải REST refetch canonical state. |
| No direct cross-module table poking | Module giao tiếp qua application ports/domain events; transaction critical có orchestrated boundary. |
| Human review for exceptions | Happy path tự động; ngoại lệ có attention queue, audit và kill switch. |

## 4.3 Change Management

•  Thay đổi semantics phải cập nhật Spec + API/Event contracts + migrations + tests trong cùng change set hoặc ADR liên kết rõ.

•  Không sửa business rules trực tiếp trên production DB để “chữa cháy”; sử dụng guarded command/compensating record.

•  Config có ảnh hưởng quyền lợi phải version + snapshot; edit UI không đồng nghĩa retroactive mutation.

PART II

TOURNAMENT & COMPETITION OPERATIONS

Mô hình Game/Template/Schedule, đăng ký, đội hình, locking, tournament, Operator và result/dispute.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# 5. Game, GameMode & Game Account

## 5.1 Game & GameMode Model

| Ví dụ | Participant Type | Format / Result |
| --- | --- | --- |
| Liên Quân 1v1 | SOLO | SINGLE_ELIMINATION / HEAD_TO_HEAD |
| Liên Quân 5v5 | TEAM | SINGLE_ELIMINATION / HEAD_TO_HEAD |
| Free Fire BR Solo | SOLO | BATTLE_ROYALE / PLACEMENT |
| Free Fire BR Squad | TEAM | BATTLE_ROYALE / PLACEMENT |
| Free Fire Clash Squad | TEAM | BRACKET / HEAD_TO_HEAD |

## 5.2 Rule Versioning & Capability Adapter

GameModeRuleVersion là immutable. TournamentTemplate tham chiếu một version; Queue/Tournament snapshot version đó. Game update tạo rule version mới và chỉ áp dụng các giải tương lai.

| GAME → GAME_MODE → GAME_MODE_RULE_VERSION → TOURNAMENT_TEMPLATE → QUEUE/Tournament SNAPSHOT |
| --- |

| GameAdapter capability | Ý nghĩa |
| --- | --- |
| verifyPlayer / fetchProfile | Xác minh UID/IGN/server khi publisher hỗ trợ. |
| verifyResult / fetchHistory | Hỗ trợ xác minh result; manual fallback vẫn tồn tại. |
| createLobby | Tạo custom room khi publisher API cho phép. |
| serverStatus | Ảnh hưởng eligibility/incident scheduling. |
| spectator/overlay/capture | Optional capability, không phải core dependency. |

## 5.3 GameAccount

•  UID là identity chính; IGN/nickname chỉ để hiển thị.

•  Unique theo (game_id, server, UID) trên platform; một User có thể có nhiều account cùng game theo policy.

•  Khi tham gia Queue phải chọn GameAccount; registration snapshot UID/IGN/server/verification level để current profile edit không rewrite lịch sử.

•  Tuyệt đối không yêu cầu hoặc lưu mật khẩu tài khoản game.

# 6. Tournament Template, Pricing & Scheduling

## 6.1 TournamentTemplate as Design Blueprint

Admin thiết kế giải cố định bằng TournamentTemplate. Template chứa GameModeRuleVersion, participant type, format, capacity, PricingPlan, SchedulingPolicy, operation mode, check-in/no-show policy, result/dispute policy và visual metadata. Template ACTIVE mới sinh ScheduleSlot/Queue.

## 6.2 Pricing Strategy

MVP dùng FIXED_CAPACITY_FIXED_ALLOCATION và chủ yếu PER_PLAYER. Giá không được hard-code theo tên game; nó là policy versioned của Template.

| expected_players = required_entries × players_per_entry<br>expected_revenue_v = expected_players × fee_amount_v<br>expected_revenue_v = total_prize_v + platform_allocation_v + operator_commission_v + other_allocation_v |
| --- |

•  Preset hiện tại other_allocation_v=0. Nếu tương lai có sponsor/subsidy/penalty-reserve, phải có FundingPolicy riêng.

•  Prize position dùng fixed amount cho MVP; QueuePricingSnapshot bất biến sau khi mở đăng ký.

•  Operator commission là allocation công bố trước; chỉ EARNED sau OperatorAssignment COMPLETED.

•  Frontend dùng backend display/config; không rải hard-code 1V=1.000 VND ở nhiều nơi.

| Preset | Capacity | Fee | Gross | Prize 1/2/3 | Platform | Operator |
| --- | --- | --- | --- | --- | --- | --- |
| Liên Quân 5v5 - 10K | 16×5 = 80 | 10V/người | 800V | 400 / 200 / 100 | 60V | 40V |
| FF Sinh tồn Squad - 10K | 13×4 = 52 | 10V/người | 520V | 240 / 120 / 80 | 50V | 30V |
| FF Tử chiến 4v4 - 10K | 16×4 = 64 | 10V/người | 640V | 320 / 160 / 80 | 40V | 40V |
| FF Sinh tồn Squad - 50K | 13×4 = 52 | 50V/người | 2.600V | 1.200 / 600 / 400 | 250V | 150V |

| INVARIANT  Pricing allocation MUST cân bằng tuyệt đối với expected revenue của fixed-capacity plan trước khi Template được publish. |
| --- |

## 6.3 Fixed Pricing Presets — Current Baseline

| Game / Mode | Capacity | Fee | Gross | Prize #1/#2/#3 | Platform | Operator |
| --- | --- | --- | --- | --- | --- | --- |
| Liên Quân 5v5 | 16 teams × 5 | 10V/player | 800V | 400 / 200 / 100V | 60V | 40V |
| Free Fire BR Squad | 13 squads × 4 | 10V/player | 520V | 240 / 120 / 80V | 50V | 30V |
| Free Fire Clash Squad | 16 teams × 4 | 10V/player | 640V | 320 / 160 / 80V | 40V | 40V |
| Free Fire BR Squad | 13 squads × 4 | 50V/player | 2,600V | 1,200 / 600 / 400V | 250V | 150V |

| PRICING INVARIANT | FIXED_CAPACITY_FIXED_ALLOCATION: allocation total phải bằng expected gross. Tournament dùng bảng thưởng này chỉ chạy khi đạt full designed capacity; thiếu ở final lock → cancel/refund theo policy. |
| --- | --- |

## 6.4 Weekly / Rolling Schedule

•  Backend duy trì horizon tối thiểu 7 ngày; UI có thể group Monday-Sunday để Player xem các giải chưa bắt đầu.

•  ScheduleTemplate mô tả lịch lặp; ScheduleSlot là occurrence cụ thể, ví dụ Liên Quân 10K — Thứ 5 19:00.

•  Không giới hạn cứng “3 giải/khung giờ”. Một ScheduleSlot có thể sinh Instance #1 → #n theo nhu cầu và năng lực Operator/resource.

•  Chiến lược FILL_FIRST: chỉ một instance chưa đủ capacity đang nhận đăng ký tại một Template+Slot; #n+1 chỉ mở khi #n đạt CAPACITY_FILLED.

Instance sequencing

| 19:00 Liên Quân 10K<br>#1 16/16 → CAPACITY_FILLED → PENDING_ADMIN_APPROVAL<br>#2 OPEN → 16/16 → #3 OPEN → ... → #n |
| --- |

## 6.5 Approval, Warning & Final Lock

•  Instance đầy sớm tạo Approval Request. Admin APPROVED sớm là quyền tổ chức có điều kiện, không đồng nghĩa roster lock.

•  Final Lock mặc định T-3h; worker chạy final capacity/eligibility/operator/resource validation idempotently.

•  Nếu T-3h thiếu required capacity hoặc Operator hợp lệ, fixed-slot instance CANCELLED; Hold release và alternative-slot offer phải idempotent.

•  Capacity warning trước lock là SchedulingPolicy config (ví dụ tối ngày trước), không hard-code thứ/ngày.

•  User/Team được chọn slot khác, tiếp tục chờ khi còn deadline, hoặc không tham gia; system không tự đổi giờ.

## 6.6 Tournament Time Block & Schedule Conflict

Registration lock và Busy Window là hai khái niệm khác nhau: T-3h quyết định còn được join/transfer hay không; Busy Window quyết định User có commitment overlap hay không.

| duration_mode | Áp dụng | Busy Window |
| --- | --- | --- |
| BRACKET_VARIABLE | Liên Quân, Free Fire Tử chiến | Từ player/operator check-in tới maximum configured tournament end + buffer. |
| FIXED_SESSION | Free Fire Sinh tồn | Từ check-in tới session end + result/safety buffer. |

| conflict(A,B) = A.busy_from < B.busy_until AND B.busy_from < A.busy_until |
| --- |

•  Conflict kiểm tra xuyên game và xuyên capability Player/Operator.

•  Bracket tournament không release commitment khi đội bị loại sớm trong MVP.

•  TEAM create/join/transfer phải kiểm tra tất cả ACTIVE members.

•  Các ScheduleSlot của hệ thống vẫn có thể overlap nếu là nhóm Player khác và đủ Operator/resource.

## 6.7 Dynamic Same-slot Instances

•  Người dùng chọn ScheduleSlot/time, backend tự phân vào instance phù hợp; UI không bắt người dùng chọn “giải #2/#3”.

•  FILL_FIRST: chỉ instance cũ nhất có vacancy được ưu tiên. Khi instance đạt required READY entries → CAPACITY_FILLED/PENDING_ADMIN_APPROVAL và mở instance kế tiếp.

•  Không hard-code max 3 instance; giới hạn thực tế đến từ operator/resource capacity và compliance/operational controls.

•  APPROVED không đồng nghĩa ROSTER_LOCKED. Approval có thể sớm; T-3h vẫn chạy final validation.

# 7. Registration & Team Formation

## 7.1 Registration Phases

| FORMATION_OPEN → CONSOLIDATION → LOCKING → CLOSED |
| --- |

| Phase | Được phép |
| --- | --- |
| FORMATION_OPEN | Create Team, Join, Transfer, Withdraw, Change Access. |
| CONSOLIDATION | Không tạo Team mới; vẫn Join/Transfer/Withdraw để gom đội chưa đủ. |
| LOCKING | Chặn mọi mutation registration; validate READY team, expire incomplete/action-required, snapshot CompetitionEntry. |
| CLOSED | Read-only registration state. |

## 7.2 Team Selection Model

TEAM mode không auto-match. Player chọn Tạo đội hoặc Tham gia đội hiện có. TournamentTeam là registration object tạm thời thuộc đúng một Queue/Instance, tách biệt Community Team lâu dài.

| Access Type | Behavior |
| --- | --- |
| OPEN | Eligible Player join trực tiếp. |
| PASSWORD_PROTECTED | Join credential là team password hash; rate-limit brute-force; không bao giờ expose plaintext. |

•  Team tạo ra chiếm một QueueTeamSlot ngay cả khi chưa đủ thành viên; không vượt required_entries active teams.

•  Member chỉ ACTIVE sau confirm + QueueParticipationHold thành công. Hold fail → member_count không đổi.

•  Team READY khi đủ required players và mọi member/UID/Hold/eligibility pass; FULL là derived count, không phải state.

•  Team states: FORMING, READY, ACTION_REQUIRED, LOCKED, EXPIRED, CANCELLED.

## 7.3 QueueTeamSlot & Capacity

Queue tạo slot 1..N với state AVAILABLE|CLAIMED|LOCKED. Create Team phải lock/select AVAILABLE slot bằng transaction. Last-member leave → Team auto-cancel + release slot nếu phase cho phép; sau FORMATION_OPEN không tạo Team mới dù slot có thể trở lại available.

## 7.4 Captain & Membership Rules

•  Creator là Captain ban đầu. Nếu Captain rời/chuyển và còn member, oldest ACTIVE joined_at trở thành Captain; emit TEAM_CAPTAIN_CHANGED.

•  Captain không thể unilaterally cancel team >1 member trong MVP vì các member có financial commitment.

•  Không có unilateral kick trong MVP; abuse đi qua report/moderation/operator workflow.

•  Team name unique case-insensitive per Queue; validate length/moderation.

## 7.5 Participation Hold & Atomic Join

QUEUE_PARTICIPATION_HOLD thuộc User + Queue/Instance, không thuộc Team. Đây là nền tảng để Player chuyển Team mà không refund/re-hold.

| Create/Join Team: AVAILABLE → HELD<br>Transfer Team trong cùng Queue: Hold unchanged<br>Withdraw / incomplete team at hard close / system cancel pre-start: HELD → AVAILABLE<br>Tournament Start: HELD → CAPTURED → Tournament Revenue |
| --- |

## 7.6 Atomic Team Transfer

•  Player chọn target Team khi vẫn còn là member source; không leave source trước.

•  Transaction lock source, target, membership, relevant schedule/capacity rows; validate password/capacity/eligibility.

•  Membership move + source/target state recompute; Participation Hold giữ nguyên.

•  Lock Team theo deterministic order (ví dụ team_id) để tránh A→B và B→A deadlock.

•  Failure giữ source Team và Wallet nguyên trạng.

## 7.7 Community Team vs TournamentTeam

| Concept | Lifetime | Ranking ownership | MVP role |
| --- | --- | --- | --- |
| TournamentTeam | Chỉ queue/instance hiện tại | Không có career team ranking | Team formation + roster cho giải. |
| CommunityTeam | Persistent | Có thể nhận Team Ranking/Season prestige khi roster policy đạt | Community/P1; tách khỏi TournamentTeam. |

# 8. Eligibility, Snapshots & Locking

## 8.1 Eligibility Engine

| Check | Meaning |
| --- | --- |
| ACCOUNT_ACTIVE | Account không bị suspension/ban applicable. |
| REQUIRED_RULES_ACCEPTED | Current Community/Player/Queue terms đã accept. |
| GAME_ACCOUNT_REQUIRED | Đã chọn GameAccount phù hợp. |
| UID_UNIQUE | UID không duplicate trong Queue/Tournament theo policy. |
| ROSTER_VALID | Số starter đúng rule; reserve=0 trong core Alpha. |
| NO_RESTRICTION | Không bị tournament/game/platform restriction. |
| NO_SCHEDULE_CONFLICT | Không overlap Player/Operator commitments. |
| FEE_HELD | Participation Hold đầy đủ. |
| TEMPLATE_ACTIVE | Template/rule/pricing/schedule vẫn active. |
| GAME_AVAILABLE | Không maintenance/suspended theo capability/policy. |

## 8.2 QueueTerms & Registration Snapshots

•  QueueTermsSnapshot tạo khi Queue/Instance mở: entry fee, prize, refund/no-show, roster size, GameModeRuleVersion, schedule/deadlines, financial allocation.

•  User acceptance lưu user_id, queue_id, terms_version, accepted_at.

•  GameAccount snapshot lưu UID/IGN/server/verification. Current GameAccount edit không mutate snapshot.

•  PricingSnapshot + SchedulingProfile snapshot cũng immutable sau registration open.

•  QueueTermsSnapshot MUST công khai Team No-show Policy trước khi Player commit: điều kiện FORFEIT/WALKOVER, refund thành viên có mặt, total liability của mỗi responsible NO_SHOW, additional penalty, competition restriction khi chưa thanh toán và appeal/excused/system-fault path.

## 8.3 Hard Lock Semantics

Tại LOCKING/T-3h, Backend đóng mutation, expire Team thiếu/ACTION_REQUIRED và release Holds. Team READY được final validate rồi mới tạo CompetitionEntry + TournamentRoster snapshot. Khi ROSTER_LOCKED thành công, hệ thống đồng thời mở Readiness Confirmation và gửi thông báo T-3h; không tạo CompetitionEntry chỉ vì Team vừa đạt đủ roster trong Formation.

## 8.4 T-3h Readiness Confirmation

Readiness là early-warning sau ROSTER_LOCKED, không phải attendance. Mỗi TournamentRosterMember tự phản hồi; Captain không được xác nhận thay.

State: PENDING | READY_CONFIRMED | ISSUE_REPORTED | NO_RESPONSE. NO_RESPONSE không đồng nghĩa NO_SHOW; Player vẫn hợp lệ nếu check-in thật đúng hạn.

Khi T-3h lock thành công: gửi in-app + push: “Giải đấu đã khóa, còn khoảng 3 giờ; vui lòng xác nhận sẵn sàng”. CTA tối thiểu: Tôi đã sẵn sàng / Tôi đang có vấn đề.

ReadinessPolicy cấu hình reminder sau T-3h (ví dụ T-2h, T-1h) và Captain warning; Operator thấy Team-at-risk và có thể gửi reminder nhưng không DQ ở bước readiness.

ISSUE_REPORTED có structured reason (late/device/network/cannot-attend/other). Báo “không thể tham gia” chỉ tạo attention/cảnh báo policy; financial penalty chỉ chạy sau actual check-in/contact/no-show adjudication.

| Team READY (mutable registration object)<br>→ LOCKING<br>→ final eligibility<br>→ CompetitionEntry + TournamentRoster + TournamentGameIdentity snapshot<br>→ Queue VALIDATING → READY → LOCKED → Tournament create → CONVERTED |
| --- |

## 8.5 Queue Lifecycle

| OPEN → VALIDATING → READY → LOCKED → CONVERTED<br>  ↘ EXPIRED<br>  ↘ CANCELLED<br><br>FULL is derived capacity, NOT a Queue state. |
| --- |

Các chỉ số team_slots_claimed, ready_team_count và valid_entry_count phải tách biệt. Alpha Liên Quân yêu cầu đủ 16 READY entries; chưa dùng BYE.

## 8.6 Final T-3h Validation

| Check | PASS condition |
| --- | --- |
| Capacity | Required entries/players READY. |
| Finance | Participation Holds valid and not reversed. |
| Identity/Game | GameAccount snapshot + required eligibility valid. |
| Schedule | Không có overlap commitments. |
| Operator | Confirmed/locked qualified Operator. |
| Admin | Approval valid. |
| Rules/Server | Snapshot/publisher/server config usable. |

# 9. Tournament Lifecycle & Bracket

## 9.1 Tournament State Machine

| CREATED → WAITING_OPERATOR → WAITING_APPROVAL → ROSTER_LOCKED<br>→ CHECK_IN → READY → ACTIVE → PENDING_FINALIZATION<br>→ FINAL → COMPLETED → ARCHIVED<br><br>Exceptions: PAUSED \| CANCELLED \| FAILED |
| --- |

| State | Guard / meaning |
| --- | --- |
| CREATED | Template/rules/pricing/schedule/entries snapshot complete. |
| WAITING_OPERATOR | Chờ valid OperatorAssignment nếu chưa có. |
| WAITING_APPROVAL | Admin/ops approval condition chưa hoàn tất. |
| ROSTER_LOCKED | Tournament identity/roster immutable trực tiếp. |
| CHECK_IN | Mở tournament check-in. |
| READY | Check-in/resource guards pass. |
| ACTIVE | Participation Holds captured; matches operational. |
| PENDING_FINALIZATION | Final match xong, chờ dispute/final guards. |
| FINAL | Winner/placement canonical; payout event được phép. |
| COMPLETED | Prize/commission duties complete/fund settled. |
| ARCHIVED | Historical read-only package. |

## 9.2 Bracket Dependency Graph

Single-elimination match sau chỉ phụ thuộc parent match liên quan, không cần chờ toàn round. MatchSlot source là DIRECT_ENTRY hoặc MATCH_RESULT(WINNER/LOSER).

| M01 winner ─┐<br>            ├→ M09<br>M02 winner ─┘<br><br>M03 winner ─┐<br>            ├→ M10<br>M04 winner ─┘ |
| --- |

## 9.3 Tournament vs Match Check-in

Tournament Check-in xác nhận participant có mặt cho giải; Match Check-in/Ready xác nhận sẵn sàng cho trận cụ thể. Hai workflow không được gộp. Captain không check-in thay thành viên khác.

## 9.4 No-show Protocol

## 9.5 Team Incomplete Roster, Forfeit & Walkover

Baseline policy cho team mode: mỗi member được xác định RESPONSIBLE_NO_SHOW và là nguyên nhân làm đội không đủ roster chịu tổng trách nhiệm bằng toàn bộ TeamEntryFee của giải đó. Individual entry fee đã đóng được tính vào tổng trách nhiệm; phần còn lại là AdditionalNoShowPenalty.

TeamEntryFee = roster_size × individual_entry_fee. Với K responsible no-shows: mỗi người liability = TeamEntryFee; additional penalty mỗi người = TeamEntryFee − individual_entry_fee; present members được refund individual_entry_fee.

Sau refund và penalty settlement, contribution giữ lại từ nhóm responsible no-shows = K × TeamEntryFee. Base team revenue = TeamEntryFee; PenaltySurplus = max(0, (K − 1) × TeamEntryFee). PenaltySurplus được ghi thẳng vào Platform Revenue/Profit của chính Tournament, không tạo reserve/fund trung gian.

Ví dụ team 5 × 10V: 1 no-show → 10V forfeited + 40V additional = 50V total liability; 4 present members refund 40V; không có penalty surplus.

2 no-shows → mỗi người total liability 50V; 3 present members refund 30V; Tournament giữ 100V từ hai responsible no-shows, gồm 50V base team revenue + 50V penalty surplus.

FORFEIT/WALKOVER là canonical outcome riêng, không giả lập “đã thi đấu”. Opponent được advance/placement theo format nhưng WALKOVER không tự +MATCH_WIN hay +WIN_STREAK; no-show/forfeit side có thể break streak theo competitive policy.

Responsibility classification: PLAYER_FAULT | EXCUSED | SYSTEM_FAULT | GAME_PROVIDER_FAULT | UNRESOLVED. Chỉ PLAYER_FAULT mới tạo additional penalty. Operator không được miễn/đổi tiền bằng tay; appeal/waiver đi qua audited moderation/finance correction workflow.

| CHECK_IN_OPEN → MISSING → CRITICAL NOTIFY<br>→ CONTACT ATTEMPT 1 → 2 → 3 → GRACE_EXPIRED<br>→ NO_SHOW / DISQUALIFIED |
| --- |

•  Operator log từng contact attempt; DQ chỉ enable khi policy guards pass.

•  Liên Quân Alpha required_players=5 và minimum_players_to_start=5; thiếu một player sau grace → team no-show/DQ.

•  No-show/late-withdraw forfeiture đi theo snapshotted policy; không tự tăng Prize.

## 9.6 Acting Captain & Host Fallback

Nếu Captain không khả dụng tại match, Acting Captain là earliest eligible ACTIVE member theo deterministic rule với permission giới hạn cho match. Host fallback: Captain A → Acting Captain A → Captain B → Acting Captain B → Operator.

## 9.7 Tournament Operation Profiles

•  BRACKET_VARIABLE: dùng max Tournament Time Block cho conflict; không early-release khi bị loại ở MVP.

•  FIXED_SESSION: thời lượng session/lobby cấu hình được, cho phép schedule sát hơn nếu không overlap.

•  MULTI_MATCH_ASSISTED và SINGLE_MATCH_MANAGED xác định mức Operator tham gia theo vòng/mode.

# 10. Operator Workforce

## 10.1 Operator as User Capability

Operator là capability nâng cấp trên cùng User, không phải account riêng. Player capability có thể tiếp tục tồn tại, nhưng một User MUST NOT vận hành Tournament mà mình đang tham gia và mọi assignment vẫn phải vượt unified schedule-conflict guard.

## 10.2 Application, Verification & Onboarding

| Gate | Baseline |
| --- | --- |
| Account eligibility | Verified email; account ACTIVE; không có sanction/operator revocation đang chặn capability; current Operator Code of Conduct đã accept. |
| Operator application | Application lifecycle: DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED \| REJECTED \| WITHDRAWN. Approval không tự đồng nghĩa được nhận mọi assignment. |
| Identity / age verification | Production real-money/operator commission có thể yêu cầu identity_verified + age_verified theo market policy. Ưu tiên KYC/Identity Provider trả verification state/token; không công khai raw giấy tờ. |
| Payout verification | Khi commission/payout tiền thật bật, payout_verified là guard trước settlement/payout; không biến payout verification thành dữ liệu public. |
| Public trust badge | Public profile chỉ hiển thị Verified/Qualified/Trusted badge và metadata an toàn; không hiển thị CCCD, địa chỉ, ngày sinh đầy đủ, ngân hàng hoặc provider payload. |

MVP sandbox MAY dùng verification mock/state giả lập để hoàn thiện flow. Production MUST gắn verification với provider/compliance policy đã duyệt; Platform chỉ lưu dữ liệu tối thiểu cần cho audit/eligibility.

## 10.3 Qualification, Probation & Trust Tiers

| Object / state | Rule |
| --- | --- |
| OperatorGameQualification | Qualification theo Game/GameMode; rule/version được snapshot. Operator đủ chuẩn Liên Quân không mặc định đủ chuẩn Free Fire. |
| OperatorQualificationAttempt | Lưu attempt, policy/rule version, score/result, passed_at/expiry khi policy yêu cầu. Pass threshold cấu hình, không hard-code. |
| OperatorTrustTier.PROBATION | Operator mới đạt qualification; chỉ self-register/admin-assign ở scope low-risk theo policy; không auto-assign high-risk. |
| OperatorTrustTier.QUALIFIED | Đủ điều kiện assignment bình thường nếu availability/conflict/reliability đều đạt. |
| OperatorTrustTier.TRUSTED | Tier danh tiếng vận hành; yêu cầu completed assignments + reliability threshold + không có serious active sanction/no-show window theo versioned policy. |

Trust tier không thay thế OperatorProfileStatus. ACTIVE/SUSPENDED/REVOKED quyết định capability; PROBATION/QUALIFIED/TRUSTED mô tả mức tin cậy và assignment eligibility.

## 10.4 Reputation, Player Reviews & Reliability

| Concept | Contract |
| --- | --- |
| OperatorReview | Chỉ participant/roster member thực sự của Tournament có OperatorAssignment COMPLETED mới được review; overall_rating 1–5 + comment optional. |
| Uniqueness | Một reviewer tối đa một review cho một OperatorAssignment; edit chỉ trong configurable review_edit_window. |
| Moderation | Comment có trạng thái PUBLISHED / UNDER_REVIEW / HIDDEN / REMOVED; report đi qua ModerationCase. Review count/rating không auto-ban. |
| Player rating | Community perception. Hiển thị average + count; ảnh hưởng ReputationPolicy có giới hạn và có minimum-review/confidence rule. |
| System reliability | Score/projection 0–100 từ dữ liệu khách quan: completion, late cancel/no-show, on-time, operational quality, upheld violations/overturned decisions, experience và player rating. |
| Public profile | Verified/Trusted badge, qualification chips, completed tournaments, reliability, rating + review count, recent public reviews; dữ liệu KYC/payout luôn private. |

OperatorReputationPolicy MUST versioned/configurable. Baseline weighting đề xuất: completion reliability 35%, no-show/late-cancel 20%, on-time 15%, operational quality 15%, player rating 10%, experience 5%. Player rating không được trở thành yếu tố chi phối khiến Operator ưu tiên “được lòng” hơn thực thi luật.

Review/rating là reputation signal, không phải canonical moderation evidence. Rating giảm mạnh có thể tạo OPERATOR_ATTENTION để review thủ công; sanction vẫn đi qua evidence-first moderation pipeline.

## 10.5 Availability & Busy Window

| Object | Purpose |
| --- | --- |
| OperatorProfile | status ACTIVE/SUSPENDED/REVOKED; trust tier, auto-assignment flag và reliability/reputation projections. |
| OperatorAvailability | Recurring/specific windows; date override recurring. |
| ScheduleCommitment | Unified PLAYER_TOURNAMENT / OPERATOR_TOURNAMENT busy window. |

Operator Busy Window có thể bắt đầu sớm hơn player check-in và kết thúc muộn hơn Tournament để bao gồm preparation, operations và handover.

## 10.6 Assignment Sources & Auto-assignment Eligibility

| Source | Semantics |
| --- | --- |
| SELF_REGISTERED | Operator chủ động chọn opportunity; backend validate profile ACTIVE, qualification, trust/probation policy, availability, conflict và minimum reliability. |
| AUTO_ASSIGNED | Chỉ QUALIFIED/TRUSTED (trừ policy explicit khác), auto mode bật, qualification valid, availability bao phủ window, no conflict và reliability >= threshold. |
| ADMIN_ASSIGNED | Manual assignment/replacement/emergency; vẫn không bypass account/operator suspension, game qualification hoặc hard conflict; override hợp lệ phải reason + audit. |

TournamentTemplate/OperatorPolicy MAY cấu hình minimum_operator_tier (ví dụ TRUSTED cho giải high-risk/high-value). Không được dùng player rating đơn lẻ làm eligibility gate.

## 10.7 Operator Lock & Cancellation

•  Voluntary cancellation deadline mặc định T-8h, cấu hình per OperatorPolicy.

•  T-8h → T-3h: LATE_CANCELLED + reliability impact; sau T-3h chỉ Emergency Withdrawal.

•  AUTO_ASSIGNED có configurable decline grace period; sau CONFIRMED/hết grace áp dụng policy chung.

•  Khi hủy trước lock: Tournament → OPERATOR_REPLACEMENT_REQUIRED, scheduler tìm replacement; không cancel ngay.

•  Nếu tới T-3h vẫn thiếu Operator hợp lệ: fixed-slot Tournament CANCELLED thay vì tự delay gây conflict lịch.

## 10.8 Assignment State & Commission

| Assignment lifecycle |
| --- |
| OFFERED → CONFIRMED → LOCKED → CHECKED_IN → ACTIVE → COMPLETED<br>Exceptions: DECLINED \| CANCELLED \| LATE_CANCELLED \| NO_SHOW \| REPLACED \| REMOVED |

Commission bắt đầu PENDING và chỉ EARNED sau COMPLETED bằng settlement idempotent. NO_SHOW, ABANDONED hoặc REMOVED không tự động nhận commission. Production payout còn phải qua payout/tax/compliance verification.

## 10.9 Replacement & Conflict Policy

•  1 Tournament Instance = exactly 1 active official Operator; 1 Operator không nhận hai tournament có busy-window overlap.

•  Operator không được là participant/captain/member trong Tournament mình phụ trách.

•  Cancel trước T-8h: normal; T-8h→T-3h: late cancellation; sau T-3h: emergency withdrawal only.

•  Cancel không làm giải hủy ngay; chuyển OPERATOR_REPLACEMENT_REQUIRED và tìm replacement. Không có Operator hợp lệ ở T-3h → fixed-slot MVP cancel.

•  Replacement không reset reliability/review history của assignment cũ; review eligibility gắn với OperatorAssignment thực sự COMPLETED.

# 11. Match Room, Lobby, Result & Dispute

## 11.1 Operation Modes

| Mode | Use case | Default |
| --- | --- | --- |
| MULTI_MATCH_ASSISTED | Liên Quân/Clash Squad bracket; nhiều match song song. | Early rounds captain-hosted; Final operator-hosted. |
| SINGLE_MATCH_MANAGED | Free Fire BR lobby/session. | Operator vận hành lobby/placement. |

## 11.2 Match Room & Lobby

•  Match Room scope đúng một Match; Liên Quân 10 players + assigned Operator. Captains/Acting Captains/Operator chat; member khác read-only + structured actions.

•  Free Fire BR room có thể OPERATOR_ONLY cho chat/ops tùy policy.

•  Lobby credentials ở dedicated protected endpoint, encrypted-at-rest, không log/push preview/analytics; expire/hide sau match.

•  Room archive read-only sau match; không reuse làm room vòng sau.

•  Mỗi Match có Official Match Thread/private sub-thread trong Tournament Room. Structured evidence messages do System tạo từ Match Companion được post trực tiếp vào đúng thread; không biến toàn Tournament Room thành chat ảnh hỗn loạn. BR có Official Result Thread theo session.

## 11.3 Match State & Result Finality

| CREATED → PREPARING → READY → PLAYING → RESULT_PENDING → PROVISIONAL → FINAL<br>Exceptions: DISPUTED \| CANCELLED |
| --- |

| FINALITY RULE  Không auto-FINAL ngay khi hai captain submit giống nhau. Matching submissions tạo PROVISIONAL, mở dispute window ngắn; chỉ sau khi hết window không dispute mới FINAL. Bracket chỉ advance ở FINAL. |
| --- |

## 11.4 Head-to-head Result Verification

| Captain A submit ─┐<br>                  compare → MATCHED → PROVISIONAL → dispute window → FINAL<br>Captain B submit ─┘<br><br>Mismatch → DISPUTED → Operator L1 decision → PROVISIONAL / appeal window → FINAL |
| --- |

•  Một captain không submit trước deadline → critical notify + Operator Attention + review/API verification nếu có.

•  Dependent match không được start trước khi relevant appeal/dispute window kết thúc. Nếu match dependent đã PLAYING thì normal appeal unavailable; exceptional senior incident workflow mới được dùng.

•  Result corrections append-only; canonical pointer thay đổi bằng correction workflow, không overwrite history.

Bracket UX contract: matching captain submissions follow happy path without Operator winner-pick. MATCHED → PROVISIONAL → dispute window → FINAL. Chỉ FINAL mới animate connector/advance winner; loser vẫn nằm trong bracket lịch sử với ELIMINATED/desaturated visual.

Mismatch → DISPUTED/ATTENTION. Operator L1 dùng exclusive winner selection (một lựa chọn), review evidence, nhập reason và confirm audited decision; không dùng checkbox có thể chọn hai đội. Decision không bypass appeal/finality.

## 11.5 Match Companion Capture & Structured Evidence Thread

Player Mobile có một chức năng duy nhất “Chụp kết quả”. Dù đang ở màn tổng kết ngay sau trận hay đã vào Game Match History vì quên chụp, cùng một Match Companion capture flow được dùng; không tách Direct Capture/History Capture thành feature riêng.

Landscape overlay: main bubble dock cạnh trái, tap để bung vertical action stack; tap main lần nữa để collapse. Context actions tối thiểu: Chụp kết quả, Thông tin trận, Lobby, Báo sự cố; Captain có thể có Gửi kết quả nếu capability cho phép.

Tap Chụp kết quả → overlay tạm ẩn → capture current screen → tạo EvidenceCapture + hash/metadata → upload ngay → System auto-post structured evidence message vào Official Match Thread. Không có bước Gallery chọn ảnh/upload thủ công trong happy path.

Capture source public/business label thống nhất MATCH_COMPANION_CAPTURE; backend không cần tách “post-match” và “history” thành hai chức năng. Manual upload chỉ là fallback khi device/game không hỗ trợ capture.

Evidence message gắn tournament_id/match_id/user_id/capture_session/captured_at/server_received_at/asset/hash/status; immutable sau complete. Chụp lại tạo evidence mới, không overwrite.

Operator nhận realtime evidence, có thể View / Update Result / Request Recapture / Mark Insufficient / Report Issue ngay từ thread. Nếu history screen thiếu dữ liệu, yêu cầu bổ sung; nếu game không thể cung cấp, matching submissions vẫn có thể đi happy path theo ResultEvidencePolicy.

Screenshot là evidence, không phải canonical truth. Không record toàn bộ trận ở MVP. Platform capability phải degrade khi overlay/capture không hỗ trợ; iOS không được giả định có Android-style overlay.

## 11.6 Battle Royale Single-session Placement Result

Free Fire Battle Royale fixed-session không dùng bracket. Sau lobby/match, Operator dùng Placement Editor để xác nhận thứ hạng 1..N; UI ưu tiên drag-and-drop + keyboard/up/down alternative, backend validate đủ entry, không duplicate và liên tục 1..N.

Captain(s) dùng cùng Chụp kết quả để auto-post ảnh bảng tổng kết/history vào Official Result Thread. Policy có thể captain-only/minimum reporters; không yêu cầu mọi player gửi ảnh giống nhau.

Operator Save Draft → Submit Result → PROVISIONAL → dispute window → FINAL. Placement correction là new revision/append-only; FINAL mới trigger prize, stats, season/event side effects.

BR FINAL UI dùng podium Top 1–3 + full placement list; không có “advance to next round”.

## 11.7 Evidence, Appeal & Correction

•  Screenshot/video/system log là evidence, không phải truth. Evidence private, signed short-lived URL, type/size validation, retention policy.

•  Match Companion auto-upload failure dùng CAPTURE_UPLOAD_PENDING/WAITING_EVIDENCE + retry và Operator Attention; manual upload chỉ fallback. Lỗi media không được làm canonical match state mất toàn vẹn.

•  Dispute escalation: L1 Operator → L2 Moderator appeal → L3 Senior Admin exceptional. Người đã quyết L1 không xử appeal của chính mình.

## 11.8 Finality Rules

| FINALITY | Chỉ FINAL result mới được advance bracket, ghi competitive statistics hoặc tạo payout side effect. PROVISIONAL/DISPUTED không được dùng làm canonical downstream state. |
| --- | --- |

PART III

FINANCE & SETTLEMENT

Tách tài chính thành một bounded concern riêng: currency, wallet/ledger, fund allocation, prize/commission, refund/reversal và reconciliation.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# 12. Financial Model & Currency

## 12.1 MVP Currency Model

Quy ước Alpha: 1V = 1.000 VND theo currency configuration và chỉ dùng sandbox/fake V. Production real-money không được suy diễn V thành ví điện tử; collection/payout sử dụng payment provider phù hợp, còn Platform Ledger ghi entitlement/accounting state. Mọi client đọc display/config từ backend.

| AVAILABLE  → có thể chi<br>HELD       → Participation Hold, chưa phải doanh thu<br>PENDING_WITHDRAW → đang chờ payout<br><br>Financial source of truth = immutable LEDGER_ENTRY<br>WalletBalance = materialized projection/cache |
| --- |

## 12.2 Real Money vs V Boundary

•  MVP dùng fake/sandbox V với reference 1V = 1.000 VND để test nghiệp vụ.

•  V Production không mặc định là transferable/cash-redeemable stored value. Real money đi qua licensed payment/bank provider theo compliance policy.

•  Financial state nghiệp vụ dùng ledger/entitlement/payable; không dùng client balance mutation.

# 13. Wallet & Double-entry Ledger

## 13.1 Ledger Invariants

•  Mọi transaction debit == credit; completed transaction không mutate/delete.

•  Không có SetBalance. Sai sót dùng reversal/refund/adjustment bằng compensating entries.

•  Không negative available/held/pending; row lock/version chống double spend.

•  Payment/withdraw/refund/commission/prize idempotent; maker-checker cho exceptional adjustment.

## 13.2 Wallet Balances & Holds

| Balance | Ý nghĩa |
| --- | --- |
| AVAILABLE | Có thể dùng cho command mới. |
| HELD | Được ParticipationHold giữ cho queue; chưa thuộc Tournament Revenue. |
| PENDING_WITHDRAW | Dành cho production payout/withdraw workflow khi được bật. |

## 13.3 Participation Hold Lifecycle

| CREATE/JOIN: AVAILABLE → HELD<br>TRANSFER TEAM: no wallet movement<br>WITHDRAW / EXPIRE / SYSTEM CANCEL PRE-START: HELD → AVAILABLE<br>TOURNAMENT START: HELD → CAPTURED → TOURNAMENT REVENUE |
| --- |

## 13.4 Penalty Obligation & Competition Restriction

No-show penalty không tạo negative wallet. Sau confirmed PLAYER_FAULT no-show, system settle available V theo snapshotted policy nếu được phép; phần chưa thanh toán tạo PenaltyObligation với principal/paid/remaining/status.

UNPAID obligation tạo TOURNAMENT_PARTICIPATION_RESTRICTED: User vẫn login, xem profile/history/wallet/reason, appeal và thanh toán; nhưng không register/create/join/transfer TournamentTeam cho giải mới.

Khi remaining = 0, restriction tự gỡ nếu không còn sanction/restriction khác. Operator không có quyền SetBalance, waive hoặc sửa amount.

Production real-money/age/consumer rules vẫn áp compliance gate; sandbox V có thể chạy đầy đủ domain flow để test.

# 14. Tournament Fund Allocation

## 14.1 Tournament Revenue & Allocation

Khi Tournament START, valid Queue Participation Holds được CAPTURED thành Tournament Revenue. Accounting có thể dùng sub-accounts Prize, Operating/Operator, Platform và Penalty/Refund theo policy; published PricingPlan của MVP bảo đảm tổng allocation khớp expected revenue.

| USER AVAILABLE → HELD<br>Tournament START → CAPTURED → TOURNAMENT REVENUE<br>→ Prize Allocation<br>→ Operator/Operating Allocation<br>→ Platform Allocation<br>→ Other/Penalty-Refund (chỉ khi policy định nghĩa) |
| --- |

## 14.2 Allocation Accounts

•  Prize Allocation

•  Operating/Operator Commission Allocation

•  Platform Revenue Allocation

•  Refund settlement reference/category; không tạo No-show Reserve hay Event Fund riêng. Penalty surplus sau Team No-show settlement đi trực tiếp Platform Revenue của Tournament, nhưng ledger giữ source code riêng để audit.

| MONEY CONSERVATION | Tổng debit = tổng credit; tổng allocation theo Pricing Snapshot phải bằng captured revenue. Commission Operator không được lấy từ Prize Allocation. |
| --- | --- |

# 15. Prize, Operator Commission & Platform Revenue

## 15.1 Prize Distribution

•  Prize team trả cho TournamentRosterMember có is_prize_eligible=true, không trả toàn bộ cho Captain.

•  MVP reserve_size=0; team prize split cho 5/4 starters theo locked roster.

•  Remainder deterministic theo stable roster order; không random để tổng payout chính xác.

•  Prize chỉ payout khi Tournament FINAL và không có blocking dispute/appeal.

## 15.2 Operator Commission & Platform Revenue

Platform Revenue sau settlement là nguồn có thể đóng góp vào SeasonRewardFund theo Chapter 15; Prize Allocation và Operator Commission không bị trích cho quỹ mùa. Season reserve chỉ tạo sau reconciliation và theo policy snapshot.

OperatorCommission gắn canonical OperatorAssignment và chỉ có một commission/assignment. Commission chuyển EARNED sau COMPLETED. Platform allocation settle theo fund workflow; duplicate final event/worker retry không được double-pay.

Team No-show financial settlement giữ nguyên published Prize Allocation và Operator Commission. PenaltySurplus chỉ tăng Platform Revenue/Profit của Tournament; Operator không nhận % penalty để tránh conflict of interest.

Audit formula: K = responsible no-shows; T = TeamEntryFee. Retained from responsible no-shows after present-member refunds = K×T; base team revenue = T; NO_SHOW_PENALTY_REVENUE = max(0,(K−1)×T). FinalPlatformProfit = BasePlatformRevenue + NO_SHOW_PENALTY_REVENUE.

Ledger source/type MUST phân biệt BASE_PLATFORM_REVENUE và NO_SHOW_PENALTY_REVENUE dù cả hai cùng roll-up vào Tournament Platform Profit.

Admin có thể dùng lợi nhuận tích lũy của Platform cho Event/operations sau này; không cần domain quỹ penalty/event riêng và Event Engine không tự rút tiền từ penalty transaction.

## 15.3 Team Prize Split

•  Team prize trả cho eligible roster members, không trả toàn bộ cho Captain.

•  MVP chia deterministic/equal theo policy snapshot; remainder phải có deterministic rule.

•  Recipient eligibility dựa trên locked TournamentRoster và sanction/finality guards.

# 16. Refund, Reversal & Reconciliation

## 16.1 Refund / Release Policy

•  Pre-start system cancel/incomplete at hard lock: release HELD về AVAILABLE.

•  No-show/late withdrawal xử lý theo QueueTerms snapshot; không sửa policy retroactively.

•  Chargeback/provider reversal Production phải tạo compensating transaction và attention case; không SetBalance.

Team incomplete at actual check-in: present eligible members refund individual entry fee; responsible no-show member individual fee is forfeited and counts toward total liability.

Penalty obligation/collection và refund phải idempotent; retry không double-refund, double-penalize hoặc double-recognize platform revenue.

EXCUSED/SYSTEM_FAULT/GAME_PROVIDER_FAULT không tạo additional no-show penalty; correction/waiver dùng compensating ledger + audit, không sửa transaction lịch sử.

## 16.2 Reconciliation

•  Worker đối chiếu debit=credit, WalletBalance projection, ParticipationHold state, Tournament Fund allocations, prize/commission payout, provider/withdrawal state.

•  Mismatch tạo FINANCE_ATTENTION; không silent repair.

•  Fund SETTLED khi mọi allocation/payout hợp lệ và remaining=0.

## 16.3 Financial Attention

•  Ledger imbalance, wallet projection mismatch, fund/payout mismatch hoặc provider discrepancy → FINANCE_ATTENTION.

•  Reconciliation worker idempotent, có correlation_id và không tự “fix” bằng chỉnh số dư.

PART IV

COMMUNITY & COMPETITIVE ECOSYSTEM

Community lâu dài, Season, Dynamic Event, competitive statistics, leaderboard và seasonal prestige/reward.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# 17. Social & Community

## 17.1 Social Boundaries

•  Friendship, block/mute, Direct Message và Community Team tách khỏi official Tournament communication.

•  Block ngăn friend/DM/invite nhưng không phá Match Room chính thức nếu hai User cùng match.

•  Không public phone/email. Profile/community tuân thủ privacy policy.

## 17.2 Community Feed — P1

Post types dự kiến: NORMAL, TEAM_RECRUITMENT, LOOKING_FOR_TEAM, TOURNAMENT_NEWS, TOURNAMENT_RESULT, LIVE_STREAM. Tournament FINAL có thể phát official champion post bằng domain event. Community không được trở thành dependency của core tournament/wallet.

## 17.3 Account Deactivation / History

Delete/deactivate account ẩn social/profile theo privacy/legal policy nhưng không phá tournament roster snapshots, canonical results, ledger/prize history hoặc audit. Team disband cũng không xóa lịch sử giải.

## 17.4 Persistent Community Team

•  Friends/block/mute/DM/recruitment/LFT/community feed là social layer, không được làm hỏng official tournament communication.

•  CommunityTeam là identity team lâu dài phục vụ ranking/history; TournamentTeam vẫn là registration aggregate theo queue.

## 17.5 Player Profile, Public Projection & Social Actions

Public Player Profile là một composed read model: Identity cung cấp identity/visibility; Game cung cấp public GameAccount projection; Engagement cung cấp current-season/career/prestige; Tournament cung cấp history summary; Community cung cấp persistent team/social relation; Operations chỉ bổ sung Operator trust card khi User có capability Operator.

| Khối profile | Thông tin / thao tác |
| --- | --- |
| Header | Avatar + equipped frame, display name/handle, equipped title, public verification/trust badge khi áp dụng, CommunityTeam summary. |
| Current Season | Rank/metric snapshot theo Game/GameMode đang chọn; CTA sang leaderboard/season detail. |
| Career | Tournaments, championships, match wins, win rate, best streak và metric phù hợp từng game/mode; không reset theo Season. |
| Prestige | Owned frames/titles/legacy badges; own-profile có equip action theo capability, viewer chỉ đọc public collection. |
| History | Recent Tournament placements/results; full history có route riêng và tôn trọng privacy/financial redaction. |
| Social | Viewer có Follow/Friend, Message, Report, Block, Mute khi capability/privacy cho phép; own-profile có Edit Profile, Privacy, Game Accounts, Settings. |

•  Stable public profile route/deep link MUST resolve bằng canonical user_id; public_handle là presentation key và có thể đổi theo policy mà không làm mất historical references.

•  Block/mute ảnh hưởng social surfaces nhưng không được vô hiệu hóa official Tournament/Match Room communication bắt buộc.

•  Public profile response SHOULD trả render-safe capability flags như can_follow, can_message, can_report, can_block, can_view_history và can_view_game_accounts; backend luôn revalidate command.

•  Operator-capable profile có thể hiển thị Verified/Trusted, qualifications, completed assignments, Reliability, player rating/review count; raw KYC/payout/risk signals luôn private.

# 18. Season System

## 18.1 Season Model & Lifecycle

Một Season là phạm vi cạnh tranh chính thức kéo dài 3 tháng. Season sở hữu leaderboard scope, seasonal reward policy, prestige grants và lịch đóng mùa; Career Statistics tồn tại xuyên mùa.

•  Lifecycle chuẩn: DRAFT → SCHEDULED → ACTIVE → CLOSING → LEADERBOARD_FROZEN → RECONCILING → FINALIZED → REWARDED → ARCHIVED.

•  Không trao cash/frame/title ngay khi ACTIVE kết thúc. Phải chờ result/dispute/moderation/finance reconciliation trước FINALIZED.

•  Season Reward Policy, danh sách REWARDED_LEADERBOARD và naming/theme config phải snapshot trước khi Season ACTIVE; thay đổi material giữa mùa bị cấm.

•  Current Season có thể reset/soft-reset ranking theo policy; Career Statistics và Legacy Badge không bị xóa.

## 18.2 Season Scope

•  Một Season baseline = 3 tháng.

•  Season scope chứa leaderboard definitions, reward policy, title/frame definitions, event campaigns và qualification rules.

•  Career statistics tồn tại xuyên Season; Season stats/reset chỉ ảnh hưởng season scope.

## 18.3 Season Close

| ACTIVE → CLOSING → LEADERBOARD_FROZEN → RECONCILING → FINALIZED → REWARDED → ARCHIVED |
| --- |

# 19. Dynamic Event Engine

## 19.1 Content-driven, Versioned Event Model

Event là nội dung động có vòng đời; Event Engine là capability lâu dài. Developer mở rộng “ngôn ngữ” capability, Admin dùng capability để tạo campaign mới liên tục mà không cần release app/backend cho từng tên sự kiện.

•  EventTemplate là công thức tái sử dụng; EventCampaign là một lần chạy cụ thể với schedule/audience/theme/rules/rewards riêng.

•  Lifecycle: DRAFT → SCHEDULED → ACTIVE → ENDED → ARCHIVED; ngoại lệ PAUSED/CANCELLED. Worker tự activate/end theo server time.

•  Rule Builder chỉ dùng capability/operator whitelist; MUST NOT cho Admin thực thi JavaScript/SQL/Python hoặc arbitrary code.

•  Material fields như eligibility/objective/points/reward bất biến sau ACTIVE theo EventDefinitionVersion; metadata ít rủi ro có thể sửa theo permission/audit.

•  Event cũ không delete; ARCHIVED giữ lịch sử progress, reward, analytics và audit.

## 19.2 Capability Registry & Processing

| Capability | MVP meaning | Example filter |
| --- | --- | --- |
| TOURNAMENT_COMPLETED | Hoàn thành tournament hợp lệ | game/mode/tier/season |
| TOURNAMENT_WON | Vô địch tournament chính thức | game/mode/tier |
| TOURNAMENT_PLACEMENT | Placement chính thức, dùng cho objective chứ không mặc định thành BXH Top-N | placement operator/value |
| MATCH_PLAYED / MATCH_WON | Trận FINAL hợp lệ | game/mode |
| CHECK_IN | Check-in canonical | tournament/match scope |
| WIN_STREAK | Chuỗi thắng từ Competitive Statistics | current/max threshold |

Domain events từ Tournament/Match đi qua Transactional Outbox → Engagement Worker → Event Engine. Tournament Core không biết tên campaign cụ thể; Event Engine evaluate các ACTIVE campaign phù hợp rồi cập nhật EventProgress/RewardGrant idempotently.

## 19.3 Event Lifecycle

| DRAFT → SCHEDULED → ACTIVE → ENDED → ARCHIVED<br>exceptions: PAUSED / CANCELLED |
| --- |

## 19.4 Event Rule Safety

•  Admin dùng Rule Builder/capability whitelist; không được nhập arbitrary JavaScript/SQL/Python.

•  Material rules (eligibility/objective/point/reward) immutable sau ACTIVE; metadata nhẹ có policy riêng.

•  Event Engine chỉ nghe official domain events và tạo progress/reward entitlement qua application ports; không sửa Tournament Result hoặc Wallet trực tiếp.

## 19.5 Event Point vs Season Point vs Competitive Rating

•  EVENT_POINT, SEASON_POINT và COMPETITIVE_RATING là ba loại giá trị khác nhau; không tự động quy đổi lẫn nhau.

•  Event bonus không được làm Competitive Rating tăng ngoài RankingRule. Nếu campaign thưởng Season Point thì phải là explicit capability/policy có giới hạn.

•  Reward tài chính đi qua Reward/Finance Ledger; badge/frame/title/ticket đi qua entitlement/inventory tương ứng. Event Engine không SetBalance.

# 20. Competitive Statistics

## 20.1 Metric Model

•  TOURNAMENT_CHAMPIONSHIPS

•  MATCH_WINS

•  MAX_WIN_STREAK

•  CURRENT_WIN_STREAK

•  WIN_RATE

•  SEASON_POINTS

•  FIRST_PLACE_COUNT / FIRST_PLACE_RATE / AVERAGE_PLACEMENT cho Battle Royale.

## 20.2 Recording & Reversal

Competitive statistics là append-only transactions/projections từ official FINAL results. Correction tạo reversal/compensating record. Historical result correction có thể yêu cầu rebuild streak theo subject + gameMode + season.

## 20.3 Win Streak, DQ & No-show

•  Lưu current_win_streak và max_win_streak; leaderboard “Bất Bại” dùng MAX_WIN_STREAK. LOSS hợp lệ reset current streak nhưng không xóa max.

•  NO_SHOW hoặc DQ hợp lệ theo result policy được tính như LOSS cho streak. SYSTEM_CANCELLED/TOURNAMENT_CANCELLED không phá streak.

•  WIN_RATE leaderboard MUST có minimum_matches/minimum_eligible_events; tránh 1 trận thắng = 100% đứng #1.

•  Tie-break deterministic và snapshot trong LeaderboardDefinition, ví dụ MAX_WIN_STREAK DESC → total_wins DESC → achieved_at ASC.

•  Chỉ Match/Tournament FINAL mới tạo CompetitiveStatTransaction. PROVISIONAL/DISPUTED không ảnh hưởng BXH.

•  Historical correction dùng compensating/reversal event và rebuild projection/streak; không mutate lịch sử âm thầm.

## 20.4 Prohibited Top-N Finish Metrics

| RANKING POLICY | Không tạo leaderboard riêng kiểu TOP_2_FINISHES / TOP_3_FINISHES / TOP_5_FINISHES. Các mốc placement chồng lấn gây bảng dư thừa và cảm giác không công bằng; dùng championship, wins, streak, win rate, average placement hoặc season points. |
| --- | --- |

# 21. Leaderboard Engine

## 21.1 Leaderboard Definition & Metric Engine

Leaderboard cũng data-driven: Developer xây Metric Engine; Admin tạo LeaderboardDefinition bằng Game, GameMode, ParticipantType, SeasonScope, Metric, Eligibility, TieBreak, display name/theme và reward eligibility. Tên “hùng mạnh” là presentation config, không phải business logic.

| Game pattern | Participant | Recommended competitive metrics |
| --- | --- | --- |
| Bracket / H2H (Liên Quân, FF Clash Squad, ... ) | PLAYER / TEAM | TOURNAMENT_CHAMPIONSHIPS; MATCH_WINS; MAX_WIN_STREAK; WIN_RATE; SEASON_POINTS |
| Battle Royale / placement session | PLAYER / TEAM | FIRST_PLACE_COUNT; AVERAGE_PLACEMENT; FIRST_PLACE_RATE; SEASON_POINTS |
| Future verified telemetry | Theo game capability | KILL_COUNT hoặc metric chuyên biệt chỉ khi nguồn dữ liệu đủ tin cậy |

Không tạo leaderboard riêng cho TOP_2_FINISHES, TOP_3_FINISHES, TOP_5_FINISHES hoặc các mốc placement chồng lấn. Placement vẫn có thể đóng góp Season Point/Average Placement nhưng không sinh một “Top-N leaderboard” riêng gây bất công và bùng nổ số bảng.

## 21.2 Player vs Team Ranking & Naming Themes

•  Game đội có thể có đồng thời PLAYER leaderboard và TEAM leaderboard. Team career ranking chỉ gắn CommunityTeam; TournamentTeam ghép tạm chỉ tạo player statistics.

•  Naming theme cấu hình theo Game/GameMode/ParticipantType/Metric. Ví dụ Liên Quân PLAYER: “Chiến Thần” (MATCH_WINS), “Bất Bại” (MAX_WIN_STREAK), “Kẻ Chinh Phục” (CHAMPIONSHIPS), “Thống Trị” (WIN_RATE).

•  Ví dụ Liên Quân TEAM: “Vương Triều”, “Đế Chế Chiến Thắng”, “Bất Khả Chiến Bại”, “Thống Trị Đấu Trường”. Free Fire có naming theme riêng; backend chỉ quan tâm metric/capability.

## 21.3 Naming Examples

| Game / Participant | Display name example | Metric |
| --- | --- | --- |
| Liên Quân / Player | Chiến Thần | MATCH_WINS |
| Liên Quân / Player | Bất Bại | MAX_WIN_STREAK |
| Liên Quân / Player | Kẻ Chinh Phục | TOURNAMENT_CHAMPIONSHIPS |
| Liên Quân / Team | Vương Triều | TOURNAMENT_CHAMPIONSHIPS |
| Liên Quân / Team | Đế Chế Chiến Thắng | MATCH_WINS |
| Free Fire Clash Squad / Team | Bá Chủ Tử Chiến | TOURNAMENT_CHAMPIONSHIPS |
| Free Fire BR / Squad | Bá Chủ Sinh Tồn | FIRST_PLACE_COUNT |

Tên hiển thị là configuration/presentation; backend chỉ phụ thuộc metric + eligibility + tie-break. Admin có thể đổi naming theme theo game/season mà không phát hành app mới.

## 21.4 Projection, Anti-farming & Finality

•  CompetitiveStatTransaction/Event history là source of truth; LeaderboardEntry là projection có thể rebuild/cache.

•  Ranking chỉ nhận dữ liệu từ tournament/match hợp lệ, đủ capacity và không bị invalidated; anti-farming review có thể hold Season finalization.

•  Redis MAY cache Top N; PostgreSQL/event history vẫn authoritative.

•  Season end freeze leaderboard trước, sau đó reconcile pending result/moderation rồi mới FINAL LEADERBOARD.

# 22. Seasonal Prestige & Rewards

## 22.1 Seasonal Reward Pool — Source & Allocation

Mỗi Season 3 tháng có thể dành 20% ELIGIBLE_NET_PLATFORM_REVENUE làm SeasonRewardFund. Nguồn này chỉ đến từ phần doanh thu Platform đủ điều kiện sau settlement/reconciliation; không rút từ Tournament Prize Allocation và không giảm Operator Commission.

| Stage | Rule |
| --- | --- |
| Revenue base | Settled Platform Fee/Revenue thuộc Platform sau refund/chargeback/reversal/fraud/required accounting adjustments theo policy |
| Season reserve | SeasonRewardFund = 20% × Eligible Net Platform Revenue |
| Leaderboard allocation | Chia đều cho các REWARDED_LEADERBOARD đủ eligibility đã khóa từ đầu Season |
| Rank allocation | #1 = 50% • #2 = 30% • #3 = 20% của quỹ leaderboard |

•  Không dùng gross entry money làm mẫu số nếu trong đó còn prize/operator/thu hộ.

•  UI trong mùa chỉ được hiển thị Estimated Reward Pool khi chưa reconciliation; FINAL amount chỉ công bố sau Season close.

•  Leaderboard ít người vẫn có thể hiển thị nhưng cash_reward_eligible=false nếu không đạt minimum_unique_players / minimum_matches / minimum_completed_tournaments. Phần quỹ chưa dùng được tái phân bổ theo snapshotted policy.

## 22.2 Top 1–3 Prestige Rewards

•  Top 1/2/3 của từng REWARDED_LEADERBOARD nhận Seasonal VIP Frame tương ứng, Seasonal Title và Permanent Legacy Badge.

•  Official Season Rank Frame là NON_PURCHASABLE. Shop có thể bán cosmetic khác nhưng không được giả lập biểu tượng official #1/#2/#3.

•  Seasonal VIP Frame có hiệu lực trong Season kế tiếp theo entitlement; Legacy Badge/achievement history tồn tại lâu dài.

•  Một Player có thể Top nhiều leaderboard và nhận toàn bộ title/badge/reward tương ứng; MVP không cap cash theo user trừ khi economics policy sau này yêu cầu.

## 22.3 Team Seasonal Reward

Cash reward của TEAM leaderboard không trả toàn bộ cho Captain. MVP snapshot eligible contributors của CommunityTeam và chia đều phần team reward cho các thành viên đủ eligibility; mỗi người có RewardEntitlement/TaxAssessment/Payout riêng.

## 22.4 Season Close & Reward Finalization

Season End → Leaderboard Freeze → Pending Result Finalization → Dispute/Appeal Finalization → Moderation/Anti-farming Review → Financial Reconciliation → FINAL LEADERBOARD → Reward Allocation → Tax Assessment → Payout/Prestige Grant → ARCHIVED. Nếu Top bị disqualify trước FINAL, thứ hạng kế tiếp được promote rồi mới trả thưởng.

## 22.5 Reward Policy Baseline

| Policy | Baseline |
| --- | --- |
| Season duration | 3 months |
| Season Reward Fund | 20% × ELIGIBLE_NET_PLATFORM_REVENUE |
| Leaderboard allocation | Equal among eligible REWARDED_LEADERBOARD definitions locked at season start |
| Rank share | #1 50% • #2 30% • #3 20% |
| VIP Frame | Rank-specific, visible next season, NON_PURCHASABLE |
| Seasonal Title | Rank/leaderboard/season identity |
| Legacy Badge | Permanent history |
| Multiple top boards | Subject may receive all earned titles/rewards; cap is future economic policy, not MVP default |

PART V

COMMUNICATION & USER EXPERIENCE

Tournament Room, realtime/notification/offline semantics và client platform authority/visual contract.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# 23. Tournament Room

## 23.1 Tournament Room Model

Tournament Room là official operations surface, không phải group chat. Player xem announcements, participants, bracket, results và thực hiện structured actions; Operator/authorized staff post announcement. Archive read-only sau giải.

Official Match Thread là private operational sub-thread per Match; System có thể auto-post structured Result Evidence từ Match Companion. BR dùng Official Result Thread per session. Đây là evidence/operations surface, không phải public community feed.

## 23.2 Room Responsibilities

•  Canonical schedule/status/check-in/lobby/match links.

•  Official announcements và attention states.

•  Chat/presence chỉ khi policy cho phép; block/mute social không được phá official operational messages.

# 24. Notification & Realtime

## 24.1 Notification Priority

| Priority | Default channel | Examples |
| --- | --- | --- |
| NORMAL | In-app | Bracket update, non-urgent state change. |
| IMPORTANT | In-app + Push | Check-in open, team capacity warning. |
| CRITICAL | In-app + Push + companion surface nếu có | T-5 check-in, lobby changed, T-3h cancellation, operator incident. |

Notification delivery không phải business authority. Server deadline/state vẫn áp dụng nếu push fail hoặc user không mở app.

T-3h ROSTER_LOCKED MUST tạo Readiness Notification; reminders only for PENDING/ISSUE according ReadinessPolicy. CHECKIN_OPEN remains separate critical notification.

Evidence capture complete/recapture request/result attention phát qua user/match/tournament channels nhưng push preview không chứa private image URL/lobby secret.

## 24.2 Realtime Contract

| Channels: user:{id} \| tournament:{id} \| match:{id} \| conversation:{id}<br>CONNECT → authenticate → SUBSCRIBE authorized channels<br>→ apply semantic event<br>→ on gap/disconnect: GET canonical REST state → resubscribe |
| --- |

•  Event có aggregate_version; client ignore stale version và refetch khi gap.

•  Realtime không mutate canonical business state bypassing Application layer.

•  Redis Pub/Sub/presence có thể mất; PostgreSQL/domain state không được phụ thuộc Redis durability.

## 24.3 Channels & Versioning

| channels: user:{id} • tournament:{id} • match:{id} • conversation:{id}<br>event envelope includes event_id, type, aggregate_id/version, occurred_at, actor, correlation_id, payload, schema_version |
| --- |

# 25. Offline & Reconnect Behavior

## 25.1 Mobile Companion & Offline

•  Android bubble/overlay chỉ khi user cấp quyền; iOS dùng push/live presentation/deep-link tùy platform capability.

•  Companion chỉ là remote UI gọi backend commands; không tự quyết state.

•  Client cache critical match info. Offline outbox chỉ cho issue/result/evidence metadata phù hợp; DQ/Finalize/Override không chạy offline.

## 25.2 Canonical Recovery

•  Khi reconnect hoặc phát hiện event gap, client refetch canonical REST resource trước khi cho phép action nhạy cảm.

•  Pending UI state không được giả định server đã commit. Idempotency key cho phép retry command an toàn.

•  Offline cache chỉ để đọc/UX; không tạo business authority.

Match Companion is a capability-driven player assist surface. Android may expose floating overlay in landscape; client MUST request platform permissions/consent and degrade safely when unavailable. Bubble defaults to left safe edge, draggable vertically, collapsible, and context-sensitive by match state.

Capture is transaction-like UX: disable duplicate capture while processing, hide overlay from captured frame where feasible, persist upload retry intent, and show ✓ sent only after server acknowledgement + structured thread post. If network response is unknown, query evidence status before capturing/submitting a duplicate.

Evidence status is shown in main bubble/Match Room rather than requiring a separate permanent bubble. No continuous full-match recording in MVP.

# 26. Client Platform Contract

## 26.1 Match Companion Capability Contract

Backend/config exposes capture/overlay capability per platform/game/mode. Frontend must not assume Android overlay exists on iOS. Required semantic capabilities include can_use_match_companion, can_capture_result, can_manual_evidence_fallback, can_submit_result, can_report_issue and capture_unavailable_reason.

## 26.2 Platform Baseline

| Surface | Baseline | Authority |
| --- | --- | --- |
| Player Mobile | Flutter + Dart; Android/iOS. Riverpod, Dio, go_router, flutter_secure_storage, WebSocket. | Consume REST/realtime only; no business authority. |
| Operator Web | Next.js/React + TypeScript, desktop-first responsive. | Scoped assignment operations. |
| Admin Web | Next.js/React + TypeScript, desktop-first. | Template, moderation, finance, audit, system controls. |

## 26.3 Visual Direction

•  Futuristic Esports / Game UI; dark neon base; layered 3D-feel cards; metallic/glass surfaces; dynamic lighting có kiểm soát.

•  Không biến thành generic flat SaaS dashboard; game feel phải phục vụ hierarchy và business state.

•  Chiều sâu ưu tiên gradient/shadow/highlight/blur/perspective/parallax/shader; không cần 3D engine thật cho mọi màn.

•  Accent 1-2 màu/màn hình; semantic success/warning/danger nhất quán; accessibility không truyền state chỉ bằng màu.

## 26.4 Motion Hierarchy

| Level | Use | Examples |
| --- | --- | --- |
| 1 — Micro | Tap/press/card/status | Press depth, member slot fill, READY pulse. |
| 2 — Screen | Route/state transition | Tournament/team/wallet transitions. |
| 3 — Game Event | Critical emotional event | Match start, VS, victory, prize. |

Animation mạnh chỉ ở transition quan trọng; background motion nhẹ/bounded; reduced-motion fallback. Loading có game-like loader/shimmer/Rive nhưng phải có text/progress khi tác vụ kéo dài.

## 26.5 Core UI Contract

| Component | Visual behavior | Business constraint |
| --- | --- | --- |
| TournamentCard | Hero art, depth, status glow, animated CTA. | Status/action lấy capability từ API. |
| TeamCard | Layered card, member slots, OPEN/PASSWORD badge. | can_join authoritative từ backend. |
| Countdown | Energy/progress treatment. | server_now + deadline authoritative. |
| Match VS Panel | Symmetric team layout, ready lighting. | PROVISIONAL/FINAL phải phân biệt rõ. |
| Wallet | Resource-counter aesthetic nhưng số liệu rõ. | Không tự tính balance/client authority. |

## 26.6 Competitive Ecosystem UX Contract

•  Event UI render từ server configuration bằng component registry; không hard-code screen theo tên Halloween/Weekend/etc.

•  Leaderboard có podium Top 1–3, “Your Rank” luôn truy cập được, filters Game/GameMode/PLAYER/TEAM/Season rõ; official FINAL state khác live/frozen.

•  Official Top frame/title phải nhận diện ở Profile/Team/Match/Tournament/Leaderboard nhưng vẫn readable và reduced-motion friendly.

•  Cash reward amount phân biệt ESTIMATED vs FINAL; under-18/real-money-disabled state không gợi ý cách bypass age/compliance controls.

| CLIENT AUTHORITY | Frontend được phép làm trải nghiệm “game-client” mạnh về visual/motion nhưng không được suy đoán eligibility, finality, reward amount hoặc financial state khi backend chưa xác nhận. |
| --- | --- |

PART VI

SYSTEM & TECHNICAL ARCHITECTURE

Runtime components, domain ownership, API/events/data/storage/integration boundaries, security và reliability.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# 27. System Architecture

## 27.1 Architecture Decision

| MVP ARCHITECTURE  Modular Monolith + Event-Driven Architecture + Transactional Outbox. Không microservices từ ngày đầu. |
| --- |

Module boundary được thiết kế như service boundary nhưng chạy trong cùng deployment/database cluster để giữ transaction đơn giản, debug dễ và giảm DevOps overhead. Chỉ tách service khi traffic/risk/ownership chứng minh nhu cầu.

## 27.2 Deployment Components & Storage

| Component | Role |
| --- | --- |
| apps/api | NestJS HTTP API; application/domain transactions. |
| apps/worker | Outbox consumers, deadlines, warnings, finalization, payout, reconciliation. |
| apps/realtime | WebSocket auth/subscriptions/fan-out; no canonical mutation. |
| PostgreSQL | Source of truth for identity, tournament, finance, moderation, audit. |
| Redis | Cache, rate limit, short-lived lock, presence, Pub/Sub only. |
| Object Storage | Avatar/logo/community media/evidence/recording; private by default. |

## 27.3 Critical vs Degradable

| Critical | Degradable / non-blocking |
| --- | --- |
| Identity, Tournament, Operations, Wallet, Payment, Match Realtime | Feed, likes, recommendations, profile statistics |
| Check-in, lobby credentials, result, deadlines, schedule conflict | Community media processing, non-critical notification |

## 27.4 Technology Baseline

| Layer | Baseline |
| --- | --- |
| Backend | Node.js + TypeScript + NestJS |
| Database | PostgreSQL |
| Cache/coordination | Redis |
| Async | Transactional outbox + worker consumers |
| Realtime | WebSocket gateway/pubsub; canonical REST recovery |
| Player client | Flutter/Dart + Riverpod/Dio/go_router/secure storage |
| Operator/Admin | Next.js + TypeScript |
| Evidence/media | Object Storage + signed URL/CDN policy |

# 28. Domain Architecture & Ownership

## 28.1 Domain Ownership

| Module | Source of truth / responsibilities |
| --- | --- |
| Identity | User, session, account status, auth, verified email identity. |
| Game | Game, GameMode, RuleVersion, GameAccount, adapter capability. |
| Tournament | Template, Pricing/Schedule config, Queue/Instance, TournamentTeam, CompetitionEntry, Tournament, Match, Result, Dispute. |
| Operations | Operator application/profile, verification reference, qualification/attempt, trust tier, availability/assignment, reviews/reputation, room/lobby/issue. |
| Wallet | Wallet, ledger, ParticipationHold, Tournament Fund, prize, operator commission. |
| Payment | Top-up/payment events/withdrawal provider integration. |
| Notification | In-app/push delivery, receipt state. |
| Media | Private evidence/media metadata and signed access. |
| Social/Community | Friend, DM, feed, persistent teams. |
| Moderation | Rules, report/case, violation, sanction, appeal/restriction. |
| Audit/Infra | AuditLog, OutboxEvent, ProcessedEvent, IdempotencyRecord. |

## 28.2 Engagement Domain Ownership

•  engagement owns Season, EventCampaign/DefinitionVersion, EventProgress, Competitive Statistics, LeaderboardDefinition/Projection, Seasonal Prestige and Reward policy.

•  Tournament/Match emits official events; engagement MUST NOT write tournament state/result or wallet balances directly.

•  Finance owns monetary ledger/payout; engagement creates RewardEntitlement/season allocation request through application ports.

•  Identity/Moderation owns age/account/sanction status; engagement queries eligibility and respects disqualification/ban decisions.

## 28.3 Mandatory Boundaries

| Current Community Team ≠ TournamentTeam ≠ TournamentRoster Snapshot<br>Current GameAccount ≠ Tournament Game Identity Snapshot<br>TournamentTeam READY ≠ CompetitionEntry (TEAM entry created at LOCKING)<br>ResultSubmission ≠ Canonical MatchResult<br>Match ≠ MatchGame in BO series<br>MatchRoom ≠ Match state<br>WalletBalance projection ≠ Financial Ledger<br>Entry Fee HELD ≠ Tournament Revenue<br>Tournament FINAL ≠ Prize already settled<br>Admin APPROVED ≠ ROSTER_LOCKED |
| --- |

## 28.4 Module Layering

| modules/<module>/<br>├── domain/{entities,value-objects,events,repositories,policies,errors}<br>├── application/{commands,queries,handlers,ports,dto}<br>├── infrastructure/{persistence,adapters}<br>└── presentation/{controllers,dto}<br><br>Presentation → Application → Domain<br>Infrastructure implements ports; Domain imports no NestJS/Postgres/Redis/SDK. |
| --- |

## 28.5 Dependency Rules

| Allowed | Forbidden |
| --- | --- |
| Client → OpenAPI/Realtime Contract → API/Realtime | Frontend → Database |
| Presentation → Application → Domain | Module A → Module B internal table/repository |
| Worker → application commands/ports | Worker direct balance/result rewrite |
| Realtime → committed events + authenticated subscription | Realtime canonical mutation bypassing Application |
| External adapters implement ports | Third-party AI skill override business contract |

## 28.6 Repository Topology

| TournamentPlatform/<br>├── apps/<br>│   ├── player_mobile/<br>│   ├── api/<br>│   ├── worker/<br>│   ├── realtime/<br>│   ├── operator_web/<br>│   └── admin_web/<br>├── packages/<br>│   ├── api-contracts/<br>│   ├── event-contracts/<br>│   ├── ts-config/<br>│   └── eslint-config/<br>├── database/{migrations,seeds,fixtures}/<br>├── docs/{architecture,api,events,database,security,decisions}/<br>├── tests/{e2e,integration,contract,failure}/<br>├── infra/{docker,local,monitoring}/<br>├── scripts/<br>├── .agents/skills/tournament-game-ui/<br>├── .github/workflows/<br>├── .env.example<br>├── CODEX.md<br>└── README.md |
| --- |

## 28.7 Player Profile Composition & Ownership

•  Identity owns UserProfile, public_handle và ProfileVisibilitySettings.

•  Game owns GameAccount; Engagement owns statistics/prestige; Tournament owns result/history; Social owns follow/friend/block/mute; Operations owns Operator trust/reputation.

•  PublicProfileQuery/Application service composes domain projections through ports. Module khác MUST NOT join/poke tables trực tiếp chỉ để dựng profile.

•  MVP MAY compose on read; cached/materialized PublicProfileProjection về sau chỉ là non-authoritative projection và phải rebuild được từ canonical domains.

# 29. API & Idempotency Contracts

## 29.1 REST Convention

| Base: /api/v1<br>Authorization: Bearer <access_token><br>Critical mutation: Idempotency-Key + X-Request-Id<br>Success: { success:true, data, meta:{ request_id, server_now? } }<br>Error:   { success:false, error:{ code, message, details }, meta:{ request_id } } |
| --- |

HTTP status: 200/201/202/204 success; 400 malformed; 401 auth; 403 authorization; 404 missing; 409 version/idempotency/state conflict; 422 business rule; 429 rate limit. Frontend xử lý theo error.code, không parse message.

## 29.2 Idempotency

•  Critical commands như create/join/transfer/withdraw/result/DQ/finalize/payment/withdrawal/sanction MUST dùng idempotency record.

•  Key scope gồm actor + operation + resource. Same key + same payload trả previous result; same key + different request hash → IDEMPOTENCY_KEY_REUSED.

•  Worker consumers dùng ProcessedEvent per consumer + event id để exactly-once business effect trên at-least-once delivery.

## 29.3 Endpoint Families / P0 Contract

| Area | Representative endpoints / capability |
| --- | --- |
| Auth/Identity | POST /auth/register, /auth/login, /auth/refresh; GET /users/me; email verification/rule acceptance via OpenAPI. |
| Game | GET /games, /games/{id}/modes; POST /users/me/game-accounts; verify account. |
| Discovery | GET /tournament-templates; Queue/Schedule detail + terms + server_now. |
| TEAM Registration | GET /queues/{id}/teams; POST create/join/join-password/team-transfer/withdraw; change-access; transfer-captain; guarded cancel. |
| Tournament | GET detail/bracket; POST tournament check-in. |
| Match/Lobby | GET match; POST match check-in/ready/lobby/issues/result-submissions/disputes; protected lobby credentials. |
| Operator | POST /operator/applications; GET /operator/me/profile\|application\|qualifications; GET /operators/{id}; GET /operators/{id}/reviews; POST /tournaments/{id}/operator-review; assignment/opportunity/availability endpoints with capability guards. |
| Wallet/Payment | GET wallet/history; top-up intent; withdrawal; provider webhook adapter. |
| Media/Notification | Signed upload/complete; notifications/read receipts. |
| Moderation | Case/review/sanction/appeal APIs; permanent ban maker-checker per policy. |

| API AUTHORITY  docs/api/openapi.yaml là machine-readable source of truth. Nếu System Specification thay semantics, OpenAPI phải được cập nhật trong cùng change set trước implementation merge. |
| --- |

## 29.4 Engagement Endpoint Families

•  GET /seasons/current, /seasons/{id}; GET /events, /events/{id}, /events/{id}/me; GET /leaderboards/{id}, /leaderboards/{id}/me.

•  Admin: create/version/publish EventTemplate/EventCampaign; configure LeaderboardDefinition; open/close/finalize Season; preview reward allocation.

•  Finance/Admin: season reward reconciliation/finalization is privileged and idempotent; no direct balance mutation endpoint.

•  Frontend receives render-safe event/leaderboard config (title/theme/objectives/progress/rewards/countdown/capability flags), not executable rules.

## 29.5 Player Profile Endpoint Families

| Endpoint / capability | Contract |
| --- | --- |
| GET /users/{id}/profile | Public-safe composed profile + capability flags; redacts private fields by viewer/privacy/block state. |
| GET /users/me/profile | Own profile with editable fields/visibility state; sensitive account/security fields remain in dedicated endpoints. |
| PATCH /users/me/profile | Update display name, public handle, bio/avatar reference under ProfilePolicy + optimistic version/content moderation. |
| PUT /users/me/profile/privacy | Field-level visibility policy; authenticated and audited where sensitive. |
| GET /users/{id}/career | Career/season statistics projection with Game/GameMode filters. |
| GET /users/{id}/tournaments | Paginated public tournament history according to visibility/redaction policy. |
| GET /users/{id}/prestige | Public prestige collection; own view includes equip eligibility/capabilities. |
| PUT /users/me/prestige/equipped | Equip owned/active frame/title; Engagement validates entitlement and emits event. |

# 30. Domain Events & Transactional Outbox

## 30.1 Live Operations Event Families

ROSTER_LOCKED / READINESS_REQUESTED / READINESS_CONFIRMED / READINESS_ISSUE_REPORTED / CHECKIN_MISSED / PLAYER_NO_SHOW_CONFIRMED / TEAM_FORFEITED / MATCH_WALKOVER_FINALIZED / RESULT_EVIDENCE_CAPTURED / RESULT_EVIDENCE_POSTED / RECAPTURE_REQUESTED / RESULT_PROVISIONAL / RESULT_FINALIZED / BR_PLACEMENT_SUBMITTED / PENALTY_OBLIGATION_CREATED / PENALTY_OBLIGATION_PAID / TOURNAMENT_PARTICIPATION_RESTRICTED / RESTRICTION_CLEARED.

Consumers must dedupe by event_id and use aggregate_version. Finance recognition of NO_SHOW_PENALTY_REVENUE occurs exactly once from canonical settlement event.

## 30.2 Event Envelope & Registry

| {<br>  event_id, event_type, event_version,<br>  aggregate_id, aggregate_version,<br>  occurred_at, actor, correlation_id,<br>  payload<br>} |
| --- |

Event Registry có version. Client/consumer ignore stale aggregate_version và refetch canonical REST state khi thấy gap. Event name là semantic outcome, không phải raw DB row change.

## 30.3 Transactional Outbox

| BEGIN<br>  mutate aggregate + version<br>  write audit / ledger if applicable<br>  INSERT infra.outbox_event(...)<br>COMMIT<br><br>Worker publishes after commit; consumer dedupes via processed_event. |
| --- |

Notification/analytics/community failure không rollback canonical tournament/result. Critical cross-module effects trong cùng Modular Monolith có thể dùng atomic DB transaction qua application ports, không import internal tables.

## 30.4 Consumer Guarantees

•  At-least-once delivery assumed; consumer phải idempotent bằng processed_event/event_id.

•  Business state + outbox row commit trong cùng DB transaction.

•  Event schema versioned; breaking changes dùng version mới hoặc compatibility adapter.

## 30.5 Player Profile Domain Events

| Event | Meaning / consumers |
| --- | --- |
| USER_PROFILE_UPDATED | Identity fields changed; profile cache/search/social projection invalidates. |
| PROFILE_VISIBILITY_UPDATED | Privacy settings changed; profile projection/cache invalidates immediately. |
| PRESTIGE_EQUIPPED | Engagement changed equipped frame/title; Profile/UI projection refreshes. |
| PROFILE_CONTENT_MODERATION_CHANGED | Public display state of bio/avatar/name changed after moderation decision. |

# 31. PostgreSQL Data Architecture

## 31.1 Schema-per-domain

| identity \| game \| team \| tournament \| operation<br>wallet \| payment \| notification \| media<br>social \| community \| moderation \| audit \| infra |
| --- |

## 31.2 Data Types

| Concept | PostgreSQL | Rule |
| --- | --- | --- |
| ID | UUID | App có thể sinh UUIDv7; DB type vẫn UUID. |
| V / VND | BIGINT | Không FLOAT/DOUBLE cho tiền. |
| Time | TIMESTAMPTZ | Store offset-aware/UTC semantics; UI convert timezone. |
| Policy snapshot | JSONB + relational keys | Không lạm dụng JSONB cho relational core. |
| State | VARCHAR + CHECK | Dễ migration hơn hard DB ENUM trong giai đoạn thay đổi. |
| Version | BIGINT | Optimistic locking cho aggregate critical. |

## 31.3 P0 Entity Catalog & Constraints

| Entity/Table | Key invariant |
| --- | --- |
| identity.users | unique canonical_email_key; account status/version. |
| game.game_account | unique(game, server, UID); verification state. |
| tournament.tournament_template | references immutable rule/pricing/scheduling versions. |
| tournament.schedule_slot | Template + starts_at occurrence; stable schedule identity. |
| tournament.tournament_queue / instance | unique(schedule_slot_id, instance_no); phase/state/version. |
| tournament.queue_team_slot | one slot number per queue; AVAILABLE/CLAIMED/LOCKED. |
| tournament.tournament_team | queue FK; access type; captain; state/version; active slot uniqueness. |
| tournament.tournament_team_member | one active user per queue; role; game_account; joined_at. |
| tournament.competition_entry | TEAM source TournamentTeam at LOCKING; SOLO owner User. |
| tournament.tournament_roster_member | unique roster/user and roster/game UID snapshot. |
| tournament.match_result | one canonical result per Match. |
| operation.operator_assignment | one active primary Operator/Tournament; no overlapping user commitment. |
| wallet.queue_participation_hold | one active hold per user+queue. |
| wallet.operator_commission | one canonical commission/assignment. |
| wallet.ledger_entry | append-only debit/credit line. |
| moderation.rule_document / acceptance | versioned immutable rules and user acceptance. |
| moderation.sanction / appeal | append-only enforcement/finality history. |
| infra.outbox_event / processed_event | reliable async + consumer dedupe. |
| infra.idempotency_record | unique actor+operation+key + request hash. |
| audit.audit_log | append-only sensitive action history. |

## 31.4 Engagement Entity Catalog

| Aggregate / table family | Key invariants |
| --- | --- |
| Season | 3-month schedule, state machine, policy snapshot, close/finalization timestamps |
| EventTemplate / EventCampaign / EventDefinitionVersion | Versioned, scheduled, no arbitrary-code rules |
| EventObjective / EventProgress / RewardGrant | Idempotent progress by source event; auditable completion/reward |
| CompetitiveStatTransaction | Append-only source/ref/reversal; FINAL results only |
| LeaderboardDefinition / LeaderboardEntry / Snapshot | Metric/eligibility/tiebreak/config; projection rebuildable |
| SeasonRewardFund / LeaderboardRewardAllocation | 20% eligible net platform revenue policy; equal eligible boards; 50/30/20 ranks |
| SeasonalFrame/Title/BadgeGrant | Non-purchasable official prestige; entitlement/version/expiry history |
| RewardEntitlement / TaxAssessment | Per-recipient gross/tax/net/payout state, including team splits |

## 31.5 Migration Strategy

| 001 extensions / schemas<br>010 identity + rules<br>020 game<br>030 tournament config / pricing / schedule<br>040 team formation / queue / holds references<br>050 competition entry / tournament / match / result / dispute<br>060 operation / operator / rooms / lobby<br>070 media<br>080 wallet / ledger / hold / fund / prize / commission<br>090 payment<br>100 notification<br>110 infra outbox / idempotency<br>120 audit<br>130 social / community / moderation<br>900 cross-schema foreign keys / indexes |
| --- |

## 31.6 DB vs Application Invariants

| DB enforce trực tiếp | Application + transaction enforce |
| --- | --- |
| Unique email/UID/instance number; one canonical result; nonnegative projection; duplicate provider event; FK/check constraints. | Ledger debit=credit; pricing allocation totals; roster validity; schedule conflict race; operator conflict; fund settlement; state guards; deterministic transfer/deadline behavior. |

## 31.7 Player Profile Entity Catalog & Privacy Constraints

| Entity/table | Invariant |
| --- | --- |
| identity.user_profile | One row/User; display_name, normalized_handle/public_handle, bio, avatar_asset_id, version, timestamps. No wallet/KYC/payout payload. |
| identity.profile_visibility_settings | One row/User; field-level visibility values and policy/version; default privacy MUST be safe-by-default. |
| engagement equipped prestige refs | Source of truth for equipped frame/title entitlement; profile stores no copied ownership truth. |
| PublicProfileProjection (optional) | Cache/read model only; rebuildable and invalidated by domain events; never authorization source. |

•  normalized_handle MUST have case-insensitive uniqueness; concurrent claims rely on DB unique constraint plus friendly HANDLE_TAKEN error.

•  Profile update uses optimistic version or equivalent conflict guard so concurrent edits do not silently overwrite.

•  Avatar references Media asset; binary payload not stored in identity table.

•  Public queries MUST select allow-listed fields and MUST NOT serialize whole User/Operator/KYC/Wallet entities.

# 32. Cache, Realtime & Object Storage

## 32.1 Redis Responsibilities

•  Cache, rate limit, distributed lock có kiểm soát, presence và pub/sub.

•  Không lưu canonical wallet/result/roster/tournament state chỉ trong Redis.

•  Cache invalidation dựa trên aggregate version/event; stale cache không được cấp quyền command.

## 32.2 Object Storage

•  Evidence/media lưu object storage; DB lưu metadata, hash/checksum, owner/case refs và retention state.

•  Access qua signed URLs ngắn hạn; không public bucket mặc định.

•  Upload validation: MIME/size, malware scanning nếu provider hỗ trợ, privacy retention.

## 32.3 Realtime Scaling

•  Gateway scale-out qua pub/sub; user/tournament/match channels.

•  Presence degraded không ảnh hưởng canonical tournament state.

•  Client có backoff/reconnect + REST refetch.

# 33. External Integrations & System Boundaries

## 33.1 Integration Inventory

| Integration | Purpose | Authority / Guard |
| --- | --- | --- |
| Payment Provider | Entry payment/refund/payout khi Production bật | Signed webhook + reconciliation; provider event không bypass domain command. |
| Email/Push | Verification, deadline, attention, reward notification | Delivery only. |
| KYC/Identity Provider | Age/payout verification nếu cần | Prefer verification token/state; data minimization. |
| Object Storage/CDN | Evidence/media | Signed URL + retention. |
| Game Publisher | Commercial tournament/branding/broadcast policy | Publisher compliance profile; no runtime result API assumed. |

## 33.2 Webhook & Callback Policy

•  Validate signature, timestamp, replay/idempotency key và expected state transition.

•  Log correlation metadata nhưng không leak secret/PII.

•  Provider outage phải có pending/attention states; không giả định success.

# 34. Security & Authorization

## 34.1 Baseline

Security mindset: OWASP ASVS/API Security Top 10 và NIST identity principles. Financial/staff flows áp dụng control nghiêm hơn consumer/social.

## 34.2 Authorization

•  RBAC + resource/attribute authorization. Role alone không đủ; Operator phải có assignment đúng Tournament, Moderator/Finance/Admin đúng scope.

•  BOLA tests bắt buộc: participant Match A không xem lobby/evidence của Match B.

•  DTO allow-list chống mass assignment; không tin user_id trong body nếu lấy từ token.

•  WebSocket subscription auth per channel; revalidate khi role/assignment changes cần thiết.

## 34.3 Financial & Secret Security

Match Companion evidence is private media: signed short-lived access, immutable completed asset, hash/size/MIME metadata, no raw image/URL in analytics or push preview. Capture provenance improves audit but is not treated as cryptographic proof of game truth.

•  Ledger append-only, row lock/version, idempotency, payment webhook signature/event/amount/reference/replay checks.

•  Lobby password/withdrawal identifiers encrypted-at-rest; key ngoài DB; secret không log/analytics/push preview.

•  Evidence private bucket + signed short-lived URL; MIME/size/content validation, random storage key, scan khi phù hợp.

•  Least-privilege DB roles và secret management per environment; .env không commit.

## 34.4 Threat Register

| Threat | Priority | Primary controls |
| --- | --- | --- |
| Account takeover | Critical | MFA/passkey, token rotation, rate limit, session revoke. |
| Admin/staff takeover | Critical | Mandatory MFA, least privilege, step-up, audit. |
| Double payout/spend | Critical | Ledger, row lock, idempotency, unique keys, reconciliation. |
| Forged payment webhook | Critical | Signature + event dedupe + expected amount/reference. |
| Result manipulation | Critical | Dual submission, PROVISIONAL/dispute, evidence, audit. |
| BOLA/secret leak | Critical | Resource auth, dedicated credential endpoint, private storage. |
| Operator abuse/bias | High | Scoped assignment, conflict check, audit, appeal, sanctions. |
| Queue/registration bot abuse | High | Hold, rate limit, identity verification, risk signals. |
| Malicious upload | High | Signed upload, validation, scanning, private bucket. |
| Community harassment/spam | Medium/High | Rate limit, block/report, moderation policy. |

## 34.5 Kill Switches / Incident Controls

•  Suspend Template/Game registration, stop payment/withdrawal adapter, disable auto-assignment, pause payout worker, freeze sensitive capability by config/incident control.

•  Kill switch phải audit actor/reason và không rewrite already-committed financial/result history.

# 35. Reliability, Observability, Performance & DR

## 35.1 Reliability

•  PostgreSQL giữ core state; Redis outage không làm mất tournament/wallet.

•  Workers retry-safe/idempotent; dead-letter/attention cho lỗi lặp.

•  Notification fail không rollback result/deadline; all critical timers server-side.

•  Object storage evidence fail có retry/attention, không phá canonical match state.

## 35.2 Observability

Structured logs phải có request_id, correlation_id, actor, module, resource, duration nhưng không chứa token/password/lobby secret/full sensitive payment data. Metrics tối thiểu: queue fill, instance spawn, T-3h cancellations, operator availability/no-show, check-in/no-show, dispute rate, payout/reconciliation, worker lag, realtime reconnect. Health endpoints /live và /ready.

## 35.3 Backup & Disaster Recovery

•  Automated PostgreSQL backup + point-in-time recovery; encrypted backup; periodic restore drills.

•  Object storage versioning/retention phù hợp evidence/media class.

•  RPO/RTO phải được chốt theo tier trước Production; financial/tournament/audit ưu tiên cao.

•  Runbook cho DB outage, Redis outage, object storage outage, payment provider outage và game maintenance.

## 35.4 Performance & Scaling

•  API stateless, horizontal scale. WebSocket scale qua Redis Pub/Sub/event transport.

•  PostgreSQL primary trước; read replica khi read-heavy. Không partition sớm; theo dõi ledger/audit/notification/outbox/message.

•  Concurrency hotspots: last team slot, last member slot, instance spawn, schedule commitment, wallet hold, result finalization, payout.

## 35.5 Privacy & Retention

| Data class | Retention intent |
| --- | --- |
| Tournament core/history | Long-term immutable operational/accounting history. |
| Lobby credential | Expire/hide shortly after match. |
| Match chat/support | Policy-defined. |
| Evidence screenshot/video | Dispute/moderation retention. |
| Full recording | Short retention by default; consent/policy. |
| Financial ledger/audit | Long retention subject to legal/policy. |
| Community content | User/moderation lifecycle. |

PART VII

PRODUCTION GOVERNANCE & COMPLIANCE

Compliance là một capability gate riêng, không trộn với Tournament Core hoặc Season Reward. Real-money mặc định OFF cho đến khi đủ bằng chứng và phê duyệt.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# 36. Production Compliance Model

## 36.1 Compliance as a Server-enforced Capability Gate

Production readiness không phải checkbox tài liệu. Backend phải có feature flags/capability gate và release evidence. MVP/Alpha vẫn hoạt động đầy đủ với sandbox V khi real-money bị khóa.

| REAL_MONEY_ENTRY_ENABLED=false<br>REAL_MONEY_PAYOUT_ENABLED=false<br>LICENSED_PAYMENT_PROVIDER_REQUIRED=true<br>LEGAL_APPROVAL_REQUIRED=true<br>TAX_POLICY_REQUIRED=true<br>PUBLISHER_COMPLIANCE_REQUIRED=true |
| --- |

## 36.2 Separation from Core Tournament

•  Tournament/result/season/event/ranking phải chạy được không cần cash payout.

•  Compliance failure block action tài chính, không phá lịch sử tournament/statistics.

•  Legal/tax/provider policy version được snapshot/reference trong payout/entry command khi áp dụng.

# 37. Skill Competition / No-Betting Boundary

## 37.1 Skill Competition Boundary

•  Tournament Platform là skill-competition system: kết quả dựa trên game/match rules và official result, prize table/fees/terms được publish trước.

•  MUST NOT hỗ trợ odds, side betting, viewer betting, đặt tiền vào người/đội thắng, random cash jackpot hoặc luồng cá cược bên lề.

•  Real-money competition model phải được legal review theo phạm vi tổ chức, game publisher và quy định hiện hành trước Production.

## 37.2 Prohibited Product Behaviors

•  Odds / side betting / viewer betting / bet on player-team.

•  Random cash jackpot gắn với may rủi.

•  Cơ chế để người dùng đặt tiền dự đoán kết quả của người khác.

•  Marketing/UX làm mờ ranh giới giữa entry fee và wager.

# 38. Age & Minor Policy

## 38.1 Production v1 Baseline

| Capability | Under 18 | 18+ |
| --- | --- | --- |
| Free Tournament | Allowed | Allowed |
| Ranking/Event | Allowed | Allowed |
| Cosmetic reward | Allowed | Allowed |
| Paid Entry | Blocked by default | Allowed only after compliance gate |
| Cash Reward/Payout | Blocked by default | Allowed only after payout/identity/tax policy |

## 38.2 Future Guardian Flow

Guardian consent/payment authorization là future capability chỉ được thiết kế sau legal review rõ. Không xây workaround để bypass age checks.

# 39. Payment & Real-money Boundary

## 39.1 Payment / V Boundary

•  Production v1 policy bảo thủ: tài khoản dưới 18 có thể dùng free tournament/ranking/event/cosmetic; paid-entry và cash-reward bị server-side deny. Chính sách này có thể thay đổi chỉ sau legal/guardian-consent review.

•  MVP 1V = 1.000 VND chỉ là sandbox/display unit. Production MUST NOT biến V thành ví custodial tự vận hành có deposit/transfer/cashout nếu chưa có mô hình/giấy phép phù hợp.

•  Real-money collection/payout đi qua bank/payment provider phù hợp; Platform Ledger lưu entitlement/accounting state và idempotent provider references.

•  Tax không hard-code trong Tournament Engine. RewardEntitlement đi qua TaxAssessment(gross, classification, taxable, withholding, net, rule_version) trước payout.

## 39.2 Provider Architecture

| USER → LICENSED PAYMENT/BANK PROVIDER → SIGNED CONFIRMATION → PLATFORM LEDGER<br>PLATFORM LEDGER → PAYABLE/ENTITLEMENT → PROVIDER PAYOUT → PAID/FAILED/REVERSED |
| --- |

## 39.3 No Internal Custodial Wallet by Default

•  Không mặc định cho user-to-user V transfer.

•  Không mặc định top-up → stored value → cashout do Platform tự vận hành.

•  V sandbox/accounting display unit không đồng nghĩa electronic wallet product.

# 40. Tax & Payout

## 40.1 TaxAssessment Model

| Field | Purpose |
| --- | --- |
| gross_amount | Reward trước withholding/adjustment. |
| tax_classification | Classification từ rule/provider review. |
| taxable_amount | Phần taxable theo TaxRule version. |
| withholding_amount | Khoản giữ lại nếu pháp luật/policy yêu cầu. |
| net_payout_amount | Số trả thực tế. |
| tax_rule_version | Version để audit khi luật/policy thay đổi. |

## 40.2 Payout Finality

•  Payout chỉ sau result/season finalization + moderation/reconciliation gates.

•  Team reward tạo RewardEntitlement theo từng eligible member; không trả hết cho Captain.

•  Failed/reversed payout không rewrite reward history; tạo payout attempt/status/audit.

# 41. Privacy, KYC & Data Protection

## 41.1 Data Minimization

•  Data minimization: ưu tiên KYC/payment provider xác minh; Platform giữ verification state/token khi đủ, không mặc định lưu ảnh giấy tờ/selfie lâu dài.

•  Trước Join/Pay phải hiển thị entry fee, prize, platform fee, refund/cancel, age requirement, schedule/lock, ranking impact, DQ và payout/tax notice; QueueTermsSnapshot bất biến sau registration open.

•  Mỗi Game có PublisherComplianceProfile: commercial tournament, brand/IP usage, broadcast, prize limit/approval requirement, policy_version.

•  Tất cả policy nhạy cảm phải versioned, auditable và có retention/security control.

## 41.2 Verification Architecture

•  Ưu tiên provider xử lý document/selfie; Platform giữ verification state/token nếu đủ cho business purpose.

•  Mục đích, retention, deletion/rights, incident response và access logging phải được định nghĩa cho từng category.

•  Không log raw credentials, OTP, payment secret hoặc unnecessary PII.

Operator verification for real-money commission uses the same data-minimization rule: prefer provider state/token for identity/age/payout verification; public OperatorProfile exposes only safe verification badges and never raw identity documents or payout identifiers.

# 42. Consumer Protection

## 42.1 Pre-commitment Disclosure

| Player must see before Join | Required |
| --- | --- |
| Entry fee / unit | Yes |
| Prize table / allocation | Yes |
| Refund/cancellation policy | Yes |
| Schedule / lock / check-in | Yes |
| Roster/substitution policy | Yes |
| Ranking impact | If applicable |
| Tax/payout notice | If real money enabled |
| Rule versions / terms acceptance | Yes |

## 42.2 Snapshot & Non-retroactivity

Sau khi registration mở và user accept, material terms phải snapshot. Admin edit template không được retroactively đổi fee, prize, refund, eligibility hoặc ranking reward của active queue/campaign.

# 43. Publisher Compliance

## 43.1 Game Publisher Policy Profile

| Field | Example |
| --- | --- |
| commercial_tournament_allowed | boolean / conditional |
| branding_usage_allowed | boolean / scope |
| broadcast_allowed | boolean / scope |
| publisher_approval_required | boolean |
| policy_version / effective_from | versioned reference |

## 43.2 Launch Guard

Một TournamentTemplate có real-money/commercial attributes không được publish nếu publisher/commercial policy gate được cấu hình là required nhưng chưa approved.

# 44. Production Launch Gate

## 44.1 Mandatory Real-money Launch Gates

| Gate | Required evidence |
| --- | --- |
| Legal / age / prize/payment policy | Legal review cho market mục tiêu; age eligibility; tournament prize/fee model. |
| Payment provider | Supported top-up/payout, webhook signing, reconciliation, dispute/chargeback. |
| Wallet risk | Frozen wallet/debt/recovery/chargeback/finance review policy. |
| Security | MFA staff, pen-test/security review, secrets, least privilege, incident runbook. |
| Reliability | Concrete SLO/RPO/RTO, restore test, worker backlog/outage behavior. |
| Moderation/privacy | Retention, evidence access, account deletion/sanction appeal policy. |

## 44.2 Production Gate Logic

| Gate | Server-side requirement before REAL_MONEY=true |
| --- | --- |
| Legal | Legal review/approval cho mô hình skill competition, tournament scope và terms |
| Payment | Approved payment/payout provider integration; webhook/signature/reconciliation ready |
| Tax/Accounting | Tax classification + withholding/accounting policy version approved |
| Publisher | Game/publisher tournament/commercial/IP requirements satisfied |
| Age/Identity | Age policy + identity/KYC/guardian rules implemented as applicable |
| Consumer/Privacy | Terms snapshot, refund/cancel disclosure, privacy/retention/rights flows ready |
| Security/Operations | Fraud controls, audit, maker-checker, kill switch, incident runbook and DR tested |

Default Production flags remain REAL_MONEY_ENTRY_ENABLED=false and REAL_MONEY_PAYOUT_ENABLED=false until every required gate is green. Missing one required gate blocks enablement even if deployment itself is healthy.

## 44.3 Legal Reference Baseline

| Reference | Why tracked in project |
| --- | --- |
| Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (effective 01/01/2026) | Personal data, consent/processing/retention/rights/security baseline |
| Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15 | Disclosure, terms, complaint/refund and digital platform obligations |
| Luật Thuế thu nhập cá nhân 109/2025/QH15 (effective 01/07/2026) | Reward/payout tax classification and withholding rules; exact esports prize treatment requires tax review |
| Bộ luật Dân sự 2015, quy định về người chưa thành niên | Capacity/consent consideration for paid participation and payouts |
| Nghị định 52/2024/NĐ-CP và quy định hiện hành về thanh toán không dùng tiền mặt | Payment/intermediary/wallet boundary; use current amended text and provider counsel |
| Luật Thể dục, thể thao + văn bản tổ chức giải; publisher rules | Competition organization, fair play/no illegal betting, scope/approval obligations |

Bảng trên là baseline kiểm tra sản phẩm, không phải ý kiến pháp lý. Trước khi bật tiền thật phải đối chiếu văn bản đang có hiệu lực tại thời điểm launch với luật sư/kế toán/nhà cung cấp thanh toán và policy của publisher.

| GO / NO-GO | Thiếu bất kỳ gate required nào → REAL_MONEY_LAUNCH_BLOCKED. Không cho Admin “force enable” nếu backend evidence gate chưa đạt. |
| --- | --- |

PART VIII

DELIVERY & QUALITY

Test strategy, failure recovery, vertical slices, production readiness và Definition of Done.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# 45. Testing Strategy

## 45.1 Live Match / Readiness / No-show Scenarios

T-3h lock emits readiness exactly once; NO_RESPONSE can still check-in successfully; READY_CONFIRMED but missed actual check-in can still become NO_SHOW.

Team 5×10V, K=1 no-show: 4 refunds, no-show 10V forfeited + 40V additional, FORFEIT/WALKOVER, PenaltySurplus=0.

Team 5×10V, K=2 no-shows: 3 refunds, each no-show total liability 50V, retained=100V, base team revenue=50V, NO_SHOW_PENALTY_REVENUE=50V exactly once.

Insufficient wallet creates obligation + tournament restriction, not negative wallet; paying clears restriction idempotently.

System/game fault path does not create penalty; appeal/waiver creates compensating records.

## 45.2 Match Companion / Result Operations Scenarios

Capture from post-match and from in-game history use same Chụp kết quả flow and auto-post to correct private Match Thread without manual upload.

Capture retry/unknown network response does not duplicate canonical evidence; immutable evidence cannot be replaced.

Matching submissions → PROVISIONAL → FINAL; bracket winner only visually advances at FINAL; loser remains visible desaturated.

Mismatch requires exclusive Operator winner selection + reason/audit; appeal cannot be adjudicated by same L1 Operator.

BR Placement Editor rejects duplicate/missing placement; correction is revision; podium appears only FINAL.

## 45.3 Test Layers

| Layer | Scope |
| --- | --- |
| Domain unit | State guards, pricing/scheduling/team/result/wallet invariants không DB. |
| Application | Command/query handlers với fake ports/repositories. |
| Integration | PostgreSQL transaction/constraints/concurrency/outbox/ledger. |
| Contract | OpenAPI == implementation; generated clients/events compatible. |
| E2E | End-to-end tournament golden + failure paths. |
| Load | Queue spike, instance spawn, realtime match, worker backlog, read-heavy bracket. |
| Security | BOLA, mass assignment, auth/token, upload, finance, moderation privilege cases. |

## 45.4 P0 Golden Scenarios

Liên Quân 16 Team end-to-end: 80 sandbox users → 16 Teams → 80 Holds → approval/operator → T-3h lock → bracket → Final → prize/commission → fund settled.

Last QueueTeamSlot race và last member slot race; chỉ một transaction thắng, không overbook.

Create/Join Hold fail không tăng member_count; wrong team password/rate limit; duplicate idempotency request.

Atomic Team transfer: target full race, cross-transfer/deadlock, source remains on failure.

FILL_FIRST instance spawn race: không tạo hai forming instances đồng thời cho cùng Slot.

T-3h thiếu capacity → cancel + release Hold + alternate-slot notification exactly once.

Player/Operator schedule conflict concurrency: không double-book cùng User.

Operator SELF/AUTO cancel boundary T-8h/T-3h; replacement/no-show; no Operator at T-3h → cancel.

Tournament check-in missing → contact attempts → DQ according to policy.

Captain host timeout → fallback → operator required.

Matching result → PROVISIONAL → dispute window → FINAL; mismatch → DISPUTED → L1/L2.

One captain missing result → attention/review; no premature bracket advancement.

Duplicate TOURNAMENT_FINALIZED/worker retry/crash → no duplicate prize/commission.

Free Fire BR 13 squad one-lobby result/placement/dispute/final.

Redis/notification/object storage partial failure; core state remains recoverable.

Duplicate Gmail aliases / concurrent signup; permanent ban/retry/appeal maker-checker behavior.

## 45.5 Engagement & Season Scenarios

•  Duplicate TOURNAMENT_FINALIZED does not double EventProgress, CompetitiveStatTransaction or RewardGrant.

•  Result reversal rebuilds wins/streak/leaderboard deterministically; PROVISIONAL/DISPUTED never leaks into ranking.

•  Event material rule cannot mutate after ACTIVE without version policy; scheduled activation/end survives worker retry.

•  WIN_RATE minimum eligibility and tie-break deterministic; no Top-N placement leaderboard can be published by default preset.

•  Season freeze blocks late-stat mutation from changing FINAL payout without explicit reconciliation path.

•  Season Reward Pool never debits Prize Allocation/Operator Commission and never exceeds 20% of eligible revenue baseline.

•  Under-18 / compliance-disabled user cannot enter real-money command path server-side.

## 45.6 Financial Invariant Tests

•  Debit == Credit per transaction; no negative projection.

•  Captured Hold cannot Release; refund uses compensating transaction.

•  Published pricing allocation equals expected revenue; Queue snapshot immutable.

•  Prize total <= Prize Allocation; fund settles with remaining=0.

•  One canonical commission/assignment; payout exactly once.

•  Rollback leaves no orphan TeamMember/Hold/Entry/Outbox side effect inconsistency.

## 45.7 Player Profile & Privacy Scenarios

•  Hai User claim cùng public_handle đồng thời → exactly one succeeds; loser nhận HANDLE_TAKEN.

•  Viewer không được thấy email/phone/raw GameAccount identifier/wallet/KYC dù API DTO model thay đổi.

•  Profile visibility PRIVATE/FRIENDS được enforce server-side; client-only hide không được tính là authorization.

•  Blocked viewer không thể dùng alternate profile endpoint để bypass block/privacy; official Tournament communication vẫn hoạt động khi cùng match.

•  Equip prestige không owned/expired → PRESTIGE_NOT_EQUIPPABLE; không thay current equipped state.

•  Deactivate account → public profile hidden/anonymized theo policy nhưng tournament/result/ledger snapshots vẫn tham chiếu lịch sử hợp lệ.

•  Operator card public không bao giờ chứa provider reference nhạy cảm, KYC payload, bank/payout identifier hoặc internal risk signal.

# 46. Failure & Recovery Scenarios

## 46.1 Required Failure Classes

Overlay permission/capture unavailable → capability-safe fallback; tournament result flow remains usable.

Evidence upload succeeds but thread post retry occurs → one EvidenceCapture, idempotent structured message.

Operator confirms no-show concurrently/retries → one canonical FORFEIT/WALKOVER and one penalty obligation per responsible player.

Penalty payment and restriction-clear race → no double debit; final remaining=0 and capability restored once.

| Failure | Expected behavior |
| --- | --- |
| Duplicate command/event | Idempotent same outcome; no duplicate side effect. |
| Worker crash after DB commit | Outbox remains retryable; processed_event protects duplicate consumer. |
| Redis outage | Canonical REST/Postgres path remains correct; realtime/cache may degrade. |
| Payment webhook duplicate/out-of-order | Validate signature/idempotency/state; attention if impossible transition. |
| Evidence upload failure | WAITING_EVIDENCE/retry/operator attention; no fake final result. |
| Operator no-show | Replacement workflow; if unresolved by lock/start policy → cancel. |
| Historical result correction | Compensating statistics/ledger + projection rebuild. |
| DB backup restore | Runbook validates RPO/RTO and migration compatibility. |

## 46.2 Attention Queue Principle

Mọi failure không thể tự phục hồi an toàn phải chuyển thành attention item có owner, severity, correlation id, affected aggregate và recommended action. Không yêu cầu staff sửa DB tay.

# 47. MVP / Alpha Vertical Slice Roadmap

## 47.1 Vertical Slices

v2.5 delivery emphasis: extend Lock/Check-in slice with Readiness + Team No-show; extend Match/Result slice with Match Companion auto-post evidence, bracket FINAL visual semantics and BR Placement Editor; extend Settlement slice with PenaltyObligation/Restriction and NO_SHOW_PENALTY_REVENUE.

| Slice | Scope |
| --- | --- |
| VSL-00 Foundation | NestJS/config/health/Postgres/migration/OpenAPI/error/idempotency/outbox/audit + Flutter skeleton/theme. |
| VSL-01 Identity | Auth, verified email, terms acceptance, GameAccount, fake wallet foundation. |
| VSL-02 Template/Schedule/Pricing | Game/Mode, Pricing Plan, ScheduleTemplate/Slot, instance spawn. |
| VSL-03 Team/Hold/Queue | Create/join/transfer/withdraw, QueueTeamSlot, ParticipationHold. |
| VSL-04 Deadlines/Lock | Warnings, Consolidation/Locking, CompetitionEntry/Roster snapshot. |
| VSL-05 Operator/Tournament | Assignment, conflict, check-in, tournament state. + application/verification/qualification/probation/trust + review/reputation baseline. |
| VSL-06 Match/Realtime | Match Room, lobby, WS, reconnect. |
| VSL-07 Result/Dispute/Bracket | Submission, PROVISIONAL/DISPUTED/FINAL, bracket advancement. |
| VSL-08 Settlement | Tournament final, prize, commission, platform allocation, reconciliation. |
| VSL-09 Governance | Moderation/sanction/appeal + community boundaries. |
| VSL-10 Season/Stats/BXH | Season, competitive stats, leaderboard projection/finality. |
| VSL-11 Dynamic Event/Prestige | Campaign engine, progress, reward entitlement, frames/titles/badges. |
| VSL-12 Production Integration | Provider/KYC/tax/compliance adapters; real-money remains OFF until launch gate. |

## 47.2 Alpha Exit Criteria

•  Liên Quân 16-team golden path pass trên staging/sandbox với schedule/Operator/pricing policies mới.

•  No-show, host fail, result conflict, operator cancel/no-show, T-3h cancellation và duplicate event pass failure tests.

•  Ledger/reconciliation/idempotency pass; không duplicate payout/commission.

•  Critical resource authorization/BOLA/MFA staff tests pass.

•  Backup restore + outage runbook được thử.

•  Operator Dashboard đủ vận hành attention queue mà không cần DB/manual edit.

# 48. Production Readiness & Open Decisions

## 48.1 Production Readiness

•  Critical auth/BOLA/MFA tests pass.

•  Backup restore + outage runbooks tested.

•  Operator/Admin attention queues usable without DB edit.

•  Financial reconciliation has zero unexplained mismatch.

•  Monitoring/SLO/alert ownership assigned.

•  Privacy/retention/incident controls documented.

## 48.2 Deferred Product / Legal Decisions

| Topic | Current baseline |
| --- | --- |
| Reserve/Substitution | Deferred; reserve_size=0 Alpha. Future rules need fee/prize eligibility/window/max substitutions. |
| BYE / insufficient bracket entries | Alpha Liên Quân requires full 16; cancel/refund/alternative slot if insufficient. |
| Waitlist | TEAM waitlist deferred; SOLO may introduce later. |
| Multi-operator split | MVP one primary Operator; reassignment commission recipient audited. No automatic time-based split. |
| Variable-capacity pricing | MVP fixed capacity/fixed allocation; percentage/sponsor/guaranteed prize future strategy. |
| Advanced reschedule | MVP cancel + user-confirmed slot selection; no silent time move. |
| Advanced anti-cheat | Depends publisher integration; evidence/manual fallback retained. |

## 48.3 Scale Triggers

•  Tách service chỉ khi bounded context có independent scaling/ownership/reliability need.

•  Leaderboard/event projections có thể tách read service/cache trước khi tách transaction core.

•  Payment/KYC adapters luôn qua ports; provider change không rewrite Tournament Domain.

# 49. Definition of Done

## 49.1 Feature Definition of Done

Live operation feature includes happy path + attention/fallback path: readiness/no-response, capture unavailable, insufficient evidence, no-show/system-fault, mismatch/dispute.

No-show finance feature proves formula, ledger source attribution, idempotent refund/penalty revenue, restriction clearing and Operator non-authority over amounts.

•  Business invariant/state transition documented and traceable to this spec/ADR.

•  OpenAPI/event schema updated before dependent frontend/client merge.

•  Migration forward/repeatable in test environment; no manual DB edit requirement.

•  Authorization + idempotency + audit + error codes implemented where applicable.

•  Unit/integration/contract/E2E/failure tests appropriate to feature pass.

•  Frontend handles loading/success/empty/expected error/forbidden/reconnect; server remains authority.

•  Observability added: logs/metrics/attention where failure can affect operations.

•  No secret/PII leak in logs/screenshots/notifications; security review for sensitive flows.

## 49.2 Repository Bootstrap Readiness

•  Root apps/packages/database/docs/tests/infra/scripts/.agents/.github tồn tại với ownership rõ.

•  apps/player_mobile chạy Android emulator; apps/api có health endpoint + PostgreSQL connectivity/migration.

•  apps/worker và apps/realtime bootstrap hoặc có rõ lifecycle plan trước slice dùng đến.

•  docs/api/openapi.yaml và docs/events/event-registry.yaml tồn tại trước business contract đầu tiên.

•  Root .env.example không chứa secret; .env ignored; backend runtime dùng dedicated DB role, không dùng postgres superuser.

•  CI lint/test/build theo app thay đổi; không yêu cầu iOS build trên Windows.

## 49.3 Spec Change Definition of Done

•  Heading/TOC/version/date/history updated.

•  Affected state/enums/events/errors/sequences synchronized.

•  OpenAPI/Event Registry/migration/test impact captured.

•  Backend/Frontend Work Packages synchronized if execution scope changes.

•  No legacy contradictory wording remains in the same source-of-truth version.

APPENDICES

REFERENCE REGISTRIES & PRESETS

Glossary, states, events, errors, sequences, pricing/scheduling presets, compliance register và decision index.

|  |  |  |
| --- | --- | --- |

TOURNAMENT PLATFORM  •  SYSTEM SPECIFICATION  •  v2.5

# Appendix A. Glossary

| Term | Definition |
| --- | --- |
| TournamentTemplate | Bản thiết kế versioned của một loại giải. |
| ScheduleSlot | Khung giờ cụ thể của Template. |
| Tournament/Queue Instance | Giải #1/#2/... trong cùng ScheduleSlot, fill-first. |
| TournamentTeam | Đội đăng ký tạm thời của đúng Queue/Instance. |
| CompetitionEntry | Participant abstraction được tạo khi registration lock (TEAM) hoặc join hợp lệ (SOLO). |
| TournamentRoster | Snapshot member/UID bất biến sau lock. |
| ParticipationHold | V được giữ theo User+Queue; transfer Team không đổi Hold. |
| ScheduleCommitment | Busy Window unified cho Player hoặc Operator. |
| PROVISIONAL | Kết quả candidate trong dispute window; chưa advance bracket. |
| FINAL | Canonical result/tournament finality cho phép dependent effects. |
| Operator | User có OperatorProfile/qualification/availability, một Operator/giải. |
| V | Đơn vị nội bộ; current display config 1V=1.000 VND; Alpha sandbox. |

| Additional term | Definition |
| --- | --- |
| EventCampaign | Một lần chạy Event có start/end, versioned definition, objectives và reward. |
| LeaderboardDefinition | Config của một BXH: game/mode/participant/metric/eligibility/tie-break/display/reward eligibility. |
| SeasonRewardFund | Quỹ reward theo Season từ tỷ lệ Eligible Net Platform Revenue sau reconciliation. |
| RewardEntitlement | Quyền nhận reward trước payout/grant execution. |
| ProductionComplianceProfile | Tập gates/evidence để bật capability nhạy cảm như real-money. |

# Appendix B. Core States & State Machines

| Concept | Values / baseline |
| --- | --- |
| ParticipantType | SOLO \| TEAM |
| Team access | OPEN \| PASSWORD_PROTECTED |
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
| OperatorOnboardingState | NOT_APPLIED \| SUBMITTED \| UNDER_REVIEW \| VERIFICATION_REQUIRED \| QUALIFICATION_REQUIRED \| PROBATION \| ACTIVE \| REJECTED |
| OperatorTrustTier | PROBATION \| QUALIFIED \| TRUSTED |
| OperatorReviewStatus | PUBLISHED \| UNDER_REVIEW \| HIDDEN \| REMOVED |

| Competitive ecosystem enum | Values / rule |
| --- | --- |
| SeasonState | DRAFT, SCHEDULED, ACTIVE, CLOSING, LEADERBOARD_FROZEN, RECONCILING, FINALIZED, REWARDED, ARCHIVED |
| EventCampaignState | DRAFT, SCHEDULED, ACTIVE, PAUSED, ENDED, CANCELLED, ARCHIVED |
| LeaderboardParticipantType | PLAYER, TEAM |
| RewardedRank | 1, 2, 3 with default shares 50/30/20 |
| RealMoneyFlags | ENTRY_ENABLED=false; PAYOUT_ENABLED=false by default until compliance gates pass |

# Appendix C. Domain Event Registry

| Event | Primary consumers |
| --- | --- |
| TEAM_CREATED.v1 | Realtime / Notification |
| TEAM_MEMBER_JOINED.v1 | Realtime |
| TEAM_MEMBER_TRANSFERRED.v1 | Realtime / Notification |
| TEAM_CAPTAIN_CHANGED.v1 | Realtime / Notification |
| TEAM_STATE_CHANGED.v1 | Realtime |
| REGISTRATION_PHASE_CHANGED.v1 | Realtime / Notification |
| TEAM_EXPIRY_WARNING.v1 | Notification |
| TEAM_EXPIRED.v1 | Wallet / Notification / Realtime |
| INSTANCE_CAPACITY_FILLED.v1 | Admin Attention / Scheduler |
| TOURNAMENT_APPROVED.v1 | Operator Scheduler / Notification |
| TOURNAMENT_CANCELLED.v1 | Wallet / Notification / Realtime |
| OPERATOR_ASSIGNMENT_CHANGED.v1 | Notification / Realtime |
| MATCH_RESULT_PROVISIONAL.v1 | Realtime / Notification |
| MATCH_FINALIZED.v1 | Bracket / Operations / Notification |
| TOURNAMENT_FINALIZED.v1 | Wallet / Community / Notification |
| SANCTION_CHANGED.v1 | Identity/Auth guards / Notification / Audit |
| OPERATOR_APPLICATION_SUBMITTED / APPROVED | Operator onboarding / Admin attention |
| OPERATOR_REVIEW_SUBMITTED / OPERATOR_RELIABILITY_UPDATED | Reputation projection / Operator profile / attention |

| Engagement event | Purpose |
| --- | --- |
| SEASON_ACTIVATED / SEASON_CLOSING / SEASON_FINALIZED | Season lifecycle orchestration |
| EVENT_CAMPAIGN_ACTIVATED / ENDED | Dynamic campaign lifecycle |
| EVENT_OBJECTIVE_COMPLETED | Reward/achievement downstream trigger |
| COMPETITIVE_STAT_RECORDED / REVERSED | Append-only ranking statistics |
| LEADERBOARD_FROZEN / FINALIZED | Freeze/reconciliation/finality |
| SEASON_REWARD_ALLOCATED / PAID | Finance/prestige settlement |

# Appendix D. Representative Error Codes

| Code | Meaning |
| --- | --- |
| ACCOUNT_EMAIL_ALREADY_EXISTS | Canonical verified email đã map User khác. |
| REQUIRED_RULE_NOT_ACCEPTED | Thiếu acceptance version hiện hành. |
| INSUFFICIENT_V | Không đủ AVAILABLE để Hold. |
| QUEUE_FULL / TEAM_SLOT_UNAVAILABLE | Không còn capacity/slot theo policy. |
| TEAM_PASSWORD_INVALID | Credential team protected sai. |
| TEAM_FULL | Target Team hết member slot. |
| TEAM_SCHEDULE_CONFLICT | Một hoặc nhiều member overlap commitment. |
| SCHEDULE_CONFLICT | User Player/Operator overlap. |
| REGISTRATION_LOCKED | Đã qua T-3h/LOCKING. |
| OPERATOR_REQUIRED | Tournament chưa có Operator hợp lệ. |
| OPERATOR_SCHEDULE_CONFLICT | Operator assignment overlap. |
| IDEMPOTENCY_KEY_REUSED | Same key nhưng request hash khác. |
| RESULT_CONFLICT | Hai submissions không khớp. |
| DISPUTE_WINDOW_CLOSED | Đã hết window bình thường. |
| ACCOUNT_SUSPENDED / ACCOUNT_BANNED | Identity guard chặn capability. |
| OPERATOR_SUSPENDED | OperatorProfile không được nhận assignment. |
| OPERATOR_APPLICATION_NOT_ELIGIBLE | Account không đạt eligibility để apply Operator. |
| OPERATOR_VERIFICATION_REQUIRED | Thiếu required identity/age/payout verification cho capability/assignment hiện tại. |
| OPERATOR_QUALIFICATION_REQUIRED | Chưa có qualification hợp lệ cho Game/GameMode. |
| OPERATOR_PROBATION_RESTRICTED | Assignment không cho phép Operator đang probation. |
| OPERATOR_REVIEW_NOT_ELIGIBLE | Reviewer không phải participant hợp lệ hoặc assignment/tournament chưa completed. |
| OPERATOR_REVIEW_ALREADY_EXISTS | Reviewer đã có review cho assignment này. |
| OPERATOR_REVIEW_WINDOW_CLOSED | Đã hết thời hạn chỉnh sửa review. |

| Error code | Meaning |
| --- | --- |
| EVENT_DEFINITION_IMMUTABLE | Material event rule cannot change after activation |
| LEADERBOARD_NOT_ELIGIBLE_FOR_REWARD | Board is visible but does not meet cash reward eligibility |
| SEASON_NOT_FINALIZED | Reward/payout requested before final reconciliation |
| REAL_MONEY_COMPLIANCE_BLOCKED | At least one required launch gate is not satisfied |
| AGE_NOT_ELIGIBLE_FOR_REAL_MONEY | Account does not meet production paid-entry/cash-reward age policy |
| PUBLISHER_COMPLIANCE_REQUIRED | Game/publisher approval/policy gate missing |

# Appendix E. Critical Sequence Flows

## D.1 Create / Join Team

| Client → API: Create/Join + Terms acceptance + Idempotency-Key<br>API locks Queue/Team/Wallet projection<br>→ eligibility + schedule conflict + capacity/password<br>→ create ParticipationHold ledger movement AVAILABLE→HELD<br>→ create ACTIVE TournamentTeamMember<br>→ recompute Team state<br>→ outbox event<br>COMMIT<br><br>Any failure → full rollback; member_count/hold unchanged. |
| --- |

## D.2 Capacity Filled → Approval → T-3h Lock

| Instance #n reaches required READY entries<br>→ CAPACITY_FILLED + ApprovalRequest + open #n+1 (FILL_FIRST)<br>→ Admin APPROVED (conditional)<br>→ Operator assignment search/confirm<br>→ T-3h worker final validation<br>   PASS: LOCKING → CompetitionEntry/Roster snapshot → Queue LOCKED/CONVERTED<br>   FAIL: CANCELLED → Holds release → alternative-slot notification |
| --- |

## D.3 Tournament Start

| ROSTER_LOCKED + Operator LOCKED/CHECKED_IN + check-in guards<br>→ critical transaction<br>→ CAPTURE Participation Holds<br>→ create Tournament Revenue allocations<br>→ Tournament ACTIVE<br>→ generate/open matches<br>→ outbox events<br>COMMIT |
| --- |

## D.4 Result Conflict → Final

## D.5 T-3h Readiness → Team No-show → Walkover

ROSTER_LOCKED → READINESS_REQUESTED → READY/ISSUE/NO_RESPONSE → CHECKIN_OPEN → MISSING → CONTACT → PLAYER_NO_SHOW_CONFIRMED → TEAM_FORFEITED → MATCH_WALKOVER_FINALIZED → PRESENT_MEMBER_REFUNDS → PENALTY_OBLIGATION/REVENUE.

## D.6 Match Companion Capture → Official Thread → Result

MATCH PLAYING/RESULT_PENDING → Chụp kết quả → EvidenceCapture complete → structured Official Match Thread message → matching submissions happy path or Operator Attention → PROVISIONAL → FINAL.

| A submit<br>B submit different<br>→ Match DISPUTED + Attention<br>→ Operator L1 reviews evidence/issues<br>→ DisputeDecision + canonical result candidate<br>→ PROVISIONAL / appeal window<br>→ no blocking appeal → FINAL<br>→ bracket dependency resolves |
| --- |

## D.5 Tournament Final → Settlement

| Final Match FINAL<br>→ Tournament PENDING_FINALIZATION<br>→ final dispute guards<br>→ Tournament FINAL + TOURNAMENT_FINALIZED event<br>→ Wallet consumer idempotent<br>→ PrizeDistribution + recipients + OperatorCommission + Platform allocation<br>→ Reconciliation<br>→ Fund SETTLED<br>→ Tournament COMPLETED / ARCHIVED |
| --- |

## D.6 Moderation / Permanent Ban

| Report/signal → ModerationCase → evidence review<br>→ violation decision<br>→ proposed ACCOUNT_PERMANENT_BAN<br>→ required senior/maker-checker approval<br>→ Sanction ACTIVE + Identity account_status update via guarded command<br>→ notify + appeal window<br>→ appeal decision append-only; ledger/result history unchanged |
| --- |

## D.7 Tournament Final → Competitive Statistics → Leaderboard

MATCH/TOURNAMENT FINAL → Outbox → Engagement Worker → CompetitiveStatTransaction → streak/stat projection → LeaderboardEntry/cache. Duplicate event is idempotent; reversal triggers compensating entry + rebuild.

## D.8 Event Progress → Reward Grant

Official domain event → ACTIVE campaign lookup → versioned rule evaluation → EventProgress → objective completion → RewardGrant/Entitlement. Event Engine never directly mutates Wallet or Tournament result.

## D.9 Season Close → Final Ranking → Reward

CLOSING → LEADERBOARD_FROZEN → result/dispute/moderation review → finance reconciliation → FINALIZED → 20% eligible revenue pool allocation → 50/30/20 rank allocation → TaxAssessment → payout + VIP frame/title/badge → ARCHIVED.

# Appendix F. Pricing Presets

| Preset | Expected Revenue | Allocations | Notes |
| --- | --- | --- | --- |
| LQ_5V5_16T_10V | 16×5×10V = 800V | Prize 400/200/100; Platform 60; Operator 40 | Full capacity required. |
| FF_BR_13S_10V | 13×4×10V = 520V | Prize 240/120/80; Platform 50; Operator 30 | Fixed-session profile. |
| FF_CS_16T_10V | 16×4×10V = 640V | Prize 320/160/80; Platform 40; Operator 40 | Bronze match nếu trả unique #3. |
| FF_BR_13S_50V | 13×4×50V = 2,600V | Prize 1,200/600/400; Platform 250; Operator 150 | Proportional x5 baseline example. |

| PRESET RULE | Preset chỉ là baseline dữ liệu. Active queue dùng QueuePricingSnapshot/TermsSnapshot; sửa template sau registration không đổi active queue. |
| --- | --- |

# Appendix G. Scheduling Presets

## G.1 Reference Scheduling Example

| Milestone | Example: Tournament Thursday 17:00 |
| --- | --- |
| Registration opens | ≥ 7 ngày trước, theo rolling horizon. |
| Capacity filled | Bất kỳ lúc trước lock → approval request + next instance opens. |
| Capacity warning | Config, ví dụ tối Wednesday nếu instance chưa đủ. |
| Operator voluntary cancel deadline | 09:00 Thursday (T-8h). |
| Final registration/operator lock | 14:00 Thursday (T-3h). |
| Player check-in | Theo Template, ví dụ 16:30. |
| Operator check-in | Có thể sớm hơn, ví dụ 16:00/16:15. |
| Tournament start | 17:00. |

## G.2 Alpha Stable-core Acceptance Flow

| 16 Team Slots<br>→ Create/Join + Holds<br>→ Fill-first instances<br>→ Approval + Operator<br>→ Capacity warning / T-3h Final Lock<br>→ CompetitionEntry + Roster snapshot<br>→ Check-in / No-show<br>→ R16 → QF → SF → Final<br>→ PROVISIONAL → Dispute/Appeal Window → FINAL<br>→ Prize + Operator Commission + Platform Allocation<br>→ Ledger Reconciliation → Fund Settled → Archive |
| --- |

## G.3 Default Timing Policy

| Setting | Baseline |
| --- | --- |
| registration_open_offset | ≈ 7 days / rolling horizon |
| capacity_warning | Configurable, previous-day or similar |
| operator_normal_cancel_cutoff | T-8h recommended default |
| final_roster/operator_lock | T-3h |
| player_checkin | Template-specific, e.g. T-30m |
| operator_checkin | May start earlier than player check-in |
| overflow | Fill-first next instance if operational capacity exists |

# Appendix H. Compliance Reference Register

| Area | Owner | Evidence before Production |
| --- | --- | --- |
| Legal / competition model | Product + Legal | Market-specific review of entry fee/prize/competition model and terms. |
| Age / minors | Legal + Product | Age policy, guardian design if ever enabled, enforcement tests. |
| Payment | Finance + Provider | Provider contract/capability, signed webhook, payout/refund/reconciliation tests. |
| Tax | Finance/Tax | Tax classification/rules/versioning and withholding/reporting flow. |
| Privacy/KYC | Security/Privacy | Data inventory, purpose/retention, provider flow, access/deletion/incident process. |
| Publisher | Product/Legal | Tournament/branding/broadcast/commercial permission profile. |
| Consumer terms | Product/Legal | Pre-commitment disclosure, refund/cancel/prize/payout terms. |

Register này là control nội bộ, không thay thế tư vấn pháp lý. References cụ thể phải được re-verify tại thời điểm launch và market mục tiêu.

# Appendix I. ADR / Decision Index

| Decision | Baseline |
| --- | --- |
| Architecture | Modular Monolith + Domain Events + Outbox. |
| Identity | One verified canonical email → one User; Operator is capability on User. |
| Registration | Formation → Consolidation → Locking → Closed; T-3h final lock. |
| Scheduling | Rolling 7-day slots; dynamic fill-first instances; no fixed max 3. |
| Finance | Per-user ParticipationHold; immutable double-entry ledger. |
| Result | PROVISIONAL/DISPUTED/FINAL; only FINAL drives bracket/stats/payout. |
| Engagement | Dynamic Event capability engine + data-driven Leaderboard metric engine. |
| Season Reward | 3 months; 20% eligible net platform revenue; rewarded boards equal share; rank 50/30/20. |
| Production | Real-money OFF by default; server-enforced compliance gate. |
| Operator Trust | Application + provider-backed verification + per-game qualification + probation; reviews are participant-only; System Reliability remains separate from Player Rating; Trusted tier drives higher-risk eligibility. |

| END OF SPECIFICATION | Mọi thay đổi semantics sau baseline v2.5 phải cập nhật System Specification và machine-readable contracts trong cùng change set hoặc thông qua ADR có liên kết rõ. |
| --- | --- |
