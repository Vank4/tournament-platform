# Local Operator onboarding — v2.3

Backend-only development implementation, CCR-011. This is not full Operator activation or production staff RBAC. Admin UI testing remains deferred.

Update 2026-10-15: [CCR-012 implementation](local-operator-qualification.md) adds persisted scoped qualification, policy-management API and explicit reviewer enrollment/permission replacement/revocation CLI. Historical pending notes below describe CCR-011 delivery; real verification, activation and production staff workflows still remain pending.

## Implemented routes

All routes are under `/api/v1`, local Auth opt-in only, Bearer session, Redis rate limit and `Cache-Control: no-store`. Unknown query parameters are rejected. Owner comes from the verified session, never client `user_id`.

| Route | Boundary |
| --- | --- |
| `POST /operator/applications` | Empty `{}` + Idempotency-Key; ACTIVE account, current COMMUNITY_RULES and OPERATOR_CODE_OF_CONDUCT; no suspended/revoked Operator profile |
| `GET /operator/me/application` | Latest own application or null; safe rejection reason private to applicant |
| `GET /operator/me/profile` | Separate profile status, trust tier and onboarding; absent profile stays null |
| `POST /operator/me/application/withdraw` | `{expected_revision}` + Idempotency-Key; own pending application only; RESTRICTED may recover but banned/suspended/revoked sessions cannot |
| `POST /admin/operator/auth/step-up` | `{code}`; separately provisioned Operator reviewer, ACTIVE and fresh TOTP; monotonic counter prevents reuse |
| `GET /admin/operator/applications` | Separate reviewer capability + fresh session MFA; latest 100, no raw contact/KYC |
| `POST /admin/operator/applications/{id}/review` | `{action,reason,expected_revision}` + Idempotency-Key; separate reviewer/MFA, cannot self-review |

Application: SUBMITTED → UNDER_REVIEW → APPROVED / REJECTED; applicant can withdraw while pending. DRAFT is reserved in schema, no draft endpoint yet. WITHDRAWN stays in application history; onboarding maps to NOT_APPLIED because System v2.3 does not define onboarding WITHDRAWN. Reapply after rejection/withdrawal needs an explicit current immutable sandbox policy.

Approval checks candidate verification, ACTIVE account, latest Operator rules and profile status again within the decision transaction. A current onboarding policy is mandatory. Required verification flags lead to VERIFICATION_REQUIRED; otherwise QUALIFICATION_REQUIRED. **APPROVED never creates ACTIVE profile, trust tier, qualification, assignment or payout rights.** `can_receive_assignments` is always false in this local implementation.

## Database and privacy

Migration 0011 adds application/history/immutable policy and independent reviewer/MFA tables. It seeds no reviewer, user, Operator profile or policy. Runtime cannot mint reviewer grants, insert profiles or update their status/tier, or modify onboarding policies. Reviewer provisioning and Admin policy management are still pending; only isolated integration fixtures enroll reviewers. Do not reuse `admin:bootstrap-local`: that command grants Rules authoring, not Operator review.

Critical mutations share one authorized transaction with idempotency, revision checks, decision history, sanitized Audit and outcome Outbox. Identity locks are sorted before a reviewer acts on another user. A failure writing Audit or Outbox rolls back decision/application/key. Decision reason is bounded private text; Audit stores its hash, never raw reason, KYC, payout information, email or credentials.

Submitted/approved/rejected events use the existing draft local Outbox adapter only. Event transport remains disabled and published API/event contracts are not frozen by this delivery. No new verification provider or KYC field is collected.

## Additional v2.3 policy groundwork

Pure domain guards, with unit tests but **not integrated into real assignments/reviews yet**:

- Assignment checks status, scoped Game/GameMode/rule qualification and expiry, verification flags, trust/reliability policy, probation restrictions, full availability window, conflicts and participation in one's own tournament. Admin cannot bypass hard eligibility.
- Review requires completed tournament/assignment, eligible participant roster and actual Operator; rating 1–5, unique review and configured edit window.
- Reputation uses supplied versioned weights, rating weight at most 10% and minimum-review confidence. Player stars/count remain separate from system reliability. Low rating never produces automatic sanctions. No policy weights or trust promotions are silently seeded.

Actual verification/age/payout adapters, qualification catalog/attempts, assignment scheduling, review persistence/moderation, reputation projector/promotions, public profile, reviewer enrollment and policy-management API remain pending. These require the actual GameMode/Tournament/Assignment owners and reviewed privacy/contracts; no fake canonical business records stand in for them.

## Verification

Run from repository root with local Redis available:

```powershell
$env:RUN_LOCAL_AUTH_INTEGRATION='1'
$env:RUN_LOCAL_GAME_ACCOUNT_INTEGRATION='1'
$env:RUN_LOCAL_WALLET_INTEGRATION='1'
$env:RUN_LOCAL_OPERATOR_INTEGRATION='1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Runner creates a loopback-only temporary PostgreSQL cluster and `tournament_test`, applies migrations, executes five real integration suites, then stops its own cluster. Artifacts are retained. Never point fixture tests at `tournament`; suites reject a database name not ending in `_test`. No Admin/browser test runs unless explicitly opted in separately.

Evidence: application ownership/injection checks, duplicate submission, distinct Rules Admin/Operator reviewer permissions, missing/replayed/expired MFA, self-review denial, stale revisions/key conflicts, policy absence, new rule acceptance, restricted/suspended profile guards, approval without activation, reject/reapply/withdraw, concurrent withdrawal, Audit/Outbox rollback, immutable decisions and runtime privilege denial.

Contract: [CCR-011](../api/proposals/CCR-011-local-operator-onboarding.md), [draft OpenAPI](../api/proposals/local-operator-onboarding.yaml). Current project snapshot: [backend progress](../backend-progress.md).
