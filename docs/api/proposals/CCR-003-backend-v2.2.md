# CCR-003 — Backend Work Package v2.2 alignment

Owner requested implementation/update on 13/10/2026. Frontend co-review remains pending for client-facing changes. Source: Backend v2.2 §24/26/29/41/48.

- Auth draft changes verification confirmation to POST /auth/verify-email as specified in §24.2. Other recovery/logout/verification-request policies remain draft.
- Typed ApplicationError maps the implemented registry subset to stable status/message; unknown exceptions remain sanitized. Idempotency mismatch now uses typed IDEMPOTENCY_KEY_REUSED.
- Outbox migration 0003 preserves old event rows/payload and adds persistent attempts/due time/dead-letter marker and sanitized delivery failure code. Single-event claim remains a safe baseline; configurable batch orchestration is deferred. Default max attempts=5 (adapter argument), retry=1/2/4... seconds capped at 300s. Operational policy requires review before Production. Dead-letter marker is queryable but attention delivery/requeue command is not implemented.
- Alpha real-money remains unconditionally disabled; startup rejects env attempts to enable it. No compliance approval-state implementation exists.
- Success envelope and /live,/ready endpoints in v2.2 need coordinated contract update before client cutover; current /health remains legacy-compatible liveness. No silently breaking health response change.
- Event envelope currently uses legacy data, while v2.2 specifies actor/payload. A reviewed versioned event schema/mapping is required before real consumers; do not silently reinterpret data as payload.
- System §2.2 mandates Gmail/googlemail alias canonicalization. Backend §7.2 makes it conditional; System remains authoritative. Auth draft retains System policy until reviewed ADR changes it.
