# Memora v0.3.0

**Release date:** 2026-11-29

Memora 0.3.0 adds two ways to use the assistant beyond the browser tab: an
installable PWA with an offline shell, and optional remote access through
Tailscale Serve. It also includes the responsive and administration UI work from
the 0.2.x cycle.

## Highlights

- **Installable PWA** — complete manifest, maskable icons, iOS home-screen
  metadata, production service worker, offline fallback and an install action in
  Settings.
- **Private shell caching** — the service worker caches only the offline page,
  icons and hashed static assets. `/api/*`, authentication, chat messages and SSE
  streams are never cached.
- **Tailscale Serve panel** — Administration → System shows Tailscale/MagicDNS/
  HTTPS/Serve status, the remote URL, admin/download links and a one-click
  activation when the service user is allowed to manage Serve.
- **Guided fallback** — if Tailscale is missing or denies `serve config`, the
  panel shows the command and operator setup instructions. Funnel is never used
  automatically.
- **Responsive UI pass** — compact settings navigation, mobile section selector,
  compact agent editor, mobile model/reasoning menu, one-line composer placeholder
  and composer actions moved below a full-width input.
- **Administration polish** — compact project/agent icon pickers, on-demand MCP
  account form, Second Brain counters and clear search, localized technical
  labels, and a settings save bar that stays at the end of the page.

## Upgrade from 0.2.1

Use the normal update flow:

```bash
cd /opt/memora
sudo ./update.sh
```

`update.sh` creates an encrypted backup before applying the release and rolls
back on failure. No database migration is required.

New optional configuration:

```env
# Optional path/name of the Tailscale CLI; default is "tailscale".
MEMORA_TAILSCALE_BIN=tailscale
```

For HTTPS access, set `MEMORA_COOKIE_SECURE=true` and restart Memora. On Debian,
the service user may need permission for one-click Serve activation:

```bash
sudo tailscale set --operator=<memora-service-user>
```

Without that permission, use the panel’s copy command with `sudo`.

## PWA installation

Serve Memora over HTTPS (for example with the existing Tailscale Serve setup),
open it in Chrome or Safari, then use **Install app** in Settings or the browser
menu. The first installation may ask to add the icon to the Home screen.

A tailnet-only URL can make Android Chrome fall back to a shortcut with a Chrome
badge instead of a WebAPK. The app still opens in standalone mode; WebAPK
creation depends on Chrome/Play Services and on the URL being reachable by the
installation service. Tailscale Funnel is not required and is not used by
Memora.

## Documentation

- [PWA installation](https://github.com/lian84/memora/blob/main/docs/PWA.md)
- [Tailscale remote access](https://github.com/lian84/memora/blob/main/docs/TAILSCALE.md)
- [Installation and update](https://github.com/lian84/memora/blob/main/docs/INSTALL.md)
- [Administration](https://github.com/lian84/memora/blob/main/docs/ADMINISTRATION.md)
- [Security](https://github.com/lian84/memora/blob/main/docs/SECURITY.md)
- [Features](https://github.com/lian84/memora/blob/main/docs/FEATURES.md)
- [Decisions](https://github.com/lian84/memora/blob/main/docs/DECISIONS.md)
- [Release process](https://github.com/lian84/memora/blob/main/docs/RELEASING.md)

## Verification

Release workflow verifies:

- version matches the tag;
- TypeScript typecheck;
- lint;
- full test suite;
- production build;
- production smoke test.

## Known limitations

- The PWA offline shell does not provide offline chat or offline memory access.
- Tailscale one-click activation requires the service user to have Tailscale
  operator permission; otherwise the manual command remains necessary.
- Android Chrome may install a home-screen shortcut instead of a WebAPK for a
  private tailnet-only URL; the shortcut still opens standalone.
- Tailscale Funnel is intentionally not configured automatically.
- The repository’s WebAPK/PWA icon is also used for the browser shortcut; the
  small Chrome badge is controlled by Android/Chrome, not by Memora.
