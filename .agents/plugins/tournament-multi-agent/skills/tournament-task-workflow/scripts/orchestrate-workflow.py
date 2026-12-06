"""
Dynamic Multi-Agent Workflow Orchestrator for TournamentPlatform (`run_workflow`).

Automates the closed-loop handoff between the 3 specialized plugin agents:
  1. planner-agent:  Reads project spec files -> writes TODO tasks to TASKS.md
  2. coder-agent:    Executes REWORK / TODO tasks -> writes code -> sets WAITING_REVIEW
  3. reviewer-agent: Tests & audits WAITING_REVIEW tasks -> sets DONE or REWORK

Usage via `run_workflow` tool:
  run_workflow(
    ScriptPath="e:/tournament/TournamentPlatform/.agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/orchestrate-workflow.py",
    Description="Run TournamentPlatform Planner -> Coder -> Reviewer workflow",
    Args={"spec_focus": "Optional spec or work-package focus", "max_rework_cycles": 3}
  )
"""

import json

spec_focus = (args or {}).get(
    "spec_focus",
    "docs/Tournament_Platform_System_Specification_v2.5.md and docs/BACKEND_GAP_AND_IMPLEMENTATION_SPEC.md",
)
max_rework_cycles = int((args or {}).get("max_rework_cycles", 3))
max_tasks_per_run = int((args or {}).get("max_tasks_per_run", 5))

BOARD_SCRIPT = ".agents/plugins/tournament-multi-agent/skills/tournament-task-workflow/scripts/task-board.mjs"

PLANNER_SCHEMA = {
    "type": "object",
    "properties": {
        "planned_tasks": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": ["planned_tasks", "summary"],
}

CODER_SCHEMA = {
    "type": "object",
    "properties": {
        "task_id": {"type": "string"},
        "status": {"type": "string"},
        "files_changed": {"type": "array", "items": {"type": "string"}},
        "verification_summary": {"type": "string"},
    },
    "required": ["task_id", "status", "files_changed", "verification_summary"],
}

REVIEWER_SCHEMA = {
    "type": "object",
    "properties": {
        "task_id": {"type": "string"},
        "verdict": {"type": "string", "enum": ["DONE", "REWORK"]},
        "review_notes": {"type": "string"},
    },
    "required": ["task_id", "verdict", "review_notes"],
}


async def run_planner_if_needed():
    phase("1. Planning (Planner-Agent)")
    plan_res = await agent(
        prompt=(
            f"Check TASKS.md using `node {BOARD_SCRIPT} status --json`. "
            f"If TASKS.md is missing or has no actionable tasks for ({spec_focus}), "
            f"read the authoritative TournamentPlatform specifications ({spec_focus}) and CODEX.md, "
            f"and add well-scoped vertical-slice TODO tasks to TASKS.md using `node {BOARD_SCRIPT} add ...`. "
            f"If TASKS.md already has actionable tasks, keep them intact and report their IDs."
        ),
        schema=PLANNER_SCHEMA,
        role="Planner-Agent: Spec -> TASKS.md",
        type_name="planner-agent",
    )
    log(f"Planner summary: {plan_res['summary']} (Tasks: {plan_res['planned_tasks']})")
    return plan_res


async def process_task_cycle(task_id):
    for attempt in range(1, max_rework_cycles + 1):
        phase(f"2. Coding {task_id} (Attempt {attempt}/{max_rework_cycles})")
        code_res = await agent(
            prompt=(
                f"Execute task {task_id} in TASKS.md. "
                f"Read its Spec References, Acceptance Criteria, and any Reviewer Notes. "
                f"Implement the code and tests adhering strictly to CODEX.md guardrails, "
                f"run verification checks, and update {task_id} status to WAITING_REVIEW "
                f"using `node {BOARD_SCRIPT} transition --id {task_id} --status WAITING_REVIEW ...`."
            ),
            schema=CODER_SCHEMA,
            role=f"Coder-Agent: {task_id} (Attempt {attempt})",
            type_name="coder-agent",
        )
        log(f"Coder completed {task_id} -> {code_res['status']}: {code_res['verification_summary']}")

        phase(f"3. Reviewing {task_id} (Attempt {attempt}/{max_rework_cycles})")
        review_res = await agent(
            prompt=(
                f"Review task {task_id} in TASKS.md (status WAITING_REVIEW). "
                f"Audit all changed files ({', '.join(code_res['files_changed'])}) against Spec References and CODEX.md. "
                f"Run typecheck and test suites. Update {task_id} status in TASKS.md to DONE or REWORK "
                f"using `node {BOARD_SCRIPT} transition --id {task_id} --status DONE|REWORK ...`."
            ),
            schema=REVIEWER_SCHEMA,
            role=f"Reviewer-Agent: {task_id} (Attempt {attempt})",
            type_name="reviewer-agent",
        )
        log(f"Reviewer verdict for {task_id}: {review_res['verdict']} — {review_res['review_notes']}")

        if review_res["verdict"] == "DONE":
            return {"task_id": task_id, "final_status": "DONE", "attempts": attempt}

    return {"task_id": task_id, "final_status": "REWORK_LIMIT_REACHED", "attempts": max_rework_cycles}


plan_info = await run_planner_if_needed()
target_tasks = plan_info["planned_tasks"][:max_tasks_per_run]
results = await pipeline(target_tasks, process_task_cycle)
print(json.dumps({"workflow_results": results}, indent=2))
