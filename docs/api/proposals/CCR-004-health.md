# CCR-004 — /live and /ready

Implementation scope requested by project owner; contract based on Backend v2.2 §42.1. Client co-review remains pending for dependent adoption. Existing /health is unchanged.

GET /api/v1/live reports process liveness without external dependency checks. GET /api/v1/ready verifies PostgreSQL connectivity, non-superuser runtime role and expected migrations. Redis failure reports degraded Redis but does not mark core REST dead. Success responses use success/data/meta; DB failure returns 503 with shared ErrorEnvelope and sanitized dependency status in error.details. Checks must remain bounded. This is not a business authorization or financial capability signal.
