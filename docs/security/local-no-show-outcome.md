# Guarded canonical two-entry walkover — CCR-024

26/10/2026 · [Contract](../api/proposals/CCR-024-canonical-walkover.md) · [OpenAPI](../api/proposals/local-no-show-outcome.json). Local backend only. Does **not** relax the user's decision to keep PLAYER_FAULT/penalties closed while PUSH integration is missing. Does not certify a successful live no-show flow.

## Implemented

- Optional `no_show_outcome_policy` is independently reviewed/published/accepted with original terms. Exact `{policy_version, scope:"TWO_ENTRY_FINAL", required_players:"FULL_ROSTER"}`; requires attendance/review policies and exactly two entries. No existing terms are retrofitted.
- Assigned verified ACTIVE unsanctioned Operator, not a participant, calls the empty mutation; winner/loser cannot come from the request. Sorted roster Identity + actor → instance → assignment locks, bounded rediscovery and exact immutable registration snapshots.
- Supported only: originally locked SINGLE_ELIMINATION, full two-entry roster, original grace expired, instance still ROSTER_LOCKED and no generated matches. All opponent members checked in; each missing loser member has independently confirmed PLAYER_FAULT **and** revalidated unchanged current evidence, three correctly spaced contacts and all-channel delivery proof. Present winner eligibility is checked against current account/scoped sanctions and original registration timestamp; later debt alone cannot retroactively erase an earlier registration.
- One private immutable source/receipt per instance. Audit/outbox/key commit together; source hash and unique instance key prevent new-key/concurrent duplicate outcomes. Dedicated event only; no numeric scores, played wins, streak increments or legacy RESULT_FINALIZED event.
- SQL independently checks original source/window, complete canonical roster, actual winning attendance, required notification/contact proof, independent confirmed faults, unplayed scope and immutable no-money/no-play flags. Runtime gets only SELECT/INSERT for this table. Current PUSH delivery guard remains unchanged, so real local flows cannot obtain a positive outcome by fabricated proof.
- Public Tournament owner port `NoShowOutcomeSource.sealedWithin` supplies a revalidated sealed source to future Wallet orchestration. It never accesses Wallet tables or grants payment authority. Canonical cancellation cannot refund indiscriminately after a sealed outcome; explicit correction workflow is still required.

## HTTP / frontend

GET/POST `/api/v1/operator/tournaments/instances/{id}/no-show-outcome`; Bearer, current assignment, no-store, IP/actor limits, no query overrides. POST exactly `{}` plus Idempotency-Key. GET returns an existing sealed outcome only, not a client-editable preview. Receipt: entry refs/placements, source hash, `kind:FINAL_WALKOVER`, `played_match:false`, `add_match_win:false`, `add_win_streak:false`, `financial_effects_authorized:false`. No raw UID, rationale, review evidence, member identity or held-money refs in public receipt/Audit/outbox.

Errors NO_SHOW_OUTCOME_NOT_READY 422, NO_SHOW_OUTCOME_CONFLICT 409, NO_SHOW_GUARD_NOT_MET 422; regular authorization/source/key errors remain. Missing PUSH/confirmed responsibility is not a reason to accept a user-supplied `confirmed`, winner or amount.

## Verification boundaries

Migration **0033** tested only in disposable PostgreSQL `tournament_test` on 55432; persistent `tournament` unchanged. Unit positives use synthetic in-memory facts/adapters only: they are not inserted as successful PUSH/confirmed Player fault into PostgreSQL. Real-session/Redis/PostgreSQL integration proves denied unsafe commands, strict input, authorization, rejection of direct SQL shortcuts, and no new outcome/match/obligation. It **does not** claim successful live forfeit persistence/advancement or positive-DB financial settlement.

See [backend progress](../backend-progress.md) for verified counts. SDK/Swagger have the two local operations; UI wiring and production contract approval remain separate.

## Still required

Actual PUSH provider proof; successful source-to-outcome database E2E once genuine evidence is available; wider brackets/format-specific advancement, lifecycle/Result finality/statistics consumers and appeals/compensations. Existing lifecycle/full-roster settlement does not automatically treat this source as permission to complete or pay.

Next Wallet slice must derive refund/forfeiture/base/surplus/obligation from this sealed owner source, preserve original prize/commission, enforce exact source-linked journals/reconciliation/finality and prove retry/concurrency without duplicate collection. **No no-show refund, journal, debt issuance or Wallet finality is implemented by CCR-024.** Runtime obligation INSERT, HTTP create/join, automatic consumers and real-money/provider gates remain closed.

Subsequent [CCR-025](local-no-show-wallet.md) now implements the guarded losing-side Wallet transaction/reconciliation code and narrow source-derived issuance functions. Direct obligation INSERT remains denied; genuine PUSH/outcome proof and positive PostgreSQL monetary E2E/full exception finality are still missing. Do not interpret CCR-024/025 as approved rollout.
