# CCR-042 — Legacy authorization, input and financial boundary review

Draft/local follow-up to CCR-041. Inventory coverage is not readiness. All 38 legacy operations remain excluded from SDK until route-specific semantic review and integration evidence exist.

Immediate financial/privacy fixes: legacy capture-revenue and finalize-settlement commands, including internal system entry points, must reject with `FINANCIAL_FINALITY_REQUIRED` before any business read/write. Authenticated HTTP callers must have FINANCE and TOURNAMENT_OPERATIONS with current MFA before that gate. Legacy settlement-summary and reconcile-fund are private FINANCE + TOURNAMENT_OPERATIONS reads, never an arbitrary session's view of all prize recipient IDs/journals. Their numeric reconciliation remains a legacy arithmetic summary, not verified ledger finality. Reviewed Wallet commands retain their own canonical-source checks; this change does not enable payout.

Legacy leaderboard GET uses an exact UUID path and a single decimal integer limit 1–100 (default 50), rejecting unknown/duplicate query fields. Public operator reviews use an explicit field allowlist and a bounded first 100 records; further pagination needs a separate contract. Reads must fail on overflow rather than silently pretend complete history. No change makes reputation a verification/qualification authority.

Every legacy route is recorded in `../legacy-route-review.json` with controller/service evidence, actor scope, blockers and review disposition. These are static findings, not claims of runtime certification. Follow-up tests must detect missing or duplicate inventory rows and prevent uncertified routes entering the SDK.
