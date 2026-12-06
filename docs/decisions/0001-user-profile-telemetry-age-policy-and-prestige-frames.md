# ADR-0001: Extended User Profile Telemetry, Age Policy 15+, Prestige Avatar Frame Catalog & Admin Operations Consoles

- **Date:** 2026-12-02
- **Status:** Accepted (Local Implementation Complete; Persistent DB Migration Pending Rollout Approval)
- **Scope:** `identity`, `wallet`, `engagement`, `team`, `notification`, `apps/api`, `apps/admin_web`, `database/migrations`
- **Related Contracts & Spec:** [System Specification v2.5](../Tournament_Platform_System_Specification_v2.5.md) (§2.2, §7.7, §22, §30–31), [Admin Web Data Contract](../ADMIN_WEB_DATA_CONTRACT_AND_INTEGRATION.md)

---

## 1. Context

During production-readiness hardening of **Admin Web (`apps/admin_web`)** and **Identity/Engagement APIs (`apps/api`)**, four operational gaps emerged against the baseline v2.5 schema:

1. **Age Policy & Display**: Vietnam banking & eKYC realities allow users aged **15–17** to hold personal bank accounts with limits (not just `18+`), while users under `15` remain in Free Honorable Mode. Displaying `< 18` or `≥ 18` range markers on individual profiles was ambiguous compared to computing exact age from Date of Birth.
2. **Operational Profile Completeness**: Admin support, anti-fraud, and UGC moderation require verifiable DB-backed fields (`date_of_birth`, `phone`, `public_handle`, `avatar_url`, `bio`, `ugc_status`), automatic login telemetry (`ip_address`, `device_name`, `user_agent`, `last_seen_at`), and user-entered payout bank accounts (`wallet.payout_account`).
3. **Prestige Avatar Frame Architecture**: Existing `engagement.seasonal_frame_grant` only stored an unconstrained `frame_key TEXT` restricted to seasonal Top 1–3 ranks, with no master catalog table, no frameless baseline semantics, no Event Engine `FRAME` reward type, and no zero-deploy CDN asset mechanism for adding seasonal/event frames without app store rebuilds.
4. **Admin Consoles for Scale**: Managing 1,000+ to 50,000+ players, operators, RBAC admins, tournament teams, communications broadcasts, and support tickets required server-paginated endpoints and strictly separated console sub-tabs.

---

## 2. Decisions

### 2.1 Exact DOB Age Calculation & 3-Tier Age Policy
- Store `date_of_birth DATE` on `identity.user_account` (migration `0049`).
- Compute and display the user's exact age dynamically from `date_of_birth` without `<`, `>`, or `≥` symbols on user rows/profiles.
- Policy tiers:
  - **Under 15 (`UNDER_15`)**: Free Honorable Mode (*Chế độ Danh dự*), payout withdrawal locked.
  - **15–17 (`AGE_15_17`)**: Eligible to register personal bank account with limits after eKYC verification.
  - **18+ (`ADULT_18_PLUS`)**: Full tournament & payout eligibility (subject to production real-money launch gates).

### 2.2 User Profile Fields, Auto-Captured Session Telemetry & Admin Visibility
- **Migration [`0049_user_profile_and_session_telemetry.sql`](../../database/migrations/0049_user_profile_and_session_telemetry.sql)**:
  - Extends `identity.user_account` with `date_of_birth`, `phone`, `phone_verified_at`, `public_handle`, `avatar_url`, `bio`, `ugc_status` (`APPROVED` | `PENDING_REVIEW` | `HIDDEN`), and `created_at`.
  - Extends `identity.session` with `ip_address`, `device_name`, `user_agent`, and `last_seen_at` automatically captured by `LocalAuthController` / `LocalAuthService` on login and session refresh (using `SAVEPOINT` fallback so unmigrated databases do not break).
  - Adds `wallet.payout_account` (`bank_code`, `account_holder_name`, `account_number`, `verified_at`) for user-submitted payout accounts via `PATCH /api/v1/users/me/profile`.
- **Admin Visibility Rule**: Authenticated privileged Admin views (`GET /api/v1/admin/accounts/:id/profile` and Admin Web) display full unmasked phone numbers and bank account numbers for operational verification and support; public/player-facing profile DTOs MUST remain redacted per Spec v2.5 privacy rules.

### 2.3 Master Prestige Avatar Frame Catalog, Frameless Baseline & Zero-Deploy CDN
- **Migration [`0050_avatar_frame_catalog.sql`](../../database/migrations/0050_avatar_frame_catalog.sql)**:
  - **`engagement.avatar_frame_catalog`**: Master catalog defining `frame_key`, `display_name`, `subtitle`, `description`, `rarity` (`COMMON`, `RARE`, `EPIC`, `LEGENDARY`, `ARBITER`, `MYTHIC`, `SOVEREIGN`), `source_type` (`DEFAULT`, `SEASON_RANK`, `EVENT_REWARD`, `VERIFIED_PARTNER`, `ADMIN_HONOR`, `OPERATOR_OFFICIAL`, `STAFF_OFFICIAL`), `visual_preset` (10 built-in presets including a full **4-tier Operator/Arbiter progression ladder**: `TVP_ARBITER_INITIATE` (`OP1` / Probation), `TVP_ARBITER_BRONZE` (`OP2` / Bronze), `TVP_ARBITER_GUARDIAN` (`OP` / Silver), and `TVP_ARBITER_GRANDMASTER` (`OP★` / Gold, max supply 30)), `brand_seal_text`, `effect_config` (JSONB including structured `unlockCriteria[]` & `arbiterTier`), `is_limited`, `max_supply`, `is_purchasable = FALSE` (enforcing Spec §22.2 non-purchasable prestige invariant), plus zero-deploy CDN columns `asset_type`, `asset_url`, `duration_policy`, and `default_duration_days`.
  - **`engagement.user_frame_grant`**: Unified ownership ledger supporting permanent (`valid_until IS NULL`) and time-limited (`valid_until IS NOT NULL`) grants across Seasonal Ranks (90-day next-season validity per Spec §22.2), Event Rewards, Verified Partners (TVP Verified Icon), Admin Honor, Official Operators (`OPERATOR_OFFICIAL` → `TVP_ARBITER_GUARDIAN`), and Official Staff (`STAFF_OFFICIAL` → `TVP_SOVEREIGN_SEAL`), with revocation tracking (`revoked_by`, `revoked_at`, `revoke_reason`).
  - **`identity.user_account.equipped_frame_key`**: Nullable FK to `engagement.avatar_frame_catalog(frame_key)`. **`NULL` represents the Frameless Baseline** (plain circular avatar with subtle 1px edge, zero ornaments or effects) so earned/granted prestige frames stand out visually.
  - **Dynamic Event Engine Integration**: Extends `engagement.event_reward.reward_type` CHECK constraint and `EventRewardType` to accept `'FRAME'` (referencing `frame_key` via `cosmetic_key`).

### 2.4 Admin API & Console Surfaces
- New NestJS controllers registered in `apps/api/src/app.module.ts` under `PrivilegedSurfaceInterceptor`:
  - `AdminAccountsController` (`/api/v1/admin/accounts*`): Server-side pagination, composed profile read, status/role updates, HR internal staff provisioning (`POST /api/v1/admin/accounts/staff-provision` strictly separated from Player/Operator accounts, plus Offboarding lock & `identity.local_staff.revoked_at` sync), force logout, UGC moderation (`ugc-status`).
  - `LocalOperatorController` (`/api/v1/admin/operator/applications*`) + `OperatorTrustConsole.tsx`: Dedicated Player → Operator Onboarding Approval Queue displaying only system-eligible applicants (age ≥ 18 from DOB, Fair-Play ≥ 90%, zero penalty debt/sanctions, signed `OPERATOR_CODE_OF_CONDUCT`) with a **PDPD-safe Digital Identity Declaration Card** (manual structured CCCD-style fields + payout bank cross-check, zero raw CCCD image capture/storage per Spec v2.5 §41) and automatic `TVP_ARBITER_INITIATE` (`OP1`) frame grant on approval.
  - `AdminTeamsController` (`/api/v1/admin/teams*`): Paginated `TournamentTeam` listing, status transition, captain reassignment.
  - `AdminAvatarFramesController` (`/api/v1/admin/frames*`): Catalog list/upsert, supply-checked grant with duration policy, revocation to frameless (`NULL`), active holders list.
  - `AdminCommsSupportController` (`/api/v1/admin/notifications/broadcasts`, `/api/v1/admin/support/tickets*`).
  - `AdminWithdrawalAuditController` (`/api/v1/admin/finance/withdrawals*`, `/api/v1/admin/finance/deposits*`, `/api/v1/admin/finance/adjustments/compensate`): Withdrawal anti-tamper audit plus 24-hour SLA manual V-deposit verification with server-side duplicate bank FT/Ref anti-double-credit blocking (`409 ConflictException`) and balanced `DEPOSIT_TOPUP_CREDIT` ledger entry generation.
  - `AdminAuditLogsController` (`/api/v1/admin/audit-logs`): Cross-module read-only explorer over immutable `audit.audit_log` joined with `identity.user_account`, with module classification (`FINANCE`, `ACCOUNTS`, `OPERATORS`, `MODERATION`, `FRAMES`, `COMPLIANCE`, `SYSTEM`), full-text search, and client-side CSV/JSON export in `ComplianceConsole.tsx`.
  - `AdminAssistantController` & `MikaLlmService` (`/api/v1/admin/assistant/{config,test-connection,chat,execute-action}`): Multi-provider BYOK executive operations secretary (**Mika**) supporting `LOCAL_BUILTIN`, `GEMINI`, `OPENAI`, `ANTHROPIC`, and `OPENAI_COMPATIBLE` with server-side `AES-256-GCM` API-key encryption, PII-free operational snapshot injection, real-time circadian care UI (`MikaSecretaryWidget.tsx`), and strict human-in-the-loop permission gating (`confirmedByAdmin: true`, logged with `assistedBy: 'MIKA_AI_SECRETARY'`).
  - `AdminPricingPlanController` (`/api/v1/admin/tournaments/pricing-plans*`).

---

## 3. Consequences & Rollout Constraints

- **Backward Compatibility**: All backend queries touching `0049` and `0050` columns wrap reads in PostgreSQL `SAVEPOINT` blocks so older local schemas degrade gracefully without 500 errors.
- **Zero-Deploy Extensibility**: Future seasonal or event frames using CDN `asset_url` (`IMAGE_OVERLAY` / `SVG_URL` / `LOTTIE_JSON` / `RIVE_ANIM`) can be published via `POST /api/v1/admin/frames` without rebuilding Admin Web, Operator Web, or Player Mobile, falling back cleanly to `visual_preset` if CDN loading fails.
- **Production Gates Preserved**: Real-money payout gates, external KYC/bank provider verification, and persistent database migration rollout remain gated and unaffected.

