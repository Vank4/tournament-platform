# Tournament Platform Multi-Agent System (`tournament-multi-agent`)

A spec-driven multi-agent system plugin for **TournamentPlatform** with 3 specialized sub-agents and automated task state-machine orchestration via `TASKS.md`.

## Included Customizations

### 1. Sub-Agents (`agents/`)
- **`planner-agent`** ([agents/planner-agent.md](./agents/planner-agent.md)):
  Reads `TournamentPlatform` specification files (`docs/Tournament_Platform_System_Specification_v2.5.md`, `docs/api/openapi.yaml`, `docs/events/event-registry.yaml`, work packages, and ADRs/CCRs), decomposes requirements into vertical slices, and writes `TODO` tasks to `TASKS.md`.
- **`coder-agent`** ([agents/coder-agent.md](./agents/coder-agent.md)):
  Reads `TASKS.md`, claims `REWORK` (highest priority) or `TODO` tasks, implements vertical-slice code and tests following `CODEX.md`, runs verification checks, and transitions task status to `WAITING_REVIEW`.
- **`reviewer-agent`** ([agents/reviewer-agent.md](./agents/reviewer-agent.md)):
  Audits and tests `WAITING_REVIEW` tasks in `TASKS.md` against project specs and `CODEX.md` boundaries, transitioning task status to `DONE` or `REWORK` with actionable review notes.

### 2. Workflow Skill & Automation Scripts (`skills/tournament-task-workflow/`)
- **Skill (`tournament-task-workflow`)**: Teaches the coordinator agent how to chain `planner-agent` -> `coder-agent` -> `reviewer-agent` (with automatic `REWORK` retry loops).
- **Task Board CLI (`scripts/task-board.mjs`)**: Zero-dependency Node.js CLI for deterministically initializing, querying, adding, and transitioning tasks in `TASKS.md`.
- **Dynamic Workflow Script (`scripts/orchestrate-workflow.py`)**: Python workflow script for Antigravity's `run_workflow` tool to execute the closed-loop `Plan -> Code -> Review -> Rework -> Done` pipeline automatically.

### 3. Always-On Orchestration Rules (`rules/AGENTS.md`)
- Enforces separation of duties across `planner-agent`, `coder-agent`, and `reviewer-agent` and ensures `TASKS.md` state transitions stay consistent.
