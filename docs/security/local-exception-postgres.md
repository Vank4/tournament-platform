# PostgreSQL exception adapters — CCR-028

27/10/2026 · [Contract](../api/proposals/CCR-028-postgres-exception-adapters.md) · [Current verification](../backend-progress.md).

## Internal commands now connected

`SandboxExceptionService` is registered in AppModule with the concrete transaction units `PostgresExceptionExecutionUnit` and `PostgresCompensationUnit`. Internal callers provide the real staff session, target ID, idempotency key and correlation ID. There is no new HTTP route, automatic Worker invocation, proof JSON parameter or environment bypass.

- `settle(authorization, instanceId, key, correlation)` executes CCR-027 through a real authenticated PostgreSQL transaction. Staff needs FINANCE + TOURNAMENT_OPERATIONS, fresh MFA and independence from participants/operators. Discovery is checked again under sorted Identity locks; the shared instance advisory lock serializes settlement/correction. The adapter validates original source, sealed plan, current original 24-hour finality, actual collections, recipient financial restrictions and completed original commission assignment.
- `compensate(authorization, obligationId, key, correlation)` needs FINANCE + MODERATION + TOURNAMENT_OPERATIONS, fresh MFA and independence. It re-reads immutable original payments and independently resolved full-waiver evidence, checks original journals, locks source accounts and writes refund/write-off once. It cannot reopen an already executed exception fund.

Four zero-balance fund accounts are provisioned only in the creation transaction of a verified execution header. Runtime has no direct fund-account provisioning INSERT grant. Every winning hold is checked against its original owner/team/queue/amount/journal before capture. Journal references are stable, money is exact integer FAKE_V, and a unique immutable receipt prevents a second payout even under a different key. Receipt, journal manifest, hold transitions, Audit/outbox and owner effects commit or roll back together. Replays revalidate current ownership/finality, original and captured journals, reserved balances and terminal records before remembering the caller's key.

The shared PostgreSQL ledger reader validates request hashes and contiguous line numbers. SQL deferred guards independently derive captures, base transfer, original allocations and complete prize/commission payments from immutable source/plan; they reject missing receipt/effects, unknown movements and incorrect balances. New source accounts cannot become negative or overflow.

## Owner connections

Tournament's `PostgresWalkoverFinalityPort` derives FINAL from the originally published `walkover_finality` policy, genuine delivered-decision proof covering the entire original roster, server clock and current unrevoked Moderation clearance after the full 24-hour window. It never accepts a caller FINAL flag. Clearance may have later immutable revisions; only the latest is usable. Revocation serializes on the same instance lock. A changed source after executed finality requires reviewed recovery, not automatic rewriting.

After a Wallet receipt exists, `WalkoverTerminalPort` releases original player schedule commitments and team identity reservations through their public owner ports, then Operations commitments, and records tournament COMPLETED. Engagement's `UnplayedOutcomePort` records immutable canonical placements without changing played wins/losses, win streaks, championships or season points. No synthetic match/score is created. Scope is the original two-entry final with no match/dependent bracket; this does not implement general multi-round Result consumers or placement-based season scoring.

CCR-025 reconciliation now recognizes only the exact verified exception base transfer and source-bound refund journals. Unknown spending still fails. `base_collected_v` describes actual cash collected before its verified transfer; `base_transferred_v` exposes that movement. It is not another source of money.

## Corrections and effective debt

The original obligation, principal and payment history remain immutable. A correction records original paid base/surplus refund and unpaid write-off in `wallet.obligation_compensation`. SQL links it to independent final waiver evidence and excludes original reviewers and participants from maker/checker roles. No original forfeited-fee/prize/result reversal authority is granted.

Owner debt reads/payments and admission restrictions consume the correction in the same Identity-lock discipline. New payments against a corrected obligation are rejected at SQL level; new-key owner payment commands return no additional debit. Other unpaid debts and active sanctions remain effective.

- Obligation `WAIVED`: `waived_v` = **unpaid principal written off**, `refunded_v` = **previously paid cash returned**. Original principal = original paid + remaining + unpaid write-off; refund does not erase the historical paid amount.
- No-show `ADJUSTED`: `waived_v` = **the full additional liability waived**, including refunded paid amounts. It is never collection cash. This summary remains `financial_finality:false`; the execution receipt is separate.
- A surplus-only waiver can proceed to settlement if the original base team fee is actually fully collected and no unpaid obligation remains. Net surplus cash plus the verified waived amount must reconcile the original surplus. A base-cash gap still blocks; no waived base, negative wallet or automatic platform subsidy can fund awards.
- Correction after exception execution returns `EXCEPTION_REOPEN_REQUIRED`; a separately reviewed reopening/clawback workflow is not implemented by this adapter.

## Evidence gates intentionally closed

Migration 0036 adds private proof-source seams:

| Owner | Source | Runtime authority |
| --- | --- | --- |
| Notification | `notification.walkover_notice_proof` | SELECT only; genuine provider attestation must cover all original users and its delivered timestamp starts the clock |
| Moderation | `moderation.walkover_clearance` / revocation | SELECT only; actual owner review must establish that no appeal blocks finality |
| Moderation | `moderation.obligation_waiver_evidence` | SELECT only; actual independently resolved waiver decision |

**Provider delivery ingestion and the source-review authoring workflow are not enabled by this migration.** No test seed, client body, toggle or mock is used to fill these sources. Until authentic evidence ingestion exists, these steps return EXCEPTION_NOTICE_REQUIRED / EXCEPTION_APPEAL_REQUIRED; earlier missing PUSH/PLAYER_FAULT/outcome gates also remain. Completing adapters does not claim that a real decision notice or reviewed appeal has occurred.

## Validation boundary and deployment

Unit tests cover source/clearance denial, effective totals, exact journal reading and stable cash authority across the verified base transfer. Real PostgreSQL tests run migration/grants, internal DI/session wiring, absence of effects without real source, SQL shortcut rejection and actual journal-mechanics concurrency/rollback. The existing registration/lifecycle/finance/restriction suites remain applicable. Positive real-source exception payout/correction/finality E2E is **not certified** without genuine provider/review evidence.

Migration **0036** is tested only on disposable `tournament_test` at port 55432. Do not run a persistent migration, source seed or production rollout from this guide. Minimum local Auth readiness now requires 0036; persistent `tournament` remains unchanged in this work.
