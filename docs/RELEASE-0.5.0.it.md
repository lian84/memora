# Memora v0.5.0

**Data della release:** 10 dicembre 2026

Memora 0.5.0 porta **Memora Office** nella release principale e rende il
processo documentale abbastanza deterministico per l’uso quotidiano. Sposta
inoltre i cataloghi dei modelli chat sulle API live di OpenRouter e OpenCode Go,
corregge il rilevamento HTML-to-PDF e applica il tema documentale condiviso a
titoli, tabelle, intestazione e piè di pagina DOCX.

## Novità principali

- **Memora Office** — un Project Manager coordina Scout, Scribe, Impaginatore,
  Librarian e Sentinel. Il PM è l’unica interfaccia conversazionale; le chat
  degli specialisti e la vista Processo sono in sola lettura. L’ufficio include
  thread PM per progetto, Kanban focalizzato, approvazioni globali, checklist
  operative, brief condivisi e **Consegne** strutturate.
- **Chiarimento prima del fan-out** — se manca una preferenza, il PM fa una
  domanda con 2–6 opzioni selezionabili. Prima controlla la memoria globale e
  non crea task prima della risposta.
- **Una richiesta, un brief** — formato, pubblico, stile, layout, template,
  `documentSpec` e criteri di accettazione vengono salvati una volta per
  richiesta e passati a ogni task. Scribe scrive Markdown; Impaginatore produce
  PDF, DOCX o PPTX.
- **Tema documentale coerente** — gli stessi font, colori, margini,
  intestazione e piè di pagina vengono applicati dai renderer PDF e DOCX. Un
  solo task Impaginatore può produrre più formati senza creare file duplicati.
- **Task di impaginazione e consegne idempotenti** — i task equivalenti
  restituiscono quello esistente e le Consegne deduplicano gli artefatti per
  formato e nome. Il Markdown sorgente viene nascosto quando esistono i file
  finali.
- **Vista Processo in sola lettura** — l’obiettivo del task è compresso in una
  riga, il transcript ha spazio e le azioni di riscrittura/esportazione sono
  nascoste nelle chat in sola lettura.
- **Cataloghi provider live** — i modelli OpenRouter e OpenCode Go vengono letti
  dai cataloghi remoti, compresi quelli non inclusi in Pi, e registrati come
  provider nativi Pi con API ed endpoint corretti. Pi resta il fallback quando
  un catalogo remoto non è disponibile.
- **Inferenza formato PDF** — un documento HTML completo viene riconosciuto
  anche quando `contentFormat` è omesso, quindi il sorgente HTML non viene più
  stampato come Markdown.
- **Igiene di memoria e runtime** — le sessioni dei task terminali rilasciano il
  runtime Pi, mentre transcript, artefatti e metadati restano disponibili.
  Questo elimina la crescita lineare della RAM con i task completati.
- **Audit di sicurezza** — gli override transitivi di `unzipper`, `css-what` e
  `glob` lasciano `pnpm audit` senza vulnerabilità note.

## Aggiornamento da 0.4.0

Usa il normale flusso di aggiornamento:

```bash
cd /opt/memora
sudo ./update.sh
```

`update.sh` crea un backup cifrato prima di applicare la release e fa rollback
in caso di errore. Non serve alcuna migrazione del database. Sessioni, memoria,
progetti, chiavi provider, automazioni e binding Telegram esistenti vengono
preservati.

Dopo l’aggiornamento:

1. Riavvia il servizio per caricare il nuovo server e i renderer.
2. Apri **Ufficio** e scegli un progetto nella barra sinistra per usare il suo PM.
3. Se usi OpenRouter o OpenCode Go, apri **Amministrazione → Modelli** e
   aggiorna il catalogo; i nuovi modelli remoti sono ora selezionabili.
4. Fai un hard refresh del browser/PWA per caricare le nuove viste Ufficio e
   Processo.
5. I dati Office esistenti vivono in `$MEMORA_DATA_DIR/office/` e restano
   compatibili. I task/file duplicati già esistenti non vengono cancellati
   automaticamente; le nuove richieste di impaginazione sono idempotenti e le
   Consegne mostrano i file canonici.

## Flusso Office

1. Descrivi il risultato al PM del progetto.
2. Il PM cerca nella memoria globale, fa una domanda concisa se manca una
   preferenza e salva il brief condiviso.
3. I task di contenuto (di solito Scribe) precedono il task di impaginazione
   (Impaginatore).
4. Controlla il processo, approva il risultato e apri la **Consegna** con gli
   artefatti PDF/DOCX/PPTX finali.
5. Chiedi una revisione con feedback preciso; il PM crea una revisione
   collegata invece di duplicare l’intera richiesta.

## Verifica

Il workflow di release verifica:

- corrispondenza versione/tag;
- audit dipendenze senza vulnerabilità note;
- typecheck TypeScript;
- lint;
- suite di test completa;
- build production;
- test Playwright end-to-end;
- smoke test production;
- smoke test di backup e restore cifrato.

Verifica locale prima del tag: 685 test, typecheck, lint, build, smoke production
e restore, E2E e `pnpm audit` pulito.

## Documentazione

- [Ufficio](https://github.com/lian84/memora/blob/main/docs/OFFICE.it.md)
- [Funzionalità](https://github.com/lian84/memora/blob/main/docs/FEATURES.it.md)
- [Amministrazione](https://github.com/lian84/memora/blob/main/docs/ADMINISTRATION.it.md)
- [Operazioni](https://github.com/lian84/memora/blob/main/docs/OPERATIONS.md)
- [Processo di release](https://github.com/lian84/memora/blob/main/docs/RELEASING.it.md)

## Limiti noti

- Il ciclo deterministico di accettazione/revisione, i trigger schedulati o
  webhook, la chat Telegram del PM e il controllo budget/quote restano lavoro
  futuro.
- DOCX e PDF condividono tema e intestazione/piè di pagina, ma l’impaginazione
  riga/pagina dipende ancora dal renderer del formato; l’output identico pixel
  per pixel non è garantito.
- I cataloghi provider remoti dipendono dall’API del provider e dalla chiave
  configurata. Se la richiesta remota fallisce, Memora mantiene l’ultima cache o
  ripiega sul catalogo Pi; i modelli solo-remoti non sono risolvibili durante il
  fallback.
- I task e i file duplicati già esistenti da richieste Office precedenti restano
  su disco finché non vengono eliminati esplicitamente. La vista Consegna mostra
  i file canonici.
- Il provider locale OpenAI-compatible resta sperimentale e non è stato
  validato con modelli locali reali dal maintainer.
- Il progetto è ancora single-user e self-hosted. Non esporlo su Internet senza
  HTTPS, reverse proxy e una revisione della configurazione.
