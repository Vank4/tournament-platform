# CCR-002 — Foundation contract alignment

Implementation requested by project owner on 13/10/2026; Frontend co-review pending.

- Document existing GET /health as liveness; no claim of PostgreSQL/Redis readiness.
- Align request_id/correlation_id with UUID. Invalid incoming headers are replaced; clients treating arbitrary request IDs as echoed values must update.
- ErrorEnvelope adds optional correlation_id; generic error codes remain bootstrap-only. Domain-specific error mapping must be published with each business slice, not invented globally.
- Infrastructure record migration is internal, not a published domain event schema. No producer/consumer job or exactly-once guarantee is declared complete by creating tables.
