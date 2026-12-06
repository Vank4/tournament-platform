# CCR-001 — INT-001 Authentication & Session

Status: **PROPOSED — requires Frontend co-review; not approved or frozen**.

Local implementation/testing authorized separately: see [CCR-006 local experiment](CCR-006-local-auth.md) and its separate local OpenAPI. This does not freeze this production proposal or replace Frontend/security co-review.

Review notice — 13/10/2026: this draft predates System Spec v2.2 / Work Package v2.1. Re-review canonical email uniqueness, verification, RuleAcceptance and account sanctions before approval. Details below remain proposal history, not an approved v2.x contract.

Affected slice: VSL-01. Sources: Backend Work Package v1.4 §1.3/1.6, System Specification v1.4 §18.2.

## Reason and impact

Current published OpenAPI has no Auth operations. Define the four INT-001 operations before implementation. This is an additive proposal, not a change to an existing published DTO. Machine-readable draft: `int-001-auth.yaml`. Do not generate production clients from this draft before review.

| Operation | Proposed request | Proposed response |
| --- | --- | --- |
| POST /auth/register | email, username, password | id, email, username; no automatic login |
| POST /auth/login | email, password | access_token, refresh_token, token_type, expires_in |
| POST /auth/refresh | refresh_token | rotated token pair |
| GET /users/me | Bearer access token | id, email, username |

Every field and success status in the draft needs co-review. Existing published fields remain unchanged.

## Proposed security semantics

- Email login for initial Player flow. Phone login and account verification are not implicitly implemented.
- Password length 12–128; never return, log or store plaintext passwords. Select a password-hashing adapter separately.
- Access token lifetime 15 minutes; refresh lifetime 30 days, subject to review. Refresh tokens are opaque random credentials, stored hashed.
- Rotate refresh tokens atomically. A reused consumed token revokes its entire family, including the successor. Concurrent refresh requests serialize on family/session state; one succeeds, the other triggers reuse policy. Frontend must single-flight refresh.
- Access-token authentication must check session/account revocation, not signature alone.
- Failed login and invalid/expired/reused refresh return generic AUTH_INVALID_TOKEN; do not disclose whether an account exists.
- MFA/step-up requirements for staff and financial actions remain mandatory. This Player draft does not authorize staff login without MFA.
- GET /users/me returns only the authenticated user's profile. Staff privileges cannot be supplied in registration input.
- Rate limiting, logout/revocation endpoint, duplicate-account error mapping, verification policy and PII exposure need review before merge.

## Merge gate

## Identity & Rules alignment — 13/10/2026

Machine-readable extension: `int-001-rules.yaml`. Endpoint names and DTOs are proposed, not frozen. User DTO adds email_verified and account_status; signup creates an unverified account, never an Operator/staff privilege.

- Canonical key: lowercase, googlemail.com → gmail.com, remove Gmail dots/plus tag; other providers preserve local-part beyond lowercase. UNIQUE(canonical_email_key) protects concurrent signup. Retain original email for delivery/display; do not expose canonical key.
- Duplicate canonical account maps ACCOUNT_EMAIL_ALREADY_EXISTS as specified; login failures remain generic. Registration enumeration risk and rate-limit thresholds require security co-review.
- Verification token is random, hashed, single-use, expiring and purpose-bound; no token in response/log/query string. Delivery uses a backend adapter. Verification does not create a new account or bypass sanctions.
- COMMUNITY_RULES acceptance is required for platform activity; PLAYER_CODE_OF_CONDUCT before participation; OPERATOR_CODE_OF_CONDUCT before assignment. Missing/current-version acceptance maps REQUIRED_RULE_NOT_ACCEPTED. QueueTerms remains a separate per-Queue snapshot contract.
- Rule documents are immutable; actor/time come from authenticated server context. Same user/type/version/hash repeats return the same acceptance; stale version/hash cannot be silently accepted.
- Permanent ban preserves identity, rule/audit/finance history, blocks login/capabilities and same-canonical-mailbox re-registration. ACCOUNT_SUSPENDED/ACCOUNT_BANNED mapping follows spec; restricted accounts require scoped capability checks, not a blanket guessed permission.
- Logout revokes session/family; logout-all revokes every actor session. Staff MFA and sensitive step-up remain mandatory and are not implemented by the Player draft.

Outstanding review decisions: email expiry/resend/rate limits, access for unverified accounts, stale-rule conflict code, MFA challenge contract and recovery flow. No endpoint implementation is authorized by lint success alone.

Frontend co-review must confirm DTOs, registration/login UX, token storage, error handling and single-flight refresh. Resolve the open security-policy decisions above; then merge into `docs/api/openapi.yaml`, regenerate fixtures/clients and implement Identity. No Auth endpoint is implemented by this CCR.
