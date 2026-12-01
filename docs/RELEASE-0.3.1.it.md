# Memora v0.3.1

**Data della release:** 1 dicembre 2026

Memora 0.3.1 è una patch per il percorso di configurazione opzionale di
Tailscale introdotto nella 0.3.0. Rende installer e pannello amministrativo più
comprensibili anche per un utente non esperto e aggiunge un controllo end-to-end
di backup/restore cifrato alla CI.

## Novità principali

- **Tailscale durante l’installazione** — lo step opzionale installa il
  pacchetto, abilita `tailscaled`, applica il permesso operator e propone il
  login interattivo. Per il provisioning automatico si può passare una auth key
  con `MEMORA_TAILSCALE_AUTH_KEY`.
- **Nessun comando operator separato** — il login usa
  `tailscale up --operator=<utente-del-servizio>`, quindi il permesso viene
  configurato nello stesso passaggio. Se il login viene saltato, il pannello
  mostra comunque l’unico comando successivo.
- **Configurazione guidata nel pannello** — Amministrazione → Sistema →
  Tailscale mostra una checklist numerata per installazione, login del server,
  MagicDNS, HTTPS, Serve e accesso da telefono, con comandi copiabili e link
  diretti a Tailscale.
- **Test di regressione backup/restore** — `pnpm smoke:restore` crea una data
  directory sintetica, genera un backup cifrato tramite la CLI reale, lo
  ripristina, verifica contenuti e permessi, controlla la copia di sicurezza e
  rifiuta una password errata. CI e workflow di release lo eseguono
  automaticamente.

## Aggiornamento da 0.3.0

Usa il normale flusso di aggiornamento:

```bash
cd /opt/memora
sudo ./update.sh
```

`update.sh` crea un backup cifrato prima di applicare la release e fa rollback
in caso di errore. Non serve alcuna migrazione del database. I file di ambiente
e i dati esistenti vengono preservati.

Se Tailscale è già installato, il nuovo flusso dell’installer viene usato solo
quando reinstalli o configuri Tailscale in seguito. Il pannello amministrativo
resta il punto di accesso guidato.

Per una configurazione Tailscale non interattiva:

```bash
sudo -E MEMORA_INSTALL_TAILSCALE=1 \
  MEMORA_TAILSCALE_AUTH_KEY=tskey-... \
  ./install.sh
```

La auth key viene letta tramite un file temporaneo `0600` e non viene salvata
nella configurazione di Memora. MagicDNS e i certificati HTTPS richiedono
comunque il proprietario dell’account Tailscale.

## Verifica

Il workflow di release verifica:

- corrispondenza versione/tag;
- typecheck TypeScript;
- lint;
- suite di test completa;
- build production;
- smoke test production;
- smoke test di backup e restore cifrato.

L’installazione pulita su VM Debian, il restore di dati reali, l’aggiornamento e
il rollback restano il prossimo passo di validazione P0. Questa patch non
dichiara completati quei controlli.

## Documentazione

- [Installazione e aggiornamento](https://github.com/lian84/memora/blob/main/docs/INSTALL.it.md)
- [Accesso remoto Tailscale](https://github.com/lian84/memora/blob/main/docs/TAILSCALE.it.md)
- [Amministrazione](https://github.com/lian84/memora/blob/main/docs/ADMINISTRATION.it.md)
- [Backup](https://github.com/lian84/memora/blob/main/docs/BACKUP.it.md)
- [Operazioni](https://github.com/lian84/memora/blob/main/docs/OPERATIONS.md)
- [Sicurezza](https://github.com/lian84/memora/blob/main/docs/SECURITY.md)
- [Processo di release](https://github.com/lian84/memora/blob/main/docs/RELEASING.it.md)

## Limiti noti

- Il login interattivo di Tailscale richiede comunque l’apertura del link di
  autenticazione. Per un’installazione completamente automatica serve una auth
  key.
- MagicDNS e i certificati HTTPS non possono essere abilitati da Memora senza
  credenziali dell’account Tailscale.
- Tailscale Funnel non viene configurato automaticamente.
- Il test automatico di restore usa dati sintetici; il ripristino di un backup
  reale cifrato su VM pulita è ancora necessario prima di considerare verificato
  l’intero percorso di recupero.
- Docker/Compose non fa parte di questa release.
