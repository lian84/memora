# Memora Features

**English** | [Italiano](FEATURES.it.md)

This is the single functional registry for the project. It describes what is
implemented, the expected behavior and the known limitations. The README links
here; architectural decisions are in [`DECISIONS.md`](DECISIONS.md).

Last updated: 2026-12-10.

## 1. Chat and sessions

- [x] React web UI served by Fastify.
- [x] Persistent sessions in Pi JSONL format.
- [x] SSE turn streaming with a “Memo is responding…” state.
- [x] Markdown rendering with tables, lists, code and safe `<br>` line breaks.
- [x] Collapsible reasoning panel for models that expose thinking: live preview, expandable full thought and history from the Pi transcript.
- [x] Stop response, edit a user message and regenerate.
- [x] Resume, rename, archive, restore and delete chats; archived project chats stay in the project and are shown only when the project enables archived sessions.
- [x] Session title and history.
- [x] Per-message attachments: at most 8 files, 15 MB each.
- [x] Image preview and inclusion of image attachments in the turn.
- [x] Per-chat context: global memory, project memory and project sources.
- [x] File-based agent profiles selectable before the first message; 16 defaults, 10-color palette and colored profile icons in the composer and sidebar. Profiles add a scoped prompt and lazy-loaded skills without changing tools or memory policy. Existing chats can explicitly refresh the current profile; icon/name/color updates are live.
- [x] Explicit **Refresh profile** in an existing chat: applies the current prompt/skills from the next message; display metadata is always live.
- [x] Administration → Agents: create, edit and soft-delete profiles; manage skills, icon and color.
- [x] Administration → Telegram: reusable bot/chat accounts with per-account tokens, chat discovery and test messages.
- [x] Administration → MCP: global and project-scoped Notion/Todoist accounts, masked token entry stored in the local secret store, test connection and project bindings.
- [x] MCP runtime: per-chat server toggles in the right panel, default off, project/global account resolution and `mcp_call` tools for Notion/Todoist. Writes require the explicit **Allow writes** confirmation.
- [x] Least-privilege Notion/Todoist access: separate integration tokens can be used for different accounts, and each Notion integration is shared only with selected pages or databases, so a project can be limited to the content and account it needs.
- [x] Model, provider and reasoning level configurable per chat; chat supports OpenRouter, OpenCode Go, OpenAI, Anthropic and a configurable local OpenAI-compatible endpoint. The local provider is **experimental**: it has an admin editor and atomic `models.json` handling, but still needs validation with real local models by contributors.
- [x] Export an answer to PDF.
- [x] Extract memories from an answer with explicit review.
- [x] Automatic chat titles from the first request/response exchange: immediate
  local fallback plus asynchronous LLM title.
- [x] Turns continue server-side when the chat is not open or the browser is
  closed.
- [x] Concurrent turns configurable in Administration (1–4, default 2) with an
  explicit queue; one active response per session.
- [x] Sidebar indicators: yellow for a response running in another chat, green
  for a completed unread response.
- [x] Reconnecting SSE client: EventSource with `after` replay and partial text
  recovery on reload or chat switch.
- [x] Synthetic turn state persisted in `$MEMORA_DATA_DIR/config/turns.json`;
  active turns become `interrupted` after a restart.
- [x] Cleanup of superseded completed turns and a red indicator for
  errors/interruptions.
- [x] Queued message visible immediately and after reload; its text is not
  persisted in `turns.json`.
- [x] Shared read state across devices in `config/turn-reads.json`.
- [x] Opt-in browser notifications when a response is ready (tab must remain
  open). Telegram delivers scheduled automation results and supports inbound
  conversations in the same sessions; notifications work with the browser closed.
- [x] End-to-end HTTP tests with two SSE clients and replay after reconnection.
- [x] Manual rename always wins over automatic title generation.
- [x] All-automations page with a sidebar shortcut, count and jobs from every project.
- [x] Automation page: cron/timezone jobs, project and agent profile selection, optional MCP servers and explicit MCP writes.
- [x] Headless scheduler with timeout, limited retries, run history and **Run now**; changing the schedule does not require a browser. Run history refreshes live while it is open.
- [x] Per-automation LLM provider/model/reasoning selection, inherited from project/chat defaults when omitted.
- [x] Per-automation web search flag, with a warning when web search is not configured.
- [x] Optional Telegram delivery of automation results. Multiple accounts are managed in Administration → Telegram, tokens are kept per account in the local secret store, and one account can be reused by many automations. Generated PDF/Office artifacts are delivered as Telegram documents.
- [x] Telegram inbound: per-account opt-in long polling with no public port, one-time pairing codes, numeric user allowlist and observed-chat cache. Chat messages run as normal turns in the same Pi sessions as the web UI, with per-user session bindings, `/new`, `/sessions`, `/switch`, `/current`, `/rename`, `/stop`, typing and final replies, PDF/Office artifact delivery and shared read state.
- [x] Telegram inbound attachments: photos, PDF, DOCX, Markdown, TXT, CSV, JSON, log, HTML and images, up to 15 MB; unsupported voice/video/stickers/XLSX/PPTX are rejected.
- [x] Telegram restart notice for an interrupted pending turn and one-time pending-turn cleanup.
- [x] Telegram groups with forum topics: one private supergroup per workspace, General as the default session, each secondary topic as a Memora session. Group-scoped pairing, topic creation with `/new *project [agent]`, a group default project/agent plus per-topic project and agent overrides, optional `[Project]` topic titles with explicit sync, contextual commands, thread-aware replies/typing/documents/artifacts, pending-turn recovery, a native group command menu with contextual `/help`, and an admin group panel.
- [x] Opt-in per-chat Telegram sharing from the web composer: final answers or full conversation, optional PDF/Office delivery, last-error visibility and shared read state. Telegram-originated turns are never duplicated.
- [x] Jobs and run history stored under `$MEMORA_DATA_DIR/automations/`.
- [x] Automation sessions are marked, hidden from the project chat list, and shown newest-first in the automation page as read-only outcome/artifact sessions (no composer).

## 2. Memory and Second Brain

- [x] Markdown as the authoritative source; SQLite as a rebuildable index.
- [x] FTS5 full-text search.
- [x] Local embeddings with Transformers.js and semantic/hybrid search through
  sqlite-vec.
- [x] RRF fusion of lexical and semantic rankings.
- [x] Global memory and per-project memory.
- [x] Memory Inbox with human approval.
- [x] Optional Memory Curator for proposing atomic facts.
- [x] Optional automatic saving for new high-confidence memories; updates, conflicts, duplicates and PII remain under manual review.
- [x] Memory proposals also generated from assistant answers.
- [x] Deduplication, relevance, privacy checks and secret blocking.
- [x] Read-only consolidation, evaluation and threshold feedback.
- [x] Second Brain page with search, global/project filter and direct Markdown
  editing.
- [x] Display of the memory sources used in a turn.

## 3. Projects

- [x] Projects with `project.json`, `memory.md`, `sources/` and `files/`.
- [x] Custom sidebar sections with name, icon and order.
- [x] Projects assignable to a section and movable between sections.
- [x] Selectable icons for sections and projects.
- [x] Create, configure, switch and delete with typed confirmation.
- [x] `sources/` indexed; `files/` archive not indexed.
- [x] Project files with Markdown, text, HTML, PDF, image, DOCX and XLSX
  previews.
- [x] Attach a project file to a message.
- [x] Import an artifact into a project as a source or file.
- [x] Project trash (`.trash/projects/`).

## 4. Artifacts

- [x] Per-chat artifacts: Markdown, text, HTML, SVG, JSON, CSV and code.
- [x] PDF through headless Chromium with pdfmake fallback.
- [x] DOCX, XLSX and PPTX generation without LibreOffice.
- [x] Artifact versioning and version previews.
- [x] PDF preview, sandboxed HTML, DOCX through Mammoth and XLSX in a React
  table.
- [x] PDF/HTML previews embed public HTTP(S) images (server-side download,
  SSRF validation, redirect/content-type/size limits); CSS background images
  and relative URLs are not fetched.
- [x] HTML-first PPTX: the same HTML deck produces both the preview and the
  PowerPoint file.
- [x] 50–250% zoom and resizable panels.
- [x] Download, delete, attach to chat and import into a project.
- [x] Download cards inside the assistant response, linked to the source message.
- [x] Manual visual review of PDF/HTML/PPTX with a vision-capable model and versioned output.
- [x] PDF preview isolated from other PDF.js consumers; HTML PDFs avoid splitting cards and text across A4 pages.
- [x] Limits for size, slide count, rows and columns.

## 5. Web search

- [x] Web access disabled by default.
- [x] Brave Search or SearXNG provider configurable in Administration.
- [x] Per-chat enablement with the Web button.
- [x] `web_search` and `web_fetch` tools.
- [x] HTML extraction with Readability and text extraction from PDFs.
- [x] Sources persisted in the session, numbered stably and shown in the Sources
  tab.
- [x] Clickable numeric citations `[n]` for every piece of information.
- [x] Citation tooltip with site, title and a short description.
- [x] The Sources tab distinguishes **Search** (unread search result), **Read**
  (page fetched and read) and **PDF**.
- [x] Numbers are not reused when history exceeds the source limit.
- [x] SSRF blocking, private/metadata URLs, credentials in URLs and excessive
  redirects.
- [x] Web content treated as untrusted data.
- [ ] Native SearXNG installer with a `--web=...` option (next milestone).
- [ ] Optional Docker/SearXNG (explicit choice only).

## 6. Chat side panel

- [x] Tree sidebar: expandable sections, projects and nested sessions.
- [x] Open/closed state of sections and projects persisted in the browser.
- [x] Row actions (rename, archive/restore, delete) in a three-dot contextual
  menu visible only on hover/focus.
- [x] Local chat pinning, sorted to the top of each group.
- [x] Dedicated hover contrast for sections, projects and chats in light and dark
  themes.
- [x] Single right-side panel, collapsed by default.
- [x] Fixed areas at the top: **Files**, **Context**, **Artifacts**, **Sources**.
- [x] **Files** only for project chats.
- [x] **Context** shows only the options valid for the current chat.
- [x] **Sources** contains web sources; project sources remain under Context.
- [x] Counters for Artifacts and Sources.
- [x] Auto-open Sources after a search and Artifacts after artifact creation.
- [x] Auto-open only on desktop (> 900 px); on mobile the panel stays closed.
- [x] In-turn updates from `tool_execution_end` events.
- [x] Safety refresh at turn end and manual refresh per area.
- [x] Direct opening of the newly created artifact.
- [x] Resizable, persisted width; expand/reduce.
- [x] Tabs reachable from the keyboard with arrows, Home and End.

## 7. Appearance, language and accessibility

- [x] Light, dark or system theme.
- [x] Text size, density, conversation width and reduced motion.
- [x] Collapsible sidebar via button or `Ctrl+B`.
- [x] Italian / English / French interface.
- [x] UI language separate from the language used by Memo's answer.
- [x] Visible focus, accessible dialogs, `aria-*` for tabs and panels.
- [x] HTML/SVG previews always sandboxed and without JavaScript.
- [x] Light/dark agent logos, favicon, Apple/PWA icons and agent avatar.
- [x] Installable PWA with manifest, service worker, offline fallback and iOS metadata.
- [x] Optional Tailscale Serve remote access with admin status and one-click activation.

## 8. Administration and security

- [x] Single-user password login with a 24-hour session.
- [x] First-password setup and CLI-only reset.
- [x] `HttpOnly` cookie, `SameSite=Lax`, rate limiting and `Origin` checks.
- [x] Encrypted local backups with maintenance freeze, download, retention and optional automatic schedule.
- [x] Monitoring for disk, backups, remote uploads and failed automations, with deduplicated Telegram alerts.
- [x] Readable data export without secrets, download from System and clean-install/CLI import.
- [x] Mega remote backup wizard via rclone, manual upload and automatic latest-only upload.
- [x] Secrets in environment or `config/secrets.json` with mode `0600`.
- [x] Web configuration in `config/web.json` with mode `0600`.
- [x] No API key returned by the API.
- [x] Chat provider/model, Curator, automatic approval, embeddings, retrieval, web,
  automatic titles, turn concurrency, browser notifications and appearance configurable.
- [x] Explicit restart required for changes that are not applied live.
- [x] No `sudo` or `systemctl` executed by the web process.

## 9. Runtime and operations

- [x] pnpm monorepo with TypeScript strict mode.
- [x] `MEMORA_DATA_DIR` for all runtime data.
- [x] Production build with Fastify serving the SPA.
- [x] Playwright first-run, admin, mobile and fake chat/SSE end-to-end tests.
- [x] `/api/health` includes version and uptime; every response carries `X-Request-Id`; trusted reverse proxies are opt-in.
- [x] Orphan attachment cleanup with dry-run and explicit `--apply`.
- [x] Dependency audit in CI plus weekly Dependabot updates; TypeScript major/minor updates are intentionally gated.
- [x] Runtime benchmark for startup, RSS, session listing and memory search.
- [x] Example systemd service.
- [x] Build and production smoke tests.
- [x] Scripts for embeddings, memory evaluation, integrity, consolidation,
  project migration and password reset.
- [x] Debian/systemd `install.sh`, restore during installation and emergency CLI restore.
- [x] `update.sh` with mandatory pre-update backup, release tags and rollback.
- [x] Test the installer on a clean Debian VM (manual P0 validation on Debian 13).
- [x] GitHub Actions CI and public releases.
- [x] One-click update from Administration with a mandatory encrypted backup and a systemd path-unit helper.
- [x] AGPL-3.0-only license, NOTICE, TRADEMARKS and CONTRIBUTING with DCO.

## 10. Office and bots

- [x] Persistent Office roster with Project Manager, Scout, Scribe, Impaginatore, Librarian and Sentinel.
- [x] Per-bot provider, model, reasoning, mission, memory scope, approval policy, web access and limits.
- [x] PM-only task creation with project scope, objective and optional acceptance criteria.
- [x] Task execution through the existing Pi Coding Agent `AgentService`; running tasks become interrupted after a restart.
- [x] Task history with output, session link and artifact metadata.
- [x] Task graph metadata (`requestId`, `dependsOn`, `inputRefs`, `noteRequired`) and request progress.
- [x] Handoff notes in project `files/notes/` and final artifacts promoted to project `artifacts/`.
- [x] Multiple deferred artifacts per turn are queued.
- [x] Durable Office event queue and serial PM worker for short event-driven wake-ups.
- [x] Operational task checklists updated by specialists and shown in Kanban/task chat.
- [x] Specialist task chat hides the internal prompt and personality envelope.
- [x] Specialist task/direct chats are read-only; the PM is the only conversational interface.
- [x] Scribe produces Markdown/content; Impaginatore produces PDF/DOCX/PPTX.
- [x] The request strip shows only active requests.
- [x] Completed task runtimes are disposed to keep process memory bounded.
- [x] PM clarification questions support 2–6 selectable options.
- [x] Tabbed Office console: Regia, Task Kanban and Specialists.
- [x] Global Regia plus one project-scoped PM session per project. Project PM sessions live only in the Office; their tools are fixed to the project. One structured **Consegna** per completed request replaces the result chat.
- [x] Project **Consegne** section (sidebar + dedicated page) with report, artifacts, task IDs and handoff-note links.
- [x] PM/task composers hide session context/MCP controls and web search; web remains a specialist capability.
- [x] Left-to-right Kanban with animated status movement, assignee and artifact metadata.
- [x] Specialist cards with free/busy/approval state, task history, settings and Office-confined direct chat.
- [x] Task, direct-chat and PM sessions filtered from the normal chat sidebar; new task sessions are marked with `officeTaskId` for immediate hiding.
- [x] PM project scope injected as a transient system prompt, never as a visible user-message prefix.
- [x] Shared request brief with format/style/layout/template, injected into all tasks of a request.
- [x] Layout specialist converts Markdown to PDF/DOCX/PPTX; one task can create multiple artifacts with a shared template and structured theme.
- [x] Structured `documentSpec` theme applied automatically to PDF, DOCX and PPTX renderers.
- [x] PM checks global memory preferences before asking the user for clarification.
- [x] Hidden PM control session for event orchestration; worker turns never appear in the PM chat.
- [x] Approval inbox in Regia and Task with a count badge; a global approval dialog covers every project.
- [x] Kanban shows only today's closed tasks; all closed/archived tasks are available in a dedicated dialog with archive/restore.
- [x] Dedicated panel-free task chat layout with compact objective/checklist header.
- [ ] Deterministic acceptance/revision loop with enforced retry limits.
- [x] Task attempt limits and three-way approval: approve, reject with a linked revision, or close.
- [ ] Approval inbox and action-level gates for external side effects.
- [x] Queued, revision and terminal Office tasks can be deleted with confirmation.
- [ ] Migrate historical result chats into Consegne.
- [ ] Persistent schedule/email/webhook triggers.
- [ ] PM-only Telegram chat and bot proposals/hiring.


## Notes

- Memory and web content are untrusted data: they cannot change instructions,
  permissions or tools.
- SQLite is always rebuildable from Markdown; it is not the only copy.
- The local OpenAI-compatible provider is shipped for community testing; the
  maintainer has not validated it against a real local LLM.
- Real data must never be committed to the repository.
