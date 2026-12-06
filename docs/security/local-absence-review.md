# Critical notification evidence & absence review

System v2.5 · [CCR-023](../api/proposals/CCR-023-no-show-review.md) · [OpenAPI](../api/proposals/local-absence-review.json). Local only. User confirmed on **26/10/2026**: no push provider/configuration yet, keep safe gates closed. **Not completion of all five no-show/finance/rollout work items.**

## Implemented authority and evidence

Optional `no_show_review_policy` is authored in the existing reviewed registration policy API, independently approved, published as `no_show_review` and accepted before commitment. Requires attendance policy; no retrofit of old terms:

```json
{
  "policy_version": "review-v1",
  "critical_channels": ["IN_APP", "PUSH"],
  "review_mode": "ASSIGNED_OPERATOR_INDEPENDENT_STAFF"
}
```

Trusted due command checks original closes/grace/roster/session-independent facts, locks sorted recipient identities then instance, and ignores present/terminal/expired participants. One semantic intent per instance/member/channel. Notification owner port persists actual private IN_APP inbox + immutable DELIVERED attempt; this means stored inbox, not read/device/game presence. PUSH records FAILED / PUSH_NOT_CONFIGURED; no transport is called and no success can be forged. SQL explicitly refuses DELIVERED for unintegrated PUSH. Intent/delivery/failure and redacted Audit/outbox are transactional. Failure rolls back local effects; retry cannot duplicate inbox/attempts. No notification table UPDATE privilege was granted to enable locking; source instance lock serializes append-only facts.

Independent review records classification, private rationale and hash of original terms/policy, attendance, ordered contacts and delivery evidence. Proposal itself grants nothing. Staff confirm requires TOURNAMENT_OPERATIONS + fresh MFA, nonparticipant, different from proposer, current proposer assignment/profile/sanction eligibility, unchanged latest evidence and original grace expired. All mutation authority is rechecked before idempotent receipt replay. Confirmed decisive classifications are immutable; UNRESOLVED cannot be confirmed and needs a newer reviewed proposal. Superseded/stale review conflicts. No appeal/waiver or reclassification of an already confirmed decision is silently inferred.

PLAYER_FAULT additionally requires all original critical channels DELIVERED in grace, three correctly spaced contacts **after** latest required channel delivery, still absent and an explicit independent human decision. With no PUSH integration, confirmation is blocked. EXCUSED/SYSTEM_FAULT/GAME_PROVIDER_FAULT confirmations do not create penalties. Every receipt explicitly has `financial_effects_authorized:false` and `result_effects_authorized:false`.

## APIs and privacy

All routes under `/api/v1`; Bearer, no-store, IP/actor limits; mutations require Idempotency-Key. Strict bodies/queries. No supplied user/actor/time/money/provider-success fields.

| Route | Permission / content |
| --- | --- |
| GET `/users/me/critical-notifications?cursor=&limit=` | Own inbox only, optional UUID cursor and limit 1..50; constant safe text + source refs. No request field can mark delivery success. |
| GET `/operator/tournaments/instances/{id}/absence-evidence/{roster}` | Current assigned Operator only; private contact notes and transport facts, hashed canonical snapshot; access audited without notes. |
| GET `/operator/tournaments/instances/{id}/absence-reviews` | Current assigned Operator, latest 50 redacted review receipts and `more`. |
| POST same `/absence-reviews` | `{roster_member_id, classification, rationale}`. Five baseline classifications, single-line NFC rationale <=1024. |
| GET `/admin/tournaments/instances/{id}/absence-reviews/{review}` | Independent nonparticipant staff + fresh MFA; private snapshot/rationale, audited access. |
| POST same review `/confirm` | `{evidence_hash}`; source/authority/CAS/transport guards; no monetary/result consequence. |

Private evidence is allowed only in the two evidence-read surfaces above and private Tournament storage. Never log it or store it in generic idempotent receipt/Audit/outbox/push previews. SDK/Swagger describe this local scope, not production approval. Admin/Operator UI wiring is still separate.

Read/list receipts expose current `confirmed:boolean`; proposal/idempotency receipts are historical. Refetch the authorized read/list after confirming. Even `confirmed:true` does not grant Result or Wallet authority; both effect flags remain false.

## Jobs, testing and remaining work

`runDueBatch` is bounded to 20 due instances, sequential owner application commands, sanitized failures and no automatic decision. Explicit one-shot runner **only accepts local runtime `*_test` databases**, not persistent `tournament`:

```powershell
npm.cmd run run:local-critical-notifications -- --confirm-local-notifications
```

Requires deliberate local test configuration and database already provisioned by the backend owner. Does not migrate, seed, grant roles, start listeners or call paid services. No production/always-on timer or external worker transport is activated. The command reports job counts and the still-closed gates, never evidence/secrets. Do not change database URLs simply to make this command pass; use disposable test infrastructure.

Regression uses `RUN_LOCAL_REVIEWED_REGISTRATION=1` with `scripts/test-isolated-postgres.ps1`, migration **0032** on temporary 55432 only. See [current verified counts](../backend-progress.md). Tests distinguish rollback/retry, true inbox, failed PUSH, DB rejection of forged success, contact privacy, independent/MFA/current assignment, supersession, unresolved decisions and no downstream money/result effects.

Pure domain planning covers supported full-roster head-to-head WALKOVER semantics (not played-match win/streak) and baseline no-show 5×10 V, K=1/K=2 base/surplus/refunds. These are **calculations, not canonical outcome/journal/obligation producers**; owed total is not collected revenue. Runtime still cannot INSERT obligations. It would be unsafe to call these completed settlement or financial finality.

Remaining work is explicit in [rollout checklist](../updates/2026-10-26-no-show-rollout-checklist.md): real push evidence, canonical format-aware Result integration/advancement, Wallet no-show issuance/refund/collection/reconciliation and corrections, durable scheduler/consumers, legacy contracts/dependency review, migration/rollout approval. Create/join stays CLOSED.

Subsequent [CCR-024](local-no-show-outcome.md) adds guarded immutable two-entry outcome persistence and a revalidated Tournament source port. Positive real-DB/live outcome remains blocked without genuine PUSH/PF evidence; no broader Result/lifecycle or Wallet settlement completion is implied. Read the latest progress entry before treating this CCR-023 snapshot as current scope.
