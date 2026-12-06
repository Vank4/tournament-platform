# TournamentPlatform — Multi-Agent Task Board (`TASKS.md`)

> Managed by the **Tournament Platform Multi-Agent System** (`planner-agent`, `coder-agent`, `reviewer-agent`).
> Lifecycle: `TODO` -> `WAITING_REVIEW` -> `DONE` (or `REWORK` -> `WAITING_REVIEW`).

## Workflow Status Summary

- **Total Tasks**: 1 | **TODO**: 1 | **IN_PROGRESS**: 0 | **WAITING_REVIEW**: 0 | **REWORK**: 0 | **DONE**: 0

| Task ID | Title | Status | Slice / Scope |
| :--- | :--- | :--- | :--- |
| `TASK-001` | Example vertical slice task | `TODO` | `apps/api, packages/api-contracts` |

---

## Task Details

### [TASK-001] Example vertical slice task
- **Status**: TODO
- **Slice / Scope**: `apps/api, packages/api-contracts`
- **Spec References**: `docs/Tournament_Platform_System_Specification_v2.5.md`, `docs/api/openapi.yaml`
- **Acceptance Criteria**:
  - Contract matches `docs/api/openapi.yaml`
  - Domain layer has no framework/SDK imports
  - Passes `npm run typecheck` and `npm run contracts:test`
- **Files Changed**: _None yet_
- **Coder Notes**: _Pending implementation_
- **Reviewer Notes**: _Pending review_
