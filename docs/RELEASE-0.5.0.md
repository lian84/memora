# Memora v0.5.0

**Release date:** 2026-12-10

Memora 0.5.0 brings **Memora Office** into the main release and makes the
document pipeline deterministic enough to use every day. It also moves chat
model catalogs to the live OpenRouter and OpenCode Go APIs, fixes HTML-to-PDF
detection and applies the shared document theme to DOCX headings, tables and
page furniture.

## Highlights

- **Memora Office** — a Project Manager coordinates Scout, Scribe,
  Impaginatore, Librarian and Sentinel. The PM is the only conversational
  interface; specialist and process chats are read-only. Office includes
  project-scoped PM threads, a focused Kanban, global approvals, operational
  checklists, shared request briefs and structured **Consegne**.
- **Clarification before fan-out** — when a preference is missing, the PM asks
  one question with 2–6 selectable options. It checks global memory first and
  does not create tasks before the answer.
- **One request, one brief** — format, audience, style, layout, template,
  `documentSpec` and acceptance criteria are stored once per request and passed
  to every task. Scribe writes Markdown; Impaginatore produces PDF, DOCX or PPTX.
- **Consistent document theme** — the same fonts, colours, margins, header and
  footer are applied by the PDF and DOCX renderers. A single Impaginatore task
  can produce several formats without creating duplicate files.
- **Idempotent layout tasks and deliveries** — equivalent layout tasks return
  the existing task, and Consegne deduplicate artifacts by format and filename.
  Source Markdown is hidden when final files exist.
- **Read-only process view** — the task objective is collapsed into a one-line
  summary, the transcript has room to breathe and rewrite/export actions are
  hidden in read-only chats.
- **Live provider catalogs** — OpenRouter and OpenCode Go models are read from
  their remote catalogs, including models not bundled with Pi, and registered
  as native Pi providers with the correct API and endpoint. Pi remains the
  fallback when a remote catalog is unavailable.
- **PDF format inference** — a complete HTML document is detected even when
  `contentFormat` is omitted, so HTML source is no longer printed as Markdown.
- **Memory and runtime hygiene** — terminal task sessions release their Pi
  runtime while transcripts, artifacts and metadata remain available. This
  removes the previous linear growth in RSS with completed tasks.
- **Security audit** — transitive overrides for `unzipper`, `css-what` and
  `glob` leave `pnpm audit` with no known vulnerabilities.

## Upgrade from 0.4.0

Use the normal update flow:

```bash
cd /opt/memora
sudo ./update.sh
```

`update.sh` creates an encrypted backup before applying the release and rolls
back on failure. No database migration is required. Existing sessions, memory,
projects, provider keys, automations and Telegram bindings are preserved.

After the update:

1. Restart the service so the new server and renderers are loaded.
2. Open **Office** and choose a project in the left rail to use its PM.
3. If you use OpenRouter or OpenCode Go, open **Administration → Models** and
   refresh the catalog; new remote models are now selectable.
4. Hard-refresh the browser/PWA once to load the new Office and Process views.
5. Existing Office data lives in `$MEMORA_DATA_DIR/office/` and remains
   compatible. Existing duplicate tasks/files are not deleted automatically;
   new layout requests are idempotent and Consegne show the canonical files.

## Office workflow

1. Describe the result to the project PM.
2. The PM searches global memory, asks one concise question if a preference is
   missing and saves the shared request brief.
3. Content tasks (usually Scribe) run before the layout task (Impaginatore).
4. Review the process, approve the result and open the **Consegna** with the
   final PDF/DOCX/PPTX artifacts.
5. Ask for a revision with precise feedback; the PM creates a linked revision
   instead of duplicating the whole request.

## Verification

The release workflow verifies:

- version matches the tag;
- dependency audit with no known vulnerabilities;
- TypeScript typecheck;
- lint;
- full test suite;
- production build;
- Playwright end-to-end tests;
- production smoke test;
- encrypted backup and restore smoke test.

Local verification before tagging: 685 tests, typecheck, lint, build, production
and restore smoke tests, E2E and `pnpm audit` clean.

## Documentation

- [Office](https://github.com/lian84/memora/blob/main/docs/OFFICE.md)
- [Features](https://github.com/lian84/memora/blob/main/docs/FEATURES.md)
- [Administration](https://github.com/lian84/memora/blob/main/docs/ADMINISTRATION.md)
- [Operations](https://github.com/lian84/memora/blob/main/docs/OPERATIONS.md)
- [Release process](https://github.com/lian84/memora/blob/main/docs/RELEASING.md)

## Known limitations

- The deterministic acceptance/revision loop, scheduled/webhook triggers,
  PM-only Telegram chat and budget/quote enforcement remain future work.
- DOCX and PDF share the base theme and page furniture, but their line and page
  layout still depends on the format renderer; pixel-identical output is not
  claimed.
- Remote provider catalogs depend on the provider API and the configured key.
  When the remote request fails, Memora keeps the last cache or falls back to
  Pi's bundled catalog; remote-only models cannot be resolved during that
  fallback.
- Existing duplicate tasks and files from earlier Office requests remain on
  disk until explicitly deleted. The delivery view shows the canonical files.
- The local OpenAI-compatible provider remains experimental and has not been
  validated with real local models by the maintainer.
- The project is still single-user and self-hosted. Do not expose it to the
  public Internet without HTTPS, a reverse proxy and a configuration review.
