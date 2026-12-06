# CCR-007 — Local Identity / Rules integration

Status: implemented local experiment, not production contract approval. Extends CCR-006 under the user's local implementation request. The published bootstrap API and production INT-001 drafts remain unchanged.

## Local contract

Machine-readable contract: [local-rules.yaml](local-rules.yaml).

- GET /rules: authenticated, verified, non-suspended/non-banned actor; success/data array of current effective documents including actual immutable content, content_ref, hash/version/effective_from/required. Future documents are excluded. Empty array means no documents published; does NOT mean eligibility passed. Unlike the original draft's anonymous reading, this local endpoint requires the existing local session; anonymous onboarding remains for production co-review.
- GET /users/me/rule-acceptances: actor's history only, never another user's records. Does not require prior acceptance; avoids locking the user out of the acceptance/recovery flow.
- POST /users/me/rule-acceptances: accepts only rule_type, rule_version (1–128 chars), content_hash (64 lowercase hex). Reject extra actor/time fields with 400. Server session supplies actor, server clock supplies accepted_at. Repeat current acceptance returns the same record/time with 200 and no duplicate version/Audit/Outbox change. Old/future/hash mismatch maps authoritative REQUIRED_RULE_NOT_ACCEPTED (422), not the production draft's proposed 409.
- All routes are gated by AUTH_LOCAL_ENABLED, development/test validation and Redis rate limits; no-store response, standard success/data/meta or sanitized error envelope. Disabled routes return 404; invalid/revoked sessions 401; sanctions 403; malformed DTOs 400; missing readable content 503; Redis limit 429.

## Transaction and policy boundary

withSessionActor rechecks the live account/session inside the protected transaction. Lock order: user FOR UPDATE → session FOR SHARE → sorted rule-type advisory locks. AcceptRuleVersion uses the existing adapter within that same transaction, committing Acceptance + user version + Audit + Outbox together. Logout/refresh use compatible user-first order. Existing rule publication must acquire the same identity-rule advisory lock.

LocalRulesService.withEligibility is a reusable rule prerequisite boundary for future application commands. It always requires COMMUNITY_RULES; Player participation passes PLAYER_CODE_OF_CONDUCT, Operator assignment passes OPERATOR_CODE_OF_CONDUCT. It checks the exact effective version/hash and required flag, and invokes work only after passing. Work must use the supplied transaction for canonical effects. It does not grant staff roles, verify assignment, or replace resource authorization/restricted-account capability checks; those remain command-specific. Profile/login/logout/acceptance must not be blocked by missing acceptance.

Migration 0007 adds immutable text with FK to the exact rule metadata/hash, database SHA-256 CHECK over UTF-8 content and runtime SELECT-only grants. No content is seeded into tournament, no fake legal text is approved. Latest metadata is selected before its content join: missing new content must fail closed, never silently fall back to old text.

RULE_ACCEPTED remains a draft internal Outbox event; no transport or public event-envelope approval is claimed. No gameplay, finance, Operator-role assignment or production Auth endpoint is added by this CCR.

## Test plan / local use

Real PostgreSQL/Redis/Mailpit integration covers missing acceptance/documents, current text/hash, future/stale/mismatched submissions, actor/time injection, concurrent repeat acceptance, one aggregate version/event, scoped history, required Player code, new-version invalidation, rollback of a failed protected command, missing-content fail-closed, immutable text/runtime write denial and banned/suspended sessions. All fixtures are explicitly non-legal and exist only in *_test database. Reviewed real rule text/publication workflow remains a release prerequisite.

PostgreSQL references: [pgcrypto digest](https://www.postgresql.org/docs/current/pgcrypto.html), [transaction/advisory locks](https://www.postgresql.org/docs/current/explicit-locking.html).
