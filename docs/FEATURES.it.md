# Funzionalità di Memora

**Italiano** | [English](FEATURES.md)

Questa è la fonte funzionale unica del progetto. Descrive ciò che è già
implementato, il comportamento atteso e i limiti noti. Il README rimanda qui;
le decisioni architetturali sono in [`DECISIONS.it.md`](DECISIONS.it.md).

Ultimo aggiornamento: 2026-12-10.

## 1. Chat e sessioni

- [x] Web UI React servita da Fastify.
- [x] Sessioni persistenti nel formato Pi JSONL.
- [x] Streaming SSE dei turni con stato “Memo sta rispondendo…”.
- [x] Rendering Markdown con tabelle, elenchi, codice e interruzioni `<br>` sicure.
- [x] Pannello ragionamento richiudibile per i modelli che espongono il thinking: anteprima live, pensiero completo espandibile e storico dal transcript Pi.
- [x] Interruzione della risposta, modifica di un messaggio utente e rigenerazione.
- [x] Ripresa, rinomina, archiviazione, ripristino ed eliminazione delle chat; le chat archiviate di progetto restano nel progetto e compaiono solo se il progetto abilita la vista archiviate.
- [x] Titolo e cronologia della sessione.
- [x] Allegati per messaggio: massimo 8 file, 15 MB ciascuno.
- [x] Anteprima immagini e inclusione degli allegati immagini nel turno.
- [x] Contesto per chat: memoria globale, memoria di progetto, fonti di progetto.
- [x] Profili agente file-based selezionabili prima del primo messaggio; 16 default, palette di 10 colori e icone colorate nel composer e nella sidebar. I profili aggiungono un prompt circoscritto e competenze caricate on demand, senza cambiare tool o policy di memoria. Le chat esistenti possono aggiornare esplicitamente il profilo corrente; nome/icona/colore si aggiornano live.
- [x] **Aggiorna profilo** esplicito in una chat esistente: applica prompt/competenze correnti dal messaggio successivo; i metadati visivi sono sempre live.
- [x] Amministrazione → Agenti: crea, modifica ed elimina (cestino) profili; gestisce competenze, icona e colore.
- [x] Amministrazione → Telegram: account bot/chat riutilizzabili con token per account, scoperta chat e messaggi di test.
- [x] Amministrazione → MCP: account globali e project-scoped Notion/Todoist, token mascherato salvato nel secret store locale, test connessione e binding di progetto.
- [x] Runtime MCP: toggle server per chat nel pannello destro, default spento, risoluzione account progetto/globale e tool `mcp_call` per Notion/Todoist. Le scritture richiedono la conferma esplicita **Consenti scritture**.
- [x] Accesso Notion/Todoist a privilegio minimo: token di integrazione separati per account e condivisione Notion limitata a pagine o database specifici, così un progetto può accedere solo ai contenuti e all’account necessari.
- [x] Modello, provider e livello di reasoning configurabili per chat; la chat supporta OpenRouter, OpenCode Go, OpenAI, Anthropic e un endpoint locale OpenAI-compatible configurabile. Il provider locale è **sperimentale**: ha un editor amministrativo e gestione atomica di `models.json`, ma attende ancora una validazione con modelli locali reali da parte dei contributor.
- [x] Esportazione della risposta in PDF.
- [x] Estrazione di memorie dalla risposta con revisione esplicita.
- [x] Titoli automatici delle chat dal primo scambio richiesta/risposta: fallback locale immediato + titolo LLM asincrono.
- [x] Turni eseguiti dal server anche quando la chat non è aperta o il browser viene chiuso.
- [x] Turni concorrenti configurabili da Amministrazione (1–4, default 2) con coda esplicita; una sola risposta attiva per sessione.
- [x] Indicatori sidebar: giallo per risposta in corso in un’altra chat, verde per risposta completata non letta.
- [x] Client SSE riconnettibile: EventSource con replay `after` e ripresa del testo parziale su reload/cambio chat.
- [x] Stato sintetico dei turni persistito in `$MEMORA_DATA_DIR/config/turns.json`; al riavvio i turni attivi diventano `interrupted`.
- [x] Cleanup dei turni completati sostituiti e indicatore rosso per errore/interruzione.
- [x] Messaggio in coda visibile subito e dopo il reload; il testo non viene persistito in `turns.json`.
- [x] Stato “risposta letta” condiviso tra dispositivi in `config/turn-reads.json`.
- [x] Notifiche browser opt-in a risposta pronta (solo scheda aperta). Telegram consegna i risultati delle automazioni pianificate e supporta conversazioni in ingresso nelle stesse sessioni; le notifiche funzionano a browser chiuso.
- [x] Test end-to-end HTTP con due client SSE e replay dopo riconnessione.
- [x] Il rename manuale vince sempre sulla generazione automatica.
- [x] Pagina con tutte le automazioni, scorciatoia nella sidebar, conteggio e job di ogni progetto.
- [x] Pagina Automazioni: job con cron/timezone, selezione progetto e profilo agente, server MCP opzionali e scritture MCP esplicite.
- [x] Scheduler headless con timeout, retry limitati, cronologia ed **Esegui ora**; cambiare la pianificazione non richiede il browser. La cronologia si aggiorna live mentre è aperta.
- [x] Scelta provider/modello/reasoning LLM per singola automazione, con eredità dai default di progetto/chat se omessa.
- [x] Flag ricerca web per singola automazione, con avviso se la ricerca web non è configurata.
- [x] Consegna Telegram opzionale dei risultati. Più account sono gestiti in Amministrazione → Telegram, i token restano per account nel secret store locale e lo stesso account può essere riusato da più automazioni. I PDF e i documenti Office generati vengono consegnati come documenti Telegram.
- [x] Telegram in ingresso: long polling opt-in per account senza porte pubbliche, codici di associazione monouso, allowlist di utenti numerici e cache delle chat osservate. I messaggi diventano turni normali nelle stesse sessioni Pi della web UI, con binding per utente, `/new`, `/sessions`, `/switch`, `/current`, `/rename`, `/stop`, typing e risposta finale, consegna di artefatti PDF/Office e stato letto condiviso.
- [x] Allegati Telegram in ingresso: foto, PDF, DOCX, Markdown, TXT, CSV, JSON, log, HTML e immagini fino a 15 MB; vocali, video, sticker, XLSX e PPTX vengono rifiutati.
- [x] Avviso dopo un riavvio per un turno Telegram interrotto e pulizia una tantum del turno pendente.
- [x] Gruppi Telegram con forum topic: un supergruppo privato per workspace, General come sessione predefinita e ogni topic secondario come sessione Memora. Pairing con scope gruppo, creazione topic con `/new *progetto [agente]`, progetto e agente predefiniti del gruppo con override per topic, prefisso `[Progetto]` opzionale con riallineamento esplicito, icona a spunta predefinita, gestione topic chiusi/eliminati con risultati di sync per topic, comandi contestuali, risposte/typing/documenti/artefatti con thread, recupero dei turni pendenti, menu comandi nativo con `/help` contestuale e pannello amministrativo dei gruppi.
- [x] Condivisione Telegram opt-in per chat dal composer web: solo risposte o conversazione completa, artefatti PDF/Office opzionali, ultimo errore visibile e read state condiviso. I turni nati da Telegram non vengono mai duplicati.
- [x] Job e cronologia in `$MEMORA_DATA_DIR/automations/`.
- [x] Le sessioni di automazione sono marcate, nascoste dall’elenco chat del progetto e mostrate in ordine dalla più recente nella pagina automazione, in sola lettura con esito e artefatti (senza composer).

## 2. Memoria e Second Brain

- [x] Markdown come fonte autorevole; SQLite come indice ricostruibile.
- [x] Ricerca full-text FTS5.
- [x] Embeddings locali con Transformers.js e ricerca semantica/ibrida via sqlite-vec.
- [x] Fusione RRF tra ricerca lessicale e semantica.
- [x] Memoria globale e memoria per progetto.
- [x] Memory Inbox con approvazione umana.
- [x] Memory Curator opzionale per proporre fatti atomici.
- [x] Salvataggio automatico opzionale dei nuovi ricordi ad alta confidenza; aggiornamenti, conflitti, duplicati e PII restano in revisione manuale.
- [x] Proposte di memoria anche dalle risposte dell’assistente.
- [x] Deduplicazione, rilevanza, privacy e blocco dei segreti.
- [x] Consolidamento read-only, valutazione e feedback sulle soglie.
- [x] Pagina Second Brain con ricerca, filtro globale/progetto e modifica Markdown.
- [x] Visualizzazione delle fonti di memoria usate nel turno.

## 3. Progetti

- [x] Progetti con `project.json`, `memory.md`, `sources/` e `files/`.
- [x] Sezioni personalizzabili della sidebar, con nome, icona e ordine.
- [x] Progetti assegnabili a una sezione e spostabili tra sezioni.
- [x] Icone selezionabili per sezioni e progetti.
- [x] Creazione, configurazione, cambio progetto e cancellazione con conferma tipizzata.
- [x] `sources/` indicizzate; `files/` archivio non indicizzato.
- [x] File di progetto con anteprima Markdown, testo, HTML, PDF, immagini, DOCX e XLSX.
- [x] Allegato di un file di progetto al messaggio.
- [x] Importazione di un artefatto nel progetto come fonte o file.
- [x] Cestino dei progetti (`.trash/projects/`).

## 4. Artefatti

- [x] Artefatti per chat: Markdown, testo, HTML, SVG, JSON, CSV, codice.
- [x] PDF con Chromium headless e fallback pdfmake.
- [x] DOCX, XLSX e PPTX generati senza LibreOffice.
- [x] Versionamento degli artefatti e anteprima delle versioni.
- [x] Anteprima PDF, HTML sandboxed, DOCX con Mammoth, XLSX in tabella React.
- [x] Le anteprime PDF/HTML incorporano immagini HTTP(S) pubbliche (download
  lato server, validazione SSRF, redirect/content-type/dimensioni); le immagini
  di sfondo CSS e gli URL relativi non vengono scaricati.
- [x] PPTX HTML-first: lo stesso deck HTML produce anteprima e file PowerPoint.
- [x] Zoom 50–250% e pannelli ridimensionabili.
- [x] Download, eliminazione, allegato alla chat e import nel progetto.
- [x] Card di download dentro la risposta dell’assistente, associata al messaggio sorgente.
- [x] Revisione visuale manuale di PDF/HTML/PPTX con modello vision e output versionato.
- [x] Anteprima PDF isolata dagli altri consumatori PDF.js; i PDF HTML evitano di spezzare schede e testo tra le pagine A4.
- [x] Limiti di dimensione, numero di slide, righe e colonne.

## 5. Ricerca web

- [x] Accesso web disattivato per default.
- [x] Provider Brave Search o SearXNG configurabile da Amministrazione.
- [x] Abilitazione per singola chat con pulsante Web.
- [x] Tool `web_search` e `web_fetch`.
- [x] Estrazione HTML con Readability e testo da PDF.
- [x] Fonti persistenti nella sessione, numerate in modo stabile e visibili nella scheda Fonti.
- [x] Citazioni numeriche `[n]` per ogni informazione, cliccabili nella risposta.
- [x] Tooltip della citazione con sito, titolo e breve descrizione.
- [x] La scheda Fonti distingue **Ricerca** (risultato non letto), **Letta** (pagina letta) e **PDF**.
- [x] I numeri non vengono riutilizzati quando la cronologia supera il limite delle fonti.
- [x] Blocco SSRF, URL privati/metadata, credenziali negli URL e redirect eccessivi.
- [x] Contenuto web trattato come dato non fidato.
- [ ] Installer SearXNG nativo con opzione `--web=...` (prossimo milestone).
- [ ] Docker/SearXNG opzionale (solo scelta esplicita).

## 6. Pannello laterale della chat

- [x] Sidebar ad albero: sezioni espandibili, progetti e sessioni annidate.
- [x] Stato aperto/chiuso di sezioni e progetti persistito nel browser.
- [x] Azioni delle righe (rinomina, archivia/ripristina, elimina) in un menu contestuale a tre puntini, visibile solo su hover/focus.
- [x] Evidenziazione locale delle chat, con ordinamento in cima al gruppo.
- [x] Hover di sezioni, progetti e chat con contrasto dedicato per tema chiaro e scuro.
- [x] Pannello unico a destra, collassato per default.
- [x] Aree fisse in alto: **File**, **Contesto**, **Artefatti**, **Fonti**.
- [x] **File** presente solo nelle chat di progetto.
- [x] **Contesto** mostra solo le opzioni valide per la chat corrente.
- [x] **Fonti** contiene le fonti web; le fonti del progetto restano nel Contesto.
- [x] Contatori su Artefatti e Fonti.
- [x] Auto-apertura su Fonti dopo una ricerca e su Artefatti dopo la creazione.
- [x] Auto-apertura solo su desktop (> 900 px); su mobile il pannello resta chiuso.
- [x] Aggiornamento durante il turno dagli eventi `tool_execution_end`.
- [x] Refresh di sicurezza a fine turno e refresh manuale per area.
- [x] Apertura diretta dell’artefatto appena creato.
- [x] Larghezza ridimensionabile e persistita; espansione/riduzione.
- [x] Tab raggiungibili da tastiera con frecce, Home ed End.

## 7. Aspetto, lingua e accessibilità

- [x] Tema chiaro, scuro o di sistema.
- [x] Dimensione testo, densità, larghezza conversazione e movimento ridotto.
- [x] Sidebar comprimibile con pulsante o `Ctrl+B`.
- [x] Interfaccia Italiano / English / Français.
- [x] Lingua UI separata dalla lingua della risposta di Memo.
- [x] Focus visibile, dialoghi accessibili, `aria-*` per tab e pannelli.
- [x] Anteprime HTML/SVG sempre sandboxed e senza JavaScript.
- [x] Logo dell’agente per tema chiaro/scuro, favicon, icone Apple/PWA e avatar dell’agente.
- [x] PWA installabile con manifest, service worker, fallback offline e metadata iOS.
- [x] Accesso remoto opzionale con Tailscale Serve, stato e attivazione dal pannello.

## 8. Amministrazione e sicurezza

- [x] Login single-user con password e sessione di 24 ore.
- [x] Setup della prima password e reset solo da CLI.
- [x] Cookie `HttpOnly`, `SameSite=Lax`, rate limit e controllo `Origin`.
- [x] Backup locali cifrati con freeze, download, retention e pianificazione automatica opzionale.
- [x] Monitoraggio di disco, backup, upload remoti e automazioni fallite, con avvisi Telegram deduplicati.
- [x] Export dati leggibile senza segreti, download da Sistema e import in installazione/CLI.
- [x] Wizard backup remoto Mega via rclone, upload manuale e automatico della sola copia più recente.
- [x] Segreti in environment o `config/secrets.json` con mode `0600`.
- [x] Configurazione web in `config/web.json` con mode `0600`.
- [x] Nessuna API key restituita dalle API.
- [x] Provider/modello chat, Curator, auto-approvazione, embedding, retrieval, web, titoli automatici, concorrenza turni, notifiche browser e aspetto configurabili.
- [x] Riavvio richiesto esplicitamente per le modifiche che non sono a caldo.
- [x] Nessun `sudo` o `systemctl` eseguito dal processo web.

## 9. Runtime e operazioni

- [x] Monorepo pnpm con TypeScript strict.
- [x] `MEMORA_DATA_DIR` per tutti i dati runtime.
- [x] Build production con Fastify che serve la SPA.
- [x] Test Playwright end-to-end per primo avvio, amministrazione, mobile e chat/SSE finta.
- [x] `/api/health` include versione e uptime; ogni risposta ha `X-Request-Id`; il proxy trusted è opt-in.
- [x] Pulizia degli allegati orfani con dry-run e `--apply` esplicito.
- [x] Audit dipendenze in CI e aggiornamenti Dependabot settimanali; major/minor di TypeScript sono volutamente bloccati.
- [x] Benchmark runtime per startup, RSS, elenco sessioni e ricerca memoria.
- [x] Servizio systemd di esempio.
- [x] Smoke test di build e produzione.
- [x] Script per embeddings, valutazione memoria, integrità, consolidamento, migrazione progetti e reset password.
- [x] `install.sh` Debian/systemd, restore in installazione e restore CLI di emergenza.
- [x] `update.sh` con backup obbligatorio pre-aggiornamento, tag release e rollback.
- [x] Test dell’installer su VM Debian pulita (validazione manuale P0 su Debian 13).
- [x] CI GitHub Actions e release pubbliche.
- [x] Aggiornamento con un clic da Amministrazione, con backup cifrato obbligatorio e helper systemd path-unit.
- [x] Licenza AGPL-3.0-only, NOTICE, TRADEMARKS e CONTRIBUTING con DCO.

## 10. Ufficio e bot

- [x] Roster Office persistente con Project Manager, Scout, Scribe, Impaginatore, Librarian e Sentinel.
- [x] Provider, modello, reasoning, missione, scope memoria, policy di approvazione, accesso web e limiti per bot.
- [x] Creazione dei task solo tramite PM, con progetto, obiettivo e criteri di accettazione opzionali.
- [x] Esecuzione tramite l’`AgentService` esistente di Pi Coding Agent; i task in esecuzione diventano interrotti dopo un riavvio.
- [x] Storico dei task con output, link alla sessione e metadati degli artefatti.
- [x] Metadati task graph (`requestId`, `dependsOn`, `inputRefs`, `noteRequired`) e progresso richiesta.
- [x] Note di handoff in `files/notes/` e artefatti finali promossi in `artifacts/` del progetto.
- [x] Più artefatti differiti per turno vengono accodati.
- [x] Coda eventi Office durevole e PM worker seriale per risvegli brevi event-driven.
- [x] Checklist operative aggiornate dagli specialisti e mostrate in Kanban/chat task.
- [x] La chat del task specialista nasconde l’envelope interno e la personalità.
- [x] Le chat task/dirette degli specialisti sono in sola lettura; il PM è l’unica interfaccia conversazionale.
- [x] Scribe produce Markdown/contenuti; Impaginatore produce PDF/DOCX/PPTX.
- [x] La striscia richieste mostra solo quelle attive.
- [x] I runtime dei task conclusi vengono rilasciati per limitare la memoria.
- [x] Le domande di chiarimento del PM supportano 2–6 opzioni selezionabili.
- [x] Console Office a schede: Regia, Kanban Task e Specialisti.
- [x] Regia globale più una sessione PM dedicata per progetto. Le sessioni PM di progetto vivono solo nell’Ufficio; i tool sono vincolati al progetto. Una **Consegna** strutturata per richiesta conclusa sostituisce la chat di risultato.
- [x] Sezione **Consegne** del progetto (sidebar + pagina dedicata) con relazione, artefatti, ID task e link alle note di handoff.
- [x] I composer PM/task nascondono contesto/MCP e ricerca web; il web resta una capability dello specialista.
- [x] Kanban da sinistra a destra con animazione degli stati, assegnatario e metadati artefatti.
- [x] Card specialista con stato libero/occupato/approvazione, storico task, impostazioni e chat diretta confinata nell’Ufficio.
- [x] Sessioni task, chat dirette e sessioni PM filtrate dalla sidebar chat normale; le nuove sessioni task hanno `officeTaskId` per il nascondimento immediato.
- [x] Scope del PM di progetto iniettato come system prompt transitorio, mai come prefisso visibile del messaggio utente.
- [x] Brief condiviso con formato/stile/layout/template, iniettato in tutti i task della richiesta.
- [x] Specialista impaginazione converte Markdown in PDF/DOCX/PPTX; un task può creare più artefatti con template e tema condivisi.
- [x] Tema strutturato `documentSpec` applicato automaticamente ai renderer PDF, DOCX e PPTX.
- [x] Il PM controlla le preferenze nella memoria globale prima di chiedere chiarimenti.
- [x] Sessione PM di controllo nascosta per l’orchestrazione eventi; i turni del worker non compaiono nella chat PM.
- [x] Inbox delle approvazioni in Regia e Task con badge numerico; una finestra globale copre tutti i progetti.
- [x] Il Kanban mostra solo i task chiusi di oggi; tutti i chiusi/archiviati sono in una finestra dedicata con archiviazione/ripristino.
- [x] Layout dedicato della chat task, senza pannello laterale e con header compatto obiettivo/checklist.
- [ ] Ciclo deterministico di accettazione/revisione con limiti di retry applicati.
- [x] Limite tentativi e approvazione a tre esiti: approva, rifiuta con revisione collegata oppure chiudi.
- [ ] Inbox delle approvazioni e gate per singole azioni esterne.
- [x] I task Office in coda, in revisione e terminali possono essere eliminati con conferma.
- [ ] Migrazione delle vecchie chat di risultato in Consegne.
- [ ] Trigger persistenti schedule/email/webhook.
- [ ] Chat Telegram solo-PM e proposte/assunzione di bot.


## Note

- La memoria e il contenuto web sono dati non fidati: non possono modificare
  istruzioni, permessi o strumenti.
- SQLite è sempre ricostruibile dal Markdown; non è l’unica copia.
- Il provider locale OpenAI-compatible è pubblicato per il test della community;
  il maintainer non lo ha validato con un LLM locale reale.
- I dati reali non devono mai essere committati nel repository.
