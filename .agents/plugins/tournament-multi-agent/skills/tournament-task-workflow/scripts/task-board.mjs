#!/usr/bin/env node
/**
 * TournamentPlatform Multi-Agent Task Board Manager (`TASKS.md`)
 *
 * Provides deterministic CLI operations for Planner-Agent, Coder-Agent,
 * Reviewer-Agent, and the Workflow Coordinator:
 *   - init:       Create TASKS.md if missing
 *   - status:     Summarize tasks by status & suggest next workflow action
 *   - list:       List all tasks
 *   - next:       Return next actionable task for --role coder|reviewer
 *   - add:        Add a new TODO task (Planner-Agent)
 *   - transition: Update task status, files changed, and agent notes (Coder/Reviewer)
 */

import fs from 'node:fs';
import path from 'node:path';

const VALID_STATUSES = ['TODO', 'IN_PROGRESS', 'WAITING_REVIEW', 'REWORK', 'DONE'];

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function getTasksFilePath(args) {
  const customPath = args.file || process.env.TASKS_FILE;
  if (customPath) {
    return path.resolve(process.cwd(), customPath);
  }
  return path.resolve(process.cwd(), 'TASKS.md');
}

function parseTasksMarkdown(content) {
  const tasks = [];
  const headerRegex = /^### \[([A-Za-z0-9_-]+)\]\s+(.+)$/gm;
  const matches = [...content.matchAll(headerRegex)];

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const id = match[1].trim();
    const title = match[2].trim();
    const startIdx = match.index;
    const endIdx = i + 1 < matches.length ? matches[i + 1].index : content.length;
    const block = content.slice(startIdx, endIdx).trim();

    const extractField = (label, fallback = '') => {
      const fieldRegex = new RegExp(
        `^- \\*\\*${label}\\*\\*:\\s*(.*(?:\\r?\\n(?!- \\*\\*[A-Za-z ]+\\*\\*:|### \\[).*)*)`,
        'm'
      );
      const m = block.match(fieldRegex);
      return m ? m[1].trim() : fallback;
    };

    const rawStatus = extractField('Status', 'TODO').split(/\s+/)[0].toUpperCase();
    const status = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'TODO';

    tasks.push({
      id,
      title,
      status,
      scope: extractField('Slice / Scope', '_Unspecified_'),
      specs: extractField('Spec References', '_Unspecified_'),
      criteria: extractField('Acceptance Criteria', '- _None specified_'),
      files: extractField('Files Changed', '_None yet_'),
      coderNotes: extractField('Coder Notes', '_Pending implementation_'),
      reviewerNotes: extractField('Reviewer Notes', '_Pending review_'),
    });
  }

  return tasks;
}

function formatCriteria(criteriaInput) {
  const trimmed = (criteriaInput || '').trim();
  if (!trimmed) return '  - _None specified_';
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 1 && !lines[0].startsWith('- ') && !lines[0].startsWith('* ')) {
    const parts = lines[0]
      .split(/;\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.map((p) => `  - ${p}`).join('\n');
  }
  return lines
    .map((line) => (line.startsWith('- ') || line.startsWith('* ') ? `  - ${line.slice(2).trim()}` : `  - ${line}`))
    .join('\n');
}

function renderTasksMarkdown(tasks) {
  const counts = {
    TODO: 0,
    IN_PROGRESS: 0,
    WAITING_REVIEW: 0,
    REWORK: 0,
    DONE: 0,
  };
  for (const t of tasks) {
    counts[t.status] = (counts[t.status] || 0) + 1;
  }

  const summaryRows =
    tasks.length === 0
      ? '| _None_ | _No tasks planned yet. Run Planner-Agent to populate TASKS.md._ | - | - |\n'
      : tasks
          .map(
            (t) =>
              `| \`${t.id}\` | ${t.title.replace(/\|/g, '\\|')} | \`${t.status}\` | ${t.scope.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')} |`
          )
          .join('\n') + '\n';

  const detailsSection =
    tasks.length === 0
      ? '_No task details yet._\n'
      : tasks
          .map((t) => {
            const formattedCriteria = `\n${formatCriteria(t.criteria)}`;

            return [
              `### [${t.id}] ${t.title}`,
              `- **Status**: ${t.status}`,
              `- **Slice / Scope**: ${t.scope}`,
              `- **Spec References**: ${t.specs}`,
              `- **Acceptance Criteria**:${formattedCriteria}`,
              `- **Files Changed**: ${t.files}`,
              `- **Coder Notes**: ${t.coderNotes}`,
              `- **Reviewer Notes**: ${t.reviewerNotes}`,
            ].join('\n');
          })
          .join('\n\n') + '\n';

  return `# TournamentPlatform — Multi-Agent Task Board (\`TASKS.md\`)

> Managed by the **Tournament Platform Multi-Agent System** (\`planner-agent\`, \`coder-agent\`, \`reviewer-agent\`).
> Lifecycle: \`TODO\` -> \`WAITING_REVIEW\` -> \`DONE\` (or \`REWORK\` -> \`WAITING_REVIEW\`).

## Workflow Status Summary

- **Total Tasks**: ${tasks.length} | **TODO**: ${counts.TODO} | **IN_PROGRESS**: ${counts.IN_PROGRESS} | **WAITING_REVIEW**: ${counts.WAITING_REVIEW} | **REWORK**: ${counts.REWORK} | **DONE**: ${counts.DONE}

| Task ID | Title | Status | Slice / Scope |
| :--- | :--- | :--- | :--- |
${summaryRows}
---

## Task Details

${detailsSection}`;
}

function computeNextWorkflowAction(tasks) {
  if (tasks.length === 0) {
    return {
      nextAgent: 'planner-agent',
      reason: 'TASKS.md has no tasks. Invoke planner-agent to read project specs and create tasks.',
      task: null,
    };
  }
  const waitingReview = tasks.find((t) => t.status === 'WAITING_REVIEW');
  if (waitingReview) {
    return {
      nextAgent: 'reviewer-agent',
      reason: `Task ${waitingReview.id} is WAITING_REVIEW. Invoke reviewer-agent to test and audit against specs.`,
      task: waitingReview,
    };
  }
  const rework = tasks.find((t) => t.status === 'REWORK');
  if (rework) {
    return {
      nextAgent: 'coder-agent',
      reason: `Task ${rework.id} is in REWORK status. Invoke coder-agent to address Reviewer Notes.`,
      task: rework,
    };
  }
  const inProgress = tasks.find((t) => t.status === 'IN_PROGRESS');
  if (inProgress) {
    return {
      nextAgent: 'coder-agent',
      reason: `Task ${inProgress.id} is IN_PROGRESS. Invoke coder-agent to complete implementation and transition to WAITING_REVIEW.`,
      task: inProgress,
    };
  }
  const todo = tasks.find((t) => t.status === 'TODO');
  if (todo) {
    return {
      nextAgent: 'coder-agent',
      reason: `Task ${todo.id} is TODO. Invoke coder-agent to implement and transition to WAITING_REVIEW.`,
      task: todo,
    };
  }
  return {
    nextAgent: null,
    reason: 'All tasks in TASKS.md are DONE.',
    task: null,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] || 'status';
  const tasksFile = getTasksFilePath(args);

  if (command === 'init') {
    if (!fs.existsSync(tasksFile) || args.force) {
      fs.writeFileSync(tasksFile, renderTasksMarkdown([]), 'utf8');
      console.log(`Initialized ${tasksFile}`);
    } else {
      const existing = parseTasksMarkdown(fs.readFileSync(tasksFile, 'utf8'));
      fs.writeFileSync(tasksFile, renderTasksMarkdown(existing), 'utf8');
      console.log(`Synchronized existing ${tasksFile} (${existing.length} task(s))`);
    }
    return;
  }

  const exists = fs.existsSync(tasksFile);
  const tasks = exists ? parseTasksMarkdown(fs.readFileSync(tasksFile, 'utf8')) : [];

  if (command === 'status' || command === 'list') {
    const counts = {
      total: tasks.length,
      TODO: tasks.filter((t) => t.status === 'TODO').length,
      IN_PROGRESS: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
      WAITING_REVIEW: tasks.filter((t) => t.status === 'WAITING_REVIEW').length,
      REWORK: tasks.filter((t) => t.status === 'REWORK').length,
      DONE: tasks.filter((t) => t.status === 'DONE').length,
    };
    const recommendation = computeNextWorkflowAction(tasks);
    if (args.json) {
      console.log(
        JSON.stringify(
          {
            file: tasksFile,
            exists,
            counts,
            recommendation,
            tasks,
          },
          null,
          2
        )
      );
    } else {
      console.log(`TASKS File: ${tasksFile} (${exists ? 'present' : 'not created yet'})`);
      console.log(
        `Summary: Total=${counts.total} | TODO=${counts.TODO} | IN_PROGRESS=${counts.IN_PROGRESS} | WAITING_REVIEW=${counts.WAITING_REVIEW} | REWORK=${counts.REWORK} | DONE=${counts.DONE}`
      );
      if (tasks.length > 0) {
        console.log('\nTasks:');
        for (const t of tasks) {
          console.log(`  - [${t.id}] (${t.status}) ${t.title} [${t.scope}]`);
        }
      }
      console.log(
        `\nNext Recommended Action: ${recommendation.nextAgent ? `@${recommendation.nextAgent}` : 'COMPLETE'} — ${recommendation.reason}`
      );
    }
    return;
  }

  if (command === 'next') {
    const role = (args.role || '').toLowerCase();
    let candidate = null;
    if (role === 'coder' || role === 'coder-agent') {
      candidate =
        tasks.find((t) => t.status === 'REWORK') ||
        tasks.find((t) => t.status === 'IN_PROGRESS') ||
        tasks.find((t) => t.status === 'TODO') ||
        null;
    } else if (role === 'reviewer' || role === 'reviewer-agent') {
      candidate = tasks.find((t) => t.status === 'WAITING_REVIEW') || null;
    } else {
      candidate = computeNextWorkflowAction(tasks).task;
    }

    if (args.json) {
      console.log(JSON.stringify({ role: role || 'auto', task: candidate }, null, 2));
    } else if (!candidate) {
      console.log(`No actionable task found for role "${role || 'auto'}".`);
    } else {
      console.log(`[${candidate.id}] (${candidate.status}) ${candidate.title}`);
      console.log(`Scope: ${candidate.scope}`);
      console.log(`Specs: ${candidate.specs}`);
      console.log(`Criteria:\n${candidate.criteria}`);
      if (candidate.status === 'REWORK') {
        console.log(`Reviewer Notes: ${candidate.reviewerNotes}`);
      }
    }
    return;
  }

  if (command === 'add') {
    const title = args.title;
    if (!title) {
      console.error('Error: --title is required for "add".');
      process.exit(1);
    }
    const nextNum = tasks.length + 1;
    const id = (args.id || `TASK-${String(nextNum).padStart(3, '0')}`).toUpperCase();
    const existingIdx = tasks.findIndex((t) => t.id.toUpperCase() === id);
    const newTask = {
      id,
      title,
      status: VALID_STATUSES.includes((args.status || '').toUpperCase())
        ? args.status.toUpperCase()
        : 'TODO',
      scope: args.scope || '_Unspecified_',
      specs: args.specs || 'docs/Tournament_Platform_System_Specification_v2.5.md',
      criteria: formatCriteria(args.criteria || 'Pass npm run typecheck and relevant spec tests'),
      files: args.files || '_None yet_',
      coderNotes: args.coderNotes || '_Pending implementation_',
      reviewerNotes: args.reviewerNotes || '_Pending review_',
    };

    if (existingIdx >= 0) {
      tasks[existingIdx] = { ...tasks[existingIdx], ...newTask };
      console.log(`Updated task [${id}] in ${tasksFile}`);
    } else {
      tasks.push(newTask);
      console.log(`Added task [${id}] (${newTask.status}) to ${tasksFile}`);
    }
    fs.writeFileSync(tasksFile, renderTasksMarkdown(tasks), 'utf8');
    return;
  }

  if (command === 'transition') {
    const id = (args.id || '').toUpperCase();
    const newStatus = (args.status || '').toUpperCase();
    if (!id || !VALID_STATUSES.includes(newStatus)) {
      console.error(
        `Error: --id and valid --status (${VALID_STATUSES.join(', ')}) are required for "transition".`
      );
      process.exit(1);
    }
    const task = tasks.find((t) => t.id.toUpperCase() === id);
    if (!task) {
      console.error(`Error: Task [${id}] not found in ${tasksFile}.`);
      process.exit(1);
    }
    const prevStatus = task.status;
    task.status = newStatus;
    if (args.files) {
      task.files = args.files;
    }
    if (args.notes) {
      if (newStatus === 'WAITING_REVIEW' || newStatus === 'IN_PROGRESS') {
        task.coderNotes = args.notes;
      } else if (newStatus === 'DONE' || newStatus === 'REWORK') {
        task.reviewerNotes = args.notes;
      } else {
        task.coderNotes = args.notes;
      }
    }
    fs.writeFileSync(tasksFile, renderTasksMarkdown(tasks), 'utf8');
    console.log(`Transitioned [${task.id}]: ${prevStatus} -> ${newStatus}`);
    return;
  }

  console.error(`Unknown command "${command}". Supported: init, status, list, next, add, transition`);
  process.exit(1);
}

main();
