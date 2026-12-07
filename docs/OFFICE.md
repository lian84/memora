# Memora Office

**English** | [Italiano](OFFICE.it.md)

Office is the workspace for persistent bots. It is organized as a three-tab
console: **Regia**, **Task** and **Specialisti**. The Project Manager is the only
orchestrator; specialist chats remain inside the Office.

## Current status

Implemented:

- persistent office roster with six default bots:
  - Project Manager;
  - Scout;
  - Scribe;
  - Impaginatore;
  - Librarian;
  - Sentinel;
- per-bot provider, model, reasoning, mission, memory scope, approval policy,
  web access and limits;
- PM-only task creation through Office tools;
- task execution through the existing Pi Coding Agent `AgentService`;
- task state, attempts, output, session ID and artifacts; the task chat is
  reachable while the task is running and polls transcript/artifacts live;
- **Office** button in the sidebar and a tabbed Office console;
- global Regia PM plus one project-scoped PM session per project; project PM
  sessions live only in the Office, never in the project sidebar;
- a project PM has a fixed `projectId`: it cannot create, read or publish tasks
  for another project; the global Regia can inspect the portfolio;
- PM planning checks global memory with `memory_search` before asking for a
  preference; it asks only when the preference is missing. Scribe produces
  Markdown/content; Impaginatore produces PDF/DOCX/PPTX from it;
- PM tools to list bots/projects/tasks, define a shared request brief, create
  and start specialist tasks, wait for results and publish one structured
  **Consegna** per request;
- one `OfficeRequestBrief` per request with style, layout, template, structured
  document theme and common acceptance criteria; every task with the same
  `requestId` receives it;
- a separate hidden PM control session for event orchestration, so worker turns
  never appear in the user PM chat;
- no session context/MCP panel and no web toggle in the Regia; project properties
  are read-only in the left rail and edited from project settings;
- Kanban from left to right with animated status movement;
- specialist cards with free/busy/approval state, task history, settings gear and
  an Office-confined direct chat; specialist task/direct chats are read-only;
- task approval with three outcomes: Approve, Reject with revision, Close;
- Kanban Conclusi shows only today's non-archived tasks; a dialog exposes all
  closed/archived tasks with archive/restore actions;
- a global approval dialog exposes pending approvals from every project;
- task, direct-chat and PM sessions are filtered from the normal sidebar;
- task-history buttons open a read-only **Processo** view with a collapsible
  objective; the PM assistant is labelled **Memo Bot**;
- equivalent layout tasks are idempotent and Consegna artifacts are deduplicated
  by format/name; source Markdown is hidden when final files exist;
- task chat hides the internal prompt/personality envelope and shows the
  objective/checklist instead, with a dedicated wider reading layout, no side
  panel and no composer;
- project PM scope instructions live in the transient system prompt and never
  appear as a user-message prefix;
- new task sessions carry `officeTaskId` and PM sessions carry `officePm`; both
  are hidden from the normal sidebar immediately;
- approval inbox in both Regia and Task, with a count badge on the Task tab;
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
- the Impaginatore bot converts Markdown into PDF, DOCX or PPTX with the shared
  request template and `documentSpec`; one task can create several artifacts with
  `layout_document`, and the renderer applies the same typography, colors and
  margins;
- a project **Consegne** section with one structured delivery per completed PM
  request: report, artifacts, task IDs and handoff-note links;
- multiple deferred artifacts per turn are queued instead of overwritten;
- queued, revision and terminal tasks can be deleted with confirmation; running
  and waiting-approval tasks stay protected.

Not yet implemented:

- a deterministic acceptance/revision loop with enforced retries;
- an approval inbox and action-level gates for external side effects;
- scheduled/email/webhook triggers;
- PM-only Telegram chat;
- migration of historical result chats into deliveries;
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
├── deliveries.json
├── requests.json
├── questions.json
└── tasks/
    └── task_<uuid>.json
```

Task output and handoff files live in the project:

```text
projects/<project-id>/
├── artifacts/<requestId>/<taskId>/
└── files/notes/<requestId>/<taskId>-<bot>.md
```

`bots.json`, `deliveries.json`, `requests.json` and task files are mode `0600`.
The request brief's `documentSpec` is the structured renderer theme.
The store is file-based; SQLite is not the source of truth for the office.
`state.json` maps the visible PM, the hidden control session and each project's
threads.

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
POST  /api/office/tasks/:id/archive  (body: { archived: boolean })
POST  /api/office/questions/:id/answer  (body: { answer })
DELETE /api/office/tasks/:id  (queued, revision or terminal only)
POST  /api/office/bots/:id/chat
POST  /api/office/pm/session  (body: { projectId? }; one session per project)
GET   /api/office/deliveries?projectId=<id>
GET   /api/office/deliveries/:id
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

The PM session uses the seeded `project-manager` profile and receives the Office
tools, including project listing, shared request brief and delivery publishing. The global
Regia session is unscoped and handles the portfolio. Each project gets its own
PM session with a fixed `projectId`; its tools reject tasks and deliveries from
other projects. It can create and start tasks, wait for a bounded time, read
results and publish one **Consegna** per request through
`office_publish_result`. The delivery replaces the old result chat and stores
the report, artifacts, task IDs and handoff-note paths in `deliveries.json`.
The PM does not gain the specialist chat or the ability to change configuration.
The event worker uses a separate control session with the same profile; its
turns are hidden from the chat.

## Security and limits

- No provider keys are stored in Office files.
- Bots can only use the configured session tools; the runner does not grant
  filesystem or shell access.
- Approval has three outcomes: approve, reject with a linked revision, and
  close without a revision. A future gate must approve the exact external action
  and payload.
- Task, direct-chat and PM sessions are hidden from the normal sidebar and
  remain in the Office.
- A paused bot cannot receive new tasks.
- A task cannot exceed its configured attempt limit.
- Tasks with `approvalRequired` stop in `waiting_approval`; only the user can
  approve or reject them. Approval shows artifacts first and collapses raw
  technical output.
- Running tasks are interrupted on process restart rather than silently resumed.
- Task output is capped in storage; full transcripts remain in Pi session files.
- Deleting a task removes its task JSON, Pi session and session artifacts; project
  artifacts and delivery references are preserved.

## Next milestones

1. Deterministic request graph and request-level decisions.
2. Event coalescing and milestone notification policy.
3. Migration of historical result chats into Consegne.
4. Telegram PM chat and Office notifications.
5. Persistent schedule/email/webhook triggers.
6. Bot proposals and controlled hiring.
7. Budgets, quotas and metrics.
8. Optional Pi Durable spike and runtime decision.

See [ADR-079](DECISIONS.md) for the architecture decision.
