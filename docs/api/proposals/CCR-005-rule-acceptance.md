# CCR-005 — Identity Rule Acceptance application slice

Sources: System v2.2 §2.5 and Backend v2.2 §7.1/7.3. Internal application/persistence implementation; no public endpoint or auth bypass is introduced. Client/event co-review remains pending.

AcceptRuleVersion uses authenticated actor context, immutable current rule type/version/hash and injected Clock/IdGenerator. Persist UNIQUE(user_id,rule_type,rule_version), server accepted_at and content hash. Repeat exact acceptance returns original record without another audit/event/version increment. Stale/future/incorrect hash rejects REQUIRED_RULE_NOT_ACCEPTED; banned/suspended actor rejects the documented account error. Missing authenticated user is rejected internally, never inferred from request body.

RULE_ACCEPTED draft event: aggregate USER, incremented user aggregate_version; payload rule_type/rule_version/content_hash/accepted_at only; actor USER id and correlation UUID. No email/password/token/PII copied to event. This event is not activated on transport until its registry has been co-reviewed. Persistence records serve internal tests only until endpoint/auth and consumer integration gates are met.

User row lock serializes user state/version/acceptance. Per-rule-type advisory transaction lock serializes rule publication and acceptance; future PublishRule handler MUST take the same lock (`hashtextextended('identity-rule:' || rule_type,0)`). Current version = latest effective_from <= Clock.now; UNIQUE(type,effective_from) prevents ambiguous publication. Production document publication is not implemented in this slice; test/admin seed data is not an approval workflow.

Transaction includes acceptance, user version, sanitized audit and outbox; any failure rolls back all. Rule content is represented by an immutable private content_ref/hash, not seeded fabricated legal text.
