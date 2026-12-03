# Memora v0.4.0

**Release date:** 2026-12-03

Memora 0.4.0 adds first-class chat provider choice. OpenRouter and OpenCode Go
are joined by OpenAI, Anthropic and an experimental local OpenAI-compatible
provider. The release also closes the P0 and P1 stabilization work started after
0.3.1.

## Highlights

- **OpenAI and Anthropic** — select them as chat providers in Administration →
  Models, store the key in the local secret store, test the connection and pick
  a model from Pi’s native catalog. The Memory Curator remains limited to
  OpenRouter/OpenCode Go.
- **Local OpenAI-compatible provider** — use Ollama, LM Studio or a personal
  gateway through the new provider editor. The editor writes
  `$MEMORA_DATA_DIR/.pi/models.json` atomically with mode `0600`, validates the
  base URL and models, and preserves other providers in the file.
- **Experimental local support** — the maintainer cannot test with a local LLM.
  This path is intentionally shipped for community testing and is not yet
  claimed to work with every OpenAI-compatible server. See
  [Local provider](LOCAL-PROVIDER.md).
- **P0 operational validation** — clean install, update, encrypted backup,
  restore and rollback were exercised manually on a disposable Debian 13 VM.
  `pnpm smoke:restore` remains the automated regression check.
- **P1 hardening** — Playwright end-to-end coverage, expanded lint, dependency
  audit and Dependabot, orphan-attachment cleanup, request IDs and versioned
  health output, trusted-proxy support, a runtime benchmark and a fake
  chat/SSE E2E test.
- **Pi 1.7.0** — the Pi SDK and MCP client were upgraded after a compatibility
  pass. Existing sessions and the JSONL format remain compatible.

## Upgrade from 0.3.1

Use the normal update flow:

```bash
cd /opt/memora
sudo ./update.sh
```

`update.sh` creates an encrypted backup before applying the release and rolls
back on failure. No database migration is required. Existing environment files,
sessions, memory and provider settings are preserved.

After the update:

1. Open **Administration → Models**.
2. Add an API key for OpenAI or Anthropic if you want to use them.
3. Select the chat provider and model.
4. For a local endpoint, open the **Local OpenAI-compatible provider** panel,
   enter the base URL and models, and save.

Existing chats keep their persisted model. The new default applies to new
sessions. Changing only the local provider JSON may require a restart if the
catalog was already cached; the editor refreshes it automatically.

## Provider notes

- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` and the optional `LOCAL_API_KEY` are
  supported in the environment; they can also be saved in the local secret
  store.
- The Curator is not available for OpenAI, Anthropic or local providers.
- A local endpoint should stay on the local network or behind an authenticated
  proxy. Do not expose an unauthenticated server to the public Internet.
- No automatic fallback or capability matrix is included yet.

## Verification

The release workflow verifies:

- version matches the tag;
- dependency audit;
- TypeScript typecheck;
- lint;
- full test suite;
- production build;
- Playwright end-to-end tests;
- production smoke test;
- encrypted backup and restore smoke test.

The P0 clean-VM validation is documented in
[Operations](https://github.com/lian84/memora/blob/main/docs/OPERATIONS.md).
The automated restore test uses synthetic data; it is not a substitute for a
periodic restore of a real backup.

## Documentation

- [Installation and update](https://github.com/lian84/memora/blob/main/docs/INSTALL.md)
- [Administration](https://github.com/lian84/memora/blob/main/docs/ADMINISTRATION.md)
- [Local provider](https://github.com/lian84/memora/blob/main/docs/LOCAL-PROVIDER.md)
- [Features](https://github.com/lian84/memora/blob/main/docs/FEATURES.md)
- [Operations](https://github.com/lian84/memora/blob/main/docs/OPERATIONS.md)
- [Security](https://github.com/lian84/memora/blob/main/docs/SECURITY.md)
- [Release process](https://github.com/lian84/memora/blob/main/docs/RELEASING.md)

## Known limitations

- The local provider has not been validated with a real local model by the
  maintainer. Please report the endpoint, model and errors when testing it.
- CI does not call live OpenAI or Anthropic endpoints; connection URLs and
  catalog parsing are covered by tests, but live credentials are not.
- No automatic provider fallback or capability matrix.
- The Memory Curator remains on OpenRouter/OpenCode Go.
- P0 validation is manual and tied to the tested Debian 13 environment, not a
  guarantee for every distribution or VPS.
- Docker/Compose is not part of this release.
