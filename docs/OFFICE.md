# Memora Office

**English** | [Italiano](OFFICE.it.md)

Office is the workspace for persistent bots. Each bot has an identity, a model,
a mission, tools, limits and its own tasks. The first slice is a manual task
runner; the autonomous Project Manager loop is the next milestone.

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
- manual task creation with objective, acceptance criteria and project scope;
- task execution through the existing Pi Coding Agent `AgentService`;
- task state, attempts, output, session ID and artifacts;
- **Office** button in the sidebar and the Office workspace;
- opening a task session in the normal chat, where reasoning and artifacts are
  available.

Not yet implemented:

- autonomous PM planning and delegation;
- revision and acceptance loop;
- approval gates and approval inbox;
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
└── tasks/
    └── task_<uuid>.json
```

`bots.json` and task files are mode `0600`. The store is file-based; SQLite is
not the source of truth for the office.

A bot is a runtime identity, not a replacement for an agent profile. The
optional `agentProfileId` adds persona and skills; the mission supplies the
office role.

## Task lifecycle

```text
queued → running → completed
                 ├→ failed
                 ├→ timeout
                 ├→ interrupted (service restart)
                 └→ cancelled
```

A task contains:

```text
id, botId, projectId, objective, acceptanceCriteria
status, attempts, maxAttempts
sessionId, output, error, artifacts
createdAt, startedAt, finishedAt, updatedAt
```

A completed task keeps its session so the user can open the chat and inspect
reasoning and artifacts. Running tasks are marked `interrupted` on restart.

## API

```text
GET   /api/office
GET   /api/office/bots/:id
PATCH /api/office/bots/:id
POST  /api/office/tasks
GET   /api/office/tasks/:id
POST  /api/office/tasks/:id/run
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

## Security and limits

- No provider keys are stored in Office files.
- Bots can only use the configured session tools; the runner does not grant
  filesystem or shell access.
- Approval policies are persisted for the next milestone but are not yet a full
  approval workflow.
- A paused bot cannot receive new tasks.
- Running tasks are interrupted on process restart rather than silently resumed.
- Task output is capped in storage; full transcripts remain in Pi session files.

## Next milestones

1. PM orchestration with task graph, delegation and acceptance loop.
2. Approval inbox and R2/R3 action gates.
3. PM-only chat, including Telegram.
4. Persistent schedule/email/webhook triggers.
5. Bot proposals and controlled hiring.
6. Budgets, quotas and metrics.
7. Optional Pi Durable spike and runtime decision.

See [ADR-079](DECISIONS.md) for the architecture decision.
