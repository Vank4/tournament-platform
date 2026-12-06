# Source-bound sandbox no-show Wallet — CCR-025

26/10/2026 · [Contract](../api/proposals/CCR-025-no-show-wallet.md) · [OpenAPI](../api/proposals/local-no-show-wallet.json). Local implementation behind the existing genuine outcome gate. No fake PUSH/PF/outcome is inserted in PostgreSQL to obtain positive settlement. User's safe-gate decision remains in effect.

## Transaction and consent

Independent nonparticipant staff with FINANCE + TOURNAMENT_OPERATIONS + fresh MFA may process a paid CCR-024 sealed original source. Application obtains it through the public Tournament owner port, revalidates/discovers all subjects and serializes sorted Identity → instance/source → sorted Wallet accounts → holds. No caller amount, payer, destination, outcome/review override or time. Real money/provider flags remain disabled.

Only the losing entry is processed. Present losing members receive original HELD→own AVAILABLE refunds. Responsible original individual fees move HELD→tournament BASE_TEAM_REVENUE; their holds become CAPTURED with an exact distinct no-show journal, not CCR-018 full-roster capture. Winning entry holds remain unchanged. Each confirmed responsible member receives additional principal `team fee − individual fee` from original disclosed policy. No AVAILABLE debit happens here: users pay through the existing private opt-in obligation API, never staff-supplied amounts.

K×individual forfeitures count toward original base team revenue T. The remaining `T − K×individual` is attributed first across responsible members sorted user UUID; the rest of each equal principal is penalty surplus. Sum of surplus = `(K−1)×T`. Example 5×10V, K=2: initial base cash20V, present refunds30V, two principals40V; first base30/surplus10, second base0/surplus40. Full collection gives base50 + surplus50, not initial cash100. Prize/operator allocation is not increased. Base revenue is not all platform profit.

Two per-tournament revenue classification accounts start at zero: BASE_TEAM_REVENUE and NO_SHOW_PENALTY_REVENUE. They are bookkeeping classifications, not a new reserve/fund. Surplus belongs to the tournament platform penalty revenue classification. Full base allocation and winning-side/prize/commission settlement remain separate future work.

## Narrow database authority / atomicity

Migration **0034** adds immutable Wallet header/items and revenue mappings. Runtime cannot INSERT obligations arbitrarily or create/map clearing accounts. Two SECURITY DEFINER functions with fixed search_path and PUBLIC EXECUTE revoked accept only a just-created source-bound settlement ID and, for issuance, a source roster ID. They derive recipient, principal, base/surplus and destinations internally; creation XID and unique confirmed review reference prevent later/repeated arbitrary issuance. No people/credits/policies are seeded.

Original source/header, refunds, forfeitures, obligation facts, journals, hold transitions, Audit/outbox and receipt share the caller transaction. Deferred DB checks require every losing member/effect, exact original hold and effect journal lines, original source attribution/owner/destination, no unexpected or missing obligations. Accounts retain existing balanced/nonnegative/int64 constraints; no minting or negative Wallet. Runtime grants are limited to necessary tables/functions, not general debt creation.

## API and reconciliation

Under `/api/v1/admin/wallet/sandbox/tournaments/{id}/no-show`:

- GET aggregate proof/status (no query overrides).
- POST `/settle`, exactly `{}` + Idempotency-Key.
- POST `/reconcile`, exactly `{}` + Idempotency-Key.

All require both staff capabilities, current session/MFA, no-store and actor/IP limits. No individual balances/identity/evidence in aggregate receipt. Same-key receipts are historical: refetch GET/reconcile for current cash/outstanding. New-key replay verifies existing source/journals/holds before no-op; one header per instance/outcome prevents duplicate processing.

Reconciliation validates source hash, original/effect journal headers/hash/lines, current hold facts, exact obligations and their ordered owner payment journals/attribution, and both revenue account balances; unknown movements fail. It uses the same subject locks as payment/admission. Mismatch returns 409 NO_SHOW_FINANCE_MISMATCH for read/settle; explicit reconcile records deduplicated FINANCE_ATTENTION and never repairs/moves money. Missing supported source returns 422. Auth/source/PUSH failures propagate before effects.

`OUTSTANDING` and `COLLECTED` separate cash from receivables. **`financial_finality:false` always**: this losing-side proof does not complete the tournament, pay prizes/commission or activate bracket/stats consumers. Zero-fee handling, compensation/waiver/appeal, wider brackets, winning-side allocations and full exceptional financial finality are not silently inferred.

## Verification limits / safe testing

Use `RUN_LOCAL_REVIEWED_REGISTRATION=1` with `scripts/test-isolated-postgres.ps1`: disposable `tournament_test` at 55432 only, stopped in finally. Persistent `tournament` must not be migrated from this guide. New security functions fail closed without a real sealed outcome; no test fake successful PUSH or PLAYER_FAULT is used to grant a database settlement.

Unit positives run synthetic in-memory source/SQL/ledger adapters: K=1/K=2 and all K/R combinations, source ordering, exact journal/refund/forfeiture/obligation plan, owner payment reconciliation and mismatch/outbox error propagation. These **do not certify successful positive PostgreSQL transaction execution, rollback/concurrency or collection E2E**. Real PostgreSQL integration proves migration application, refusal of unsafe source/strict caller fields, narrow-function rejection and absence of general obligation/account-map insertion rights; no no-show money/debt effects occur when proof is missing. Counts/artifacts at [backend progress](../backend-progress.md).

Remaining gate: actual configured PUSH proof → approved positive source-to-outcome-to-Wallet PostgreSQL E2E, exact rollback/race/failure tests against deferred guards → exception lifecycle/finality/compensation review. HTTP create/join, always-on jobs/consumers and real money remain closed.
