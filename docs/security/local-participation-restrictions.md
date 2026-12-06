# Local participation restrictions — CCR-019

System/Backend v2.5; implementation date **24/10/2026**. [Contract decision](../api/proposals/CCR-019-participation-restrictions.md) · [OpenAPI draft](../api/proposals/local-participation-restrictions.json) · [Event proposal](../events/proposals/participation-restrictions.yaml).

## Supported behavior

- Unpaid immutable obligations block **new** create/join in the staged canonical registration kernel. Actor comes from the session; the queue's immutable reviewed document supplies Game/Instance context. Replay rechecks current actor restrictions before returning a receipt.
- Existing members use their original ownership-bound identity snapshot timestamp. Debt imposed after that registration does not retroactively invalidate joining teammates or final-lock. Current account/rule/GameAccount/sanction checks still apply.
- Scoped sanctions distinguish platform, game, tournament and non-participation restrictions. Active/APPEALED/UPHELD/REDUCED apply only inside database-clock effective windows. Legacy ambiguous feature scope fails closed; no guessed global or chat-only meaning. Warning/Operator sanctions do not become Player bans.
- Owner can read debts and consent to sandbox payment using **min(AVAILABLE, remaining)**. Partial payment is supported; HELD is untouched, no negative balances and no auto-debit. Original frozen base revenue is paid before surplus; not every payment is platform profit.
- Debt does not change account status, prohibit login/wallet/history, block canonical pre-start withdrawal/refund or confiscate earned prizes. Finance retains a separate sanction-only review; standard Auth account/session restrictions remain.

## Personal HTTP surface

All routes below are under `/api/v1`, verified session, private allow-listed responses, `Cache-Control: no-store`, IP/actor rate limits, strict unknown-field rejection. No caller-selected `user_id`, amount, destination, clock or liability creation.

| Method | Route | Contract |
| --- | --- | --- |
| GET | `/users/me/participation-restrictions` | Optional UUID `game_id`, `tournament_instance_id`; unknown scope conservatively restricted. Preview is **not** an admission capability. |
| GET | `/users/me/penalty-obligations` | Ascending UUID cursor, up to 50 items, `next_cursor`. |
| GET | `/users/me/penalty-obligations/{id}` | Owner only, latest 50 payment references and `older_payments`. Foreign and unknown IDs both 404. |
| POST | `/users/me/penalty-obligations/{id}/payments` | `{}` + `Idempotency-Key`. Insufficient AVAILABLE → `INSUFFICIENT_V`, no effects. |

Same-key replay returns the original receipt; a new key on an already paid liability returns no payment/no new debit. Receipt is historical: refetch status/detail for current facts. Payment does not demand acceptance of newly published rules or ACTIVE participation eligibility. A partial/multi-debt payment keeps restriction. Final debt payment emits clear only if **all debts** are paid and no other active/unknown participation sanction remains.

Staff can add `participationScope` to `POST /admin/moderation/sanctions`: `PLATFORM`, `GAME` + `gameId`, `TOURNAMENT` + `tournamentInstanceId`, or `NON_PARTICIPATION`. Only FEATURE_RESTRICTION/TOURNAMENT_SUSPENSION accept it. Scoped authoring requires MODERATION + fresh MFA + key, verifies case/violation/subject linkage and owner-resource existence, and stores an allow-listed idempotent receipt without raw staff reason. Scope/subject cannot be rewritten. This additive path does **not** certify all legacy Moderation workflows.

## Atomicity and evidence

Migration **0029** adds immutable obligation/payment storage and scoped sanction constraints. Runtime can read obligations and insert payment facts, **not create/update/delete obligations**. Deferred database checks enforce exact original destinations, base-first attribution, contiguous payment sequence, no overpayment, and exact immutable journal purpose/reference/lines.

Identity locking serializes admission, obligation insertion, payment and sanction changes. Wallet account locks are sorted. Liability timestamps are assigned **after** acquiring the subject lock, preventing an insert waiting behind registration from being backdated. Journal/payment, Audit, outbox and idempotency receipt share one transaction. Failures roll back every effect. Status caps sanction reads conservatively; an unknown/bounded result must not authorize admission or emit false clear.

Payment destinations must be original FAKE_V clearing destinations, not arbitrary recipients or current full-roster settlement escrow. Linking no-show base/surplus into financial finality still requires its canonical source integration; no unreviewed fund is created here.

## How to verify safely

Start **Redis only** if not running (`infra/docker/compose.yaml`); native persistent PostgreSQL can occupy 5432. In PowerShell at the repository root:

```powershell
$env:RUN_LOCAL_REVIEWED_REGISTRATION = '1'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
npm.cmd test
npm.cmd run typecheck
npm.cmd run build --workspace @tournament/api
```

The runner creates a disposable loopback `tournament_test` on **55432**, applies migrations there and stops that server in `finally`. **Do not run `db:migrate` against persistent `tournament` to test this slice.** Fixtures are explicitly owner-only, randomized test liabilities/sources/accounts; not real adjudication, legal acceptance, funding or a production creation authority.

Coverage includes owner privacy/strict input, scope/maker authority, partial/full/multiple payments, no HELD use, retry/rollback, outstanding debt and scoped sanction admission, historical membership/final-lock, and actual PostgreSQL lock races. Latest verified counts are in [backend progress](../backend-progress.md), not duplicated here.

## Remaining gates

Current [CCR-025](local-no-show-wallet.md) adds narrow source-derived issuance functions (not general runtime obligation INSERT), guarded losing-side Wallet transaction/reconciliation code and explicit owner opt-in collection. Genuine PUSH/PF/outcome gating remains; positive monetary unit adapters are not PostgreSQL E2E certification. Earlier sections describe the CCR-019 baseline; latest scope/counts are in backend progress.

**HTTP create/join stays `REGISTRATION_CONTRACT_NOT_READY`**, real money/provider OFF, persistent `tournament` unchanged. No arbitrary staff debt API, obligation creation/waiver route or automatic NO_RESPONSE → no-show/DQ/penalty.

Next: canonical readiness/contact/actual check-in and confirmed PLAYER_FAULT adjudication; then original policy-based no-show settlement/refunds, reviewed liability creation and base/surplus reconciliation. Transfer handler, compensation/waiver, source-linked financial finality, scheduler/event consumers, frontend integration and shared contract approval/rollout remain separate work. Production users cannot acquire liabilities from these owner-only fixtures.
