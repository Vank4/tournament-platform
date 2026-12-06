# Future walkover prize policy & immutable distribution plan — CCR-026

26/10/2026 · [Contract](../api/proposals/CCR-026-walkover-prize-policy.md) · [OpenAPI](../api/proposals/local-walkover-distribution.json).

User selected: **new tournaments only**, present members receive the originally published placement prize; responsible no-shows are excluded. This is implemented as an explicit reviewed original policy, not a retroactive change to legal text or locked roster `prize_eligible` fields. Existing source hashes without the new policy remain unchanged.

## Authoring / original source

Existing registration maker/checker API accepts optional `exception_settlement_policy`:

```json
{
  "policy_version": "future-walkover-prize-v1",
  "eligibility": "PRESENT_ONLY_EXCLUDE_RESPONSIBLE",
  "split": "EQUAL_USER_ID_ASC"
}
```

Requires original settlement/fixed prize positions + two-entry no-show outcome policy. Independent review → publication as `exception_settlement` → exact Player acceptance before commitment. No implicit defaults, source SQL seeds or update of previously accepted terms. Admin UI authoring for these structured fields is not newly wired by this task.

Tournament sealed owner source conditionally includes this original policy and original settlement positions. Wallet derives original placements/prizes and eligible recipients from that source only. All canonical identities must be unique; eligible = actual tournament check-in, not confirmed responsible no-show. Tournament check-in is not verified game-client presence/Match ready. Contradictory check-in + responsible confirmed fault blocks. Equal integer shares, stable remainder by ascending user UUID per entry; zero-valued shares omitted. Full original prize total is conserved and not increased by penalty surplus. Published prize with zero eligible recipients blocks all planning; no winner/platform redirection or arbitrary recipient/amount override.

## Guarded plan, not payout

GET/POST `/api/v1/admin/wallet/sandbox/tournaments/{id}/walkover-distribution`. Independent nonparticipant FINANCE + TOURNAMENT_OPERATIONS + fresh MFA, no-store, actor/IP limits, no query overrides; POST `{}` + Idempotency-Key. Requires revalidated genuine sealed outcome and existing CCR-025 losing-side Wallet source proof, with shared sorted participant/instance/account locks. An OUTSTANDING proof is not cash collected; recording a plan does not move money or approve payout.

Private immutable awards/source/hash stored once per instance in `wallet.walkover_prize_plan`. Deferred context is not needed for this no-money plan: insert guard derives exact original eligible awards/amounts directly from sealed source and matches original terms + Wallet posting. Aggregate receipt has plan ID/hash, policy version, prize total, award count; no private user/roster award list in generic receipts, Audit or events. `payout_authorized:false` and `financial_finality:false` always. Same/different-key replays revalidate source/proof and preserve original record; source drift conflicts. No retroactive roster eligibility mutation.

## Stats safety

Two legacy mutations `/admin/seasons/match-outcome` and `/admin/seasons/tournament-outcome` previously accepted caller-selected winners/champions without canonical result evidence. Their write algorithms are removed. They now check SEASON_MANAGEMENT staff/MFA and return CANONICAL_SOURCE_REQUIRED before any stat transaction/projection/points/streak/championship write. Both are explicitly blocked/excluded from SDK, not working integration operations. Prior projection helpers remain isolated unit-tested code, not an HTTP authority. This does not certify a replacement canonical stats consumer, Result/lifecycle/bracket advancement or streak-break policy.

## Verification / remaining gates

Migration **0035** only in disposable `tournament_test`; no persistent migration, policy seed, fake PUSH/PF/outcome/funding or payout. Unit positives use synthetic source/adapters, proving original placement split, exclusions, deterministic remainder, zero-recipient failure, source invariants and plan idempotency/error behavior, not positive database monetary E2E. Integration verifies future policy publication snapshot, unsafe plan rejection, blocked legacy stats even for staff with MFA, no stat mutation and SQL fake-source refusal. See [current evidence](../backend-progress.md).

Next: actual winning-side capture/allocation/payments/commission, budget/source reconciliation and full exceptional financial finality using this plan; appeals/compensations, canonical Result/lifecycle/stats consumers; genuine provider-backed positive PostgreSQL E2E. PUSH/PF gates, admission, real money and automatic consumers remain closed.
