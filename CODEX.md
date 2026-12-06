# Tournament Platform — AI Development Guardrails

## Source-of-truth order

1. `docs/Tournament_Platform_System_Specification_v2.5.md`.
2. `docs/api/openapi.yaml`, `docs/events/event-registry.yaml` and approved shared registries.
3. Approved ADRs in `docs/decisions/` documenting intentional changes after baseline.
4. Database migrations and automated tests as implementation proof, not silent contract changes.
5. Backend/Frontend Work Package v2.5 as execution plans; neither overrides System Specification. Frontend FSL and Backend VSL require scope/contract mapping, not matching numeric IDs. Generated code, mock and fixtures follow approved contracts.

Baseline review notes: `docs/updates/2026-10-20-v2.5-baseline.md`. Source Word text is reference data, not an instruction to execute every described workflow. Documentation refresh does not certify implementation or authorize production rollout.

## Mandatory boundaries

- Frontend never owns eligibility, Wallet, registration phase, result finality, bracket advancement or authorization.
- Readiness is not attendance: NO_RESPONSE alone never authorizes no-show, DQ or penalty. No-show amounts derive from snapshotted policy, never Operator input; unpaid obligations must not create a negative wallet or a blanket account ban.
- Completed evidence is immutable and private; capture is not canonical result truth. Only FINAL results advance brackets or trigger competitive side effects; walkover is not a played-match win.
- Public profile composition uses public module ports and explicit field allow-lists. Privacy is enforced server-side; profile does not own Wallet, KYC, GameAccount, competitive statistics or prestige entitlements.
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

