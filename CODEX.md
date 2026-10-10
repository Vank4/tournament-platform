# Tournament Platform — AI Development Guardrails

## Source-of-truth order

1. `docs/Tournament_Platform_System_Specification_v1.4.md`.
2. `docs/api/openapi.yaml`, `docs/events/event-registry.yaml` and approved shared registries.
3. Backend/Frontend Work Package v1.4.
4. Approved ADRs in `docs/decisions/`.
5. Implementation, generated code, mock and fixtures.

## Mandatory boundaries

- Frontend never owns eligibility, Wallet, registration phase, result finality, bracket advancement or authorization.
- Domain code must not depend on NestJS, PostgreSQL, Redis, Flutter or vendor SDKs.
- Worker issues application commands and must not rewrite canonical Wallet/Result state directly.
- Realtime authenticates subscriptions and fans out committed events; it is not a source of truth.
- Modules communicate through public application interfaces or committed events, not another module's tables/repositories.
- Generated API/event code is never edited manually.

## Change rules

- Do not invent endpoint, field, enum, state or event. Update the authoritative contract through CCR first.
- Critical mutations require authorization, validation, idempotency and an explicit concurrency strategy.
- Never expose or log tokens, passwords, lobby credentials, payment secrets, PII or private evidence.
- Implement by vertical slice: contract → fixture/mock → domain/application → adapter/UI → tests → integration/visual QA.
- Project documents and project-authoritative skills override third-party AI skills.

