# Security Documentation

Threat model, authentication/authorization policies, secret handling, audit requirements, payment controls, evidence privacy and security release gates.

- [Dependency audit: snapshot 29/10 và bản vá 30/10 — hiện 0 cảnh báo](dependency-audit-2026-10-29.md)

- [Local Auth/session and Mailpit](local-auth.md)
- [Session-bound rule acceptance and prerequisites](local-rules.md)
- [Local Rules Admin enrollment, MFA and UI publishing](local-admin-rules.md)
- [Local GameAccount backend contracts and verification](local-game-accounts.md)
- [Local Fake Wallet Foundation and ledger safeguards](local-fake-wallet.md)
- [Local Operator onboarding, reviewer MFA and v2.3 policy boundaries](local-operator-onboarding.md)
- [Operator qualification, versioned policies and reviewer lifecycle](local-operator-qualification.md)
- [Local assignment: independent staff MFA/capabilities, eligibility, races and fail-closed gates](local-assignment.md)
- [Privileged admin/provider boundary: staff authority, supported authoring and suspended finance/progress flows](../api/proposals/CCR-014-privileged-admin-provider-boundary.md)
- [Registration contract proposal: selected GameAccount, immutable QueueTerms acceptance and unified schedule conflicts; runtime still gated](../api/proposals/CCR-015-registration-prerequisites.md)
- [Local registration prerequisites: tested storage/read/accept and Game/Operations ports; publisher/admission still gated](local-registration-prerequisites.md)
- [Current CCR-016: reviewed policy publisher, staged atomic registration/hold and canonical withdrawal; HTTP create/join still gated](local-reviewed-registration.md)
- [Current CCR-017: canonical final-lock/cancellation/FILL_FIRST and free completion; paid finance/live operations gates remain](local-registration-lifecycle.md)
- [Current CCR-018: sandbox paid capture/allocation/prize/commission, reconciliation and financial-finality proof; create/join still gated](local-sandbox-settlement.md)
- [Current CCR-019: unpaid obligations, scoped sanctions, sandbox repayment and serialized admission; no production liability producer](local-participation-restrictions.md)
- [Current CCR-021: reviewed Readiness responses, notification intents and assigned Operator attention; not attendance/no-show](local-readiness.md)
- [CCR-022: own tournament check-in, original grace policy and private Operator contact evidence; no no-show/money effects](local-attendance.md)
- [CCR-023: real critical IN_APP inbox, explicit failed PUSH, private evidence and independent absence review; punitive/result/finance gates remain closed](local-absence-review.md)
- [CCR-024: guarded immutable two-entry walkover source; no fake PUSH/PF, played scores or no-show Wallet authority](local-no-show-outcome.md)
- [CCR-025: source-bound sandbox no-show refunds/forfeitures/obligations and reconciliation code; genuine source gate retained, positive DB E2E not certified](local-no-show-wallet.md)
- [CCR-026: reviewed new-tournament present-only prize policy and immutable no-money plan; legacy caller-selected stats writes closed](local-walkover-distribution.md)
- [CCR-027: future 24-hour appeal policy and transaction coordinators; current PostgreSQL wiring is documented in CCR-028](local-exception-execution.md)
- [Current CCR-028: concrete PostgreSQL adapters, terminal/unplayed effects and correction-aware debt; genuine proof ingestion and payout gates retained](local-exception-postgres.md)

