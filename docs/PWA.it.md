# Installare Memora come app

**Italiano** | [English](PWA.md)

Memora può essere installata come Progressive Web App (PWA) da Chrome su Android
e desktop, e da Safari su iPhone/iPad tramite **Aggiungi alla schermata Home**.

## Requisiti

- HTTPS con certificato valido; `localhost` è sufficiente per i test locali.
- Un browser Chromium moderno per il prompt di installazione nativo.
- La build web di Memora servita dal server di produzione.

Il manifest è `apps/web/public/site.webmanifest`; il service worker è
`apps/web/public/sw.js`. Il server di produzione deve servirli dalla radice del
sito.

## Installazione

### Chrome Android e desktop

1. Apri Memora in HTTPS.
2. Usa **Installa app** in **Impostazioni → Generale**, oppure l’azione di
   installazione del browser.
3. Conferma l’installazione.

Dopo l’installazione Memora si apre in modalità standalone, senza la barra del
browser.

### iPhone e iPad

Safari non espone il prompt di installazione di Chromium. Usa:

**Condividi → Aggiungi alla schermata Home**

- Per l’accesso remoto privato, vedi [Tailscale Serve](TAILSCALE.it.md).

## Service worker e privacy

Il service worker mette in cache solo:

- la pagina di fallback offline;
- le icone PWA;
- i file hashati same-origin sotto `/assets/`.

Non mette mai in cache `/api/*`, risposte di autenticazione, messaggi della chat,
stream SSE o dati amministrativi. Le richieste API vanno sempre al server attivo.

Senza connessione, la navigazione ripiega su `offline.html`; se la shell
dell’app è già nella cache del browser, Memora mostra il proprio errore offline.
Il resto di Memora richiede il server.

## Aggiornamenti

Il service worker è versionato da `CACHE_VERSION` in `sw.js`. Un nuovo deploy
installa il nuovo worker e rimuove le vecchie cache `memora-shell-*`. Il browser
controlla la presenza di un nuovo worker durante la navigazione.

Quando cambi la strategia di cache del service worker, aggiorna
`CACHE_VERSION` per invalidare le vecchie cache della shell.

## Sviluppo

Il service worker viene registrato solo in produzione (`import.meta.env.PROD`),
quindi l’HMR di Vite non viene influenzato durante lo sviluppo.

## Verifica

- Chrome DevTools → **Application → Manifest**: nessun errore.
- Chrome DevTools → **Application → Service Workers**: attivo.
- Installa l’app su Android/desktop e avviala in modalità standalone.
- Disabilita la connessione e ricarica: compare la pagina offline.
- Verifica che le risposte `/api/*` non siano presenti in Cache Storage.
- Su iPhone/iPad, aggiungi alla schermata Home e riapri dall’icona.

## Limiti

- L’app installata resta un client per il server self-hosted.
- La modalità offline è un fallback della shell, non chat o memoria offline.
- Un’app installata da una release taggata non aggiorna automaticamente il server;
  usa il normale flusso di aggiornamento di Memora.
