# CCR-018 — Reviewed sandbox capture, allocation, distribution and financial finality

Draft-local; System v2.5 §§9, 10.8, 14–16; Backend v2.5 §15. Extends CCR-015/016/017. No production/provider activation, persistent migration, admission opening, arbitrary balances or automatic no-show.

## Frozen sources and supported scope

New reviewed QueueTerms may include `settlement`: policy_version, pricing_plan_id, split `EQUAL_USER_ID_ASC`, and canonical fixed prize_positions (position_from/to, amount_v decimal strings). Author explicitly supplies settlement policy version/split; amounts and positions are captured from the locked PricingPlan, not client input. Source review/hash and acceptance bind this material before commitments. Legacy terms lacking it cannot be retrofitted or paid by inference. Historical terms/refunds stay readable. Split uses all locked prize-eligible starters, sorted user UUID, equal integer shares and stable remainder; no captain-only payout.

Local paid scope: full-roster, no no-show/DQ/forfeit adjustment, SINGLE_ELIMINATION power-of-two (2..128). Final ordering: champion #1, final loser #2, all same-round losers share the corresponding rank range; a fixed amount per position may only cover an entire tied range, with the same amount for every tied entry. No invented third-place tiebreak or winner-takes-all fallback. Tables must be nonoverlapping, within capacity, and sum exactly to prize_v. Unsupported ties/eligibility/penalty/incident require attention, not redistribution.

Capture requires canonical locked eligible roster, instance IN_PROGRESS and actual started match evidence at/after original starts_at, before competitive FINALIZE. It consumes exact original HELD holds once, journals USER HELD→instance REVENUE escrow, and seals immutable capture facts. It does not start a tournament or bypass readiness/attendance; the new live-operations start producer remains a separate integration gate. Isolated match-start fixtures are not proof of production end-to-end readiness.

Allocation journals REVENUE→PRIZE/OPERATOR/PLATFORM accounts per frozen allocation, preserving gross. System escrow accounts are narrowly provisioned zero-valued per instance, no funding/SetBalance API. No zero journals. Immutable capture/allocation/entitlement/payment/finality records are Wallet-owned. Legacy mutable fund/SETTLED flags are not proof and cannot be mixed with this path.

Prize distribution requires frozen CCR-017 FINALIZE hash and verified full bracket/roster, closed disputes, no blocking financial review/sanctions. Active sanctions/restricted recipients block distribution without forfeiting or reallocating their money. Recipients and amounts are derived by Tournament/Operations owner ports, never request fields. Operator allocation >0 requires one canonical ACTIVE assignment at capture; commission only becomes payable after that exact assignment is COMPLETED, backed by Operations completion evidence. Operations completion may use immutable competitive FINALIZE for canonical instances, instead of waiting for financial COMPLETED (breaks circular dependency); it still requires OPERATOR_ASSIGNMENT authority/MFA and ACTIVE→COMPLETED. It must not fabricate completion from Finance commands.

## HTTP local proposal

Bearer verified ACTIVE staff, FINANCE + TOURNAMENT_OPERATIONS, fresh MFA; strict empty bodies/query, UUID, Idempotency-Key 1..128, actor/IP limits, no-store, authorized replay, Audit/outbox in the same transaction.

POST `/admin/wallet/sandbox/tournaments/{id}/capture`, `/allocate`, `/settle`, `/reconcile`; GET `/admin/wallet/sandbox/tournaments/{id}`. No amount/recipient/clock/assignment override. Read exposes allow-listed aggregate financial facts only. Mutations return immutable receipts; reconciliation returns RECONCILED or FINANCE_ATTENTION with safe reason code, not silent repairs. Stable 422 SANDBOX_SETTLEMENT_SOURCE_REQUIRED / SANDBOX_SETTLEMENT_NOT_READY; 409 SANDBOX_RECONCILIATION_REQUIRED. Auth/source/key errors retain existing status codes.

Capture/allocation/settlement retries (same or different keys/concurrent calls) cannot duplicate capture, entitlements or credits. Business references bind instance+hold/entitlement and unique immutable source records, not client-selected recipients. Duplicate worker/event effects use the same internal commands/business references; consumer activation remains separate.

## Reconciliation and completion

Recompute every exact capture/allocation/payment journal (reference, purpose, account, bucket, direction, amount, header hash and immutable entries), expected holds, allocations, entitlements, recipient totals and escrow balances. Per-user balance must be in int64/nonnegative. Revenue/prize/operator remaining=0 and platform remaining=frozen platform allocation; no unexplained escrow movement. Identity of escrow and recipients is immutable. Compare proof hash, frozen terms/hash and competitive result hash. Only this Wallet proof allows paid lifecycle COMPLETE. Existing free completion behavior retained.

Mismatch persists deduplicated FINANCE_ATTENTION in a separate authorized transaction after failed effects roll back, or directly in the read-only reconcile command. No automatic correction; retry does not create new money. Lock order: sorted Identity IDs → Tournament instance/queue/facts → Operations assignment → all Wallet accounts UUID-sorted → holds. Bounded discovery recheck/deadlock retries. No cross-owner table access by Finance. No provider, actual funds, production grants, arbitrary SQL repair, changed history or migration into persistent tournament.

Sanction I/U/D takes the same subject Identity lock (DB serialization protocol), including state/expiry updates with unchanged FK; a payment and a concurrent restriction therefore have a committed order. This does not implement unpaid-obligation policy or a financial-forfeiture decision. Existing earned funds are never erased by account status.
