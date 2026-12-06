# Exception execution preparation — CCR-027

27/10/2026 · [Contract](../api/proposals/CCR-027-exception-execution.md) · [Current evidence/status](../backend-progress.md).

**Updated by [CCR-028 PostgreSQL adapters](local-exception-postgres.md):** the concrete transaction units and internal AppModule service are now implemented. The sections below describe the earlier CCR-027 preparation boundary; use CCR-028 for current wiring, effective debt/reconciliation and remaining genuine-evidence gates.

## What can run now

The existing reviewed-policy API accepts optional `walkover_finality_policy`. It publishes as `walkover_finality` only after independent review, before any registration commitment. User selected **24 hours from delivered decision notification, new tournaments only**:

```json
{"policy_version":"walkover-appeal-24h-v1","appeal_window_seconds":86400,"starts_at":"DECISION_NOTIFICATION_DELIVERED"}
```

Requires original exception-settlement policy and its dependent outcome/attendance/settlement policies. No rewriting old terms or defaults. A decision timestamp/request/failure is not a delivered-notice timestamp. The pure clock gate rejects missing/malformed/future evidence, waits exactly 86400 seconds after delivery and continues blocking if an appeal remains open. Owner source includes the policy only when originally published, preserving old source hashes otherwise. This is not a provider-delivery integration.

## Internal implementation, not a live payout

- `exceptionSettlementPlan`: original winning holds + fully collected losing team base = original gross. Original prize/platform/commission conservation; penalty surplus separate. Outstanding amounts cannot fund awards. Positive commission requires a completed independent assignment.
- `exceptionJournals`: stable capture/base-transfer/allocation/prize/commission references, balanced ordered lines, no penalty-surplus spending. `reconcileExceptionExecution` rejects missing/duplicate/altered journals and wrong reserved balances.
- `ExecuteExceptionSettlement`: one transaction-unit protocol, authorization/locks, exact owner source+plan hashes, original/captured hold checks, recipient review, bounded serialization retries, precommit owner revalidation, immutable receipt and atomic audit/outbox/lifecycle handoff. Replays require current source and reconciliation. The server clock may advance without changing immutable authority.
- `finalWalkoverEffects`: FINAL two-entry unplayed placement description only, no fabricated match, played win/loss, streak change, season points or dependent bracket effect.
- `obligationCompensationPlan` + `ApplyObligationCompensation`: independent final appeal/maker/checker, full additional-obligation waiver, exact ordered original payments, unpaid write-off vs paid base/surplus refund. No original fee/prize/result reversal authority; insufficient original refund funds fail. Computed plan does not clear restrictions.
- The old `CompetitiveStatsService.compensateMatchOutcome` no longer reverses any caller-selected transaction using a normal session. It requires SEASON_MANAGEMENT + MODERATION and then rejects with CANONICAL_SOURCE_REQUIRED until a canonical appeal adapter exists.

**CCR-028 now supplies concrete PostgreSQL units and an authenticated internal AppModule service.** CCR-027's own positive tests still use synthetic transactional units. See the [current adapter guide](local-exception-postgres.md) for SQL guards, terminal/unplayed effects, effective debt and the proof-source gates. No HTTP execution capability, automatic consumer or actual verified payout is enabled merely by these unit tests.

## PostgreSQL evidence boundaries

The wallet integration suite adds a real ledger-mechanics harness using explicitly test-owner-provisioned sandbox accounts. It exercises a generated journal manifest, full rollback including Audit/outbox/idempotency/account version, concurrent replay, exact balances, changed-request rejection, partial available balance/base-first transfer and failed overdraft. It creates **no fake PUSH/PLAYER_FAULT/outcome/finality/obligation source**. This is ledger evidence only, not a provider-backed notification → decision → outcome → exception Wallet E2E or an actual compensation workflow.

Existing source/gate integration also checks future 24-hour policy publication in PostgreSQL; actual positive no-show financial paths remain unavailable without genuine PUSH. Persistent `tournament` is not migrated.

## Current remaining implementation after CCR-028

1. Genuine decision-notice delivery ingestion and independently reviewed clearance/waiver source production. Read-only proof ports and guarded 24-hour FINAL derivation now exist, but authentic source ingestion is not enabled.
2. Provider-backed positive PostgreSQL E2E for the concrete units: execution, refunds/write-off, deferred SQL guards, race and rollback. Migration, grants, negative source gates and ledger mechanics are tested separately.
3. General multi-round Result/bracket/stat consumers and reviewed post-execution financial reopening. Current owner terminal connections are restricted to the original two-entry unplayed final; corrected debt/restriction/payment handling is now connected by CCR-028.

No admission, PUSH, real-money or automatic-consumer gate changes. [Rollout checklist](../updates/2026-10-26-no-show-rollout-checklist.md) remains NO-GO.
