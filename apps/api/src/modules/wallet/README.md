# Fake Wallet Foundation — CCR-010 / v2.3

Local-only VSL-01 foundation. [Contract](../../../../../docs/api/proposals/CCR-010-local-fake-wallet.md) · [OpenAPI](../../../../../docs/api/proposals/local-fake-wallet.yaml) · [Backend guide](../../../../../docs/security/local-fake-wallet.md).

- Explicit POST initialization creates a zero wallet for the authenticated ACTIVE actor after required community/player rules. GET never provisions, returns own wallet/history only. No amount/currency/owner input, no public funding/transfer/withdrawal or SetBalance route.
- Domain exact BigInt arithmetic; `PostSandboxJournal` application depends on a supplied unit, not NestJS/SQL/provider. SandboxLedgerPort implements that unit in a caller-owned transaction; it requires local development/test mode and is not a player financial authorization API.
- Migration 0010 uses immutable journals/entries, unique reference/hash, deferred balanced/nonnegative/overflow constraints and account locks. Creation XID seals entries at commit: adding balanced lines to an old header is also forbidden. Runtime cannot provision a system clearing account, change ownership/currency/config or rewrite/delete history.
- Posting adapter locks accounts in UUID order, increments version and appends sanitized Audit once. Exact reference replay returns old receipt; hash mismatch conflicts. Initializer and journal effects/audit/idempotency roll back atomically. Balances derived in one snapshot; no editable projection.
- Amounts are strings over HTTP. Safe config seed: FAKE_V/SANDBOX, display V/reference 1000 VND/V, real-money and cash-redeemable false. No wallets/clearing accounts/credits seeded; funding fixtures exist only on isolated `_test` DB.
- ParticipationHold/Queue, provider settlement, tax, refunds/reversals, production reconciliation/attention and notification events remain future work. No financial event activated in transport; no production finance compliance claim.
