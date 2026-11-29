# Memora v0.3.0

**Data della release:** 29 novembre 2026

Memora 0.3.0 aggiunge due modi per usare l’assistente oltre alla scheda del
browser: una PWA installabile con shell offline e l’accesso remoto opzionale
tramite Tailscale Serve. Include anche il lavoro sull’interfaccia responsive e
sull’amministrazione del ciclo 0.2.x.

## Novità principali

- **PWA installabile** — manifest completo, icone maskable, metadata per la
  schermata Home iOS, service worker di produzione, fallback offline e azione di
  installazione nelle Impostazioni.
- **Cache privata della shell** — il service worker mette in cache solo pagina
  offline, icone e asset statici hashati. `/api/*`, autenticazione, messaggi e
  stream SSE non vengono mai messi in cache.
- **Pannello Tailscale Serve** — Amministrazione → Sistema mostra stato
  Tailscale/MagicDNS/HTTPS/Serve, URL remoto, link amministrativi/download e
  attivazione one-click quando l’utente del servizio può gestire Serve.
- **Fallback guidato** — se Tailscale manca o nega `serve config`, il pannello
  mostra comando e istruzioni per l’operator. Funnel non viene mai usato
  automaticamente.
- **Interfaccia responsive** — navigazione impostazioni compatta, selettore
  sezioni mobile, editor agenti compatto, menu modello/reasoning mobile,
  placeholder del composer su una riga e azioni spostate sotto l’input a tutta
  larghezza.
- **Rifiniture amministrazione** — icon picker compatti per progetto/agente,
  form account MCP su richiesta, contatori e clear search nel Second Brain,
  etichette tecniche localizzate e barra di salvataggio in fondo alla pagina.

## Aggiornamento da 0.2.1

Usa il normale flusso di aggiornamento:

```bash
cd /opt/memora
sudo ./update.sh
```

`update.sh` crea un backup cifrato prima di applicare la release e fa rollback
in caso di errore. Non serve alcuna migrazione del database.

Nuova configurazione opzionale:

```env
# Percorso/nome opzionale del CLI Tailscale; default "tailscale".
MEMORA_TAILSCALE_BIN=tailscale
```

Per l’accesso HTTPS imposta `MEMORA_COOKIE_SECURE=true` e riavvia Memora. Su
Debian può servire abilitare l’utente del servizio per l’attivazione one-click
di Serve:

```bash
sudo tailscale set --operator=<utente-del-servizio-memora>
```

Senza questo permesso usa il comando copiato dal pannello con `sudo`.

## Installazione PWA

Servi Memora in HTTPS (ad esempio con la configurazione Tailscale Serve
esistente), aprilo in Chrome o Safari e usa **Installa app** nelle Impostazioni o
nel menu del browser. La prima installazione può chiedere di aggiungere l’icona
alla schermata Home.

Un URL raggiungibile solo nel tailnet può far ripiegare Chrome Android su una
scorciatoia con badge Chrome invece di una WebAPK. L’app si apre comunque in
modalità standalone; la creazione della WebAPK dipende da Chrome/Play Services e
dal fatto che l’URL sia raggiungibile dal servizio di installazione. Tailscale
Funnel non è richiesto e non viene usato da Memora.

## Documentazione

- [Installazione PWA](https://github.com/lian84/memora/blob/main/docs/PWA.it.md)
- [Accesso remoto Tailscale](https://github.com/lian84/memora/blob/main/docs/TAILSCALE.it.md)
- [Installazione e aggiornamento](https://github.com/lian84/memora/blob/main/docs/INSTALL.it.md)
- [Amministrazione](https://github.com/lian84/memora/blob/main/docs/ADMINISTRATION.it.md)
- [Sicurezza](https://github.com/lian84/memora/blob/main/docs/SECURITY.md)
- [Funzionalità](https://github.com/lian84/memora/blob/main/docs/FEATURES.it.md)
- [Decisioni](https://github.com/lian84/memora/blob/main/docs/DECISIONS.it.md)
- [Processo di release](https://github.com/lian84/memora/blob/main/docs/RELEASING.it.md)

## Verifica

Il workflow di release verifica:

- corrispondenza versione/tag;
- typecheck TypeScript;
- lint;
- suite di test completa;
- build production;
- smoke test production.

## Limiti noti

- La shell offline della PWA non offre chat o memoria offline.
- L’attivazione one-click di Tailscale richiede il permesso operator per l’utente
  del servizio; altrimenti resta necessario il comando manuale.
- Chrome Android può installare una scorciatoia invece di una WebAPK per un URL
  raggiungibile solo nel tailnet; la scorciatoia si apre comunque standalone.
- Tailscale Funnel non viene configurato automaticamente.
- L’icona PWA del repository è usata anche per la scorciatoia browser; il piccolo
  badge Chrome è controllato da Android/Chrome, non da Memora.
