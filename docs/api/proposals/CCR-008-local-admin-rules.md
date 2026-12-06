# CCR-008 — Local Rules Admin authoring

Status: draft-local / 2026-10-13. User authorized local Admin rule editing without code/SQL. Not production staff authentication, not a frozen contract, not Game rule/template/schedule publishing. System/Backend v2.2 remain authoritative.

## Scope and safeguards

- Existing verified ACTIVE account needs a one-time privileged **interactive** local bootstrap. No account is promoted by migrations/signup; no grant endpoint. Capability is only RULES_ADMIN, not System Admin or finance/moderation.
- TOTP enrollment verified before granting access; secret encrypted AES-256-GCM with account-bound AAD and context-separated HKDF key from local signing material. Local key rotation invalidates enrollment; recovery/re-enrollment UX is pending. Bootstrap file contains secret; ignored `.cache`, private ACL required on Windows, delete after enrollment.
- Player login creates the session; `POST /admin/auth/step-up` checks DB capability, ACTIVE status and six-digit TOTP (30-second step, ±1 step, monotonic anti-replay). Proof expires in 15 minutes and is bound to session. Refresh never extends MFA. Revoked/banned/suspended/restricted staff denied on every operation. Redis MFA limit 5/min/IP; other actions 20/min/IP.
- Draft content plain text, UTF-8 ≤60,000 bytes, type allowlist, version 1–128 chars. `PATCH` is full text replacement with optimistic `expected_revision`; not JSON Merge Patch. Actor, IDs, hash and timestamps server-owned. All three supported onboarding types remain mandatory. Optional policy types require separate contract review.
- Preview is raw escaped text in browser, NOT Markdown/HTML execution. Tokens kept only in memory; logout/reload requires login. BFF only forwards allowlisted methods/paths to loopback; same-origin mutation checks and no-store responses. `/rules` is separate from mock dashboard identity/stats.
- Publish needs `expected_revision`, non-empty `reason` ≤500 chars, optional ISO timestamp with timezone. Omitted timestamp means DB clock now. No backdating; effective time must be strictly after all existing publications of that type. Existing version conflicts (409). A scheduled version cannot be reordered/cancelled in this slice; create a later corrective version.
- Published metadata/content/draft immutable in DB. Same-draft retry returns existing result without duplicate audit; explicit different effective time conflicts. Same-type advisory lock shared with acceptance/eligibility prevents mixed-version protected effects.
- Draft, publication text/hash and audit commit atomically. Publication audit carries type/version/hash/revision/effective time/reason; no content/credentials. History of previous acceptances is never rewritten. New current version requires new acceptance before protected operations.
- No RULE_PUBLISHED event invented: publication audit is transactional; notification/realtime/event transport awaits an approved registry/contract.
- Admin lists limited to most recent 100 entries, no pagination in this local slice. Durable database retains all entries. Missing historic text displays an explicit error, never silent old-text fallback.

## API inventory

All under `/api/v1`, local opt-in only, bearer session required. Admin actions also require capability and fresh MFA (step-up itself requires capability, not existing proof). Unknown/injected fields 400, missing/invalid session 401, staff/MFA denial 403, disabled local mode 404, revision/version conflict 409, throttle 429, unavailable dependency 503.

| Method / path | Input | Output `data` |
| --- | --- | --- |
| POST /admin/auth/step-up | `{code}` | `{capability: RULES_ADMIN, verified_until}` |
| GET /admin/rules/drafts | none | newest 100 draft/published rows |
| POST /admin/rules/drafts | `{rule_type,rule_version,content}` | created draft |
| PATCH /admin/rules/drafts/{id} | full text fields + `expected_revision` | revised draft |
| POST /admin/rules/drafts/{id}/publish | `{expected_revision,reason,effective_from?}` | immutable published draft |
| GET /admin/rules/versions | none | newest 100 published immutable documents/texts |

Draft row: `id,rule_type,rule_version,content,revision,published_at,effective_from,updated_at`. Publication does not increment draft revision; content revision remains stable for safe retries.

Verification: automated Node tests, isolated PostgreSQL HTTP integration and Chrome UI test; see current evidence in [backend progress](../../backend-progress.md). No production deployment, maker-checker, WebAuthn, admin account recovery, full staff RBAC/ABAC or real notification delivery claimed.
