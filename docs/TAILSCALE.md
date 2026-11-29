# Remote access with Tailscale

**English** | [Italiano](TAILSCALE.it.md)

Tailscale Serve can make Memora reachable from your phone or another device
without opening ports on the Internet. Memora remains bound to `127.0.0.1`; the
Tailscale client provides an HTTPS URL available only inside your tailnet.

## Requirements

- Tailscale installed and logged in on the Memora server.
- MagicDNS and HTTPS certificates enabled for the tailnet.
- The OS user running Memora allowed to manage Serve, or the equivalent manual
  command run with `sudo`.
- Tailscale installed and logged in on the client device, in the same tailnet.
- Memora login credentials; tailnet access does not replace Memora authentication.

The Memora installer offers an optional Tailscale installation. If enabled, it installs the package and enables `tailscaled`. Interactive installs can run `tailscale up --operator=<memora-service-user>` immediately; unattended installs can provide `MEMORA_TAILSCALE_AUTH_KEY`. MagicDNS/HTTPS and the admin-console steps still require the account owner.

## From the admin panel

Open **Administration → System → Remote access with Tailscale**. The panel shows
a numbered guide for server installation, Tailscale login, MagicDNS/HTTPS,
Serve activation and phone access. Manual website steps link directly to the
Tailscale DNS console and device download page.

When available, **Enable remote access** runs:

```bash
tailscale serve --bg --yes <MEMORA_PORT>
```

and shows the resulting HTTPS URL.

If the Memora service user is not allowed to configure Serve, the command fails
with an access-denied message. Run the command manually with `sudo`, or allow the
service user once:

```bash
sudo tailscale set --operator=<memora-service-user>
```

Then refresh the status in the panel.

The panel also links to the Tailscale download page and admin console. Tailscale
does not have a separate pairing link for Memora: install the Tailscale app on
the phone and log in to the same tailnet.

## Manual setup

```bash
sudo tailscale serve --bg --yes 3000
sudo tailscale serve status
```

The displayed URL is the HTTPS endpoint to open from a device in the tailnet.

## Security

- The panel never uses Tailscale Funnel and does not expose Memora publicly.
- Serve exposes only the configured HTTPS endpoint.
- `/api` and SSE traffic remain protected by Memora login and are not cached by
  the PWA service worker.
- The Tailscale admin console and ACLs remain the source of truth for who can
  reach the node.

## Deactivation

The admin panel does not automatically remove Serve configuration because it may
belong to other services. Inspect and remove it manually:

```bash
tailscale serve status
tailscale serve reset
```

Use `reset` only when the node has no other Serve configuration you need.
