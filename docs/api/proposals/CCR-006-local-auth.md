# CCR-006 — Local Player Auth implementation experiment

Status: LOCAL EXPERIMENT ONLY; production and Frontend co-review are pending. User authorized local implementation/testing, not publication of the production contract. System/Backend v2.2 remain authoritative.

Machine-readable local interface: [local-auth.yaml](local-auth.yaml). The existing INT-001 drafts and published bootstrap API are not frozen/overwritten. No staff privileges, MFA bypass, money operations or realtime authentication are introduced.

## Temporary local policies

- Explicit AUTH_LOCAL_ENABLED=true; NODE_ENV must be development/test. Default off returns 404. Standalone API binds 127.0.0.1 when enabled.
- HS256 access JWT: 15 minutes, fixed issuer/audience/algorithm, subject and session claims. Random private 32-byte signing key, stored in ignored .env. Every authenticated request checks PostgreSQL session expiry/revocation and current account status; JWT signature alone is insufficient.
- Opaque refresh: 32 random bytes, SHA-256 hash at rest, session family lifetime 30 days absolute from login, no sliding extension. Atomic consume/rotate; reuse commits full family revocation before returning 401. Concurrent refresh causes one success, then family revocation; clients must single-flight refresh.
- Passwords: Argon2id, 64 MiB, 3 iterations, parallelism 1; 12–128 characters at signup. Canonical email uniqueness uses existing authoritative normalization; original email is retained only in Identity.
- Unverified accounts cannot login. Verification: 30-minute, purpose-bound table, random token hash at rest, single use; body parameter only, never query URL or response. Resend invalidates older tokens. Suspended/banned accounts cannot verify/login/authenticate/refresh; restricted account profile access does not authorize participation or staff actions.
- Loopback SMTP capture only: Mailpit 127.0.0.1:1025; mailbox UI 127.0.0.1:8025. No relay configured. Email contains the plaintext verification token by necessity; local mailbox access is sensitive and is not real-world ownership proof.
- Redis atomic fixed-window counters: register/resend 5 requests per 60 seconds per socket IP/action; other local auth operations 20. No trusted forwarded IP headers. Fail closed with 503 if Redis is unavailable, bounded command timeout. Local thresholds are not production rate-limit policy.
- Successful mutation and sanitized Audit are transactional. Auth does not write credential material to generic Audit/Outbox. No SESSION_CREATED/ROTATED event is published yet; transport/integration remains pending. SMTP happens after commit; if it fails, account persists, returns sanitized 503 and resend replaces the verification token. This is not durable delivery orchestration.
- Responses use success/data/meta; no-store applies even to errors. Login/refresh invalid credentials use AUTH_INVALID_TOKEN (401); AUTH_RATE_LIMITED (429) is a local experiment code, not a frozen shared enum. Existing ACCOUNT_EMAIL_ALREADY_EXISTS/EMAIL_NOT_VERIFIED/sanction codes retain their mappings.

## Scope and verification

Migration 0006 adds credentials, verification, sessions and refresh-token history with restricted runtime grants, plus nullable email/username columns for compatibility with existing Identity rows. Auth-created users fill these columns; old skeletal rows are not silently assigned credentials. No deletes or destructive backfill.

Local tests use a dedicated *_test PostgreSQL database and real Redis/Mailpit. Coverage includes registration/duplicate canonical email, hash storage, unverified/wrong-password login, resend invalidation, single-use/expired verification, forged/expired JWT, concurrent refresh, reuse revocation, logout/logout-all, sanctions, rate limits and secret-free Audit metadata. No claim of production readiness or complete VSL-01.

Remaining: production policy/security and Frontend co-review; staff MFA/recovery/password reset; production signing-key lifecycle; durable mail delivery; full canonical event/outbox contracts; client secure token storage/single-flight refresh; email/account and distributed abuse limits; comprehensive restricted-account/RuleAcceptance capability gates; realtime session verification. No gameplay/finance endpoint is authorized by this local prototype.

References: [Argon2 adapter](https://github.com/ranisalt/node-argon2), [JOSE adapter](https://github.com/panva/jose), [Mailpit Docker](https://mailpit.axllent.org/docs/install/docker/).
