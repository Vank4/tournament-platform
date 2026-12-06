# TournamentPlatform Multi-Agent System Rules

When the user asks to plan tasks from specs, execute tasks in `TASKS.md`, review `WAITING_REVIEW` tasks, or run the multi-agent workflow for `TournamentPlatform`, follow these orchestration rules:

## 1. Sub-Agent Roster & Strict Separation of Duties

1. **`planner-agent` (Planner-Agent)**:
   - Reads `TournamentPlatform` specification files (`docs/Tournament_Platform_System_Specification_v2.5.md`, `docs/api/openapi.yaml`, `docs/events/event-registry.yaml`, work packages, and ADRs/CCRs).
   - Writes or updates vertical-slice tasks in `TASKS.md` with initial status `TODO`.
   - Never writes production application code.
2. **`coder-agent` (Coder-Agent)**:
   - Reads `TASKS.md` and claims tasks in `REWORK` (highest priority) or `TODO` status.
   - Implements the code and tests following `CODEX.md` vertical-slice and clean-architecture boundaries.
   - Updates task status in `TASKS.md` to `WAITING_REVIEW` with changed files and implementation notes.
   - Never marks a task `DONE`.
3. **`reviewer-agent` (Reviewer-Agent)**:
   - Reads `TASKS.md` for tasks in `WAITING_REVIEW` status.
   - Audits code against referenced specs and `CODEX.md`, and runs automated test/typecheck suites.
   - Updates task status in `TASKS.md` to `DONE` (if all checks and specs pass) or `REWORK` (with specific, actionable defect notes).
   - Never silently edits production code to fix defects.

## 2. Task State Machine (`TASKS.md`)

All multi-agent tasks follow this state machine in `TASKS.md` at the repository root:

```text
[Planner-Agent] ──creates──> TODO ──[Coder-Agent]──> WAITING_REVIEW ──[Reviewer-Agent]──> DONE
                                                              │
                                                              └──(defects found)──> REWORK ──[Coder-Agent]──> WAITING_REVIEW
```

## 3. Workflow Automation

Before running multi-agent task operations, read the `tournament-task-workflow` skill at `.agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/SKILL.md`. Use `.agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs` to inspect and transition `TASKS.md` deterministically, and automatically chain `planner-agent` -> `coder-agent` -> `reviewer-agent` (including `REWORK` loops) until targeted tasks reach `DONE`.
