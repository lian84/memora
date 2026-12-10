# Changelog

All notable changes to Memora are documented here.

## [Unreleased]

### Added

- Automations now mark their Pi sessions with `automationJobId`/`automationRunId`,
  hide them from the project chat sidebar, and expose a read-only session list
  inside each automation with outcome and artifacts, newest first. Automation
  pages have no composer.
### Fixed

- PDF generation now embeds public HTTP(S) images used in HTML or as standalone
  Markdown image lines. Images are downloaded server-side with SSRF checks,
  redirect validation, content-type/size limits and a 10 MB total cap; the
  browser still has all network requests blocked.
## [0.5.0] - 2026-12-10

### Fixed

- Refresh transitive security overrides: `unzipper` and `css-what` are
  patched, `glob` is aligned to the patched release, and `pnpm audit` is clean.
- Chat now lists every OpenCode Go chat model from the remote catalog, even
  when absent from Pi's bundled catalog, and registers them in Pi with the
  correct API and endpoint so they can be selected and used.
- Chat now lists OpenRouter models from the live catalog (personal when the
  key allows it, public otherwise), excluding batch-only, image-only and
  expired entries while keeping Pi's synthetic routers.
- PDF creation now detects full HTML documents when `contentFormat` is
  omitted, preventing HTML source from being printed as Markdown text.

### Added

- Keep one Impaginatore task per request/input set, deduplicate Consegna
  artifacts and hide source Markdown when final files exist.
- Apply the complete Office document theme to DOCX (headings, tables, header,
  footer, page numbers) and add PDF page numbers when missing.
- Collapse the task objective in the process drawer and hide rewrite/export
  actions in read-only chats.
- Office UI polish: the PM assistant is labelled **Memo Bot**, task history
  buttons are labelled **Processo**, specialist chats are read-only, the task
  deletion dialog no longer repeats the objective, and duplicate streaming
  reasoning placeholders are suppressed.
- Task runtime disposal: completed/terminal task sessions release their Pi
  runtime while keeping transcripts, artifacts and task metadata. This prevents
  memory growth proportional to the number of completed tasks.
- PM clarification questions with 2–6 selectable options through
  `office_ask_user`; answers are persisted and sent as the user's turn.
- Specialist task and direct chats are now read-only; the PM remains the only
  conversational interface. Task chats no longer repeat the objective or show a
  composer. The request strip only shows active requests.
- Planning separates content from layout: Scribe produces Markdown/content and
  Impaginatore creates PDF/DOCX/PPTX with the shared brief/template.
- Focused Kanban: the Conclusi column shows only today's non-archived tasks.
  A dedicated dialog lists all closed/archived tasks with archive/restore, open
  chat and delete actions. Pending approvals are available in a global dialog
  independent of the selected project, and the failed-task counter opens the
  terminal-task history.
- Structured `OfficeDocumentTheme` (`documentSpec`) applied by the PDF, DOCX and
  PPTX renderers. `layout_document` loads the brief theme automatically, so all
  artifacts of a request share fonts, colors, margins and header/footer.
- **Impaginatore** Office bot and `layout_document` tool: Markdown content can
  be converted into PDF, DOCX or PPTX with a shared request template. One layout
  task can create several artifacts in the same turn.
- PM preference-aware planning: `memory_search` checks global memory before the
  PM asks for a style/format preference; missing preferences produce one concise
  clarification question.
- Shared `OfficeRequestBrief` per request: the PM defines format, style, layout,
  template and common acceptance criteria before fan-out; every task with the
  same `requestId` receives the same brief and template.
- Hidden PM control sessions: event-worker orchestration now runs in a separate
  PM session, so task events no longer fill the user-facing PM chat. The visible
  PM is instructed to answer concisely and not narrate internal steps.
- Project PM scope instructions are injected into the transient system prompt
  instead of being prepended to every visible user message. Legacy visible
  prefixes are stripped from existing Office transcripts at display time.
- New Office task sessions carry `officeTaskId` metadata and PM sessions carry
  `officePm`; both are hidden from the normal project sidebar immediately. The
  sidebar now receives the filtered session list, so Office sessions cannot leak
  into project chats even before the next polling refresh.
  Pending approvals now appear in both the Regia and the Task tab, with a count
  badge. The specialist task chat uses a wider, panel-free reading layout.
- Delete queued, revision and terminal Office tasks from the Kanban with
  confirmation. Running and waiting-approval tasks remain protected. Deleting a
  task also removes its Pi session and session artifacts while preserving
  project artifacts and delivery references.
- Project-scoped PM sessions: the global Regia remains available, while each
  project gets its own PM thread that lives only in the Office and is fixed to
  the project. PM tools reject tasks and deliveries outside that scope.
- Structured **Consegne** replace project result chats. When the PM closes a
  request, `office_publish_result` writes one delivery per request with a short
  report, artifacts, task IDs and handoff-note links. Deliveries appear under the
  project sidebar and in a dedicated page; the global deliveries catalog is kept
  in `office/deliveries.json`.
- First Office slice: persistent bot roster, per-bot model/reasoning/tool/limit
  settings, manual tasks with project scope and acceptance criteria, Pi
  Coding Agent execution, task sessions with reasoning/artifacts, and an
  **Office** workspace with a sidebar entry point. Action-level approvals,
  triggers and Telegram PM chat are not yet implemented.
- Dedicated Project Manager chat backed by the seeded `project-manager` profile.
  Office tools let the PM list bots/tasks, create and start specialist tasks and
  wait for a bounded result. Approval gates and the deterministic revision loop
  remain future work.
- Task approval workflow: `waiting_approval` and `rejected` states, approve/reject
  actions in the Office UI and API, a pending-approval counter, and a hard
  per-task attempt limit. The gate applies to task completion; action-level
  external gates and the deterministic revision loop remain future work.
- Office task graph metadata (`requestId`, dependencies, input references) and
  request-level progress. Tasks can publish handoff Markdown notes into
  `files/notes/` and promote final artifacts into project `artifacts/`. Deferred
  artifacts are queued instead of overwritten.
- Durable Office event queue and serial PM worker. Task completion, failure,
  timeout and approval events wake the PM in short turns; task actions enqueue
  decision events. `office_wait_task` is no longer part of the normal flow.
- Task checklists: specialists update `pending`/`in_progress`/`completed` items
  through `office_update_subtask`; Kanban and task chat show live checklist
  progress. Task prompts/personality are moved to the system prompt and hidden
  from the specialist chat.
- Office task sessions are now visible while running; the PM task form was
  replaced by a dedicated PM chat, existing PM bots are migrated to the
  `project-manager` profile, and approval previews show artifacts instead of raw
  HTML/CSS output.
- Office console redesign: Regia/Task/Specialists tabs, embedded PM chat with
  project selector, left-to-right Kanban, specialist cards and Office-confined
  direct chats. Task sessions are hidden from the normal sidebar. Approval now
  supports approve, reject-with-linked-revision and close. The PM can publish one
  project result chat through `office_publish_result`.
- The Regia uses an Office-level project rail and passes the active project as a
  per-turn context, so one global PM session can retrieve the right project
  memory/sources without changing its persisted project. Session context/MCP
  controls and the web toggle were removed from the PM and task composers.
- Open Office task chats now poll transcript and artifacts while the task runs,
  without resetting the scroll when nothing changed.

## [0.4.0] - 2026-12-03

### Changed

- Upgraded the Pi SDK and MCP client from 1.5.2 to 1.7.0 after a compatibility
  pass covering typecheck, the full test suite, production build and smoke test.
  No database or session-format migration is required.

### Fixed

- Made the XLSX preview compatible with the stricter Node `Buffer` typings used
  by newer `@types/node` releases.

### Added

- OpenAI and Anthropic are now selectable chat providers alongside OpenRouter
  and OpenCode Go, using Pi’s native model catalogs and the local secret store.
  The Memory Curator remains limited to OpenRouter/OpenCode Go.
- A `local` OpenAI-compatible chat provider can be configured through an
  editor in Administration → Models or `$MEMORA_DATA_DIR/.pi/models.json` for
  Ollama, LM Studio or a personal gateway. The editor writes the Pi
  `models.json` atomically, preserves other providers and validates URL/models.
  The local provider is experimental: it has not yet been validated against a
  real local model by the maintainer and is open to community testing.
- Playwright end-to-end tests for first-run setup, login, administration,
  mobile layout and the PWA manifest. The suite uses an isolated temporary data
  directory and runs in CI/release workflows after the production build.
- Frontend, end-to-end and test-runner sources are now covered by the lint
  command.
- Dependency security overrides for `cross-spawn`, `image-size`, `uuid` and
  the patched `minimatch` 11 line, a production audit in CI/release and weekly
  Dependabot updates.
- Explicit `attachments:cleanup` command for orphaned chat attachments:
  dry-run by default, age threshold, Pi-session reference check and `--apply`
  confirmation.
- Observability: `/api/health` now includes version and uptime, every response
  carries `X-Request-Id`, and `MEMORA_TRUST_PROXY` supports trusted reverse
  proxies without trusting client-supplied headers by default.
- Synthetic `bench:runtime` command for startup, RSS, session-list and memory
  search baselines.
- The Playwright suite now covers a deterministic fake chat turn with SSE
  streaming and final message rendering, without provider credentials.

## [0.3.1] - 2026-12-01

### Added

- The Debian installer offers an optional Tailscale installation, runs
  interactive login with operator permission, accepts an auth key for unattended
  provisioning, and leaves MagicDNS/HTTPS setup to the account owner.
- The Tailscale administration panel now presents a numbered setup guide for
  server login, MagicDNS/HTTPS, Serve and phone access, with copyable commands
  and direct Tailscale admin links.
- Added a production smoke test for the full encrypted backup and restore
  cycle, including wrong-password failure and preservation of a safety copy.

## [0.3.0] - 2026-11-29

### Added

- Optional Tailscale Serve remote access: admin panel status, guided setup,
  one-click activation when the service user can manage Serve, and manual
  fallback instructions. Funnel is never used automatically.
- Installable PWA support: complete web manifest, production service worker,
  offline fallback, iOS home-screen metadata and an install action in settings.
  API and authenticated responses are never cached.

### Changed

- Settings navigation now uses compact buttons and the agent editor receives
  more horizontal space on wide screens; agent panels stack automatically when
  the content area is narrow.
- The automations workspace has a clearer header, compact cards, status and
  next-run details, an accessible enable switch and grouped actions.
- Mobile chat now collapses model and reasoning into a compact menu, uses a
  one-line message placeholder, replaces the agent chip strip with a native
  selector and moves composer actions below the full-width input.
- Settings use a section selector on small screens, a compact close action and a
  wider content area; the agent editor scrolls into view on mobile.
- Project and agent icon pickers are compact, the MCP create form opens on
  demand, and the Second Brain has source counters and a clear-search action.
- Localized technical labels and copy, including fragment counts and the
  settings save bar message.
- The settings save bar stays at the bottom of the page instead of remaining
  sticky while scrolling.

## [0.2.1] - 2026-11-28

### Fixed

- Production frontend now serves Vite hashed assets created after startup, so a
  new build no longer requires a service restart for new JavaScript/CSS bundles.
- Telegram forum topics now track closed/deleted state, stop writing to invalid
  threads, and send one General notice when a topic is deleted while keeping the
  Memora session.
- Telegram title/icon synchronization now reports per-topic results and errors,
  respects a configurable rate-limit delay and skips deleted topics.
- Archived, deleted or missing bound sessions no longer create hidden replacement
  sessions from Telegram: the bot asks for `/new` or a web UI restore. Session
  deletion marks bound topics/General unavailable. `/sessions` probes topic
  availability and excludes deleted topics.

## [0.2.0] - 2026-11-27

### Added

- Bidirectional Telegram: long polling inbound channel with one-time pairing,
  numeric user allowlist, shared Memora sessions through `TurnManager`,
  `/new`, `/sessions`, `/switch`, `/current`, `/rename`, `/stop`, typing and
  final replies, PDF/Office artifact delivery and shared read state.
- Telegram inbound attachments: photos, PDF, DOCX, text and images up to 15 MB;
  unsupported formats are rejected. Pollers pause during backups and an
  interrupted pending turn receives one notice after a restart.
- Per-chat Telegram sharing from the web composer: answers-only or full
  conversation, optional PDF/Office artifacts, last-error visibility and shared
  read state; Telegram-originated turns are not duplicated.
- Telegram groups with forum topics: private supergroup setup, group-scoped
  pairing, General as the default session, one session per topic, contextual
  commands, thread-aware replies/typing/documents/artifacts and admin group
  listing.
- Per-topic project and agent selection with
  `/new *<project> [agent] <title>`, group defaults, `/projects`, `/agents`,
  automatic metadata backfill and project/agent status in sessions and commands.
- Optional `[Project]` title prefix per group with explicit **Sync titles and
  icons**, a default checkmark topic icon, and a native Telegram group command
  menu with contextual `/help` / `/commands`.
- Telegram group administration panel with default project/agent, inherited
  effective values, topic project/agent labels, prefix toggle and group revoke.

### Changed

- Telegram group settings now separate account defaults from group overrides,
  show effective inherited values, collapse configuration and keep reply mode in
  its own section.

### Documentation

- Added Telegram forum-topic, project/agent, icon and command-menu documentation
  in Italian and English.
- Added release notes and the release checklist under `docs/`.

## [0.1.4] - 2026-11-25

### Changed

- Removed the manual update instructions from the updates panel; the primary action is the **Update now** button when the systemd helper is installed.
- Localized dynamic backend messages: API errors, monitor alerts and observability warnings.

## [0.1.3] - 2026-11-25

### Fixed

- Completed the Italian, English and French UI audit: remaining hardcoded labels, dialogs, previews, memory views and administration text now use the translation dictionaries.
- The update panel now explains that the button can be used when the systemd helper is installed, while keeping the manual fallback.

## [0.1.2] - 2026-11-23

### Fixed

- The installed version now falls back to `package.json` when `MEMORA_VERSION` is not set, instead of reporting `0.0.0` and showing a false update.

## [0.1.1] - 2026-11-23

### Added

- One-click update request from Administration with a mandatory encrypted backup.
- Privileged systemd path/service helper; the web process never runs sudo or a root shell.

## [0.1.0] - 2026-11-23

### Added

- Self-hosted chat with persistent Pi sessions, background turns and streaming.
- File-first Second Brain with Markdown sources, SQLite FTS5 and optional local embeddings.
- Memory Inbox, Memory Curator and configurable retrieval.
- Projects, project sources, files, artifacts and PDF/Office generation.
- Agent profiles with scoped prompts and lazy-loaded skills.
- MCP accounts and Notion/Todoist read tools, with explicit write opt-in.
- Scheduled automations with local run history, model/web/MCP selection and Telegram delivery.
- Encrypted local backups, Mega/rclone remote upload, restore and readable exports.
- Debian/systemd installer, manual updater with pre-update backup and rollback.
- Monitoring for backups, remote uploads, automations and disk usage.
- Local login, administration UI and IT/EN/FR interface.

### Notes

- Restore, import and update/rollback validation will continue after 0.1.0.
- The application remains single-user and self-hosted by design.

[0.1.0]: https://github.com/lian84/memora/releases/tag/v0.1.0

[0.1.1]: https://github.com/lian84/memora/releases/tag/v0.1.1

[0.1.2]: https://github.com/lian84/memora/releases/tag/v0.1.2

[0.1.3]: https://github.com/lian84/memora/releases/tag/v0.1.3

[0.1.4]: https://github.com/lian84/memora/releases/tag/v0.1.4

[0.2.0]: https://github.com/lian84/memora/releases/tag/v0.2.0

[0.2.1]: https://github.com/lian84/memora/releases/tag/v0.2.1

[0.3.0]: https://github.com/lian84/memora/releases/tag/v0.3.0

[0.3.1]: https://github.com/lian84/memora/releases/tag/v0.3.1

[0.4.0]: https://github.com/lian84/memora/releases/tag/v0.4.0

[0.5.0]: https://github.com/lian84/memora/releases/tag/v0.5.0
