# CCR-014 — Privileged admin and unconfigured provider boundary

Status: draft-local / System v2.5, 21/10/2026. No production rollout, real grant, provider enrollment or existing migration rewrite.

- Reuse independent Identity staff MFA: SEASON_MANAGEMENT for Event administration; FINANCE for Compliance/Publisher/Tax/SeasonReward/Payout. These are explicit global local capabilities, not per-resource delegated roles. Rules Admin, reviewer, ordinary Player and unrelated staff do not inherit them. Revalidate account/session/grant/proof inside transaction.
- Supported authoring commands (Event template/campaign/publish/activate/end; Compliance evidence/gate-disable and publisher metadata) require Idempotency-Key, strict bounded DTOs, owned-resource existence/state locks and sanitized audit in the same transaction. Replay rechecks staff; no client authority claims. Campaign activation requires PUBLISHED/SCHEDULED (or PAUSED) and cannot reactivate expired definitions.
- New errors: PAYMENT_PROVIDER_NOT_CONFIGURED (503), CANONICAL_SOURCE_REQUIRED (422). No runtime mock/provider-success fallback. REAL_MONEY_ENTRY/PAYOUT always OFF in this local baseline, even if database rows or environment say enabled; checklist never reports launchable.
- The current evaluate-progress endpoint accepts client event/subject/delta claims, not a committed canonical event. Reject even for staff until a reviewed consumer/source port is implemented. Existing progress rows lack that provenance; claims also fail closed instead of converting unknown progress to entitlements.
- Seasonal fund estimate/grant, Tax assessment creation and QueueTerms publication lack reviewed owner-domain source/financial snapshot provenance. Require staff first, then fail closed CANONICAL_SOURCE_REQUIRED without effects. Keep safe reads separate. Do not add an override/fake-source enable switch. This intentionally suspends unsafe local positive flows, rather than claiming they are fully implemented.
- Remove fake payout implementation (random provider TX + COMPLETED insert) and webhook UPDATE shortcut. Payout requires FINANCE before rejecting unconfigured provider; supplied DOB/user/amount is never treated as verification. No provider chosen: no HTTP/SDK call, attempt/entitlement/ledger mutation, status replay, or activation by secret/env. Webhook has no caller-supplied secret argument. Controller uses original raw bytes if available; no JSON.stringify reconstruction or fallback test secret; still rejects until reviewed provider adapter/signature/replay/amount/state contract exists.
- Machine-readable draft extends existing endpoints only, no public role grant/config/activation endpoint. Guarded HTTP surfaces set no-store, rate-limit, reject unknown query/body fields, and use standard success/data/meta. These controls do not certify all Event/Season/Compliance business semantics.
- Test real PostgreSQL/runtime role/Redis/HTTP with explicit fixture staff only in *_test: Player/wrong capability/missing or stale MFA/revoked staff forbidden; valid staff create/publish/activate/end and replay; malformed/claim injection rejected, audit failure rolls back all writes/key. Provider and canonical-source gates produce no effects even with spoofed configuration/signed payloads. No migration into persistent tournament in this change.

## Local implementation / verification — 21/10/2026

[Machine-readable draft](local-privileged-admin.json) · [Regression script](../../../scripts/local-privileged-admin-integration.test.mjs).

| Surface | Local behavior |
| --- | --- |
| Event template/campaign create, publish/activate/end | SEASON_MANAGEMENT + fresh staff MFA; strict bounded DTO; Idempotency-Key; existing template/season; locked state/window; audit/key/effects atomic |
| Compliance private reads, gate metadata/disable, publisher metadata | FINANCE + fresh staff MFA; authoring key/strict DTO; approval reference/version; audit stores evidence-reference hash, not raw reference |
| REAL_MONEY_ENTRY / REAL_MONEY_PAYOUT | Cannot enable through API; runtime guard unconditionally denies, checklist always NO-GO even with empty/owner-spoofed green DB rows |
| Client progress evaluation and reward claim | CANONICAL_SOURCE_REQUIRED; no canonical progress consumer/provenance yet; old progress cannot mint new rewards through these routes |
| Seasonal fund estimate/grant, tax assessment creation, QueueTerms publication | FINANCE first, then CANONICAL_SOURCE_REQUIRED; no revenue override, tax/prize/terms assertion or grant from unproven client data |
| Payout / webhook | No fake implementation; PAYMENT_PROVIDER_NOT_CONFIGURED; no provider request, payout attempt/status update or return of an old simulated success |

Raw webhook bytes are enabled in API bootstrap and passed unchanged to the unavailable-provider boundary. There is no generic HMAC helper/caller-supplied secret fallback or JSON.stringify reconstruction. A future provider adapter must specify its own verified raw signature, replay ID, expected entitlement/amount/currency/state and live verification source; this change does not claim to implement those controls.

Suspended legacy endpoints reject all attempted writes; they are not working positive flows. Supported authoring commands enforce strict input. Existing self-scoped Event reads and prestige reads are unchanged; profile/privacy and full Event/Season business invariants remain separate review gates. No new delegated/per-event staff permission model is claimed.

Verification:

- `npm test`: **138 Node tests**, no skip: 113 API + 13 contract + 5 migration-runner + 5 Worker + 2 Realtime.
- Workspace typecheck and API build pass; OpenAPI lint valid, with 3 pre-existing example-server warnings in bootstrap/INT drafts.
- Isolated PostgreSQL 18 foundation suite and Operator onboarding/qualification suite pass; assignment **28/28** and prior rollout audit **21/21** subcases pass again.
- New privileged-admin PG/HTTP suite **15/15** subcases passes (TAP includes parent as a 16th test). It exercises real Redis, staff enrollment fixtures/MFA, valid authoring, forbidden access, field injection, replay, audit rollback, time/state guards, source gates, unchanged database counts and exact raw webhook bytes.
- First run failed because local Redis was stopped; Docker Desktop/only Redis service were started and all relevant suites rerun. No rate-limit/auth guard was disabled to make tests pass.
- No new migration, no modification to persistent `tournament`, no real staff grant, no configured/paid provider, no Flutter/UI/provider E2E or remote CI certification. Test clusters stop in finally; temporary artifacts retained.

Run after local Redis is ready:

```powershell
$env:RUN_LOCAL_PRIVILEGED_ADMIN_INTEGRATION='1'
$env:RUN_LOCAL_ASSIGNMENT_INTEGRATION='1'
$env:RUN_LOCAL_SLICES_ROLLOUT_AUDIT='1'
$env:RUN_LOCAL_OPERATOR_INTEGRATION='1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Remaining: reviewed canonical registration/GameAccount/QueueTerms ports and snapshots; ledger-scoped SeasonalReward/Tax/entitlement sources; canonical Event consumer/dedup; provider selection/integration; Profile/privacy; v2.5 readiness/no-show/Companion/BR/penalty. Historical simulated records, if any, are not deleted/reconciled automatically and must not be treated as real provider receipts. No rollout approval follows from these local tests.
