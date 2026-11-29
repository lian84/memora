# Installing Memora as an app

**English** | [Italiano](PWA.it.md)

Memora can be installed as a Progressive Web App (PWA) from Chrome on Android
and desktop, and from Safari on iPhone/iPad via **Add to Home Screen**.

## Requirements

- HTTPS with a valid certificate; `localhost` also works for local testing.
- A modern Chromium browser for the native install prompt.
- The Memora web build served by the production server.

The manifest is `apps/web/public/site.webmanifest`; the service worker is
`apps/web/public/sw.js`. The production server must serve both from the site
root.

## Install

### Chrome Android and desktop

1. Open Memora over HTTPS.
2. Use **Install app** in **Settings → General**, or the browser install action.
3. Confirm the installation.

After installation Memora opens in standalone mode, without the browser bar.

### iPhone and iPad

Safari does not expose the Chromium install prompt. Use:

**Share → Add to Home Screen**

- For private remote access, see [Tailscale Serve](TAILSCALE.md).

## Service worker and privacy

The service worker caches only:

- the offline fallback page;
- the PWA icons;
- same-origin hashed files under `/assets/`.

It never caches `/api/*`, authentication responses, chat messages, SSE streams,
or admin data. API requests always go to the live server.

Without a connection, navigation falls back to `offline.html`; if the app shell
is already in the browser cache, Memora shows its own offline error instead. The
rest of Memora requires the server.

## Updates

The service worker is versioned by `CACHE_VERSION` in `sw.js`. A new deployment
installs the new worker and removes old `memora-shell-*` caches. The browser
checks for a new worker on navigation.

When changing the service worker cache strategy, update `CACHE_VERSION` so old
shell caches are invalidated.

## Development

The service worker is registered only in production (`import.meta.env.PROD`), so
Vite HMR is not affected during development.

## Verification

- Chrome DevTools → **Application → Manifest**: no errors.
- Chrome DevTools → **Application → Service Workers**: activated.
- Install Chromium app on Android/desktop and launch it in standalone mode.
- Disable the server connection and reload: the offline page appears.
- Confirm that `/api/*` responses are not present in Cache Storage.
- On iPhone/iPad, add to Home Screen and reopen from the icon.

## Limitations

- The installed app is still a client for the self-hosted server.
- Offline mode is a shell fallback, not offline chat or offline memory access.
- An app installed from a tagged release does not update its server automatically;
  use the normal Memora update flow.
