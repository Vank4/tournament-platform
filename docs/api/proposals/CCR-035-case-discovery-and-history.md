# CCR-035 — Admin case discovery and private evidence pagination

Draft/local. Add `GET /admin/moderation/exception-cases` with MODERATION + current staff MFA, strict `page` (1..100000), `limit` (1..100, default20), optional `state=OPEN|CLOSED|ALL` (default OPEN). Return only IDs, kind, instance_id, revision, created_at and closed_at; decimal-string total. No subject, note, evidence, source hash or financial authority in discovery. Case discovery is staff triage, not permission to read/resolve a case. Existing per-case independence/ownership checks apply independently to private reads and all decisions.

Add `GET /exception-cases/{id}/evidence` with strict `after` sequence (0..2147483647, default0) and `limit` (1..100, default50). Reuse the existing owner/independent staff source and session authorization; immutable ordered evidence, next_after nullable integer and has_more boolean. Every page is audited without evidence contents. No arbitrary actor, offset-based truncation, public cache or history deletion. Existing detail response stays backward compatible.

Both routes require session, rate limit, no-store and reject unknown query parameters. They are read-only; no migration or business event. OpenAPI is in local-exception-workflow.json before frontend artifacts are regenerated.
