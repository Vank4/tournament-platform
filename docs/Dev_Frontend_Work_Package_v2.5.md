TOURNAMENT PLATFORM

FRONTEND ENGINEERING<br>& PRODUCT DESIGN WORK PACKAGE

Implementation contract for Player Mobile, Operator Web, Admin Web, UX, visual design, assets, interaction and client integration

| THUỘC TÍNH | GIÁ TRỊ |
| --- | --- |
| Phiên bản | 2.5 - Live Operations + Match Companion Implementation Baseline |
| Ngày | 17/10/2026 |
| Trạng thái | Frontend Engineering / UX / Visual Design - Source of Execution |
| Phụ thuộc | Tournament_Platform_System_Specification_v2.5 + Dev_Backend_Work_Package_v2.5 |
| Player | Flutter + Dart + Riverpod + Dio + go_router + flutter_secure_storage + WebSocket |
| Operator/Admin | Next.js + React + TypeScript; desktop-first responsive |
| Visual Contract | FRONTEND-VISUAL-CONTRACT-1.0 / 2026-10-10 |

| MISSION | Biến đặc tả hệ thống thành một handoff frontend + product design đủ chi tiết để developer/designer mới có thể dựng đúng IA, screen, state, API/realtime integration, design system, motion, asset và test mà không tự phát minh business rule hoặc visual language. |
| --- | --- |

Tài liệu nội bộ • Frontend/UX/Visual implementation baseline cho MVP/Alpha và đường nâng cấp Production

# Executive Summary

Frontend của Tournament Platform không có business authority. Client hiển thị canonical state từ backend, gửi command theo OpenAPI, phản hồi realtime để tăng tốc UX và luôn có cơ chế refetch/reconcile khi reconnect hoặc phát hiện version gap. Product design phải tạo cảm giác game-client/esports premium nhưng không được che khuất trạng thái nghiệp vụ, tài chính, compliance hoặc quyền hạn.

| TRỤ CỘT | YÊU CẦU THỰC THI |
| --- | --- |
| Contract-first | UI chỉ sử dụng DTO/enum/capability từ contract; không tự invent backend state. |
| State-complete | Mỗi screen/component có loading, success, empty, error, forbidden, disabled, offline/reconnect và stale handling khi áp dụng. |
| Authority-aware | Mutation cạnh tranh/tài chính không optimistic success trước server; capability hiển thị không thay authorization backend. |
| Design-system-first | Token, component, motion và asset registry là nền tảng; không style từng màn hình độc lập. |
| Data-driven engagement | Season/Event/Leaderboard render từ server configuration; event mới không yêu cầu app release nếu chỉ đổi content/rule đã hỗ trợ. |
| Prestige-first competitive UX | Leaderboard/Hall of Fame, Season title, VIP frame phải tạo status xã hội rõ nhưng không gây hiểu nhầm về kết quả chưa FINAL. |
| Accessible & performant | Motion có reduced-motion fallback; UI đọc được ở text scaling; 60fps mục tiêu trên Android tầm trung. |
| Operational clarity | Operator/Admin ưu tiên scanability, attention queue, audit và safety hơn decoration. |

| SOURCE OF TRUTH | Khi có xung đột: System Specification v2.5 > OpenAPI/Event Registry/backend capability > Work Package này > mockup. Frontend MUST tạo change request thay vì code theo giả định. |
| --- | --- |

## Expected delivery outcome

apps/player_mobile/    -> Flutter player/captain/community client<br>apps/operator_web/     -> Operator operations console<br>apps/admin_web/        -> Admin/Moderator/Finance/Engagement console<br>packages/              -> generated contracts + shared web tokens/components where appropriate<br>docs/frontend/         -> screen registry, state matrix, design tokens, asset registry<br>tests/                 -> widget/component, golden, integration, e2e, accessibility

# Table of Contents / Document Map

Cấu trúc đi từ product context -> information architecture -> design system -> từng product surface -> client engineering -> quality/delivery -> registries.

PART I - FRONTEND PRODUCT FOUNDATION

1. Mission, Scope & Authority Boundary

2. Actors, Surfaces & Capability Model

3. Information Architecture & Navigation

4. UX Principles, Screen Lifecycle & Content Strategy

PART II - DESIGN SYSTEM & VISUAL LANGUAGE

5. Esports Visual Direction & Brand Grammar

6. Design Tokens, Typography, Iconography & Elevation

7. Component Library & Variant Contract

8. Image/Asset Art Direction & Delivery Pipeline

9. Motion, Microinteraction & Competitive Moments

10. Responsive, Accessibility, Localization & Performance

PART III - PLAYER MOBILE EXPERIENCE

11. App Shell, Authentication, Identity & Game Accounts

12. Home, Discovery, Tournament Detail & Schedule

13. Team Formation, Participation Hold & Transfer UX

14. Tournament Room, Locking, Check-in & Bracket

15. Match Room, Lobby, Result, Evidence & Dispute

16. Wallet, Prize, Notifications & History

17. Season, Dynamic Events & Reward Experience

18. Leaderboards, Hall of Fame, Prestige & Profile

19. Community Team, Social & Safety

PART IV - OPERATOR & ADMIN WEB

20. Operator Web - Availability, Assignment & Tournament Operations

21. Admin Web - Competition, Pricing, Scheduling & Instances

22. Admin Web - Moderation, Finance, Audit & Attention

23. Admin Web - Season, Event, Leaderboard, Reward & Compliance

PART V - CLIENT ENGINEERING & CONTRACTS

24. Flutter Architecture, State Management & Routing

25. Next.js Web Architecture & Shared Frontend Packages

26. OpenAPI Client, Capability, Error & Form Contracts

27. Realtime, Offline, Reconnect & Optimistic UI Policy

28. Client Security, Privacy, Analytics & Observability

PART VI - SCREEN/STATE HANDOFF

29. Screen Specification Standard & Registry

30. Form, Validation, Upload & Confirmation Patterns

31. Loading, Empty, Error, Forbidden & Attention States

32. Screen-to-API / State / Realtime Matrices

PART VII - QUALITY & DELIVERY

33. Frontend Test Strategy & Visual Regression

34. Device Matrix, Accessibility & Performance Verification

35. Frontend Vertical Slice Plan

36. CI/CD, Design Review & Release Workflow

37. Definition of Done & Handoff Checklist

APPENDICES

A. Design Token Baseline

B. Player Mobile Screen Registry

C. Operator/Admin Screen Registry

D. Component Registry

E. Error-to-UX Mapping

F. Realtime-to-UI Mapping

G. Asset Registry & Image Specifications

H. Route Registry

I. Analytics Event Registry

J. Acceptance Scenario Pack

# Document Control & Working Agreement

| FIELD | VALUE |
| --- | --- |
| Document | Dev Frontend + Product Design Work Package |
| Version | 2.4 |
| System baseline | Tournament Platform System Specification v2.5 |
| Backend baseline | Dev Backend Work Package v2.5 / OpenAPI / Event Registry |
| Audience | Frontend Engineer, Product Designer, UX Designer, QA, Backend Integrator, Product Owner |
| Primary surfaces | Player Mobile, Operator Web, Admin Web |
| Business authority | Backend only |
| Design ownership | Design tokens + component library + screen/state registry + asset registry |
| Change policy | Business/state/API changes require contract update; visual changes require design-system review |

## Normative language

| KEYWORD | MEANING |
| --- | --- |
| MUST / BẮT BUỘC | Không được bỏ qua nếu chưa có ADR/approved change. |
| MUST NOT / CẤM | Hành vi bị cấm; thường liên quan authority, security hoặc UX correctness. |
| SHOULD / NÊN | Default; khác đi cần lý do và review. |
| MAY / CÓ THỂ | Extension hoặc lựa chọn không bắt buộc MVP. |

| WORKING AGREEMENT | Không mock business state bằng code sau khi tích hợp backend. Mock data chỉ dùng story/dev/test và phải map đúng contract. Không thêm enum, fee rule, eligibility, ranking formula hay compliance logic ở client. |
| --- | --- |

PART I - FRONTEND PRODUCT FOUNDATION

Product context, surfaces, information architecture và nguyên tắc UX trước khi dựng UI.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

# 1. Mission, Scope & Authority Boundary

## 1.1 Frontend mission

Frontend biến canonical backend state thành trải nghiệm thi đấu rõ ràng, nhanh, đáng tin và có bản sắc esports. Player Mobile ưu tiên discovery -> registration -> compete -> result -> reward -> season loop; Operator/Admin Web ưu tiên vận hành, attention và audit.

## 1.2 In scope

| SCOPE | RESPONSIBILITY |
| --- | --- |
| UX / IA | Navigation, user flow, information hierarchy, state handling. |
| Visual Design | Design tokens, components, layout, imagery, prestige assets, motion. |
| Client Engineering | Flutter/Next.js architecture, API/realtime integration, local state, secure storage. |
| Quality | Accessibility, responsiveness, visual regression, E2E, performance. |
| Handoff | Screen registry, route registry, API/state matrix, asset registry, acceptance scenarios. |

## 1.3 Explicit non-authority

Không tự tính fee/prize/platform/operator allocation.

Không tự quyết định can_join/can_transfer/can_check_in hoặc eligibility.

Không tự advance bracket hoặc finalize result.

Không mutate wallet balance hoặc season ranking.

Không coi WebSocket là source of truth.

Không bypass under-18/real-money/compliance restrictions.

# 2. Actors, Surfaces & Capability Model

| ACTOR | PRIMARY SURFACE | FRONTEND RESPONSIBILITY |
| --- | --- | --- |
| Player | Player Mobile | Discover, register, team, tournament, match, wallet, season/event/BXH, profile/community. |
| Captain | Player Mobile | Player UX + team access, team coordination, result submission where allowed. |
| Operator | Operator Web; Player Mobile when acting as player | Assignment, check-in oversight, lobby, attention, result/dispute operations within assignment scope. |
| Moderator | Admin Web | Moderation case, evidence, sanction/appeal. |
| Finance | Admin Web | Ledger/reconciliation/payout/season reward review; never direct balance mutation. |
| Admin/Senior Admin | Admin Web | Templates, pricing, schedules, approvals, engagement, controls, audit/compliance. |

## 2.1 Capability-driven UI

Backend SHOULD expose render-safe capability flags. Frontend uses flags to show/disable actions but server revalidates every command.

| CAPABILITY EXAMPLES | UI BEHAVIOR |
| --- | --- |
| can_join | Show Join CTA only when meaningful; disabled state may explain reason. |
| can_leave / can_transfer | Enable corresponding team action; locked state removes destructive shortcut. |
| can_check_in | Show check-in CTA and deadline. |
| can_submit_result | Show result form only to eligible actor/state. |
| can_resolve_dispute | Operator/Admin resolution controls within scoped assignment. |
| cash_reward_enabled | Show cash-specific copy only when feature available/eligible. |
| can_claim_reward | Enable claim where claim model applies; otherwise show auto-granted state. |

# 3. Information Architecture & Navigation

## 3.1 Player Mobile IA

APP<br>├─ Home<br>├─ Tournaments<br>│  ├─ Discover<br>│  ├─ Tournament Detail<br>│  ├─ Schedule<br>│  └─ My Tournaments<br>├─ Competitive<br>│  ├─ Season<br>│  ├─ Events<br>│  ├─ Leaderboards<br>│  └─ Hall of Fame<br>├─ Community / Team<br>├─ Notifications<br>└─ Profile / Wallet / Settings

| NAVIGATION | Bottom navigation SHOULD remain limited to 4-5 top-level destinations. Wallet/Profile may live behind Home/Profile depending final product test; do not create a tab per module. |
| --- | --- |

## 3.2 Operator/Admin IA

| SURFACE | PRIMARY NAV |
| --- | --- |
| Operator Web | Today / Assignments / Tournament Operations / Availability / History / Profile |
| Admin Web | Dashboard / Competition / Operations / Moderation / Finance / Engagement / Audit / System |

## 3.3 Deep link policy

Tournament, Team, Match, Event, Leaderboard và public Profile SHOULD có stable route/deep link.

Protected deep link chạy auth guard -> restore destination sau login nếu vẫn hợp lệ.

Sensitive Operator/Admin routes không expose private identifiers trong notification preview.

# 4. UX Principles, Screen Lifecycle & Content Strategy

| PRINCIPLE | RULE |
| --- | --- |
| Clarity > decoration | Primary state/action đọc được trong <3 giây; glow/texture không làm giảm contrast. |
| Server authority visible | Processing, pending, provisional và final phải phân biệt rõ. |
| Progressive disclosure | Thông tin phụ/chi tiết rules nằm secondary surface; core CTA không bị chôn. |
| No dead ends | Empty/error/forbidden state luôn có next action nếu hợp lệ. |
| Trust for money | Amount/state/hold/refund/payout copy chính xác, không dùng animation gây hiểu nhầm. |
| Prestige for competition | Rank/season/title/frame có visual hierarchy mạnh nhưng chỉ cấp sau finalization. |
| Attention for operations | Operator/Admin ưu tiên severity, deadline, unresolved queue hơn decoration. |

## 4.1 Standard screen lifecycle

ENTER ROUTE<br>→ resolve auth + capability<br>→ fetch canonical REST state<br>→ render Loading/Skeleton<br>→ Success | Empty | Expected Error | Forbidden<br>→ subscribe realtime if needed<br>→ apply version-aware UI update<br>→ reconnect/gap => REST refetch<br>→ dispose sensitive/local transient state

## 4.2 Content tone

Copy tiếng Việt ngắn, rõ, tránh thuật ngữ backend. Error giải thích hành động tiếp theo. Competitive copy có thể mạnh và game-like; financial/compliance copy phải trung tính và chính xác.

PART II - DESIGN SYSTEM & VISUAL LANGUAGE

Một visual system nhất quán cho mobile game-client và web operations, không biến mỗi màn hình thành một concept riêng.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

# 5. Esports Visual Direction & Brand Grammar

Visual direction đã chốt: futuristic esports/game-client, dark base, layered depth, metallic/glass surfaces, controlled neon accents, dynamic lighting và motion có mục đích. “Game-like” không được làm giảm khả năng đọc business state.

| LAYER | DIRECTION |
| --- | --- |
| Foundation | Deep navy/charcoal background; low-noise texture, subtle vignette. |
| Surface | Glass/metal cards với border nhẹ, elevation theo semantic layer. |
| Accent | Cyan là action/energy primary; violet dùng competitive/engagement secondary; status dùng semantic riêng. |
| Lighting | Glow cục bộ quanh CTA/hero/rank, không phủ toàn screen. |
| Depth | Layered shadows, perspective nhẹ, parallax có giới hạn; không cần real-time 3D engine. |
| Competitive | Podium, rank badge, season emblem, VIP frame có highlight mạnh hơn regular surfaces. |
| Operations | Admin/Operator giảm decorative effects; dense data, attention colors, keyboard focus rõ. |

## 5.1 Visual hierarchy

LEVEL 0  Canvas/background<br>LEVEL 1  Navigation/shell<br>LEVEL 2  Primary content cards<br>LEVEL 3  Modal/bottom sheet/attention overlay<br>LEVEL 4  Critical confirmation / match-ready / rank-up moment<br>LEVEL 5  System blocking state (maintenance / compliance / session loss)

# 6. Design Tokens, Typography, Iconography & Elevation

## 6.1 Color token baseline

| TOKEN | REFERENCE | USAGE |
| --- | --- | --- |
| bg.canvas | #060913 | Global dark canvas. |
| bg.surface | #0B1220 | Main panels/cards. |
| bg.elevated | #111A2E | Modal/elevated containers. |
| stroke.subtle | #22304A | Borders/dividers. |
| text.primary | #F8FAFC | Primary text. |
| text.secondary | #CBD5E1 | Secondary copy. |
| text.muted | #94A3B8 | Metadata. |
| accent.primary | #22D3EE | Primary CTA/energy. |
| accent.secondary | #8B5CF6 | Competitive/event accent. |
| status.success | #22C55E | Success/final valid. |
| status.warning | #F59E0B | Attention/pending. |
| status.danger | #EF4444 | Destructive/critical. |
| rank.1 | #F6C453 | Top 1 prestige. |
| rank.2 | #C7D2E0 | Top 2 prestige. |
| rank.3 | #C8875A | Top 3 prestige. |

| TOKEN RULE | Component code MUST consume semantic token, không hard-code màu theo screen. Exact palette có thể tune trong design review nhưng semantic names/states không đổi tùy tiện. |
| --- | --- |

## 6.2 Typography

| STYLE | MOBILE BASE | WEB BASE | NOTES |
| --- | --- | --- | --- |
| Display | 28-36sp | 32-44px | Hero/season/rank; limited use. |
| H1 | 24sp | 28px | Screen title. |
| H2 | 20sp | 22px | Section title. |
| H3 | 16-18sp | 18px | Card title. |
| Body | 14-16sp | 14-16px | Default copy. |
| Label | 12-14sp | 12-14px | Controls/metadata. |
| Numeric/Stat | 20-40sp | 20-44px | Tabular figures; scores, V, ranks. |

Font baseline: Inter hoặc platform-compatible equivalent. Numeric MUST dùng tabular figures khi hiển thị thời gian, tiền, rank, score. Display font khác chỉ thêm sau khi license/performance được duyệt.

## 6.3 Spacing/radius/elevation

spacing: 4, 8, 12, 16, 20, 24, 32, 40, 48<br>radius: 8 / 12 / 16 / 24 / pill<br>control height: 40 compact / 48 standard / 56 emphasized<br>touch target mobile: >= 48dp<br>elevation: semantic shadow + border; avoid large opaque drop-shadows

## 6.4 Iconography

Một icon family thống nhất; stroke/fill không trộn tùy tiện.

Status icon luôn đi cùng text cho warning/critical, không dựa vào màu.

Game/publisher logo là licensed asset, không thay bằng icon tự chế nếu cần nhận diện chính thức.

# 7. Component Library & Variant Contract

## 7.1 Foundation components

| GROUP | COMPONENTS |
| --- | --- |
| Actions | PrimaryButton, SecondaryButton, GhostButton, DestructiveButton, IconButton, SegmentedControl |
| Input | TextField, PasswordField, SearchField, Select, Date/TimePicker, Toggle, Checkbox, Radio |
| Navigation | BottomNav, TopBar, Sidebar, Tabs, Breadcrumb, Pagination |
| Feedback | Toast, Snackbar, InlineMessage, Dialog, BottomSheet, Tooltip, Progress, Skeleton |
| Identity | Avatar, UserChip, TeamBadge, GameAccountChip, RankBadge |
| Data | Card, StatTile, Table, DataGrid, Timeline, FilterBar, EmptyState, ErrorState |

## 7.2 Esports/domain components

| COMPONENT | REQUIRED VARIANTS |
| --- | --- |
| TournamentCard | OPEN / FILLING / CAPACITY_FILLED / APPROVED / LOCKED / CANCELLED / COMPLETED |
| ScheduleSlotCard | available / filling / full / conflict / locked / alternate |
| TeamCard | open / password / near-full / ready / full / expired / current-team |
| ParticipantRow | self / captain / checked-in / no-show / dq / action-required |
| MatchCard | preparing / ready / playing / result-pending / provisional / final / disputed |
| BracketMatch | upcoming / live / final / dependency-waiting |
| EventHero | scheduled / active / ending-soon / ended / archived |
| ObjectiveCard | locked / active / progressed / completed / rewarded |
| LeaderboardRow | normal / self / top3 / tied / disqualified |
| Podium | rank1 / rank2 / rank3; Player or CommunityTeam |
| PrestigeFrame | rank1 / rank2 / rank3; season/leaderboard metadata |
| WalletAmount | available / held / pending; never decorative-only status |
| OperatorTrustBadge | VERIFIED / QUALIFIED / TRUSTED; accessible text + tooltip/details. |
| ReliabilityGauge | 0–100 system reliability with neutral/attention ranges; never same visual as stars. |
| RatingSummary | Average stars + review count/confidence context. |
| OperatorReviewCard | Stars/comment/context/report action/moderation state. |
| QualificationChip | Game/GameMode qualification + expiry/status. |
| COMPANION | CompanionBubble, CompanionActionStack, CaptureResultFeedback |
| MATCH-OPS | EvidenceMessageCard, RecaptureState, WalkoverBadge, BracketAdvanceMotion, BRPlacementEditor |
| READINESS | ReadinessChip, TeamReadinessMatrix, TeamRiskBanner, NoShowConsequencePreview |
| FIN-OPS | PenaltyObligationCard, CompetitionRestrictionBanner, PenaltyRevenueBreakdown |

| VARIANT RULE | Không tạo component mới chỉ vì state đổi. State/variant phải là input rõ; component không tự suy ra business rule từ timestamp hoặc số lượng nếu backend đã cung cấp state/capability. |
| --- | --- |

# 8. Image/Asset Art Direction & Delivery Pipeline

## 8.1 Asset classes

| CLASS | EXAMPLES | OWNER / RULE |
| --- | --- | --- |
| Platform brand | Logo, app icon, generic backgrounds | Platform-owned; versioned asset registry. |
| Game/publisher | Game logo, approved key art | Chỉ dùng asset được phép/licensed. |
| Season | Season emblem, hero banner, themed background | Config-driven per Season; safe-area rules. |
| Event | Campaign banner, objective icon, reward art | Server-configured URLs/theme; generic renderer. |
| Prestige | Top 1/2/3 frames, badge, title emblem | NON_PURCHASABLE official rank identity. |
| User content | Avatar, evidence | Separate privacy/moderation/retention rules. |

## 8.2 Image specifications

| USE | ASPECT / SIZE GUIDANCE | NOTES |
| --- | --- | --- |
| Home hero | 16:9 or 2:1; 1440w source | Keep central safe text-free region. |
| Tournament/Event card | 16:9; 720w source | Use gradient scrim for text. |
| Season hero | ~2.4:1 desktop / 16:9 mobile crop | Supply focal point metadata where possible. |
| Avatar | 1:1; 256/512 source | Circular crop safe. |
| VIP frame | 1:1 transparent PNG/WebP/SVG where supported | Must read at 32/40/56/80/120px. |
| Badge/Emblem | 1:1 transparent | Readable silhouette at 24px. |
| Empty illustration | 4:3 or 1:1 | Low visual weight; no critical text baked in. |

## 8.3 Delivery rules

Prefer WebP/AVIF on web where supported; Flutter assets use optimized WebP/PNG/SVG according to renderer support.

CDN/image service SHOULD expose multiple widths; never fetch 4K art for 300px card.

Always define placeholder + fallback + error behavior.

Do not bake localized text into artwork unless intentionally non-localized brand mark.

Asset registry records owner/license/source/version/usage/expiry if publisher campaign-limited.

# 9. Motion, Microinteraction & Competitive Moments

| LEVEL | DURATION | EXAMPLES | RULE |
| --- | --- | --- | --- |
| Micro | 100-180ms | press, hover, selected, chip, toggle | Fast; no blocking. |
| Standard | 180-280ms | card expand, modal, tab/route transition | Ease-out; preserve spatial continuity. |
| Emphasized | 300-450ms | Match Ready, result state transition | Use sparingly. |
| Celebration | 700-1200ms | Victory, Rank Up, Season Top reward | Skippable/reduced-motion alternative; never delay access to result. |

## 9.1 Competitive moments

READY: energy sweep/highlight; state text visible before/through animation.

VS transition: optional hero/avatar motion, max short duration.

RESULT FINAL: visually distinct from PROVISIONAL; no victory celebration until FINAL where policy requires.

RANK UP / TOP 3: particle/glow allowed; frame/title metadata shown clearly.

PAYOUT/REWARD: amount/status copy remains primary; particles never imply payment before backend says paid/final.

## 9.2 Reduced motion

Decorative parallax, particle, glow sweep và route transform MUST reduce/disable theo accessibility setting. State change remains visible through layout/text/icon.

# 10. Responsive, Accessibility, Localization & Performance

## 10.1 Responsive baselines

| SURFACE | BREAKPOINT / TARGET |
| --- | --- |
| Player Mobile | 360-599dp compact phone; 600-839 large/tablet layout opportunity; 840+ tablet adaptation. |
| Operator/Admin Web | 1024 minimum supported operations width; 1280 standard; 1440+ wide; below 1024 may fall back to limited/responsive view rather than dense operations grid. |

## 10.2 Accessibility

WCAG AA contrast target for text/controls.

Keyboard focus visible on web; logical tab order; modal focus trap/restore.

Mobile touch target >=48dp; icon-only button có accessible label.

Text scaling up to ~200% không cắt primary action/content.

Critical status không chỉ dùng màu; include icon + label/copy.

Reduced motion support; autoplay animation loop tránh gây xao nhãng.

## 10.3 Localization/time/number

Không hard-code UI string trong feature widget/page; dùng localization key.

Date/time lấy server timestamp/timezone semantics; countdown sync bằng server_now offset.

V/VND dùng formatter thống nhất; không FLOAT formatting.

Plural/relative time có localization; tránh nối chuỗi thủ công.

## 10.4 Performance budgets

| AREA | TARGET / GUARD |
| --- | --- |
| Animation | 60fps target trên Android tầm trung; avoid large blur/shader across full screen continuously. |
| Image | Responsive size + cache; prefetch hero only when likely needed. |
| Lists | Virtualized/lazy list; no rebuild whole leaderboard on one row update. |
| Startup | Avoid loading non-critical season/event art before first meaningful screen. |
| Web tables | Server pagination/filter for large datasets; avoid rendering thousands of rows. |
| Realtime | Coalesce non-critical bursts; refetch canonical state on version gap. |

PART III - PLAYER MOBILE EXPERIENCE

Flutter player journey từ đăng nhập đến tournament, match, reward, season và danh tiếng cạnh tranh.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

# 11. App Shell, Authentication, Identity & Game Accounts

## 11.1 App shell

Startup resolves environment/config -> token/session -> maintenance/compliance surface -> destination.

Bottom navigation state persists between primary tabs where reasonable.

Global overlay hosts connectivity state, critical session expiry and mandatory update/maintenance notices.

## 11.2 Auth / rule acceptance flow

Splash → Session Resolve<br>├─ no session → Login / Register → Email Verify → Required Rules → GameAccount prompt<br>└─ valid session → Home / restored deep link

| STATE | UX |
| --- | --- |
| Email unverified | Persistent verification callout; restrict actions per backend capability. |
| Rules outdated | Blocking acceptance surface only for required actions/session as policy returns. |
| Account restricted | Explain restriction + allowed appeal route; do not show inaccessible destructive actions. |
| Session expired | Preserve non-sensitive draft when safe; re-auth then refetch canonical state. |

## 11.3 GameAccount UX

Never request/store game password. Show UID/name/server verification state and snapshot warning: edits later do not retroactively change registration snapshot.

## 11.4 Public GameAccount Visibility

•  Own profile can manage GameAccount and per-profile visibility; tournament eligibility/full UID remains backend-authorized regardless of public visibility.

•  Public profile defaults to display alias + masked identifier only when visibility allows; never show game password/token or operational secret.

•  Changing public visibility updates profile after canonical acknowledgement; stale cached public value must be invalidated.

# 12. Home, Discovery, Tournament Detail & Schedule

## 12.1 Home priorities

| PRIORITY | CONTENT |
| --- | --- |
| 1 | Next required action: check-in, match ready, team action required, deadline. |
| 2 | My active tournament/team state. |
| 3 | Recommended/available tournament schedules. |
| 4 | Season/event progress and leaderboard movement. |
| 5 | Community/news secondary modules. |

## 12.2 Tournament discovery

Group by game/game mode and schedule week, not by backend instance number.

Show fee, format, team size, start time, capacity/fill indicator and eligibility summary.

If slot has multiple instances, user selects time/slot; backend assigns instance.

Filter state survives navigation within session.

## 12.3 Tournament detail screen contract

| BLOCK | CONTENT / ACTION |
| --- | --- |
| Hero | Game/mode, start, format, fee, reward summary, eligibility badge. |
| Primary CTA | Join / Choose team / Continue registration / View my team / Check-in based on capabilities. |
| Schedule | Registration deadline, T-3h lock, check-in, expected time block. |
| Rules | QueueTerms snapshot summary + full rules link/version. |
| Prize | Published fixed allocation; distinguish estimated season rewards from tournament prize. |
| Roster/Capacity | Capacity progress, but do not expose internal QueueTeamSlot implementation. |
| Operator | Show assignment/status only when user needs it; avoid private contact. |
| Compliance | Paid/cash restriction copy where applicable. |

## 12.4 Schedule conflict UX

| CONFLICT | PLAYER_SCHEDULE_CONFLICT phải hiển thị khung thời gian xung đột và CTA xem lịch/slot khác. Không tự override hoặc auto-transfer tournament. |
| --- | --- |

# 13. Team Formation, Participation Hold & Transfer UX

## 13.1 Team selection

Choice: use eligible CommunityTeam roster where supported, create TournamentTeam, or join existing TournamentTeam.

Team list sorts closest-to-full while respecting backend ordering/can_join.

FULL/READY team disabled/faded; password-protected team có lock indicator nhưng không lộ password.

Do not show internal participation hold as “payment complete” until backend confirms hold state.

## 13.2 Create team form

| FIELD | CLIENT VALIDATION | SERVER AUTHORITY |
| --- | --- | --- |
| Team name | trim, length/display rules | Case-insensitive uniqueness per queue. |
| Access | OPEN / PASSWORD_PROTECTED | Allowed by queue phase. |
| Password | Required only protected; local basic format | Hashed/rate-limited server-side. |
| GameAccount confirmation | Display snapshot data | Eligibility + snapshot server-side. |

## 13.3 Join team command UX

Tap Join<br>→ disable duplicate submission<br>→ optional password bottom sheet<br>→ POST command + Idempotency-Key<br>→ processing state<br>→ success: refetch team/registration/wallet summary<br>→ business error: map to actionable UX<br>→ network uncertainty: do NOT assume failure; query canonical registration before retry

## 13.4 Transfer / leave

Transfer is atomic backend command; client MUST NOT leave source first.

Show source and destination summary before confirmation.

If transfer fails, original membership stays; UI refetches canonical state.

Captain leave may transfer captaincy automatically; explain effect before action.

Last member leave cancels team/releases slot via backend; confirm explicitly.

# 14. Tournament Room, Locking, Check-in & Bracket

## 14.1 Tournament Room information hierarchy

STATUS / COUNTDOWN<br>→ Required Action<br>→ Roster & Check-in<br>→ Bracket / Current Match<br>→ Announcements<br>→ Rules / Schedule<br>→ Support / issue entry

## 14.2 Phase UI

| PHASE | PLAYER UX |
| --- | --- |
| FORMATION_OPEN | Create/join/transfer/withdraw controls according capabilities. |
| CONSOLIDATION | No new teams; current team can fill/transfer/withdraw as backend allows. |
| LOCKING | All formation actions disabled; show validation/locking state. |
| ROSTER_LOCKED | Frozen roster badge + check-in schedule. |
| ACTIVE | Current match becomes primary. |
| COMPLETED | Final placement, prize/status, stats impact, season/event updates when finalized. |
| CANCELLED | Reason + refund/release state + alternate slot CTA if provided. |

## 14.3 Individual check-in

Each member checks self; captain cannot visually impersonate check-in for others.

Show checked-in roster with timestamp/state.

Countdown uses server offset; when window closes, refetch before displaying final no-show state.

## 14.4 T-3h Readiness Confirmation

Immediately after successful ROSTER_LOCKED, Player receives in-app + push: “Giải đấu đã khóa, còn khoảng 3 giờ. Vui lòng xác nhận sẵn sàng.” CTA: Tôi đã sẵn sàng / Tôi đang có vấn đề.

Readiness UI states: PENDING / READY_CONFIRMED / ISSUE_REPORTED / NO_RESPONSE. NO_RESPONSE is warning only and MUST NOT render as NO_SHOW/DQ.

Captain sees team readiness summary and “Nhắc thành viên”; cannot confirm for teammates. Operator sees Team-at-risk but cannot DQ before actual check-in policy.

## 14.5 Bracket

Bracket renders dependency graph and FINAL result only as advancement authority. PROVISIONAL result may appear inside match detail but MUST NOT visually advance future bracket as final.

FINAL winner: full-opacity/accent card; animate connector ~300–500ms then reveal/fade-slide same team identity into next-round slot. Do not physically “fly” logo across screen.

Loser remains visible in historical bracket, desaturated/40–55% opacity with ELIMINATED. FORFEIT uses FORFEIT • INCOMPLETE ROSTER; opponent uses WALKOVER and advances only from canonical FINAL walkover.

PROVISIONAL can show temporary status in match detail but next-round slot remains waiting; no final victory celebration until FINAL.

# 15. Match Room, Lobby, Result, Evidence & Dispute

## 15.1 Match Room hierarchy

| REGION | CONTENT |
| --- | --- |
| Header | Match state, round, countdown, operation mode. |
| VS / participants | Teams/players, check-in status, acting captain/host if relevant. |
| Lobby | Credential reveal only to authorized users; hide in screenshots/previews where practical. |
| Primary action | Ready / join lobby / submit result / view dispute depending state. |
| Evidence | Upload status, thumbnails, retry/failed. |
| Timeline | Submission, provisional, dispute, operator decision, appeal, final. |

## 15.2 Result semantics

| STATE | VISUAL |
| --- | --- |
| RESULT_PENDING | Neutral waiting; no winner styling. |
| PROVISIONAL | Amber/temporary badge + dispute countdown. |
| DISPUTED | Critical attention + issue summary; suppress celebratory final visuals. |
| FINAL | Winner/loser styling, bracket advancement and competitive stat update context. |
| CANCELLED | Neutral cancellation, no streak/stat implication unless backend returns specific outcome. |

## 15.3 Match Companion — Capture Result & Auto-send Evidence

Player sees one function only: 📸 Chụp kết quả. Same action is used on immediate post-match summary or in-game Match History after a forgotten capture; UI never presents separate “direct/history capture” features.

Landscape Match Companion: main bubble docks left safe edge, draggable vertically, tap to expand vertical action stack and tap again to collapse. Context actions: Chụp kết quả, Thông tin trận, Lobby, Báo sự cố; Captain may additionally have Gửi kết quả.

Tap Chụp kết quả → temporarily hide overlay → capture current screen → auto-create/upload evidence → auto-post structured evidence message into the private Official Match Thread/Result Thread. No Gallery/manual upload step on happy path.

After server ack, bubble shows ✓ Đã gửi / time and optional “Xem trong nhóm”. Capture again creates a new evidence message; never replace an existing completed evidence.

Structured evidence message shows actor/team, captured time, match context, image preview, capture provenance and state RECEIVED/REVIEWED/RECAPTURE_REQUESTED/RESULT_RECORDED. It is system-generated, not editable chat content.

Capture failure/game-device restriction exposes fallback “Thêm bằng chứng thủ công” only when capability permits. No continuous full-match recording in MVP.

## 15.4 Official Match Thread & Head-to-head Result Flow

Evidence auto-post arrives realtime in correct private Match thread. Operator actions from message: Xem ảnh / Cập nhật kết quả / Ảnh không đủ thông tin / Yêu cầu chụp lại / Báo vấn đề.

Matching captain results need no Operator pick: MATCHED → PROVISIONAL → FINAL. Mismatch opens Operator Attention; L1 UI uses exclusive winner cards/radio, required reason/evidence review and confirmation.

Operator selection is never a checkbox pair. Result decision remains server-confirmed and appeal-aware.

## 15.5 Battle Royale Result / Placement UX

Single-session BR uses Placement Editor, not bracket. Desktop Operator editor displays every squad in rank order with drag handle plus ↑/↓ accessible alternative; duplicate/missing placement blocks submit.

Captain evidence uses same 📸 Chụp kết quả flow and auto-posts to Official Result Thread. Operator can compare evidence while editing placement; policy may be captain-only/minimum reporters.

Save Draft → Submit → PROVISIONAL → dispute window → FINAL. Corrections render revision/timeline; FINAL displays podium Top 1–3 + complete placement list.

## 15.6 Dispute / Appeal

Show deadline and whether action is still permitted.

Reason options use backend codes + localized label; free-text bounded.

Operator decision shows reason/audit timestamp, not hidden mutation.

Appeal reviewers/levels represented as status, not internal staff details.

# 16. Wallet, Prize, Notifications & History

## 16.1 Wallet visual model

| BALANCE | COPY RULE |
| --- | --- |
| AVAILABLE | Có thể dùng theo sandbox/production policy. |
| HELD | Đang giữ cho đăng ký/commitment; không gọi là “đã mất”. |
| PENDING_WITHDRAW | Chỉ hiển thị khi production capability/provider hỗ trợ. |

## 16.2 Transaction timeline

Participation Hold, Release/Refund, Prize, Operator Commission, Season Reward, Reversal có icon/label riêng nhưng chung transaction component.

Transaction detail hiển thị reference, timestamp, amount, resulting status; tránh thuật ngữ debit/credit nếu không cần người dùng.

Estimated reward pool không được style giống finalized payable amount.

## 16.3 No-show Penalty & Competition Restriction UX

Wallet/history labels distinguish entry fee forfeited, present-member refund, no-show penalty paid/due and reversal. Do not present penalty as prize/operator commission.

If obligation unpaid, show TOURNAMENT_PARTICIPATION_RESTRICTED banner with reason, remaining V, View Detail / Pay / Appeal. User can still login/profile/history/wallet; tournament join/create/team CTAs are disabled by backend capability.

Penalty amount is read-only from server policy; Player/Operator UI never edits it. Payment success refetches obligation + capabilities before removing restriction.

## 16.4 Notifications

| PRIORITY | EXAMPLES | PRESENTATION |
| --- | --- | --- |
| Critical | Match ready, check-in ending, dispute deadline, account restriction | Push + in-app high attention when allowed. |
| High | Team near deadline, operator replacement, payout attention | Prominent inbox + contextual banner. |
| Normal | Event progress, leaderboard movement, tournament announcement | Inbox/card; optional push. |
| Low | Community/social updates | Batchable; user preference. |

# 17. Season, Dynamic Events & Reward Experience

## 17.1 Season Hub

| BLOCK | CONTENT |
| --- | --- |
| Season Hero | Season identity, date range, countdown/status. |
| My Competitive Snapshot | Relevant ranks, wins, best streak, championships/season points where configured. |
| Reward Pool | Estimated vs FINAL clearly labeled; top 1-3 rules summary if rewarded board. |
| Events | Active/upcoming campaigns. |
| Hall of Fame | Top performers / past season link. |
| History | Archived season achievements/legacy badges. |

## 17.2 Dynamic Event renderer

Event API/config<br>→ EventHero(theme/banner/countdown)<br>→ EligibilitySummary<br>→ ObjectiveList(progress)<br>→ RewardList<br>→ Optional EventLeaderboard<br>→ CTA / History

| NO HARDCODE | Không có if eventType == Halloween/WeekendChallenge để đổi business layout. Renderer dựa trên generic capability/objective/reward schema + theme_variant. |
| --- | --- |

## 17.3 Event lifecycle UX

| STATE | UX |
| --- | --- |
| SCHEDULED | Preview + starts-in countdown; progress locked. |
| ACTIVE | Progress updates; objectives/rewards active. |
| PAUSED | Explain temporarily paused; preserve progress. |
| ENDED | No new progress; pending reward/finalization state. |
| ARCHIVED | Read-only history. |
| CANCELLED | Reason/compensation state if backend provides. |

# 18. Leaderboards, Hall of Fame, Prestige & Profile

## 18.1 Leaderboard discovery

Filter Game -> GameMode -> Player/Team -> Season/All-time as definitions allow.

Display_name/theme comes from server definition; metric code not shown raw.

No separate Top2/Top3 finish leaderboard; placement metrics only where approved such as BR average placement/first-place count.

## 18.2 Leaderboard detail / Hall of Fame

| BLOCK | RULE |
| --- | --- |
| Podium | Top 1 visually dominant; Top 2/3 distinct; all readable without color alone. |
| List | Rank, identity, primary metric, tie-break relevant secondary summary when useful. |
| Your Rank | Sticky/persistent entry even outside fetched top list; CTA scroll/view nearby if endpoint supports. |
| Eligibility | Win-rate minimum matches or reward eligibility explained via info surface. |
| Finality | FROZEN/FINAL season status visible; unresolved season close does not imply reward paid. |

## 18.3 Prestige frame

Official #1/#2/#3 frame non-purchasable; visuals must remain identifiable at small avatar sizes.

Frame carries season + leaderboard identity in accessible detail/profile, not necessarily full text around tiny avatar.

Active Season Frame entitlement may expire after next season; Permanent Legacy Badge remains in profile history.

If user earns multiple titles, profile supports collection/equip policy without losing history.

## 18.4 Profile

Profile Header + equipped frame/title<br>→ Current Season snapshot<br>→ Career statistics<br>→ Tournament history<br>→ Legacy badges/titles<br>→ CommunityTeam<br>→ Safety/report controls where relevant

Operator-capable profile additionally renders a safe public Operator trust card: Verified/Trusted badge, Game/GameMode qualifications, completed assignments, Reliability score, player rating + review count and public reviews. Never expose raw KYC/payout/bank identifiers.

## 18.5 Player Profile Information Architecture

| Block | Content / behavior |
| --- | --- |
| Profile Header | Avatar + equipped VIP/prestige frame, display name, @public_handle, equipped title, public badges, CommunityTeam summary. |
| Current Season | Rank + configured competitive metrics per Game/GameMode; CTA to leaderboard/season detail. |
| Career | Tournament/match/championship/win-rate/streak statistics; filters All Games → Game → GameMode. |
| Prestige | Preview owned frames/titles/legacy badges; own-profile can equip where can_equip=true. |
| Tournament History | Recent FINAL tournaments + placement/team/date; full paginated history route; financial/private details redacted publicly. |
| Community / Social | Persistent team + follow/friend/message; report/block/mute in overflow menu based on capabilities. |
| Operator Trust Card | Only when User has Operator capability; safe Verified/Trusted/reliability/rating/qualification summary. |

## 18.6 Own Profile vs Public Profile

| Mode | Primary actions |
| --- | --- |
| Own profile | Edit Profile; manage Privacy; manage Game Accounts; equip frame/title; open Career/History/Prestige; Settings. |
| Other user | Follow/Friend; Message; view public Team/Career/History/Prestige; Report; Block; Mute according to capability/privacy. |

•  Own/private account/security/payment settings stay in dedicated Settings flows; Profile main screen is not a dumping ground for sensitive controls.

•  Stable public profile deep link resolves canonical user identity. Display handle may change without breaking historical tournament references.

•  If profile is hidden/deactivated, show privacy-safe unavailable state rather than leaking account reason or private sanctions.

## 18.7 Edit Profile & Privacy UX

| Field / control | UX contract |
| --- | --- |
| Avatar | Crop/preview/upload progress; server/media acknowledgement before replace; fallback avatar on failure. |
| Display name | Inline validation from ProfilePolicy; server error remains authority. |
| Public handle | Availability check is advisory; submit can still return HANDLE_TAKEN due race. |
| Bio | Character counter from server policy/config; moderation/PENDING_REVIEW state explained without exposing filter internals. |
| Visibility | Per-field controls for approved fields only. Sensitive data has no public switch. |
| Preview as public | Optional read-only preview using actual public-profile endpoint/DTO, not local guess of privacy behavior. |

## 18.8 Profile Privacy & Safety Rules

•  Never render email, phone, full DOB, address, raw KYC, bank/payout, wallet balance/history, private sanctions/evidence or lobby secret on public profile.

•  Report/block/mute are safety actions; block does not suppress mandatory official Tournament/Match communication.

•  Client avoids caching private own-profile payload into public/shared caches.

•  Operator-capable profile never displays raw KYC/provider/payout identifiers or internal risk signals.

# 19. Community Team, Social & Safety

Community features P1 must not break official tournament communication. Block/mute affects social surfaces but does not disable required tournament room/system messages.

| FEATURE | MVP/P1 UX RULE |
| --- | --- |
| CommunityTeam | Persistent identity separate from TournamentTeam; show roster/achievements/career team ranking. |
| Friends/Follow | Secondary to tournament core; privacy controls. |
| DM/Conversation | Safety/report/block; official tournament channels remain governed separately. |
| Recruitment/LFT | P1 discovery; must not bypass tournament eligibility/team rules. |
| Report | Structured reason + optional evidence; no promise of automatic punishment. |

PART IV - OPERATOR & ADMIN WEB

Desktop-first operational UX: nhanh, rõ, auditable, hạn chế decoration khi xử lý giải, moderation và finance.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

# 20. Operator Web - Availability, Assignment & Tournament Operations

## 20.1 Operator onboarding & verification

| STEP | UX CONTRACT |
| --- | --- |
| Eligibility | Explain required verified email/account/rule state; server capability decides whether Apply CTA is enabled. |
| Application | Application form/status timeline: draft/submitted/review/approved/rejected; rejection shows safe reason + reapply policy when provided. |
| Identity / age | Redirect/embedded provider verification only when required; UI shows status/expiry, never caches raw document images in app state/logs. |
| Payout verification | Separate status card for real-money commission; hidden/optional in sandbox. |
| Privacy | Only verification badges become public. Sensitive identity/payout details stay private and are not rendered in public Operator profile. |

## 20.2 Qualification, probation & trust tier

| AREA | CONTENT |
| --- | --- |
| Qualification center | Game/GameMode cards, current status, rule/policy version, attempt CTA, result/expiry. |
| Probation | Clearly label PROBATION and which opportunities are unavailable; do not make it look like punishment. |
| Qualified | Normal opportunity/self-register capability when backend says can_self_register. |
| Trusted | Prestige/trust badge for operators meeting policy; explain benefits such as higher-risk assignment eligibility without exposing secret scoring internals. |

## 20.3 Operator dashboard & reputation

| AREA | CONTENT |
| --- | --- |
| Today | Confirmed/locked assignments ordered by action time. |
| Attention | Check-in issue, lobby issue, result mismatch, dispute, replacement risk, trust/review attention. |
| Opportunities | Only eligible assignments; backend filters qualification/trust/reliability/availability/conflict. |
| Reliability | 0–100 system-derived score + completed/on-time/late/no-show summary; visually distinct from player star rating. |
| Player rating | Average stars + review count + distribution/recent comments; never imply rating alone equals sanction. |
| Availability | Weekly + date override editor. |

Dashboard MUST present `System Reliability` and `Player Rating` as separate concepts. If rating changes but moderation state remains clean, UI must not display “violation” or “suspension” language.

## 20.4 Public Operator profile & player review experience

| ELEMENT | RULE |
| --- | --- |
| Verified/Trusted badge | High-visibility trust marker; accessible text, not color-only. |
| Qualification chips | Show only active public Game/GameMode qualifications. |
| Experience | Completed tournaments + reliability summary; no raw internal risk signals. |
| Rating summary | Average + count; for low sample size display count clearly; no fake confidence. |
| Review card | Stars, optional comment, tournament/date context at safe granularity, moderation/report action. |
| Submit review | Only after server says can_review_operator; 1–5 stars required, comment optional; duplicate/expired errors mapped. |

Review flow appears after Tournament completion and may also be reachable from history. Client never infers eligibility from local participation history; it renders `can_review_operator` and edit-window capability from backend.

## 20.5 Tournament operations console

Tournament Header / Clock / Operator State<br>├─ Readiness + Roster + Check-in<br>├─ Lobby credential controls<br>├─ Match queue / live match / bracket<br>├─ Official Evidence Thread / result attention<br>├─ BR Placement Editor when format=BR<br>├─ Announcement<br>└─ Completion / handover checklist

Operator only sees actions for assigned tournament/resource scope.

Lobby secrets reveal via intentional action, auto-hide/copy-safe treatment where feasible.

DQ/result resolution requires reason input and confirmation; show audit impact.

Emergency withdraw/report after lock must not look like normal cancel.

After completion, show review/reputation update as asynchronous summary; do not block finalization waiting for reviews.

## 20.6 Readiness, Check-in & Team No-show Resolution

Readiness board shows READY/PENDING/ISSUE by team at T-3h and Team-at-risk attention; Operator may send reminder but cannot DQ from readiness alone.

After actual check-in/contact guard, No-show Review shows present/absent/contact attempts/responsibility. Confirm Team Forfeit displays read-only consequence preview: FORFEIT, WALKOVER, present refunds, each absent forfeited fee + additional penalty. Operator confirms event, never edits V amount.

FORFEIT bracket card desaturates losing team; WALKOVER winner advances only after server canonical result.

## 20.7 Result Evidence & Bracket Resolution

Result evidence arrives as structured thread card in realtime; Operator can resolve without navigating away from Tournament Operations.

Mismatch resolution uses one official-winner selection + reason/evidence + confirmation. Matching submissions show “No action required”.

## 20.8 Battle Royale Placement Editor

Rank list drag/reorder + ↑/↓, evidence side panel, save draft, validate complete 1..N, submit provisional, correction revision and final podium preview.

# 21. Admin Web - Competition, Pricing, Scheduling & Instances

## 21.1 Template builder

Template/QueueTerms editor includes ReadinessPolicy, minimum_players_to_start, contact/no-show responsibility policy and Team No-show liability disclosure. Monetary policy comes from backend config/version and must preview participant-facing terms before publish.

| SECTION | EDITOR |
| --- | --- |
| Game/Mode | Select Game/GameMode/participant type and operation profile. |
| Format | Bracket/BR session preset and capacity. |
| Pricing | PricingPlan version, fee basis, fixed allocations, validation total. |
| Schedule | Recurring template, time block, warnings, T-3h lock, check-in. |
| Operator | Requirement, qualification, assignment policy. |
| Rules/Terms | Versioned rules + QueueTerms snapshot policy. |
| Publish | Validation checklist + diff/preview before activation. |

## 21.2 Schedule/instance console

Calendar/week view + capacity/fill/approval/operator/lock status.

Instance #n is operational detail; admin can inspect but player UX stays slot-centric.

Highlight oldest vacancy when fill-first rule would refill.

Admin approval distinct from roster lock; UI must not conflate.

# 22. Admin Web - Moderation, Finance, Audit & Attention

## 22.1 Moderation case console

Case Queue → Case Detail → Evidence → Violation → Proposed Sanction → Maker/Checker if required → Appeal → Final

Never auto-ban based only on report count.

Severe sanction shows evidence/reason/reviewer requirements.

Operator reliability issue and moderation violation displayed in separate sections.

Permanent ban flow has stronger confirmation and audit context.

## 22.2 Finance console

Tournament settlement shows Base Platform Revenue and NO_SHOW_PENALTY_REVENUE separately, with Final Platform Profit roll-up; no separate penalty/event reserve screen.

Finance can inspect present-member refunds, forfeited entry fee, penalty obligation/collection/reversal and restriction state by Tournament/User, but cannot SetBalance.

| VIEW | MUST SHOW |
| --- | --- |
| Ledger search | Reference, account/transaction type, amount, status; immutable history. |
| Tournament settlement | Expected vs actual allocation, prize/commission/platform, reconciliation status. |
| Payout attention | Payable/processing/failed/reversed; provider reference. |
| Season reward | Eligible net platform revenue, 20% fund, eligible boards, top allocations, finalization status. |
| Mismatch | FINANCE_ATTENTION with reason, owner, last attempt; no manual SetBalance. |

## 22.3 Audit

Audit UI supports actor/action/resource/time/reason/correlation filters. Before/after diff for config/admin mutation where safe. Sensitive values redacted.

## 22.4 Operator trust, application & review moderation

| VIEW | MUST SHOW |
| --- | --- |
| Application queue | Eligibility, verification status, rule acceptance, application history; approve/reject with reason + audit. |
| Qualification | Game/GameMode qualification/attempt history, policy version, grant/revoke/expire according to permission. |
| Trust/reliability | Current tier, reliability components, assignment incidents and projection timestamp; staff sees provenance, not just score. |
| Review moderation | Review text/rating, reviewer participation proof, report/evidence, hide/remove decision; rating itself is not violation evidence. |
| Trusted eligibility | Policy requirements + unmet reasons; promotion/demotion action only when authorized and auditable. |

# 23. Admin Web - Season, Event, Leaderboard, Reward & Compliance

## 23.1 Season console

Create/schedule season with 3-month baseline and immutable published policy snapshot.

Closing console shows result/moderation/reconciliation blockers before FINAL.

Archive is read-only history, not delete.

## 23.2 Event Builder

| STEP | UI |
| --- | --- |
| Metadata | Title/description/banner/theme/start/end/audience. |
| Objective | Choose capability from registry; configure safe predicates. |
| Reward | Select reward type/amount/entitlement; validation by owning service constraints. |
| Preview | Player-render preview using same schema renderer where feasible. |
| Publish | Definition version summary + consequential field lock warning. |
| Operate | Pause/cancel with reason; progress/worker health read-only metrics. |

| RULE BUILDER | Admin UI MUST NOT expose arbitrary SQL/JavaScript/Python. Only whitelisted metric/predicate/operator capabilities from backend registry. |
| --- | --- |

## 23.3 Leaderboard Builder

Select metric capability, scope, participant type, game/mode, season/all-time, eligibility, tie-break, rewarded flag, display name/theme.

Warn when rewarded board added after season policy lock; block according backend rule.

Metric code and display branding separated.

Win-rate definition requires minimum matches field.

## 23.4 Compliance dashboard

Real-money gate shows Legal, Payment, Tax, Publisher, Age, Terms evidence/state separately.

Kill switch/change requires reason and strong confirmation; UI never enables by client-only flag.

Under-18 restrictions shown as policy status, not workaround guidance.

PART V - CLIENT ENGINEERING & CONTRACTS

Cách tổ chức Flutter/Next.js, generated contracts, state management, realtime, security, analytics và observability.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

# 24. Flutter Architecture, State Management & Routing

## 24.1 Repository structure

apps/player_mobile/lib/<br>├─ app/              # bootstrap, router, theme, localization<br>├─ core/             # api, auth, config, errors, realtime, storage, telemetry<br>├─ features/<br>│  ├─ auth/<br>│  ├─ tournament/<br>│  ├─ team/<br>│  ├─ match/<br>│  ├─ match_companion/  # overlay, capture session, evidence status<br>│  ├─ wallet/<br>│  ├─ season/<br>│  ├─ event/<br>│  ├─ leaderboard/<br>│  ├─ community/<br>│  └─ profile/<br>└─ shared/           # generic UI/design-system only

## 24.2 Match Companion Platform Adapter

Expose overlay availability, permission/consent state, capture current frame, hide/show overlay during capture and foreground/background lifecycle. Android implementation can use native platform channel/service; iOS may return unsupported/degraded capability.

Business logic remains in generated API/repository/UI model; native layer must not decide match result or evidence validity.

Bubble state is context-sensitive: collapsed main bubble; expanded vertical menu. Persist only safe UI position/preferences, not lobby secret/evidence bytes.

## 24.3 Riverpod state categories

| STATE | PATTERN |
| --- | --- |
| Server query state | Feature repository/provider; cache with explicit invalidation/refetch. |
| Command state | Per action Async state; prevents duplicate submit; surfaces request_id/error_code. |
| Session | Central auth/session provider; secure token storage. |
| Realtime | Connection + subscription state separated from canonical domain model. |
| Form | Local/provider scoped to route; no global form store. |
| Ephemeral UI | Local widget state where possible. |

## 24.4 Routing

go_router with auth/rule/account guards.

Route path stable; screen loads by ID then fetches canonical model.

Deep link restoration after login only when authorization still succeeds.

Do not encode secrets or mutable state in route query.

# 25. Next.js Web Architecture & Shared Frontend Packages

apps/operator_web/<br>├─ app/ routes/layouts<br>├─ features/ assignment, tournament, match, dispute, availability<br>├─ components/ domain + shared<br>└─ lib/ api, auth, realtime, telemetry<br><br>apps/admin_web/<br>├─ app/<br>├─ features/ competition, moderation, finance, engagement, audit, system<br>├─ components/<br>└─ lib/

## 25.1 State/data policy

Server state uses approved query/cache layer; do not mirror whole backend model in global store.

URL SHOULD carry shareable filters/page where safe; sensitive filter values remain local.

Table filters/debounce and pagination align server query contract.

Shared web package contains tokens/components/contracts, not business-specific feature logic shared blindly between Operator/Admin.

# 26. OpenAPI Client, Capability, Error & Form Contracts

## 26.1 Generated client workflow

docs/api/openapi.yaml<br>→ generate Dart client/types + TypeScript client/types<br>→ compile-time contract checks<br>→ feature repositories adapt DTO -> UI model only when presentation mapping needed

No handwritten duplicate enums for backend states.

Generated code not manually edited.

Breaking contract requires version/change coordination before frontend merge.

## 26.2 Error mapping contract

| CLASS | PRESENTATION |
| --- | --- |
| Validation 400/422 | Inline field or form summary when actionable. |
| Auth 401 | Session refresh/re-auth flow. |
| Forbidden 403 | Forbidden state / explain missing eligibility where safe. |
| State conflict 409 | Refetch canonical state + contextual message. |
| Rate limit 429 | Retry-after countdown/backoff; do not hammer. |
| 5xx/network | Retry surface; preserve draft if safe; show request_id in support detail. |

## 26.3 Form ownership

Client validation is convenience only. Server error code can target field/form. Form data MUST be discarded or redacted appropriately on route exit for sensitive fields (team password, evidence notes, payout details).

# 27. Realtime, Offline, Reconnect & Optimistic UI Policy

## 27.1 Channel model

| CHANNEL | USE |
| --- | --- |
| user:{id} | Personal notifications/status. |
| tournament:{id} | Tournament state, announcements, roster/check-in. |
| match:{id} | Match state/result/dispute updates. |
| conversation:{id} | Social/community conversation where enabled. |

## 27.2 Version-aware reducer

event.aggregate_version <= local.version  → ignore stale<br>event.aggregate_version == local.version+1 → apply/render or invalidate query<br>event.aggregate_version > local.version+1  → gap → REST refetch canonical state

## 27.3 Optimistic policy

| ACTION | OPTIMISTIC? | RULE |
| --- | --- | --- |
| Mark notification read | Yes | Rollback/refetch on failure. |
| Local filter/tab | Yes | Pure UI. |
| Join/Create/Transfer Team | No | Concurrency + hold; wait canonical success. |
| Check-in | No final assumption | Can show submitting; success after server. |
| Submit result/DQ/resolve dispute | No | Competitive authority. |
| Wallet/payment/payout | Never | Financial authority. |
| Profile cosmetic equip | Maybe | Only if endpoint semantics safe; rollback on conflict. |

## 27.4 Offline

If capture occurs while network is unavailable, keep bounded pending upload intent/file per privacy policy and retry; UI must not say “đã gửi” until server acknowledgement. Unknown response → query evidence status by capture intent/idempotency key before new submission.

Readiness/check-in/no-show deadlines use server time; cached readiness cannot authorize late response or DQ.

Persistent offline banner after meaningful loss; transient network hiccup may use subtle state.

Risky mutation disabled when definitely offline.

If response unknown after disconnect, query canonical state before allowing retry with new key.

Read-only cached content may display with stale marker; tournament/match deadline screen SHOULD attempt refresh frequently.

# 28. Client Security, Privacy, Analytics & Observability

## 28.1 Storage/security

Match Companion must not log overlay secrets into analytics. Evidence image is private temporary upload data and removed from local pending storage after acknowledged upload according retention policy.

Refresh/token secrets in flutter_secure_storage / secure web cookie/session architecture per auth contract.

Do not store game password (never requested), lobby secret long-term, raw KYC docs or sensitive payment details.

Redact secrets/PII from crash logs, analytics and screenshots used in support.

Operator/Admin routes use stricter session/MFA/step-up behaviors returned by backend.

## 28.2 Analytics

Analytics measures product behavior, never decides business state. Event names versioned; properties avoid private evidence, secrets and full payment details.

## 28.3 Client observability

| SIGNAL | FIELDS |
| --- | --- |
| API failure | screen_id, route, endpoint family, status/error_code, request_id, app_version. |
| Realtime | connect/disconnect/reconnect/gap/refetch; channel type, not secret payload. |
| Crash/render | screen_id, route, app/device version, anonymized context. |
| Performance | startup, route ready time, image load, long frame/jank sample. |
| Web ops | attention action latency, failed command with correlation/request id. |

PART VI - SCREEN / STATE HANDOFF

Chuẩn mô tả screen, form, UI states và ma trận tích hợp để dev không tự đoán.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

# 29. Screen Specification Standard & Registry

## 29.1 Required screen spec fields

| FIELD | REQUIRED CONTENT |
| --- | --- |
| Screen ID | Stable key: TOUR-002, MATCH-001... |
| Purpose | User problem / outcome. |
| Actors | Who can access. |
| Entry | Routes/deep links/source screens. |
| Data | Queries + required DTO fields. |
| Actions | Commands/capabilities. |
| Realtime | Channels/events/invalidation. |
| States | Loading/empty/error/forbidden/offline + domain variants. |
| Navigation | Success/cancel/back outcomes. |
| Analytics | View + meaningful actions. |
| Accessibility | Labels/focus/text scaling/screen reader notes. |
| Visual | Key component/asset/motion references. |

## 29.2 Example: TEAM-003 Team Selection

| FIELD | SPEC |
| --- | --- |
| Purpose | Chọn create/join team trong Queue đã chọn. |
| Data | Queue summary, current registration, candidate teams, can_join/access/capacity. |
| Primary actions | Create Team; Join eligible team. |
| Sort | Backend/default closest-to-full; current team pinned when applicable. |
| Realtime | Roster/team capacity update => invalidate/list update; version gap => refetch. |
| Errors | TEAM_FULL, TEAM_PASSWORD_INVALID, PLAYER_ALREADY_REGISTERED, PLAYER_SCHEDULE_CONFLICT, INSUFFICIENT_AVAILABLE_BALANCE, QUEUE_LOCKED. |
| Success | Navigate Team Room; refetch wallet/registration summary. |
| Visual | TeamCard variants; current capacity; lock icon for protected; full disabled. |
| OPERATOR_VERIFICATION_REQUIRED | Explain required verification; CTA to verification flow if available. |
| OPERATOR_QUALIFICATION_REQUIRED | Show missing Game/GameMode qualification; CTA Qualification Center. |
| OPERATOR_PROBATION_RESTRICTED | Explain opportunity requires higher trust tier; no workaround CTA. |
| OPERATOR_REVIEW_NOT_ELIGIBLE | Explain review is only for eligible completed participants. |
| OPERATOR_REVIEW_ALREADY_EXISTS | Open existing review instead of duplicate submit. |
| OPERATOR_REVIEW_WINDOW_CLOSED | Read-only review; edit action disabled with deadline explanation. |

## 29.3 Example: MATCH-001 Match Room

| FIELD | SPEC |
| --- | --- |
| Purpose | Single source of match actions/status for participant. |
| Queries | Match detail + participant capability + evidence metadata. |
| Realtime | match:{id}; result/dispute events; gap => refetch. |
| Actions | Ready/check-in if match-level; reveal lobby; submit result; open dispute depending capabilities. |
| Security | Lobby credential reveal gated; do not log/analytics. |
| State | PREPARING/READY/PLAYING/RESULT_PENDING/PROVISIONAL/DISPUTED/FINAL/CANCELLED. |
| Motion | READY/VS optional; victory only on FINAL. |
| Offline | Read stale marker; disable risky commands; on reconnect refetch. |

## 29.4 Example: OPR-002 Rate Operator

| FIELD | SPEC |
| --- | --- |
| Purpose | Participant rates actual completed Operator assignment after tournament. |
| Data | Operator public summary, assignment/tournament context, can_review/edit_deadline, existing review when editable. |
| Input | 1–5 stars required; comment optional; character limit from server/config. |
| Command | SubmitOperatorReview / EditOperatorReview. |
| Errors | OPERATOR_REVIEW_NOT_ELIGIBLE, OPERATOR_REVIEW_ALREADY_EXISTS, OPERATOR_REVIEW_WINDOW_CLOSED. |
| Success | Show published/under-review state; invalidate operator rating/reviews; no claim that rating directly sanctions Operator. |
| Safety | Report abusive review via moderation; public profile never reveals KYC/payout data. |

## 29.5 Example: PROFILE-001 Player Profile

| Area | Specification |
| --- | --- |
| Entry | Own profile from shell; public profile from leaderboard/team/tournament/deep link. |
| Canonical reads | GET /users/{id}/profile; career/tournament/prestige endpoints lazy-loaded where useful. |
| Primary state | Header + season + career + prestige + team + recent history; Operator card conditional. |
| Own actions | Edit, Privacy, Game Accounts, Equip Prestige, Settings. |
| Viewer actions | Follow/Friend, Message, Report, Block, Mute according to capability flags. |
| Error/empty | Private/deactivated/not found, no team, no history, no prestige, stale/reconnect. |

## 29.6 Example: PROFILE-004 Edit Profile

•  Load own editable DTO + ProfilePolicy. Do not infer max length/allowed characters from mock once backend connected.

•  Public-handle availability hint may be checked, but submit handles HANDLE_TAKEN race.

•  PATCH with expected version; PROFILE_VERSION_CONFLICT prompts refetch/merge rather than silently overwriting.

•  Avatar upload is two-step media reference flow where applicable; failed profile save does not pretend avatar changed.

•  After success invalidate own/public profile queries and render canonical response.

## 29.7 Example: COMP-001 Match Companion Overlay

Collapsed: one left-docked bubble. Expanded: vertical actions. Capture CTA uses server capability; after tap show processing then ✓ Đã gửi only after evidence complete + thread post ack. Post-match or in-game history uses the same label Chụp kết quả.

## 29.8 Example: OP-006 Check-in / No-show Review

Readiness summary is informational; actual attendance controls no-show review. Consequence preview is server-derived/read-only. Confirm requires reason/contact evidence and strong confirmation because it triggers FORFEIT/WALKOVER/refund/penalty.

## 29.9 Example: OP-011 BR Placement Editor

Query canonical entries/evidence/revision; rank permutation editor; save draft; submit provisional; validation maps duplicate/missing placement errors inline; FINAL only after server state.

# 30. Form, Validation, Upload & Confirmation Patterns

## 30.1 Form pattern

Validate format locally on blur/submit; show server business error at correct scope.

Disable duplicate submit while same command in flight; support idempotency key lifecycle.

Destructive/high-impact confirmation shows consequence, resource name, irreversible/financial effect.

Do not use confirmation dialog for every normal action; reserve for meaningful consequence.

## 30.2 Upload pattern

Manual file upload is fallback-only for match result evidence: Select file → validate → signed upload → finalize → scan/acceptance. Normal result evidence uses Match Companion capture → auto-upload → auto-post structured message without user file picker.

## 30.3 Sensitive reveal pattern

Lobby secret or similar credential uses explicit reveal/copy control, short-lived visibility, masked default, no push/analytics payload. Client may clear from memory when route/background changes where practical.

# 31. Loading, Empty, Error, Forbidden & Attention States

| STATE | DEFAULT PATTERN |
| --- | --- |
| Loading list | Skeleton matching layout; avoid full-screen spinner unless app bootstrap/blocking. |
| Processing command | Button progress + disable duplicate; keep context visible. |
| Empty | Meaningful explanation + next valid CTA. |
| Business conflict | Inline/banner/dialog depending scope; refetch if state conflict. |
| Forbidden | Explain access/eligibility without leaking hidden resource data. |
| Offline | Persistent connectivity indicator + disabled risky actions. |
| Reconnect/Sync | RECONNECTING -> SYNCING -> SYNCED; subtle when no user action needed. |
| Attention | Operator/Admin severity badge + deadline + owner/action. |

## 31.1 Empty-state copy examples

| SCREEN | COPY / CTA |
| --- | --- |
| Tournament Discovery | Chưa có giải phù hợp trong bộ lọc này. / Xóa bộ lọc hoặc xem tuần kế tiếp. |
| My Tournaments | Bạn chưa có giải đang hoạt động. / Khám phá giải. |
| CommunityTeam | Bạn chưa có đội cộng đồng. / Tạo đội hoặc tìm đội. |
| Event Hub | Hiện chưa có sự kiện đang mở. / Xem sự kiện sắp tới/lịch sử. |
| Leaderboard | BXH chưa đủ dữ liệu hoặc chưa mở. / Xem điều kiện tính hạng. |

# 32. Screen-to-API / State / Realtime Matrices

## 32.1 Critical player screens

| SCREEN | QUERY | COMMAND | REALTIME / INVALIDATION |
| --- | --- | --- | --- |
| TOUR-002 Detail | Tournament/Queue detail | Register/continue flow | tournament channel; refetch on state/version change |
| TEAM-003 Selection | Queue teams + registration | Create/Join | tournament/team updates invalidate list |
| TEAM-004 Team Room | Team detail | Leave/Transfer/Access change | team/tournament updates |
| TOUR-006 Tournament Room | Tournament/roster/bracket | Check-in/withdraw where allowed | tournament channel |
| MATCH-001 Match Room | Match detail | Result/evidence/dispute | match channel |
| WALLET-001 Wallet | Balances + tx history | Payment/withdraw only if enabled | user notification; refetch after financial event |
| EVENT-002 Event Detail | Campaign/progress/rewards | Claim if applicable | engagement/user invalidation |
| LB-002 Leaderboard | Definition + projection + my rank | None normally | periodic/refetch; finalization event |
| PROFILE-001 Profile | Profile/career/prestige | Equip cosmetic where allowed | user profile invalidation |
| OPR-001 Operator Profile | Operator public profile + reviews | Report review/profile where allowed | user/operator reputation invalidation |
| OPR-002 Rate Operator | Review eligibility/existing review | Submit/Edit Operator review | invalidate operator profile/reviews after ack |

## 32.2 Domain state visibility rules

| DOMAIN | SOURCE | CLIENT RULE |
| --- | --- | --- |
| Queue/Team | REST state + capability | No local phase calculation as authority. |
| Tournament/Match | REST + versioned realtime | Finality strictly uses backend state. |
| Wallet | REST ledger summary | Never derive balance from client transaction list alone. |
| Season/Event | REST definition/progress | Countdown uses server time offset. |
| Leaderboard | Projection/snapshot | Do not recompute rank locally. |
| Compliance | Server capability/gate | Client cannot enable hidden production feature. |

PART VII - QUALITY & DELIVERY

Testing, device/accessibility/performance verification, vertical slices, CI/review và Definition of Done.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## 32.3 Player Profile Screen/API Matrix

| Screen | Read | Mutation / realtime |
| --- | --- | --- |
| PROFILE-001 Profile | GET /users/{id}/profile | Follow/message/report/block/mute external modules; user/profile invalidation. |
| PROFILE-002 Career Stats | GET /users/{id}/career | Read-only; engagement/stat invalidation. |
| PROFILE-003 Prestige Collection | GET /users/{id}/prestige | PUT /users/me/prestige/equipped; PRESTIGE_EQUIPPED. |
| PROFILE-004 Edit Profile | GET/PATCH /users/me/profile | USER_PROFILE_UPDATED; moderation state refresh. |
| PROFILE-005 Privacy | GET own profile/settings; PUT /users/me/profile/privacy | PROFILE_VISIBILITY_UPDATED. |
| PROFILE-006 Tournament History | GET /users/{id}/tournaments | Read-only/paginated; canonical FINAL history. |

# 33. Frontend Test Strategy & Visual Regression

| LAYER | WHAT TO TEST |
| --- | --- |
| Unit | Formatters, mappers, reducers/version handling, validation helpers. |
| Widget/Component | State variants, actions, accessibility semantics. |
| Golden/Screenshot | TournamentCard, MatchCard, EventHero, Podium, PrestigeFrame, major screen shells. |
| Integration | Repository/provider/query + mocked/generated API contract. |
| E2E | Critical user flows against test backend. |
| Realtime/Failure | Disconnect/gap/refetch, duplicate tap, conflict, timeout. |
| Accessibility | Keyboard/focus/web; semantics/text scaling/mobile; contrast checks. |
| Visual regression | Representative device/breakpoint snapshots in CI/review. |

## 33.1 Required critical cases

T-3h readiness: NO_RESPONSE does not look like DQ; later check-in succeeds; Captain cannot confirm teammate.

Match Companion capture from post-match and from game history has same button/flow; evidence auto-posts into correct Match Thread and no manual upload screen appears.

PROVISIONAL bracket does not advance; FINAL animates winner connector/next slot and loser remains desaturated; FORFEIT/WALKOVER uses distinct labels.

K=1/K=2 team no-show consequence preview amounts match backend; Operator cannot edit; unpaid Player sees tournament restriction but can pay/appeal.

BR placement drag + keyboard alternative, duplicate/missing error, provisional/final podium.

Double tap Join => only one command in flight; eventual canonical state correct.

Team becomes full while dialog open => 409/business error mapped; list refetched.

Disconnect after submit with unknown response => canonical query before retry/new command.

PROVISIONAL result => no final victory/bracket advance styling.

Leaderboard season freezes => label FROZEN/FINAL correctly; reward not shown paid until entitlement/payout state.

Under-18/cash disabled => no paid CTA appears; no bypass hint.

VIP frame renders cleanly at smallest supported avatar size.

## 33.2 Player Profile Test Scenarios

•  Golden: own/public profile header at small/large avatar with no/Top1/Top2/Top3 frame; text scaling and reduced motion.

•  Widget: private fields absent, empty team/history/prestige states, Operator card conditional.

•  Integration: HANDLE_TAKEN, PROFILE_VERSION_CONFLICT, PROFILE_CONTENT_REJECTED, PRESTIGE_NOT_EQUIPPABLE.

•  E2E: edit profile → public view; change visibility → other account loses field; block → actions update; equip prestige → all profile surfaces refresh.

•  Security: own-profile cache/session payload never rendered after logout to another account.

# 34. Device Matrix, Accessibility & Performance Verification

| TARGET | MINIMUM QA |
| --- | --- |
| Android small/low-mid | 360dp-ish; text scaling; low memory; motion/perf. |
| Android mainstream | Representative mid-range device/emulator. |
| Large Android/tablet | Responsive layout, landscape where supported. |
| iPhone representative | Safe area, text, keyboard, deep links. |
| Web 1024 | Operator/Admin minimum dense layout. |
| Web 1280/1440+ | Standard/wide data grids and multi-panel views. |
| Keyboard/screen reader | Critical web admin/operator flows + mobile semantics spot/automated coverage. |

## 34.1 Performance verification

Match Companion bubble/capture on representative landscape Android devices: no sustained jank, minimal overlay footprint, no continuous recording, capture/upload feedback works across foreground game → overlay interaction.

Accessibility: sub-bubbles meet target size, icons have labels, expanded list usable without color-only state; placement editor has ↑/↓ alternative to drag.

Profile startup/route-ready time on reference device.

Record jank during Home, leaderboard scroll, Match Room transitions.

Measure image payload/cache hit on event/season-heavy surfaces.

Data grid with realistic large pages; server pagination.

Realtime burst test should not rebuild whole screen repeatedly.

# 35. Frontend Vertical Slice Plan

v2.5 extends FSL-05 with T-3h Readiness/Team-at-risk, FSL-06 with no-show/forfeit preview, FSL-07 with Match Companion capture-to-thread + bracket FINAL motion + BR Placement Editor, and FSL-08 with penalty obligation/restriction/profit breakdown surfaces.

| SLICE | FRONTEND SCOPE | EXIT |
| --- | --- | --- |
| FSL-00 Foundation | Flutter/Web bootstrap, generated client pipeline, design tokens/components, routing, auth shell, telemetry | Apps run; theme/component gallery; API mock/test env works. |
| FSL-01 Identity | Register/login/verify/rules/profile/game account | End-to-end auth + rule gate + secure session. |
| FSL-02 Discovery | Home, tournament discovery/detail, weekly schedule | Browse/filter/detail from real API. |
| FSL-03 Pricing & Registration Entry | Terms/prize/fee schedule + select slot | User understands commitment before team flow. |
| FSL-04 Team Formation | Create/join/password/team room/leave/transfer + holds | Concurrency/business errors handled; canonical state. |
| FSL-05 Lock & Tournament Room | Formation phases, lock, roster snapshot, bracket shell | T-3h/cancel/alternate states complete. |
| FSL-06 Operator & Check-in | Operator application/verification, qualification/probation/trust, dashboard/reputation, assignment + player individual check-in + public operator profile/review. | Apply→verify→qualify→probation; assignment works; completed participant can review once; reliability and rating render separately. |
| FSL-07 Match & Result | Match Room/lobby/result/evidence/provisional/dispute/final | Golden match flow + failure paths. |
| FSL-08 Wallet & Settlement | Wallet history/prize/refund/notifications; finance admin read views | Financial UX state-complete; no local authority. |
| FSL-09 Season & Stats | Season Hub, career/season stats | Season lifecycle rendering; stats provenance not client-calculated. |
| FSL-10 Dynamic Events | Event hub/detail/objective/reward renderer + admin builder | New campaign config renders without app code change. |
| FSL-11 Leaderboard & Prestige | Hall of Fame, top3 podium, my rank, VIP frame, profile history | Rewarded/nonrewarded board + finality states. |
| FSL-12 Season Reward & Compliance | Estimated/final pool, reward status, age/real-money states, admin gate | No misleading payout/compliance state. |
| FSL-13 Community P1 | CommunityTeam/social/recruitment/report surfaces as enabled | Does not interfere official tournament comms. |
| FSL-14 Hardening | Accessibility, performance, visual regression, offline/reconnect, release polish, review abuse/report UX, sensitive verification redaction | Alpha frontend exit criteria pass. |
| /operators/:id | OPR-001 | Public Operator profile |
| /tournaments/:id/operator-review | OPR-002 | Review eligible completed Operator |
| /operator/onboarding | OP-011 | Operator application/status |
| /operator/qualifications | OP-013 | Qualification center |
| /operator/reputation | OP-014 | Reliability/rating/reviews |

# 36. CI/CD, Design Review & Release Workflow

## 36.1 CI gates

Format/lint/typecheck/analyze.

Generated contract drift check.

Unit/widget/component tests.

Golden/visual regression for protected component set.

Build Player Android + web apps; iOS according CI environment when available.

Accessibility/static checks where automated.

## 36.2 Design review checklist

| AREA | REVIEW |
| --- | --- |
| Product | Correct actor/capability/state; no invented business rule. |
| UX | Primary action, empty/error/recovery, deadline clarity. |
| Visual | Token use, hierarchy, consistency, asset license/safe area. |
| Motion | Purposeful, reduced-motion, no delayed authority. |
| API | DTO/error/realtime mapping current. |
| Accessibility | Contrast, focus/semantics, text scaling, touch target. |
| Performance | Image size, rebuild/render behavior, data grid/list scale. |

# 37. Definition of Done & Handoff Checklist

## 37.1 Feature DoD

Match Companion feature proves platform capability/permission denied/degraded path, auto-upload/thread ack, unknown-response recovery and no secret/evidence leakage.

No-show/penalty UI proves readiness≠attendance, server-derived read-only amounts, restriction/pay/appeal states and correct FORFEIT/WALKOVER visual semantics.

Screen ID/spec and route defined.

Uses generated API/event/state contract; no duplicate business enum.

Permission/capability and domain state variants implemented.

Loading/success/empty/error/forbidden/offline/reconnect complete as applicable.

Design tokens/components used; no unexplained one-off styling.

Responsive + accessibility acceptance complete.

Analytics/telemetry contains no secret/PII leak.

Widget/component + integration/E2E tests appropriate; golden for visual-critical UI.

Backend conflict/failure paths tested.

Product/Design/Engineering review passed.

## 37.2 Handoff deliverables

Frontend delivery<br>├─ Player Mobile source<br>├─ Operator Web source<br>├─ Admin Web source<br>├─ generated API clients/types<br>├─ design tokens + component library<br>├─ asset registry + optimized assets<br>├─ screen/route/state matrices<br>├─ localization resources<br>├─ tests + golden baselines<br>└─ README/runbook/build/release notes

| DONE | Một screen đẹp nhưng thiếu error/offline/permission/API state không được xem là hoàn tất. Một screen đúng logic nhưng phá visual system/accessibility cũng không được xem là hoàn tất. |
| --- | --- |

APPENDICES

Registries dùng để code, design review, QA và integration mà không phải dò lại toàn bộ prose.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

# Appendix A. Design Token Baseline

| CATEGORY | TOKENS / BASELINE |
| --- | --- |
| Color | bg.canvas/surface/elevated; text.primary/secondary/muted; accent.primary/secondary; status.*; rank.1/2/3 |
| Spacing | 4/8/12/16/20/24/32/40/48 |
| Radius | 8/12/16/24/pill |
| Control | 40 compact / 48 standard / 56 emphasized |
| Motion | 100-180 micro / 180-280 standard / 300-450 emphasized / 700-1200 celebration |
| Typography | Display/H1/H2/H3/Body/Label/Numeric; tabular figures |
| Elevation | canvas < card < overlay < critical blocking |

# Appendix B. Player Mobile Screen Registry

| ID | SCREEN | PURPOSE |
| --- | --- | --- |
| AUTH-001 | Splash / Session Resolve | bootstrap auth/config; route user |
| AUTH-002 | Login | authenticate |
| AUTH-003 | Register | create account |
| AUTH-004 | Email Verification | verify email |
| AUTH-005 | Rule Acceptance | accept required rule version |
| GAME-001 | Game Accounts | list/add/edit game identities |
| HOME-001 | Home | next action + discovery + season/event snapshot |
| NOTIF-001 | Notifications | notification inbox |
| TOUR-001 | Tournament Discovery | browse/filter weekly tournaments |
| TOUR-002 | Tournament Detail | rules/fee/prize/schedule + CTA |
| TOUR-003 | Schedule Selection | choose time slot |
| TOUR-004 | My Tournaments | active/upcoming/history |
| TOUR-005 | Tournament Room | status/roster/bracket/announcements |
| TOUR-006 | Check-in | individual check-in status |
| TOUR-007 | Bracket | bracket graph/list |
| TEAM-001 | Team Choice | create/join/use eligible team |
| TEAM-002 | Create Team | team form |
| TEAM-003 | Team Selection | candidate teams list |
| TEAM-004 | Join Protected Team | password flow |
| TEAM-005 | Tournament Team Room | members/status/actions |
| TEAM-006 | Transfer Team | destination + atomic confirmation |
| MATCH-001 | Match Room | match state/actions |
| MATCH-002 | Lobby | credential reveal/host instructions |
| MATCH-003 | Submit Result | result form |
| MATCH-004 | Evidence Fallback | manual evidence only when Companion unavailable |
| MATCH-005 | Result Timeline | pending/provisional/dispute/final |
| MATCH-006 | Dispute | open/respond |
| MATCH-007 | Appeal | appeal window/status |
| WALLET-001 | Wallet Overview | available/held/pending |
| WALLET-002 | Transaction History | ledger-friendly user history |
| WALLET-003 | Transaction Detail | reference/status |
| SEASON-001 | Season Hub | season status/rank/event/reward |
| EVENT-001 | Event Hub | active/upcoming/archive |
| EVENT-002 | Event Detail | objectives/progress/rewards |
| EVENT-003 | Reward History | event/season entitlements |
| LB-001 | Leaderboard Discovery | definition filters |
| LB-002 | Leaderboard Detail | podium/list/my rank |
| LB-003 | Hall of Fame | past/final rankings |
| PROFILE-001 | Profile | identity/prestige/current stats |
| PROFILE-002 | Career Stats | career history |
| PROFILE-003 | Prestige Collection | frames/titles/badges |
| COMM-001 | Community Teams | persistent team discovery/list |
| COMM-002 | Community Team Detail | roster/achievements |
| COMM-003 | Recruitment/LFT | P1 |
| SAFE-001 | Report User/Content | structured safety report |
| SET-001 | Settings | account/privacy/notifications/security |
| OPR-001 | Operator Public Profile | verified/trusted badge, qualifications, reliability, rating/reviews |
| OPR-002 | Rate Operator | participant-only 1–5 star + optional comment |
| OPR-003 | Operator Reviews | browse/report public reviews and moderation state |
| TOUR-008 | Ready Confirmation | T-3h self readiness / issue response |
| COMP-001 | Match Companion Overlay | landscape bubble + capture/lobby/info/issue |
| MATCH-008 | Official Match Thread | structured evidence/result operations |
| WALLET-004 | Penalty Obligation | amount/status/pay/appeal + restriction reason |

## B.1 Player Profile Screens

| ID | Screen | Purpose |
| --- | --- | --- |
| PROFILE-001 | Profile | Public/own identity, season, career, prestige, team, recent history. |
| PROFILE-002 | Career Stats | Filtered long-term competitive statistics. |
| PROFILE-003 | Prestige Collection | Frames/titles/badges + equip action for owner. |
| PROFILE-004 | Edit Profile | Avatar, display name, public handle, bio. |
| PROFILE-005 | Profile Privacy | Approved field visibility + public preview. |
| PROFILE-006 | Tournament History | Paginated public/own FINAL tournament history. |

# Appendix C. Operator/Admin Screen Registry

| ID | SCREEN | PURPOSE |
| --- | --- | --- |
| OP-001 | Operator Dashboard | today/attention/opportunities |
| OP-002 | Availability | weekly/override availability |
| OP-003 | Assignments | list/history |
| OP-004 | Assignment Detail | confirm/decline/cancel/reliability context |
| OP-005 | Tournament Operations | roster/lobby/matches/attention |
| OP-006 | Check-in Board | participant states |
| OP-007 | Lobby Control | credentials/announcement |
| OP-008 | Match Attention | mismatch/evidence |
| OP-009 | Dispute Resolution | L1 decision |
| OP-010 | Completion/Handover | assignment completion |
| ADM-001 | Admin Dashboard | system/competition attention |
| ADM-002 | Games & Modes | game config/publisher profile |
| ADM-003 | Tournament Templates | template list/editor |
| ADM-004 | Pricing Plans | plan versions/validation |
| ADM-005 | Schedule Templates | recurrence/time blocks |
| ADM-006 | Schedule Calendar | slots/instances |
| ADM-007 | Instance Detail | capacity/approval/operator/lock |
| ADM-008 | Operator Assignment | candidate/replacement |
| ADM-009 | Moderation Cases | queue |
| ADM-010 | Moderation Case Detail | evidence/sanction/appeal |
| ADM-011 | Finance Dashboard | settlement/reconciliation |
| ADM-012 | Ledger Search | transactions |
| ADM-013 | Payout Attention | failed/pending |
| ADM-014 | Audit Explorer | audit log/diff |
| ADM-015 | Season Console | create/close/archive |
| ADM-016 | Event Builder | campaign/objective/reward |
| ADM-017 | Leaderboard Builder | metric/tie-break/theme/rewarded |
| ADM-018 | Season Reward Console | fund/finalization/allocation |
| ADM-019 | Compliance Dashboard | gates/evidence |
| ADM-020 | System Controls | kill switch/feature flags with audit |
| OP-011 | Operator Application | apply/status/rejection/reapply policy |
| OP-012 | Verification Status | identity/age/payout verification status |
| OP-013 | Qualification Center | game/mode qualification attempts + probation |
| OP-014 | Reputation & Reviews | reliability, rating, reviews, trust tier |
| ADM-021 | Operator Trust Console | applications, verification, qualifications, reliability/tier |
| ADM-022 | Operator Review Moderation | reported review evidence + hide/remove decisions |
| OP-011 | BR Placement Editor | rank/evidence/draft/provisional/correction |

# Appendix D. Component Registry

| NAMESPACE | COMPONENTS |
| --- | --- |
| DS-Action | Button, IconButton, SegmentedControl |
| DS-Input | TextField, Search, Select, Toggle, Checkbox, Date/Time |
| DS-Nav | TopBar, BottomNav, Sidebar, Tabs, Breadcrumb |
| DS-Feedback | Toast, InlineMessage, Dialog, BottomSheet, Skeleton, Empty/Error |
| DS-Identity | Avatar, TeamBadge, RankBadge, TitleChip |
| TOUR | TournamentCard, ScheduleSlotCard, QueueStatus, BracketMatch |
| TEAM | TeamCard, MemberRow, TeamAccessBadge |
| MATCH | MatchCard, VSHeader, LobbySecret, ResultStatus, EvidenceTile, DisputeTimeline |
| FIN | WalletBalance, TransactionRow, RewardAmount, SettlementStatus |
| ENG | SeasonHero, EventHero, ObjectiveCard, RewardCard |
| RANK | Podium, LeaderboardRow, YourRankDock, PrestigeFrame, LegacyBadge |
| OPS | AttentionCard, SeverityBadge, Timeline, AuditDiff, DataGrid, FilterBar |

## D.1 Player Profile Components

| Component | Contract |
| --- | --- |
| ProfileHero | Avatar/frame/name/handle/title/badges; own/viewer action variants. |
| SeasonSnapshotCard | Configured current-season rank/metrics. |
| CareerSummaryCard | Compact career metrics + route. |
| PrestigePreview | Equipped + owned preview, no fake entitlement. |
| TournamentHistoryCard | FINAL placement/team/date; privacy-safe. |
| GameAccountPublicChip | Alias + masked identifier only if public. |
| OperatorTrustCard | Safe Operator public trust summary. |

# Appendix E. Error-to-UX Mapping

| ERROR | UX | ACTION |
| --- | --- | --- |
| TEAM_FULL | Inline/team card refresh | Đội vừa đủ người; refresh candidates. |
| TEAM_PASSWORD_INVALID | Field error | Sai mật khẩu; retain non-secret form state, clear/allow retry. |
| PLAYER_ALREADY_REGISTERED | Conflict + navigate | Show current registration/team. |
| PLAYER_SCHEDULE_CONFLICT | Dialog/detail | Show conflict window + view schedule. |
| QUEUE_LOCKED | Banner + refetch | Registration phase changed. |
| INSUFFICIENT_AVAILABLE_BALANCE | Financial info/CTA if allowed | Do not imply bypass; show required/available. |
| RESULT_VERSION_CONFLICT | Refetch + timeline | Another result/update won race. |
| DISPUTE_WINDOW_CLOSED | Inline disabled | Show closed timestamp/status. |
| IDEMPOTENCY_KEY_REUSED | Technical-safe error | Generate new key only for genuinely new command; log request_id. |
| RATE_LIMITED | Countdown/backoff | Honor Retry-After. |
| FORBIDDEN | Forbidden state | No hidden resource detail. |
| SERVICE_UNAVAILABLE | Retry/attention | Preserve draft where safe. |

## E.1 Player Profile Error Mapping

| Error | UX |
| --- | --- |
| HANDLE_TAKEN | Inline handle error; keep form values and suggest retry/change. |
| PROFILE_VERSION_CONFLICT | Explain profile changed elsewhere; refetch and preserve safe local draft where possible. |
| PROFILE_CONTENT_REJECTED | Field-level moderation/validation message; no filter internals. |
| PROFILE_FIELD_PRIVATE | Do not show raw error to normal viewer; render hidden/absent state. |
| PRESTIGE_NOT_EQUIPPABLE | Refresh collection/entitlement and keep current equipped item. |

# Appendix F. Realtime-to-UI Mapping

| EVENT FAMILY | SURFACES | CLIENT ACTION |
| --- | --- | --- |
| TEAM_MEMBER_JOINED/LEFT | Team Room / Team Selection | Invalidate/refetch team/list; subtle roster animation. |
| TOURNAMENT_LOCKED | Tournament Detail/Room | Refetch; replace formation controls with locked state. |
| CHECKIN_OPENED | Home/Tournament Room | Show CTA + countdown. |
| MATCH_READY | Home/Match Room | High-priority notification + READY visual. |
| RESULT_PROVISIONAL | Match Room/Bracket | Show provisional timeline; do not final-advance bracket. |
| DISPUTE_OPENED | Match Room/Notifications | Attention state; refetch evidence/dispute. |
| RESULT_FINALIZED | Match/Bracket/Profile | Refetch match/bracket/stats; final visual. |
| TOURNAMENT_FINALIZED | Tournament/Profile/Wallet | Refetch placement/prize/stat surfaces. |
| EVENT_PROGRESS_UPDATED | Event Detail/Home | Update/invalidate progress; no business calculation. |
| LEADERBOARD_FINALIZED | Leaderboard/Season | Show FINAL badge; refetch rank/reward eligibility. |
| REWARD_GRANTED | Profile/Reward Center | Show entitlement; cash payout still separate state. |
| READINESS_REQUESTED/CONFIRMED | Tournament Room / Home / Operator | Show/update readiness; never infer attendance. |
| RESULT_EVIDENCE_POSTED | Match Thread / Operator | Append structured evidence card; refetch evidence if gap. |
| RESULT_RECAPTURE_REQUESTED | Match Thread / Companion | Show request + Chụp lại CTA. |
| TEAM_FORFEITED/MATCH_WALKOVER_FINALIZED | Bracket / Tournament Operations | Refetch bracket; render FORFEIT/WALKOVER; advance only canonical final. |
| PENALTY_OBLIGATION_CREATED/PAID | Wallet / Tournament CTA | Show due/restriction or clear after canonical capability refetch. |

## F.1 Player Profile Realtime / Invalidation

| Event | UI reaction |
| --- | --- |
| USER_PROFILE_UPDATED | Invalidate/refetch own/public profile where visible. |
| PROFILE_VISIBILITY_UPDATED | Immediately invalidate public view/cache; fail closed on unknown state. |
| PRESTIGE_EQUIPPED | Refresh avatar frame/title on Profile/Team/Match/Leaderboard surfaces. |
| PROFILE_CONTENT_MODERATION_CHANGED | Refresh affected field/state; show neutral pending/hidden copy. |

# Appendix G. Asset Registry & Image Specifications

| ID | ASSET | FORMAT/ASPECT | USE |
| --- | --- | --- | --- |
| ASSET-001 | Platform Logo | SVG + PNG fallbacks | Global |
| ASSET-002 | Default Avatar | 1:1 | Identity fallback |
| ASSET-003 | Tournament Placeholder | 16:9 | Tournament card fallback |
| ASSET-004 | Event Placeholder | 16:9 | Event fallback |
| ASSET-005 | Season Emblem | 1:1 transparent | Season identity |
| ASSET-006 | Season Hero | 2.4:1 + mobile crop | Season Hub |
| ASSET-007 | Rank #1 Frame | 1:1 transparent | Prestige |
| ASSET-008 | Rank #2 Frame | 1:1 transparent | Prestige |
| ASSET-009 | Rank #3 Frame | 1:1 transparent | Prestige |
| ASSET-010 | Legacy Badge Base | 1:1 transparent | Profile history |
| ASSET-011 | Empty Tournament | 4:3 | Empty state |
| ASSET-012 | Empty Event | 4:3 | Empty state |
| ASSET-013 | Victory Accent FX | Rive/Lottie optional | FINAL only; reduced-motion fallback |

# Appendix H. Route Registry

| ROUTE | PURPOSE |
| --- | --- |
| /login | Auth |
| /home | Player home |
| /tournaments | Discovery |
| /tournaments/:id | Tournament detail |
| /tournaments/:id/room | Tournament room |
| /teams/:id | Tournament team room |
| /matches/:id | Match room |
| /wallet | Wallet |
| /season/:id | Season hub |
| /events | Event hub |
| /events/:id | Event detail |
| /leaderboards | Leaderboard discovery |
| /leaderboards/:id | Leaderboard detail |
| /profile/:id | Profile |
| /community-teams/:id | CommunityTeam detail |

## H.1 Player Profile Routes

| Route | Screen |
| --- | --- |
| /profile/:userId | PROFILE-001 |
| /profile/:userId/career | PROFILE-002 |
| /profile/:userId/prestige | PROFILE-003 |
| /me/profile/edit | PROFILE-004 |
| /me/profile/privacy | PROFILE-005 |
| /profile/:userId/tournaments | PROFILE-006 |

# Appendix I. Analytics Event Registry

| EVENT | SAFE PROPERTIES |
| --- | --- |
| screen_view | screen_id, route |
| tournament_viewed | tournament_id, game_mode_id |
| schedule_slot_selected | slot_id |
| team_create_started | queue_id |
| team_join_attempted | queue_id, team_id; no password |
| team_join_succeeded | queue_id, team_id |
| checkin_started | tournament_id |
| match_room_opened | match_id |
| result_submit_started | match_id |
| event_opened | campaign_id |
| event_objective_viewed | campaign_id, objective_id |
| leaderboard_viewed | leaderboard_definition_id, scope |
| prestige_viewed | grant_type/rank; no private data |
| error_presented | screen_id, error_code, request_id |
| operator_application_submitted | operator onboarding |

| ANALYTICS PRIVACY | Never send team password, lobby credential, evidence content/URL, raw KYC, token, full payment/payout data or unrestricted free-text moderation content. |
| --- | --- |

## I.1 Player Profile Analytics

| Event | Safe properties |
| --- | --- |
| profile_viewed | viewer_mode=self\|other, entry_surface; no private field values. |
| profile_edit_started | entry_surface. |
| profile_edit_succeeded | changed_field_names only; no bio/name content. |
| profile_privacy_changed | field key + new visibility enum; no sensitive values. |
| prestige_equipped | prestige_type/id if non-sensitive public entitlement. |

# Appendix J. Acceptance Scenario Pack

| ID | SCENARIO | ACCEPTANCE |
| --- | --- | --- |
| J1 | New player | Register -> verify -> accept rules -> add GameAccount -> discover tournament. |
| J2 | Team join concurrency | Open team appears available, another user fills it, join returns conflict -> refresh -> choose alternate. |
| J3 | Atomic transfer | Transfer succeeds without visible hold release/recharge; failure leaves original team. |
| J4 | T-3h underfill | Tournament cancels -> holds release -> notification + alternate slot state. |
| J5 | Match finality | Matching submissions -> PROVISIONAL -> no dispute -> FINAL -> bracket updates. |
| J6 | Dispute | Mismatch -> dispute -> operator decision -> appeal status -> FINAL. |
| J7 | Offline uncertainty | Submit command loses connection -> app queries canonical state before retry. |
| J8 | Season/event | Final tournament emits progress/stat updates -> Season/Event UI refreshes without local calculation. |
| J9 | Leaderboard reward | Season freeze -> FINAL leaderboard -> top3 prestige + reward entitlement; frame visible in Profile/Match. |
| J10 | Compliance | Under-18 or disabled real-money capability -> paid/cash CTA absent/blocked with correct copy. |
| J11 | Operator scope | Operator assigned Tournament A cannot access Tournament B sensitive operations. |
| J12 | Admin event builder | Admin creates campaign using whitelisted capability -> preview -> publish -> player renderer shows campaign without app release. |
| J13 | Operator onboarding | Eligible User applies → verification → qualification → PROBATION; restricted opportunity explains requirement; completed assignments can promote tier. |
| J14 | Operator review | Only completed participant can rate once; duplicate/outsider blocked; rating+comment appears or enters moderation; low rating alone never shows sanction. |
| J15 | Operator public trust | Public profile shows safe badges/qualifications/reliability/rating; no identity document/payout data exposed. |
| J13 | T-3h readiness | Roster lock → readiness request; one member no-response then checks in; no false no-show. |
| J14 | Companion capture | Player captures post-match → auto-post to Match Thread; forgotten capture from game history uses same action/API. |
| J15 | Bracket result | Matching submissions provisional→final; winner advances with final animation; mismatch goes Operator L1. |
| J16 | Team no-show 2/5 | 3 present refunded; each no-show total liability=team fee; 50V surplus on 5×10V example; walkover canonical. |
| J17 | Penalty restriction | Insufficient V → obligation + tournament-only restriction; payment clears without full account lock. |
| J18 | BR single session | Evidence thread + placement editor → provisional → dispute/correction → final podium/list. |

## J.1 Player Profile Acceptance Scenarios

•  Own profile shows edit/privacy/game-account/equip actions; another user never sees owner-only actions.

•  Private GameAccount/history field disappears for viewer after privacy update without app restart.

•  Two users attempt same handle: losing client receives inline HANDLE_TAKEN and keeps other form fields.

•  Top #1 frame equipped from collection updates Profile, Team, Match and Leaderboard avatar presentations after acknowledgement/invalidation.

•  Blocked user cannot message/follow or recover private profile fields through deep link; mandatory official match communication remains available.

•  Operator-capable player profile shows trust card but never raw KYC/payout identifiers.

# Final Delivery Principle

Frontend v2.5 được xem là sẵn sàng triển khai khi design system, screen registry, contract generation và vertical slice FSL-00 cùng chạy. Không bắt đầu bằng việc vẽ/coding hàng chục màn hình độc lập trước khi nền tảng token/component/state/API được dựng.

| BASELINE | Dev_Frontend_Work_Package_v2.5 là frontend engineering + product design source of execution đi cùng System Specification v2.5 và Backend Work Package v2.5. Mọi thay đổi business rule phải quay về contract nguồn. |
| --- | --- |
