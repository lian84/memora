# Accesso remoto con Tailscale

**Italiano** | [English](TAILSCALE.md)

Tailscale Serve può rendere Memora raggiungibile dal telefono o da un altro
dispositivo senza aprire porte su Internet. Memora resta in ascolto su
`127.0.0.1`; il client Tailscale fornisce un URL HTTPS disponibile solo nel
tailnet.

## Requisiti

- Tailscale installato e connesso sul server Memora.
- MagicDNS e certificati HTTPS abilitati nel tailnet.
- Utente di sistema che esegue Memora abilitato a gestire Serve, oppure comando
  manuale eseguito con `sudo`.
- Tailscale installato e connesso sul dispositivo client, nello stesso tailnet.
- Credenziali di Memora; l’accesso al tailnet non sostituisce l’autenticazione
  dell’app.

L’installer Memora propone l’installazione opzionale di Tailscale. Se abilitata, installa il pacchetto e abilita `tailscaled`. Le installazioni interattive possono eseguire subito `tailscale up --operator=<utente-del-servizio-memora>`; quelle automatiche possono fornire `MEMORA_TAILSCALE_AUTH_KEY`. MagicDNS/HTTPS e i passaggi nella console richiedono comunque il proprietario dell’account.

## Dal pannello amministrativo

Apri **Amministrazione → Sistema → Accesso remoto con Tailscale**. Il pannello
mostra una guida numerata per installazione sul server, login Tailscale,
MagicDNS/HTTPS, attivazione Serve e accesso dal telefono. I passaggi manuali sul
sito Tailscale hanno link diretti alla console DNS e alla pagina di download.

Quando disponibile, **Attiva accesso remoto** esegue:

```bash
tailscale serve --bg --yes <MEMORA_PORT>
```

e mostra l’URL HTTPS risultante.

Se l’utente del servizio Memora non può configurare Serve, il comando fallisce
con access denied. Esegui il comando manualmente con `sudo`, oppure abilita una
volta l’utente del servizio:

```bash
sudo tailscale set --operator=<utente-del-servizio-memora>
```

Poi aggiorna lo stato dal pannello.

Il pannello collega anche alla pagina di download e alla console Tailscale.
Tailscale non ha un accoppiamento separato per Memora: installa l’app Tailscale
sul telefono e accedi allo stesso tailnet.

## Configurazione manuale

```bash
sudo tailscale serve --bg --yes 3000
sudo tailscale serve status
```

L’URL mostrato è l’endpoint HTTPS da aprire da un dispositivo del tailnet.

## Sicurezza

- Il pannello non usa mai Tailscale Funnel e non espone Memora pubblicamente.
- Serve espone solo l’endpoint HTTPS configurato.
- Le API e gli stream SSE restano protetti dal login Memora e non vengono messi
  in cache dal service worker PWA.
- La console Tailscale e le ACL restano la fonte autorevole per chi può
  raggiungere il nodo.

## Disattivazione

Il pannello non rimuove automaticamente la configurazione Serve, perché potrebbe
appartenere ad altri servizi. Controlla e rimuovi manualmente:

```bash
tailscale serve status
tailscale serve reset
```

Usa `reset` solo se sul nodo non ci sono altre configurazioni Serve da mantenere.
