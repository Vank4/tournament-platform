---
name: tournament-task-workflow
description: >-
  Orchestrates the automated multi-agent task workflow for TournamentPlatform across
  Planner-Agent (specs -> TASKS.md TODO), Coder-Agent (TODO/REWORK -> code -> WAITING_REVIEW),
  and Reviewer-Agent (WAITING_REVIEW -> test/audit -> DONE or REWORK). Use this skill whenever
  the user asks to plan tasks from specs, execute tasks in TASKS.md, review code against specs,
  or run the multi-agent workflow.
---

# TournamentPlatform Multi-Agent Task Workflow

This skill coordinates the three specialized sub-agents bundled in the `tournament-multi-agent` plugin:
1. **`planner-agent`**: Reads `TournamentPlatform` specs (`docs/Tournament_Platform_System_Specification_v2.5.md`, `docs/api/openapi.yaml`, `docs/events/event-registry.yaml`, work packages) and populates `TASKS.md` with `TODO` tasks.
2. **`coder-agent`**: Claims `REWORK` (highest priority) or `TODO` tasks from `TASKS.md`, implements vertical-slice code and tests, and updates status to `WAITING_REVIEW`.
3. **`reviewer-agent`**: Audits and tests `WAITING_REVIEW` tasks against specs and `CODEX.md`, updating status to `DONE` or `REWORK`.

---

## 1. Deterministic Task Board CLI (`scripts/task-board.mjs`)

Always use [task-board.mjs](./scripts/task-board.mjs) to inspect, initialize, add, or transition tasks in `TASKS.md` so the summary table and task blocks stay synchronized:

```powershell
# 1. Initialize TASKS.md if it doesn't exist yet
node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs init

# 2. Check board summary & recommended next agent action (JSON output with --json)
node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs status

# 3. Get the next task for Coder-Agent (prioritizes REWORK over TODO)
node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs next --role coder

# 4. Get the next task for Reviewer-Agent (picks WAITING_REVIEW)
node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs next --role reviewer

# 5. Add a new task (used by Planner-Agent)
node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs add `
  --id "TASK-001" `
  --title "Task title" `
  --scope "apps/api, packages/api-contracts" `
  --specs "docs/Tournament_Platform_System_Specification_v2.5.md, docs/api/openapi.yaml" `
  --criteria "1. First criterion; 2. Second criterion; 3. Pass npm run typecheck"

# 6. Transition a task's status (used by Coder-Agent and Reviewer-Agent)
node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs transition `
  --id "TASK-001" `
  --status "WAITING_REVIEW" `
  --files "apps/api/src/..." `
  --notes "Implemented slice and verified with npm run typecheck."
```

---

## 2. Automated Workflow Execution Loop

When the user asks to run the full workflow (or to process tasks end-to-end), act as the **Workflow Coordinator** and execute the state machine automatically without stopping between handoffs until all targeted tasks are `DONE` (or a task exceeds `MAX_REWORK_RETRIES = 3`):

```text
┌─────────────────┐     writes TODO      ┌──────────────┐
│  planner-agent  │ ───────────────────► │   TASKS.md   │
└─────────────────┘                      └──────┬───────┘
                                                │
       ┌────────────────────────────────────────┴────────────────────────────────────────┐
       ▼ (claims REWORK or TODO)                                                         ▼ (claims WAITING_REVIEW)
┌─────────────────┐   updates to WAITING_REVIEW   ┌────────────────┐   updates to DONE / REWORK   ┌─────────────────┐
│   coder-agent   │ ────────────────────────────► │   TASKS.md     │ ◄─────────────────────────── │ reviewer-agent  │
└─────────────────┘                               └────────────────┘                              └─────────────────┘
```

### Step-by-Step Coordinator Loop (via `invoke_subagent`)

1. **Check or Plan (`planner-agent`)**:
   - Run `node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs status --json`.
   - If `TASKS.md` is missing, empty, or the user requested planning for a new spec/feature/work-package slice, invoke `planner-agent`:
     ```json
     {
       "TypeName": "planner-agent",
       "Role": "Planner-Agent (Spec to TASKS.md)",
       "Prompt": "Read the relevant TournamentPlatform spec files (<target specs>) and CODEX.md. Decompose the requested work into vertical-slice tasks in TASKS.md with status TODO using .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs. Return the list of created TASK IDs."
     }
     ```
2. **Execute Next Coding Task (`coder-agent`)**:
   - Query `node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs next --role coder --json`.
   - When a `REWORK` or `TODO` task is returned, invoke `coder-agent`:
     ```json
     {
       "TypeName": "coder-agent",
       "Role": "Coder-Agent (TASK-XXX)",
       "Prompt": "Execute task TASK-XXX from TASKS.md. Read its Spec References and Acceptance Criteria (and Reviewer Notes if status is REWORK). Implement the code changes following CODEX.md guardrails, run verification checks, and use task-board.mjs transition to set TASK-XXX status to WAITING_REVIEW."
     }
     ```
3. **Execute Review & QA (`reviewer-agent`)**:
   - Once `coder-agent` completes and marks the task `WAITING_REVIEW`, immediately invoke `reviewer-agent`:
     ```json
     {
       "TypeName": "reviewer-agent",
       "Role": "Reviewer-Agent (TASK-XXX)",
       "Prompt": "Review task TASK-XXX in TASKS.md (currently WAITING_REVIEW). Audit all changed files against Spec References and CODEX.md, run automated tests/typecheck, and use task-board.mjs transition to update TASK-XXX status to DONE or REWORK with detailed Reviewer Notes."
     }
     ```
4. **Evaluate Verdict & Loop**:
   - Re-run `node .agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs status --json`.
   - If the task transitioned to `REWORK` (and rework count < 3), loop back to **Step 2 (`coder-agent`)** passing the reviewer's defect notes.
   - If the task transitioned to `DONE`, proceed to the next remaining `REWORK` or `TODO` task in `TASKS.md` until all targeted tasks are `DONE`.

### Alternative: Dynamic Workflow Script (`scripts/orchestrate-workflow.py`)

If the `run_workflow` tool is available in the current environment, you can execute the entire multi-agent pipeline in one automated script call using [orchestrate-workflow.py](./scripts/orchestrate-workflow.py):
```json
{
  "ScriptPath": "e:/tournament/TournamentPlatform/.agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/orchestrate-workflow.py",
  "Description": "Run Planner -> Coder -> Reviewer multi-agent workflow on TASKS.md"
}
```
