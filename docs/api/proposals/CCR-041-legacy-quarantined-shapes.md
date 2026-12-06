# CCR-041 — Explicit legacy contract quarantine

Follow-up: [CCR-042](CCR-042-legacy-route-review.md) now records findings for every route and disables legacy cash commands. Regenerated inventory omits success responses for these two blocked commands; remaining quarantine exclusions stay in place.

**Implementation status 30/10:** real schema metadata capture succeeded against a migrated disposable PostgreSQL cluster. `local-legacy-quarantined.json` is in the manifest with **38 explicit QUARANTINED_SHAPE_ONLY exclusions**; parser/capture tests verify that none enters the SDK. HTTP inventory is now 186/186 catalogued, zero uncatalogued. This records shapes only: authorization, source, privacy, pagination and idempotency review remain required. Quarantine metadata does not disable the existing HTTP handlers or certify readiness.

Normalize the remaining 38 legacy operations as **quarantined shape inventory**, not integration-ready SDK endpoints. Five Tournament reads were separately reviewed in CCR-039; do not erase the remaining review work by counting these records as released APIs.

`local-legacy-quarantined.json` captures explicit request DTO fields and actual database row column shapes from the migrated disposable schema. Compound responses are mapped from the existing service return expressions. No business data, private evidence, account values or provider keys are captured. Arbitrary JSON is allowed only for fields whose stored type/DTO is explicitly JSON (evidence references/configuration), not as a generic success response.

All 38 operations are excluded from SDK with a visible reason: authorization/privacy, bounded pagination, idempotency and canonical-source handling require route-specific certification. Existing source/financial gates are documented; quarantine is a documentation/SDK selection status, **not a claim that HTTP access has been disabled**. Public/read-only legacy routes can still exist in the server. The old direct resolve-dispute shortcut has no success contract because it always requires canonical source. No blanket new business authorization or release gate is introduced.

Coverage must report excluded HTTP routes separately from included experimental routes. Zero uncatalogued routes means complete inventory only; 38 quarantined legacy routes remain unapproved for frontend wiring. Regenerate shapes only via an explicitly opted-in isolated PostgreSQL test, then review diffs. No production schema introspection or persistent migration.
