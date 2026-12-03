# Memora v0.4.0

**Data della release:** 3 dicembre 2026

Memora 0.4.0 introduce la scelta del provider chat. A OpenRouter e OpenCode Go
si aggiungono OpenAI, Anthropic e un provider locale OpenAI-compatible
sperimentale. La release chiude anche il lavoro di stabilizzazione P0 e P1
avviato dopo la 0.3.1.

## Novità principali

- **OpenAI e Anthropic** — selezionabili come provider chat in Amministrazione →
  Modelli, con chiave nel secret store locale, test connessione e catalogo
  modelli nativo di Pi. Il Memory Curator resta limitato a OpenRouter/OpenCode Go.
- **Provider locale OpenAI-compatible** — usa Ollama, LM Studio o un gateway
  personale tramite il nuovo editor. L’editor scrive atomicamente
  `$MEMORA_DATA_DIR/.pi/models.json` con permessi `0600`, valida base URL e
  modelli e preserva gli altri provider presenti nel file.
- **Supporto locale sperimentale** — il maintainer non può testarlo con un LLM
  locale. Il percorso viene pubblicato per il test della community e non è
  ancora garantito con ogni server OpenAI-compatible. Vedi
  [Provider locale](LOCAL-PROVIDER.it.md).
- **Validazione operativa P0** — installazione pulita, aggiornamento, backup
  cifrato, restore e rollback sono stati provati manualmente su una VM Debian 13
  usa-e-getta. `pnpm smoke:restore` resta il controllo automatico di regressione.
- **Hardening P1** — copertura Playwright end-to-end, lint esteso, audit
  dipendenze e Dependabot, pulizia allegati orfani, request ID e health con
  versione, supporto proxy trusted, benchmark runtime e test E2E di chat/SSE con
  risposta finta.
- **Pi 1.7.0** — SDK Pi e client MCP aggiornati dopo una verifica di
  compatibilità. Sessioni esistenti e formato JSONL restano compatibili.

## Aggiornamento da 0.3.1

Usa il normale flusso di aggiornamento:

```bash
cd /opt/memora
sudo ./update.sh
```

`update.sh` crea un backup cifrato prima di applicare la release e fa rollback
in caso di errore. Non serve alcuna migrazione del database. File di ambiente,
sessioni, memoria e impostazioni dei provider esistenti vengono preservati.

Dopo l’aggiornamento:

1. Apri **Amministrazione → Modelli**.
2. Aggiungi una chiave API per OpenAI o Anthropic se vuoi usarli.
3. Seleziona provider e modello chat.
4. Per un endpoint locale apri il pannello **Provider locale
   OpenAI-compatible**, inserisci base URL e modelli e salva.

Le chat esistenti mantengono il modello persistito. Il nuovo default vale per le
nuove sessioni. Se modifichi solo il JSON del provider locale può servire un
riavvio quando il catalogo è già in cache; l’editor lo aggiorna automaticamente.

## Note sui provider

- Sono supportate le variabili `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` e
  `LOCAL_API_KEY` opzionale; le chiavi possono anche essere salvate nel secret
  store locale.
- Il Curator non è disponibile per OpenAI, Anthropic o provider locali.
- Un endpoint locale deve restare sulla rete locale o dietro un proxy
  autenticato. Non esporre un server senza autenticazione su Internet.
- Fallback automatico e capability matrix non sono inclusi in questa release.

## Verifica

Il workflow di release verifica:

- corrispondenza versione/tag;
- audit dipendenze;
- typecheck TypeScript;
- lint;
- suite di test completa;
- build production;
- test Playwright end-to-end;
- smoke test production;
- smoke test di backup e restore cifrato.

La validazione P0 su VM pulita è documentata in
[Operazioni](https://github.com/lian84/memora/blob/main/docs/OPERATIONS.md).
Il test automatico di restore usa dati sintetici; non sostituisce un restore
periodico di un backup reale.

## Documentazione

- [Installazione e aggiornamento](https://github.com/lian84/memora/blob/main/docs/INSTALL.it.md)
- [Amministrazione](https://github.com/lian84/memora/blob/main/docs/ADMINISTRATION.it.md)
- [Provider locale](https://github.com/lian84/memora/blob/main/docs/LOCAL-PROVIDER.it.md)
- [Funzionalità](https://github.com/lian84/memora/blob/main/docs/FEATURES.it.md)
- [Operazioni](https://github.com/lian84/memora/blob/main/docs/OPERATIONS.md)
- [Sicurezza](https://github.com/lian84/memora/blob/main/docs/SECURITY.md)
- [Processo di release](https://github.com/lian84/memora/blob/main/docs/RELEASING.it.md)

## Limiti noti

- Il provider locale non è stato validato con un modello locale reale dal
  maintainer. Segnala endpoint, modello ed errori quando lo provi.
- La CI non chiama endpoint OpenAI o Anthropic reali; gli URL di connessione e
  il parsing del catalogo sono coperti dai test, ma non vengono usate
  credenziali live.
- Nessun fallback automatico tra provider né capability matrix.
- Il Memory Curator resta su OpenRouter/OpenCode Go.
- La validazione P0 è manuale e legata all’ambiente Debian 13 provato, non è una
  garanzia per ogni distribuzione o VPS.
- Docker/Compose non fa parte di questa release.
