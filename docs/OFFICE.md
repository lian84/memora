# Memora Office

**English** | [Italiano](OFFICE.it.md)

Office is the workspace for persistent bots. It is organized as a three-tab
console: **Regia**, **Task** and **Specialisti**. The Project Manager is the only
orchestrator; specialist chats remain inside the Office.

## Current status

Implemented:

- persistent office roster with five default bots:
  - Project Manager;
  - Scout;
  - Scribe;
  - Librarian;
  - Sentinel;
- per-bot provider, model, reasoning, mission, memory scope, approval policy,
  web access and limits;
- PM-only task creation through Office tools;
- task execution through the existing Pi Coding Agent `AgentService`;
- task state, attempts, output, session ID and artifacts; the task chat is
  reachable while the task is running and polls transcript/artifacts live;
- **Office** button in the sidebar and a tabbed Office console;
- embedded Regia chat with an Office-level project rail; the active project
  supplies per-turn memory, sources and project prompt;
- PM tools to list bots/projects/tasks, create and start specialist tasks, wait
  for results and publish one project result chat per request;
- no session context/MCP panel and no web toggle in the Regia; project properties
  are read-only in the left rail and edited from project settings;
- Kanban from left to right with animated status movement;
- specialist cards with free/busy/approval state, task history, settings gear and
  an Office-confined direct chat;
- task approval with three outcomes: Approve, Reject with revision, Close;
- task and direct-chat sessions are filtered from the normal sidebar;
- task chat hides the internal prompt/personality envelope and shows the
  objective/checklist instead;
- task approval gates with artifact previews; raw technical output is collapsed;
- web search remains a specialist capability and is hidden from the PM/task
  composers;
- task graph fields (`requestId`, `dependsOn`, `inputRefs`, `noteRequired`) and
  request-level progress in the Task view;
- a durable event queue and serial PM worker: the PM wakes in short turns when a
  task completes, fails or needs a decision;
- operational task checklists shown in Kanban and task chat; specialists update
  them with `office_update_subtask`;
- handoff notes in `files/notes/<requestId>/` and final deliverables promoted to
  `artifacts/<requestId>/` in the project;
- multiple deferred artifacts per turn are queued instead of overwritten.

Not yet implemented:

- a deterministic acceptance/revision loop with enforced retries;
- an approval inbox and action-level gates for external side effects;
- scheduled/email/webhook triggers;
- PM-only Telegram chat;
- bot proposals/hiring;
- budget enforcement and run quotas;
- bot-to-bot delegation.

## Data

All runtime data stays outside the repository:

```text
$MEMORA_DATA_DIR/office/
├── bots.json
├── state.json
├── events.json
└── tasks/
    └── task_<uuid>.json
```

Task output and handoff files live in the project:

```text
projects/<project-id>/
├── artifacts/<requestId>/<taskId>/
└── files/notes/<requestId>/<taskId>-<bot>.md
```

`bots.json` and task files are mode `0600`. The store is file-based; SQLite is
not the source of truth for the office.

A bot is a runtime identity, not a replacement for an agent profile. The
optional `agentProfileId` adds persona and skills; the mission supplies the
office role.

## Task lifecycle

```text
queued → running → waiting_approval → completed
                 │                    ├→ revision_requested → new queued revision
                 │                    └→ closed
                 ├→ failed / timeout / interrupted / cancelled
```

A task contains:

```text
id, botId, projectId, objective, acceptanceCriteria
status, attempts, maxAttempts
sessionId, output, error, artifacts
createdAt, startedAt, finishedAt, updatedAt
```

A task persists its session as soon as it is created, so the chat is available
while it runs. A completed task keeps that session for reasoning and artifact
inspection. Running tasks are marked `interrupted` on restart.

## API

```text
GET   /api/office
GET   /api/office/bots/:id
PATCH /api/office/bots/:id
POST  /api/office/tasks
GET   /api/office/tasks/:id
POST  /api/office/tasks/:id/run
POST  /api/office/tasks/:id/approve
POST  /api/office/tasks/:id/reject  (returns task + revision)
POST  /api/office/tasks/:id/close
POST  /api/office/bots/:id/chat
POST  /api/office/pm/session
```

All routes use the existing authentication guard. Project IDs are validated
against the project store before a task is created.

## Execution

The runner calls `AgentService.createSession` with the bot's model settings,
project and optional agent profile. It enables web access when configured,
sends the task prompt, waits with the bot timeout, then stores the last assistant
text and artifact metadata.

The prompt includes the bot mission, objective and acceptance criteria. The
runner never invokes shell or coding tools; specialist sessions use the same
isolated assistant policy as normal Memora sessions.

The PM session uses the seeded `project-manager` profile and receives eight
Office tools, including project listing and result publishing. It can create
and start tasks, wait for a bounded time, read results and publish one summary
chat into the selected project. Without a selected project the result stays in
the Regia. The PM does not gain the specialist chat or the ability to change
configuration.

## Security and limits

- No provider keys are stored in Office files.
- Bots can only use the configured session tools; the runner does not grant
  filesystem or shell access.
- Approval has three outcomes: approve, reject with a linked revision, and
  close without a revision. A future gate must approve the exact external action
  and payload.
- Task and direct-chat sessions are hidden from the normal sidebar and remain in
  the Office.
- A paused bot cannot receive new tasks.
- A task cannot exceed its configured attempt limit.
- Tasks with `approvalRequired` stop in `waiting_approval`; only the user can
  approve or reject them. Approval shows artifacts first and collapses raw
  technical output.
- Running tasks are interrupted on process restart rather than silently resumed.
- Task output is capped in storage; full transcripts remain in Pi session files.

## Next milestones

1. Deterministic request graph and request-level decisions.
2. Event coalescing and milestone notification policy.
3. Copy published result artifacts into the result chat.
4. Telegram PM chat.
2. Telegram PM chat and Office notifications.
3. Persistent schedule/email/webhook triggers.
4. Bot proposals and controlled hiring.
5. Budgets, quotas and metrics.
6. Copy published result artifacts into the result chat.
7. Optional Pi Durable spike and runtime decision.

See [ADR-079](DECISIONS.md) for the architecture decision.
