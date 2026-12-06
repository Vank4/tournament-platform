# CCR-029 — Authenticated exception review workflow and callback boundary (draft-local)

27/10/2026. Backend-only; extends CCR-028. No provider enrollment, proof seed, real-money activation or automatic exception payout.

## Internal case commands

`ExceptionCaseService.open(auth, reviewId, statement, key, correlation)` opens an owned confirmed-absence appeal. Captain proxy is forbidden. Missing delivered decision does not start or expire an appeal deadline. Where original 24h policy and genuine delivered notice exist, server time enforces that exact window; staff exceptional reopening is separate. One normal case per confirmed review. Case/evidence are private; initial statement is not provider evidence or authority to change fault/money. New case blocks/revokes any outstanding clearance for its instance under the same lock used by finality.

`evidence(auth,caseId,{expected_revision,statement},key,correlation)` appends immutable private evidence, updates revision using CAS and invalidates stale proposals. Only owner or independent MODERATION staff/MFA; no edits after resolution. No client clock, remote URL, claimed delivery or amount.

`propose(auth,caseId,{expected_revision,action},key,correlation)` and `approve(auth,proposalId,key,correlation)` require independent staff/MFA and exclude the original proposer/checker, all affected roster participants and assigned operators. Maker != checker. Actions UPHOLD and WAIVE_ADDITIONAL_OBLIGATION are available for review appeals; waiver requires FINANCE and exact original PF obligation. Approval binds original source, case revision and full evidence hash and creates one immutable resolution. No arbitrary winner, amount, sanction or ledger mutation. Wallet compensation remains a separate source-bound command.

`clearance(auth,instanceId,key,correlation)` creates a separate clearance case only from a genuine sealed outcome and delivered notice after the original 24h window. Its ISSUE_CLEARANCE proposal requires maker/checker, no open blocking cases and TOURNAMENT_OPERATIONS. A narrow DB function derives the readonly CCR-028 source row from approved workflow facts. No direct runtime proof INSERT grant.

`revoke(auth,sourceKind,sourceId,statement,key,correlation)` creates an independently approved REVOKE_CLEARANCE / REVOKE_WAIVER case. Source revocation is append-only. An already compensated waiver or executed fund requires reviewed financial reopening; approval records REOPEN_REQUIRED and Finance attention, never silently restores debt or reverses money. Reopening preserves old proof and blocks further automatic effects; actual clawback/refunding requires a funded reviewed compensating plan, not a negative wallet or arbitrary platform subsidy.

Read returns aggregate receipt and private statements only to owner or independent MODERATION/MFA; generic audit/outbox includes IDs, action and hashes only. All mutations: validated session, explicit idempotency key, sorted identity locks → shared exception instance lock → CAS/source checks → records/audit/outbox/key in one transaction. Deadlock/serialization retries are bounded. No new frontend case routes in this slice; commands are registered internal services with real-session PostgreSQL tests.

## Callback and durable jobs

POST `/notification/providers/{provider}/delivery` consumes raw bytes only through a registered provider-specific verifier. The default verifier is unconfigured and rejects with NOTIFICATION_PROVIDER_NOT_CONFIGURED before parsing/recording any claimed success. Do not implement a made-up signature algorithm for an unknown vendor. A verified envelope is bound to provider/message/intent/recipient, server receive time and original outcome; duplicate event/body conflict/replay and a monotonic terminal state must be checked transactionally. Accepted/send success is never DELIVERED. The receiver contract and verifier boundary are implemented, but a genuine vendor verifier/ingestion adapter cannot be certified without provider choice, credentials and actual signed receipts. Synthetic unit verifier tests are not genuine provider proof and never grant PG PLAYER_FAULT.

Durable internal command jobs use an immutable command scope/key, PostgreSQL leases/SKIP LOCKED, bounded retry/backoff/dead letters and committed result IDs. Worker invokes allowlisted authenticated application handlers; it never writes canonical Wallet/Result tables. Missing provider is BLOCKED, not success. No always-on scheduler or financial consumer rollout is enabled.

## Verification boundaries

Real PG can test owned cases against actual independent EXCUSED/SYSTEM_FAULT confirmations without inventing PF or PUSH. UPHOLD changes no money/results. Source issuance needs original real source guards. Provider-backed notification → PF → FINAL → Wallet positive E2E remains blocked while no provider exists. Multi-round result consumers and post-final monetary reopening require independent canonical topology/finality and funded compensation evidence; do not certify them from a case approval or an event payload.
