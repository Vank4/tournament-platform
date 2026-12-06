# Reviewed results — local integration, 29/10/2026

Baseline remains System v2.5. [CCR-031](../api/proposals/CCR-031-br-reviewed-results.md), [CCR-032](../api/proposals/CCR-032-exception-http-and-observed-metrics.md), [CCR-033](../api/proposals/CCR-033-final-result-effects.md) and [CCR-034](../api/proposals/CCR-034-local-result-consumer.md) are draft/local slices, not production approval.

## Original policy before registration

Use the existing registration-policy author → independent approve → publish workflow. New policy fields are optional, never retrofitted to accepted terms:

- `battle_royale_policy` for BATTLE_ROYALE: full placement table, kill coefficient and cap, bounded penalty codes, deterministic tie breakers, dispute seconds and independent review. PLACEMENT_ONLY explicitly uses zero point components. Original required entries must match the policy; no default 16 squads or fixed kill formula.
- `head_to_head_policy` for SINGLE_ELIMINATION: version, dispute seconds and `evidence_source=DUAL_CAPTAIN_SUBMISSIONS`. No default timer or Operator-selected final winner.

Missing original policy returns unavailable/source-required; it is not permission to use legacy score fields as authoritative evidence. All paths below are relative to `/api/v1`. Mutations require a fresh valid session, explicit `Idempotency-Key` and the original policy/roster; staff commands also require current capabilities and fresh MFA. Server time controls deadlines.

## Commands and projections

| Workflow | Routes / authority |
| --- | --- |
| BR read | `GET /tournaments/matches/{id}/br-placements`, current assigned Operator or TO staff |
| BR draft / submit | `POST /tournaments/matches/{id}/br-placements` and `/submit`, assigned Operator, expected revision |
| BR independent review | `POST /admin/tournaments/matches/{id}/br-placements/review`, TO + MODERATION, independent reviewer |
| BR FINAL | `POST /admin/tournaments/matches/{id}/br-placements/finalize`, TO staff, elapsed original review window, no open dispute |
| Head report | `POST /tournaments/matches/{matchId}/submit-result`, each original captain of an actually started match |
| Head FINAL | `POST /admin/tournaments/matches/{matchId}/finalize-result`, independent TO staff, empty body; exact matching reports, expired original window, no open dispute |
| Own competitive facts | `GET /users/me/competitive-results`, token subject only; game/mode aggregates, no invented season points |
| Exception review | Eight routes in [local-exception-workflow.json](../api/proposals/local-exception-workflow.json), existing owner/independence/maker-checker rules |

BR rank/totals are recomputed by domain and SQL from original policy; client totals, arbitrary penalty amounts and actor IDs are rejected. Private human evidence statements are not provider delivery proof. Captains' conflicting scores create DISPUTED, not FINAL. The old immediate-final dispute shortcut now fails closed; an independently sourced correction/adjudication workflow remains to be completed.

FINAL commits a durable `FINAL_RESULT_EFFECTS` job. A separate application consumer atomically validates the source, advances exact same-instance feeder slots, records immutable per-player facts and Audit. The finalize response therefore does not promise the bracket has already advanced. A started dependent, wrong feeder, changed source or missing roster rolls back all effects. Retry and expired lease recovery never duplicate facts. Consumed results and original rosters cannot be moved or edited to evade immutability.

BR contributes BR sessions/first places/placement only. Head PLAYED contributes played/win/loss and played-match streaks. Walkover remains in the separate sealed unplayed source path and contributes no played win, loss or streak. This slice does not invent a season mapping, SeasonPoints, championship rewards or financial authority. Free BR and balanced multi-round head instances can finalize/complete after verified receipts. Paid BR settlement is still unavailable.

## Local consumer

Run only against an explicitly configured loopback `*_test` database, runtime role and local Auth in development/test mode:

```powershell
npm.cmd run run:local-reviewed-jobs -- --once
# Or poll until Ctrl+C:
npm.cmd run run:local-reviewed-jobs -- --watch
```

CCR-037 extends the runner with bounded deadline discovery and owner application commands for final-lock, original readiness reminders/close and missing-member notification requests. Due times come from original policy windows and are rederived by SQL guards. Production scheduling/deployment remains pending. Provider configuration remains absent: no synthetic successful PUSH, no PLAYER_FAULT grant and no payment job. Persistent `tournament` is rejected by this test runner.

Migrations through 0043 have been applied only in disposable PostgreSQL test clusters. Do not migrate the persistent database as a side effect of starting the consumer. CCR-036 adds source-bound full additional-obligation compensation plans, independent finance approval, platform/retained-surplus funding, immutable journal and reconciliation. Missing/insufficient source or funding never creates a credit. Provider-backed positive monetary PostgreSQL E2E is still uncertified; no fabricated PF/PUSH/finality source has been inserted to claim it.

CCR-035 adds Admin case discovery and per-page private evidence history. Case metadata listing does not grant authority to read/resolve a case. CCR-038 adds free reviewed PLAYED head-result correction with maker/checker, expected effective source hash, append-only pointer and reversal/replacement statistics. A started dependent or paid award redistribution stays behind exceptional financial review; BR and sealed unplayed corrections are separate workflows. Bracket/match reads use the effective result.

CCR-039 contracts five existing discovery/result GETs. Public `GET /tournaments` now returns decimal-string `prizePool`/`entryFee`, canonical format, exact configured dates and `canRegister=false`; no invented fee/prize/capacity or server-now date. Frontend must format these V strings without Number precision loss. CCR-041 has captured schema metadata/DTO for the remaining 38 legacy routes; all remain quarantined and excluded from SDK pending authorization/source/privacy/idempotency/pagination review.

CCR-042 records first-pass findings for all 38 legacy routes in [the review inventory](../api/legacy-route-review.json). Legacy cash capture/finalization and system shortcuts now fail before business SQL; their unused ledger-writing implementation has been removed. Legacy settlement-summary/reconcile require FINANCE + TOURNAMENT_OPERATIONS with current MFA, so arbitrary sessions cannot enumerate recipient/journal records. Those readouts remain legacy arithmetic, not verified financial finality. Other findings in the inventory are unresolved; no blanket readiness is claimed.

CCR-043 exposes a private read-only financial assessment of a proposed paid PLAYED final-match correction. Tournament verifies original reviewed terms, bracket, immutable FINALIZE source and proposal hash; Wallet independently verifies captured funds/journals and derives shares from the original policy. Assessment returns proposed recipient differences and additional funding required after payment; reductions never authorize recipient debits. Every response has `execution_allowed=false`. It does not apply paid corrections, grant clearance, freeze another command, rewrite finality or transfer funds. Earlier-round/BR/unplayed corrections and source-bound funding approval/compensating execution remain separate guarded work. PostgreSQL positive evidence currently covers the allocated, unpaid assessment; post-payment delta arithmetic has domain tests, not a claimed provider-backed financial execution test.

04/11 follow-up: CCR-045 now covers actual SETTLED original-policy FAKE_V assessment, immutable plans with explicit same-instance PLATFORM source, independent budget approval and append-only release. SQL rederives exact recipient changes from original policy/captured roster/paid entitlements; approval reservations cannot exceed verified available balance or approve two active budgets for one proposal. Tests cover independent maker/checker, wrong source, idempotency, Audit rollback, competing proposals sharing one fund, release and zero compensating journal/result effects. No genuine PUSH/PLAYER_FAULT proof is fabricated. These are retained-platform budget decisions, not money transferred or updated financial finality. Execution is still absent/gated and must independently revalidate funds, approvals, evidence and lifecycle/result revisions before activation. Zero delta/pre-payment cases remain assessment-only.

CCR-044 disables legacy auto-DQ/bracket generation from missing check-in, makes historical ranking snapshots immutable and prevents frozen ranking mutations. Legacy account-ban restoration and season activation/finality require their missing canonical Identity/policy/reconciliation sources. These source gates do not certify the replacement workflows as implemented. Migrations 0044–0045 have only run in disposable test databases.
