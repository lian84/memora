# Memora v0.3.1

**Release date:** 2026-12-01

Memora 0.3.1 is a patch for the optional Tailscale setup path introduced in
0.3.0. It makes the installer and administration panel easier to follow for a
non-expert and adds an end-to-end encrypted backup/restore check to CI.

## Highlights

- **Tailscale during installation** — the optional installer step now installs
  the package, enables `tailscaled`, applies the operator permission and offers
  an interactive login. For unattended provisioning, a Tailscale auth key can be
  supplied through `MEMORA_TAILSCALE_AUTH_KEY`.
- **No separate operator command** — the login path uses
  `tailscale up --operator=<service-user>`, so the operator permission is
  configured in the same step. If login is skipped, the panel still shows the
  single follow-up command.
- **Guided admin setup** — Administration → System → Tailscale now shows a
  numbered checklist for installation, server login, MagicDNS, HTTPS, Serve and
  phone access, with copyable commands and direct Tailscale links.
- **Backup and restore regression test** — `pnpm smoke:restore` creates a
  synthetic data directory, builds an encrypted backup through the real CLI,
  restores it, verifies contents and permissions, checks the safety copy and
  rejects a wrong password. CI and the release workflow run it automatically.

## Upgrade from 0.3.0

Use the normal update flow:

```bash
cd /opt/memora
sudo ./update.sh
```

`update.sh` creates an encrypted backup before applying the release and rolls
back on failure. No database migration is required. Existing environment files
and data are preserved.

If Tailscale is already installed, the new installer flow only runs when you
reinstall or configure it later. The administration panel remains the guided
entry point.

For a non-interactive Tailscale setup:

```bash
sudo -E MEMORA_INSTALL_TAILSCALE=1 \
  MEMORA_TAILSCALE_AUTH_KEY=tskey-... \
  ./install.sh
```

The auth key is read through a temporary `0600` file and is not stored in the
Memora configuration. MagicDNS and HTTPS certificates still require the
Tailscale account owner.

## Verification

The release workflow verifies:

- version matches the tag;
- TypeScript typecheck;
- lint;
- full test suite;
- production build;
- production smoke test;
- encrypted backup and restore smoke test.

The clean Debian VM install, real-data restore, update and rollback checks remain
the next P0 validation step. This patch does not claim those checks are complete.

## Documentation

- [Installation and update](https://github.com/lian84/memora/blob/main/docs/INSTALL.md)
- [Tailscale remote access](https://github.com/lian84/memora/blob/main/docs/TAILSCALE.md)
- [Administration](https://github.com/lian84/memora/blob/main/docs/ADMINISTRATION.md)
- [Backup](https://github.com/lian84/memora/blob/main/docs/BACKUP.md)
- [Operations](https://github.com/lian84/memora/blob/main/docs/OPERATIONS.md)
- [Security](https://github.com/lian84/memora/blob/main/docs/SECURITY.md)
- [Release process](https://github.com/lian84/memora/blob/main/docs/RELEASING.md)

## Known limitations

- Interactive Tailscale login still requires opening the authentication link.
  Fully unattended setups need an auth key.
- MagicDNS and HTTPS certificates cannot be enabled by Memora without
  account-level Tailscale credentials.
- Tailscale Funnel is intentionally not configured automatically.
- The automated restore test uses synthetic data; a restore of a real encrypted
  backup on a clean VM is still required before calling the whole recovery path
  verified.
- Docker/Compose is not part of this release.
