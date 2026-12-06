# CCR-020 — Frontend integration tooling (draft-local)

No business endpoint/state/authority change. Approved `docs/api/openapi.yaml` and draft CCR sources remain separate authorities. `frontend-sources.json` explicitly selects sources, resolves duplicate operations to their newest applicable contract and excludes gated/unimplemented APIs. Generated bundles/SDK are integration artifacts, never promotion to approved/production.

Generated local OpenAPI includes approved bootstrap plus selected HTTP-local experimental slices, source provenance and integration status. Supporting external component references are resolved only within `docs/api`, schema/security namespaces prevent collisions, and new duplicate operations fail without explicit selection. Catalog retains exclusions/reasons/superseded sources. The existing published bootstrap is unchanged. Uncatalogued legacy controllers are not automatically certified or exposed by SDK generation.

Standalone Swagger UI binds 127.0.0.1:3300, serves only allow-listed local assets/contracts, no CDN/validator or backend proxy. Try-it-out is disabled, authorization is not persisted and CSP limits network to the docs origin. It cannot open registration gates or call production providers. API server is still 3000, not 3300.

TypeScript SDK generates types from the local bundle and uses typed fetch; gated operations are absent from paths. Local loopback `/api/v1` URLs only, no cross-origin cookies, redirects, automatic retries, refresh rotation or stored tokens. Caller supplies access token in memory and explicit mutation key. Server eligibility remains authoritative. Dart integration uses the same OpenAPI; generated Dart SDK/app wiring is not claimed by this slice.

Web development ports fixed to Operator 4100/Admin 4200 on loopback (Flutter Web guide 4300). Local Auth development/test permits CORS only for exact loopback origins, Authorization/Content-Type/Idempotency-Key/request-correlation headers; no wildcard or credential cookies. Production/local-Auth-off behavior stays without this local CORS policy. CORS is browser transport, not authorization or an Admin grant. Existing Rules-only proxy remains narrow and unchanged; it is not a generic backend proxy.

Frontend guide must disclose demo/mock panels, source/provider gates, policy/role/MFA provisioning, database migration ownership and emulator loopback limits. No migration, seed, role grant, provider activation or frontend API wiring is performed by generating docs/SDK.
