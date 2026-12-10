# Architecture Decision Log

**Italiano** | [English](DECISIONS.md)

Formato:

## ADR-000 — Titolo
**Data:** YYYY-MM-DD
**Stato:** proposed | accepted | superseded

### Contesto
### Decisione
### Conseguenze

---
## ADR-005.5d — UPDATE come stato finale canonico
**Stato:** accepted

Un UPDATE non può essere un delta: l'approvazione sostituisce un bullet, quindi
il Curator riceve i bullet esistenti e restituisce uno stato finale autonomo.
L'intento è `augment`, `replace`, `remove` o `correct`. Per AUGMENT il backend
verifica che i token informativi della memoria precedente siano conservati e
rifiuta proposte incomplete; per le altre intenzioni la rimozione è ammessa
solo perché l'utente l'ha dichiarata. Sono rifiutate proposte non autonome o
prive dell'entità di progetto. La validazione è conservativa e basata su token:
non comprende equivalenze semantiche perfette. La risposta del provider può
essere piatta o contenere un singolo oggetto in `memories`; più memorie sono
rifiutate perché il flusso MVP produce un candidato per turno.

---
## ADR-005.5c — Curator fuori dal percorso SSE e diagnostica sicura
**Stato:** accepted

Con Curator abilitato, i turni sono messi in una coda seriale limitata e
volatile, avviata dopo l'invio della risposta SSE. Gli errori della coda sono
osservabili senza contenuti; lo shutdown regolare attende il completamento prima
di chiudere SQLite. Crash o riavvii forzati possono perdere turni in attesa;
non si introduce un broker né persistenza che replichi la cronologia. La Inbox
ricontrolla il candidate store ogni tre secondi.

I log strutturati distinguono gli stage senza registrare prompt o risposta.
Nel test reale Nemotron ha consumato 700 token in reasoning e restituito
contenuto nullo; il provider richiede ora `reasoning.enabled=false`. Il modello
può non rispettare o supportare questa opzione: i casi di troncamento e timeout
restano espliciti nei log. Le soglie di confidence e salience sono ora separate
(default 0,75 e 0,70): la confidence resta invariata, mentre una salience 0,74
per un aggiornamento rilevante era stata scartata dalla soglia condivisa 0,75.
I valori sono parametri iniziali configurabili, non soglie calibrate.

---
## ADR-005.5b — Curator LLM opt-in con revisione umana
**Stato:** proposed — in attesa dell'E2E con provider reale

Un provider sostituibile analizza solo l'ultimo turno utente, una breve finestra
di precedenti messaggi utente e fino a cinque chunk correlati. Il provider reale
usa una singola chiamata al provider configurato (OpenRouter o OpenCode Go),
separata dalla chat e spenta per default; questa scelta invia dati al provider ed è documentata. Un
prefilter leggero evita turni triviali. I controlli segreti sono euristici.

La risposta JSON viene validata; il routing è deciso dal backend. La salience
è la media non calibrata dei cinque score; confidence e salience sotto le
rispettive soglie escludono il candidato automatico. I duplicati ad alta confidence sono
saltati. UPDATE richiede corrispondenza esatta di un bullet correlato e nuova
verifica all'approvazione; altrimenti diventa conflitto. I candidate continuano
a richiedere approvazione umana. Errori del provider non bloccano la chat e le
richieste esplicite ricadono nel Writer precedente.

---
## ADR-005.5a — Granularità dei bullet nella memoria strutturata
**Stato:** accepted

Per rendere ricercabili fatti indipendenti, le sezioni composte esclusivamente
da almeno due bullet autonomi su una riga in `memory/` e `projects/` vengono
indicizzate un bullet per chunk, con heading e line range. Liste complesse,
prosa e documenti mantengono il chunking precedente. Il reindex confronta anche
i chunk di file invariati, aggiornando l'indice derivato senza toccare Markdown.
Questa decisione non implementa né attiva il Memory Curator.

---
## ADR-005.4.1 — Modalità retrieval esplicita
**Stato:** accepted

`MEMORA_MEMORY_SEARCH_MODE` seleziona lexical, semantic o hybrid; default lexical.
La variabile esplicita prevale sulla flag legacy hybrid, che è considerata solo
se la modalità non è impostata. Un valore invalido, embeddings disabilitati o
un provider non disponibile producono warning e fallback lexical. Le sessioni
nuove e riprese continuano a usare lo stesso MemoryService. RRF non cambia.

---
## ADR-005.4 — Retrieval ibrido locale opt-in
**Stato:** accepted

Markdown resta autorevole e SQLite ricostruibile. FTS5 è mantenuto per nomi e
codici; sqlite-vec 0.1.9 sulla stessa connessione contiene vettori Float32
cosine con metadati hash/modello/dimensioni. Transformers.js 4.3.2 esegue
localmente l'ONNX q8; il download esplicito usa `$MEMORA_DATA_DIR/models`, il
runtime non scarica. L'API provider è sostituibile; errori del modello non
impediscono l'uso di FTS. RRF con k=60 fonde rank anziché score eterogenei.

Il benchmark sintetico N95 mostra un miglioramento recall/MRR rispetto a FTS,
ma non giustifica un default automatico: lexical rimane il default e
l'abilitazione richiede setup e reindex espliciti. La memoria aggiuntiva è
significativa (~780 MiB nel test); l'indice vec0 viene interrogato con overfetch
per rispettare il filtro categoria, scelta semplice ma non ottimale su corpora
molto grandi. Cambio di modello rilevato dal suo identificativo: sostituire i
pesi mantenendo lo stesso identificativo richiede rebuild esplicito dell'indice.

---
## ADR-001 — Monorepo pnpm, TypeScript strict, Fastify health
**Data:** 2026-11-10
**Stato:** accepted

### Contesto
Task 00 richiede una base minima e riproducibile: monorepo, TypeScript strict, pnpm, lint/test, health endpoint. Senza integrare ancora il Pi SDK.

### Decisione
- Struttura monorepo con `pnpm-workspace.yaml`: `apps/*` (server, web) e `packages/*` (agent, memory, shared).
- Root `tsconfig.json` con riferimenti composite; ogni workspace estende `tsconfig.base.json` (strict, ESNext, moduleResolution bundler).
- Server: Fastify con `GET /api/health` (bind `127.0.0.1` default).
- Web: Vite + React (placeholder).
- Testing: Vitest.
- Lint: ESLint flat config + Prettier.
- `shamefully-hoist=true` in `.npmrc` per risoluzione moduli affidabile sotto pnpm.
- Pi SDK deliberatamente NON integrato (rimandato a Task 01).

### Consequenze
- Build emette in `dist/` (gitignored).
- `tsc --build`, `eslint`, `vitest run` passano.
- Endpoint `/api/health` risponde `{"status":"ok","service":"memora"}` su localhost.
- L'integrazione con `@earendil-works/pi-coding-agent` è rimandata a Task 01.

---
## ADR-002 — Integrazione Pi SDK ufficiale e AgentService
**Data:** 2026-11-10
**Stato:** accepted

### Contesto
Task 01 richiede l'integrazione di `@earendil-works/pi-coding-agent` come dipendenza esterna per fornire AgentService con creazione sessione, invio prompt, streaming, abort e ripresa sessione.

### Decisione
- `@earendil-works/pi-coding-agent@1.5.2` (versione esatta, non `^`) aggiunto come dipendenza diretta di `@memora/agent` (non forkato, non vendoring).
- `AgentService` creato in `@memora/agent/src/index.ts` che incapsula `createAgentSession`, `ModelRuntime`, `SessionManager` dell'SDK.
- `MEMORA_DATA_DIR` usato per derivare:
  - session directory: `$MEMORA_DATA_DIR/pi-sessions/`;
  - Pi config dir: `$MEMORA_DATA_DIR/.pi/` (mai `~/.pi`).
- OpenRouter configurato tramite `ModelRuntime.setRuntimeApiKey('openrouter', OPENROUTER_API_KEY)` a runtime (chiave mai scritta su disco, mai nel repository).
- `cwd` esplicito e configurabile via `MEMORA_CWD` env.
- Sessioni usano il formato JSONL nativo di Pi tramite `SessionManager`.
- API Fastify esposta in `@memora/server`: POST /api/sessions, GET /api/sessions, GET /api/sessions/:id, POST /api/sessions/:id/messages (SSE streaming), POST /api/sessions/:id/abort.
- Test con mock dell'SDK (vitest + vi.mock), nessun credito OpenRouter consumato.
- Il SDK include `dist/index.d.ts` ufficiale; nessun file `.d.ts` locale mantenuto.
- I symlink workspace sono creati automaticamente da `pnpm install` tramite `workspace:*` nei `dependencies` dei package che li usano (nessun script custom, nessun `postinstall`, nessuna manipolazione manuale di `node_modules/`).
- TypeScript risolve direttamente i tipi reali forniti da `@earendil-works/pi-coding-agent/dist/index.d.ts` attraverso i symlink di pnpm (nessuno shim locale, nessun `any` ambientale, nessun `paths` fittizio).
- `tsconfig.base.json` usa `moduleResolution: bundler` e `module: ESNext` (valori standard del progetto).
- `.npmrc` contiene solo `ignore-scripts=false` (nessun `public-hoist-pattern`, nessun `shamefully-hoist`).
- `pnpm-workspace.yaml` contiene solo la configurazione standard dei package workspace e `allowBuilds`.

### Consequenze
- `tsc --build`, `eslint`, `vitest run` passano su un clone pulito con il solo `pnpm install`.
- Nessuna API key nel repository.
- Nessun percorso hardcoded (`$HOME`, directory del progetto, `~/.pi`).
- Le sessioni risiedono in `$MEMORA_DATA_DIR/pi-sessions/` (formato JSONL nativo Pi).
- L'SDK rimane aggiornabile come dipendenza esterna (versione bloccata a 1.5.2 per riproducibilità).

---
## ADR-003 — Session Management: rename, archive, modelId nella lista
**Data:** 2026-11-10
**Stato:** accepted

### Contesto
Task 03 richiede la gestione delle sessioni: rinomina (display name), archiviazione soft-delete, modelId nella lista sessioni, restart test automatizzato, branching documentato ma non implementato.

### Decisione
- **Rinomina**: usa `SessionManager.appendSessionInfo(name)` nativo di Pi SDK. Il nome viene memorizzato come entry di tipo `session_info` nel JSONL, recuperabile tramite `SessionManager.getSessionName()`. Endpoint: `PATCH /api/sessions/:id` con body `{ name: string }`.
- **Archiviazione**: usa `SessionManager.appendCustomEntry('memora.session-meta', { archived: true/false })` nativo di Pi SDK. La custom entry non partecipa al contesto LLM (vedi documentazione SDK: CustomEntry non partecipa a buildSessionContext). L'ultima entry determina lo stato corrente. Endpoint: `PATCH /api/sessions/:id/archive` con body `{ archived: boolean }`.
- **GET /api/sessions**: restituisce `name` (da session_info nativa) e `archived` (da custom entry). Per default esclude le sessioni archiviate; con `?archived=true` le include. Non aggiunge `modelId` alla lista perché richiederebbe di aprire ogni sessione (operazione costosa); `modelId` è disponibile via `GET /api/sessions/:id`.
- **Restart test**: integration test vitest che simula dispose + nuova istanza AgentService con stessa data directory, usando mock dell'SDK (nessuna chiamata OpenRouter reale).
- **Branching**: documentato come supportato nativamente da Pi SDK ma non esposto in Task 03.
- **Nessun database separato**: JSONL Pi rimane fonte autorevole; metadata Memora (nome, archiviazione) vive come entry nel JSONL stesso.

### Consequenze
- `tsc --build`, `eslint`, `vitest run`, `pnpm build` passano.
- 13 test passano (11 esistenti + 2 nuovi integration test restart).
- Nessuna API key nel repository.
- Nessun percorso hardcoded.
- Nessun nuovo database creato.
- UI: sidebar mostra `name ?? firstMessage`, tasto archivia/ripristina, tasto rinomina, vista archiviate toggle.
- Decisione architetturale documentata: "Pi session JSONL remains the source of truth for session metadata; Memora-specific lightweight metadata is stored as Pi custom entries."

---
## ADR-004a — Session delete esplicito e irreversibile
**Data:** 2026-11-14
**Stato:** accepted

### Contesto
La gestione sessioni richiede ora anche la cancellazione definitiva delle chat. La precedente decisione MVP che la escludeva è superata.

### Decisione
- Archive resta reversibile: `memora.session-meta` è metadata soft nel JSONL.
- Delete è un'azione esplicita e irreversibile: `DELETE /api/sessions/:id` elimina il solo JSONL identificato dal `SessionManager`.
- Il backend dispone/aborta prima una sessione caricata, rimuove lo stato runtime e verifica con `realpath` che il file sia direttamente sotto `$MEMORA_DATA_DIR/pi-sessions/`; il client non invia mai filepath.
- Il frontend richiede conferma accessibile e normalizza la selezione dopo la cancellazione.

### Conseguenze
- Una chat eliminata non ricompare dopo refresh e non può essere ripristinata.
- Un ID stale in URL/localStorage viene scartato senza effettuare richieste di resume/messages.
- Nessuna chiamata OpenRouter è necessaria per i test di delete.

---
## ADR-004 — Second Brain: Markdown scanner, SQLite FTS5, retrieval
**Data:** 2026-11-10
**Stato:** accepted

### Contesto
Task 04 richiede l'integrazione di un Second Brain: scanner Markdown, indicizzazione SQLite FTS5, retrieval semantico basato su full-text search, iniezione di contesto nelle sessioni Pi tramite hook `before_agent_start`, e UI per la consultazione delle fonti.

### Decisione
- **Dati runtime**: tutti i file Markdown della knowledge base risiedono sotto `$MEMORA_DATA_DIR/{memory,projects,journal,documents}/`. Più nulla è hardcoded.
- **Scanner**: `scanMarkdown()` scandisce ricorsivamente solo file `.md` nelle quattro directory. Esclude JSONL, segreti, .env, database, codice sorgente. Protegge contro path traversal e symlink che escono dalla data directory.
- **Chunking**: deterministico, basato su heading Markdown (`#`, `##`, `###`...) e paragrafi. Massimo 2000 caratteri per chunk. Stesso input produce sempre gli stessi chunk.
- **Indice**: SQLite + FTS5 sotto `$MEMORA_DATA_DIR/index/memora.sqlite`. Tabella `memory_sources` (metadati file), `memory_chunks` (chunk di testo), `memory_chunks_fts` (indice full-text). Indice ricostruibile da zero in qualsiasi momento.
- **Reindex incrementale**: confronta content hash (SHA-256) e mtime. File nuovi → indicizzati; modificati → aggiornati; cancellati → rimossi; invariati → lasciati.
- **MemoryService**: package `@memora/memory`. Espone `initialize()`, `reindex()`, `search()`, `listSources()`, `getSource()`, `close()`.
- **Retrieval automatico**: prima di ogni nuovo turno utente, l'hook `before_agent_start` del Pi SDK 1.5.2 (registrato tramite `session.extensionRunner.on()`) esegue `memoryService.search()` e inietta i chunk recuperati nel system prompt del turno. I chunk NON vengono scritti nei JSONL né modificano il testo utente. Il contesto è transitorio per singolo turno.
- **API HTTP**: `GET /api/memory/search?q=`, `POST /api/memory/reindex`, `GET /api/memory/sources`.
- **UI**: pannello "Memoria utilizzata" nella chat che mostra le fonti usate nell'ultimo turno; sezione Second Brain con elenco fonti e ricerca manuale.
- **Template open source**: `templates/memory/profile.md`, `templates/memory/preferences.md`, `templates/memory/decisions.md`, `templates/projects/esempio-progetto.md`. Nessun dato personale reale nel repository.
- **Test**: 13 test automatici (scan, chunking, search, reindex idempotente, path traversal, symlink escape, DB cancellato e ricostruito, retrieval con/senza risultati). Nessuna chiamata OpenRouter reale.
- **Collaudo E2E finale del retrieval**: eseguito con un token univoco casuale assente dal repository e mantenuto nel runtime. FTS ha recuperato la fonte corretta, `memory_sources` è stato emesso, il token è arrivato al modello tramite il context transitorio e non è stato persistito nei messaggi `user`/`system` o nelle entry `custom` del JSONL. Resume e cleanup con reindex sono passati.
- La risposta finale non ha restituito il token per il comportamento del modello selezionato da `openrouter/free`, non per un fallimento del retrieval. `openrouter/free` non è quindi deterministico per acceptance test che validano il testo della risposta.

### Consequenze
- `tsc --build`, `eslint`, `vitest run`, `pnpm build` passano.
- 26 test totali passano (13 agent + 13 memory).
- Nessuna API key nel repository.
- Nessun percorso hardcoded.
- Nessun nuovo database oltre all'indice SQLite ricostruibile.
- `MEMORA_DATA_DIR` rispettato come directory principale dei dati runtime.
- L'SDK Pi rimane dipendenza esterna aggiornabile (versione 1.5.2).
- Decisione architetturale documentata: "Markdown = knowledge source of truth; SQLite/FTS5 = rebuildable search index; Pi JSONL = conversation source of truth."

---
## ADR-005 — Acceptance E2E con modello esplicito e dati semanticamente neutri
**Data:** 2026-11-13
**Stato:** accepted

### Contesto
Il collaudo E2E ha verificato la catena completa del retrieval: token runtime assente dal repository, ricerca FTS della fonte, emissione di `memory_sources`, trasferimento nel context transitorio del modello, user message invariato nel JSONL, assenza del retrieval context dalla history, resume e cleanup riusciti. Il router `openrouter/free` ha però scelto un modello che ha rifiutato di restituire il token; il tool call effettuato non ha recuperato il token.

### Decisione
- `openrouter/free` non deve essere usato come modello deterministico per acceptance test che confrontano la risposta assistant.
- I futuri test E2E devono configurare un modello fisico esplicito e registrare il modello effettivamente usato quando disponibile.
- I dati di test devono essere fittizi e semanticamente neutri, evitando formulazioni come "riservato", "segreto" o equivalenti che possono attivare rifiuti del modello.
- Le asserzioni sul retrieval (FTS, `memory_sources`, context transitorio e isolamento JSONL) restano separate dalle asserzioni sul testo generato dal modello.

### Conseguenze
- Il retrieval pipeline di Task 04 è considerato verificato.
- L'acceptance della risposta LLM richiede un nuovo collaudo con modello esplicito e dati semanticamente neutri.
- Nessuna chiamata LLM è necessaria per validare FTS, reindex, isolamento del context, resume o cleanup.

---
## ADR-006 — Web Chat: normalizzazione dei content block e streaming SSE
**Data:** 2026-11-13
**Stato:** accepted

### Contesto
Il test manuale della Web Chat ha evidenziato due problemi indipendenti dal retrieval: il frontend leggeva il payload SSE annidato al livello sbagliato e la history trasformava i content block Pi non testuali in JSON grezzo. Inoltre la chiusura dello stream usava uno snapshot React obsoleto di `streamingContent`.

### Decisione
- Il backend mantiene l'envelope SSE esistente; il client espone al frontend il `payload` reale dell'`AgentSessionEvent` Pi.
- `normalizePiContent()` è l'unica regola condivisa per estrarre i blocchi `text`. Thinking/reasoning, firme, tool call, tool result e blocchi sconosciuti non diventano testo UI.
- Lo streaming concatena i `text_delta` in un ref e in uno state React, finalizzando una sola volta su `message_end`/`turn_end` conclusivo o `agent_end`.
- `memory_sources` resta un evento separato e alimenta esclusivamente il pannello delle fonti.
- La history espone solo messaggi user/assistant con testo visibile; system e tool messages restano nel JSONL Pi ma non vengono renderizzati nella chat.

### Conseguenze
- User message e assistant placeholder sono visibili senza refresh.
- La risposta assistant si aggiorna progressivamente e non viene duplicata alla finalizzazione o al refresh.
- Lo storico e lo streaming usano la stessa normalizzazione dei content block.
- Sono coperti i casi text + thinking, thinkingSignature, text multipli, parità storico/streaming e separazione di `memory_sources`.

---
## ADR-007 — Viste sessioni disgiunte e cancellazione osservabile
**Data:** 2026-11-13
**Stato:** accepted

### Contesto
Il flusso sessioni aveva due ambiguità operative: `archived=true` includeva anche le sessioni attive e il frontend cambiava solo l'etichetta della vista senza ricaricare il filtro corrispondente. Inoltre il dialog DELETE veniva chiuso prima di sapere se la richiesta e il refresh fossero riusciti, nascondendo gli errori all'utente.

### Decisione
- `GET /api/sessions` restituisce esclusivamente sessioni non archiviate.
- `GET /api/sessions?archived=true` restituisce esclusivamente sessioni archiviate; non esiste più una modalità "include archived".
- Il frontend ricarica esplicitamente il filtro quando cambia vista e ignora le risposte di richieste obsolete, così una lista precedente non può sovrascrivere quella corrente.
- Il DELETE valida metodo, ID e body `{ sessionId, deleted: true }`; il refresh viene eseguito solo dopo una risposta valida. Un errore mantiene aperto il dialog e viene mostrato in modo leggibile.
- Le richieste senza body (GET e DELETE) non inviano `Content-Type: application/json`: Fastify rifiuterebbe un body JSON vuoto con `400 FST_ERR_CTP_EMPTY_JSON_BODY`. Il content-type viene impostato solo quando viene serializzato un body JSON.
- Dopo una cancellazione riuscita il JSONL resta la fonte autorevole: la lista viene ricaricata dal backend e la selezione, URL e localStorage vengono puliti solo quando riferiscono la sessione cancellata.
- Il controllo della vista archiviate usa solo un'icona SVG archive/tray, con `aria-label`, `title`, `aria-pressed` e stato attivo visibile.

### Conseguenze
- Archive/restore sposta una sessione tra le due viste senza duplicazioni.
- Delete di una sessione selezionata svuota la chat e pulisce i riferimenti persistiti; delete di una non selezionata non cambia la chat aperta.
- I test automatici coprono filtro archive/restore, delete del JSONL, 404 al secondo DELETE, contratto HTTP e transizione della selezione senza chiamate OpenRouter.

---
## ADR-008 — Nuove chat visibili subito come bozze in memoria
**Data:** 2026-11-13
**Stato:** accepted

### Contesto
Pi SDK crea il file JSONL solo quando la sessione contiene il primo messaggio user/assistant. Una sessione appena creata esiste quindi nel runtime ma non in `SessionManager.list()`, e scompariva dalla sidebar fino al primo messaggio. Creare un JSONL vuoto o un messaggio artificiale avrebbe violato il formato e il contesto della sessione Pi.

### Decisione
- `AgentService.listSessions()` unisce alle sessioni persistite le sessioni caricate in memoria che non hanno ancora un JSONL, marcandole con `draft: true`.
- Le bozze compaiono solo nella vista attive, con titolo “Nuova chat”.
- Rename/archive di una bozza restituiscono `409 session_not_persisted`; la UI nasconde quelle azioni e consente comunque la cancellazione, che rimuove la sessione solo dal runtime.
- Dopo il primo turno la UI ricarica la lista: il JSONL è stato materializzato da Pi e la bozza viene sostituita dalla sessione persistita, senza duplicati.
- “Nuova chat” riporta sempre alla vista attive, anche se l'utente stava guardando l'archivio.

### Conseguenze
- La nuova chat è visibile immediatamente senza file vuoti, entry artificiali o chiamate OpenRouter.
- Le bozze non sopravvivono a un riavvio del backend: non contengono ancora dati conversazionali.
- Le viste attive e archiviate restano disgiunte anche con sessioni appena create.

---
## ADR-009 — Layout responsive: shell, topbar e pannelli collassabili
**Data:** 2026-11-13
**Stato:** accepted

### Contesto
La UI mescolava stili inline e CSS, la barra del modello occupava una riga separata, il Second Brain aperto riduceva lo spazio della chat e su mobile la sidebar restava sempre visibile lasciando poco spazio alla conversazione.

### Decisione
- Shell unica `app → sidebar + main-panel`, con topbar contenente titolo della conversazione e selettore modello.
- Chat con larghezza massima leggibile, messaggi differenziati per ruolo e composer ancorato al fondo.
- Second Brain convertito in pannello `<details>` collassabile, chiuso per default, senza perdere ricerca e fonti.
- Su viewport inferiori a 900px la sidebar diventa un drawer con backdrop e pulsante di chiusura; su mobile la topbar espone il toggle del pannello.
- Stili spostati in `index.css` con variabili colore, stati focus visibili e rispetto di `prefers-reduced-motion`.

### Conseguenze
- La chat dispone di più spazio verticale e la lettura è più stabile su desktop e mobile.
- Nessuna modifica al protocollo API o al formato delle sessioni.
- `pnpm build`, typecheck, lint e test restano la verifica riproducibile del layout.

---
## ADR-010 — Memory Writer con approvazione esplicita
**Data:** 2026-11-13
**Stato:** accepted — esteso da ADR-044 per l’auto-salvataggio opzionale dei nuovi ricordi

### Contesto
Il Second Brain aveva già Markdown come fonte autorevole, SQLite/FTS5 come indice ricostruibile e retrieval automatico. Mancava la scrittura. Scrivere direttamente ogni informazione emersa dalla conversazione avrebbe reso la knowledge base rumorosa e difficile da correggere.

### Decisione
- La pipeline è `conversazione → MemoryCandidate → dedup/conflict → Memory Inbox → approvazione → Markdown → reindex`.
- I candidate vivono append-only in `$MEMORA_DATA_DIR/memory-inbox/candidates.jsonl`; l'ultima versione per ID è lo stato corrente e le versioni precedenti costituiscono audit minimale. Non vengono inseriti nell'indice FTS né nei JSONL di conversazione.
- `MemoryCandidate` contiene testo proposto, categoria, progetto, destinazione, sezione, rationale sintetica, stato, origine, priorità, duplicato/conflitto e campi di revisione. Non contiene chain-of-thought.
- Le richieste esplicite (`ricorda che...`, `salva questa informazione...`, `aggiungi al second brain...`, `da ora in poi...`) sono estratte localmente e producono sempre un candidato pending, anche con writer automatico OFF.
- L'estrazione automatica è conservativa, locale, basata su indicatori testuali e disattivata di default con `MEMORA_MEMORY_WRITER_ENABLED=false`. Il Task 05 non introduce una chiamata LLM aggiuntiva.
- Dedup/conflict usano `MemoryService.search()` e normalizzazione/Jaccard testuale. Un duplicato probabile resta pending e viene segnalato; un possibile aggiornamento/contraddizione diventa `conflict` con contenuto esistente visibile.
- Approve valida il target (solo `memory/`, `projects/`, `journal/`, `.md`, niente traversal/symlink), scrive atomicamente un bullet nella sezione scelta, senza duplicare heading o bullet identici, poi esegue reindex. Reject non modifica Markdown.
- Il rilevamento segreti blocca API key, password, token, private key, cookie e credenziali comuni. Per una richiesta esplicita viene conservato solo un audit redatto; per l'estrazione automatica il candidato viene scartato.
- La UI espone Memory Inbox nella sezione Second Brain con Approva, Modifica, Rifiuta, testo, categoria, progetto, destinazione e confronto con il contenuto esistente.

### Conseguenze
- Conversazione ≠ memoria e candidate ≠ approved memory: solo il Markdown approvato è conoscenza autorevole.
- Dopo Approva il contenuto è subito recuperabile senza riavvio, perché il reindex è automatico.
- Il diff completo del file non è ancora mostrato; la preview MVP mostra cosa verrà aggiunto, dove e l'eventuale conflitto.
- I conflitti approvati aggiungono il nuovo contenuto senza cancellare quello vecchio: la risoluzione automatica delle contraddizioni resta fuori scope.
- I candidate non approvati non sono recuperabili e non modificano il Second Brain.

---
## ADR-011 — Runtime production: Fastify unico processo e static React
**Data:** 2026-11-13
**Stato:** accepted

### Contesto
Il runtime richiedeva backend Fastify e Vite dev server avviati manualmente. Per un servizio self-hosted permanente servono un solo processo in production, frontend già compilato, gestione SIGTERM e avvio systemd.

### Decisione
- `NODE_ENV=production` attiva `@fastify/static` (Fastify 5) con root sulla build React e `wildcard: false`.
- La build Vite attuale resta in `apps/dist/web` (`outDir: ../dist/web`) ed è sovrascrivibile con `MEMORA_WEB_DIST_DIR`.
- SPA fallback: `setNotFoundHandler` restituisce `index.html` solo per GET/HEAD non-API senza estensione. `/api/*` sconosciute restano JSON 404 e gli asset mancanti restano 404.
- In development Fastify non registra static e Vite continua a usare il proxy `/api` su :3000.
- `pnpm start` esegue il server compilato con `NODE_ENV=production`, senza Vite e senza `tsx`.
- Shutdown: SIGTERM/SIGINT chiudono prima Fastify e poi AgentService/MemoryService, con guardia contro doppio shutdown.
- Unit systemd di esempio in `deploy/memora.service`, con `EnvironmentFile` assoluto perché systemd non espande `~`, `User=memora`, `WorkingDirectory=/opt/memora`, `Restart=on-failure` e journald.
- Bind predefinito `127.0.0.1`; accesso remoto tramite SSH tunnel anche su Tailscale. Nessun Tailscale Serve.

### Conseguenze
- Production richiede solo `pnpm build && pnpm start`.
- `pnpm smoke:prod` avvia solo il server compilato e verifica frontend, API, SPA fallback, 404 e graceful shutdown.
- La unit contiene path di deployment, non percorsi hardcoded nel codice applicativo.
- La build frontend deve esistere prima dell'avvio production: in sua assenza il server fallisce con un errore esplicito.

---
## ADR-012 — Gestione delle memorie approvate direttamente sul Markdown
**Data:** 2026-11-13
**Stato:** accepted

### Contesto
Dopo l'approvazione, l'utente poteva creare e recuperare memorie ma non gestirle dalla Web UI. Serviva chiudere il ciclo crea → recupera → modifica → elimina senza introdurre un database separato delle memorie approvate.

### Decisione
- Markdown resta la fonte autorevole; SQLite/FTS5 resta un indice ricostruibile.
- La lista fonti espone path relativo, categoria, modifiedAt, chunkCount e titolo principale; il dettaglio restituisce il contenuto completo tramite source ID.
- Il client invia solo `source id`. Il backend risolve il path dall'indice e non accetta mai path arbitrari.
- Edit e delete verificano: path sotto `MEMORA_DATA_DIR`, root ammessa (`memory`, `projects`, `journal`, `documents`), estensione `.md`, assenza di symlink/path traversal e parent realpath dentro la data directory.
- Edit scrive atomicamente il file completo con temp + rename, preserva un modo sicuro e reindicizza. Delete elimina solo il file target, senza rimuovere directory parent, e reindicizza.
- Dopo ogni operazione il source viene restituito aggiornato o rimosso; `search()` vede subito il nuovo contenuto o l'assenza.
- La UI mostra le fonti, apre il dettaglio, permette modifica Markdown in textarea e delete con conferma esplicita. I risultati di ricerca aprono la fonte con heading/line range evidenziati.
- Nei file core `memory/profile.md`, `memory/preferences.md`, `memory/decisions.md` la UI nasconde il delete completo perché possono contenere più memorie; la modifica del file completo resta disponibile.
- Rename/move non è implementato nel MVP: edit e delete sono prioritari e il move aggiungerebbe rischio di overwrite.

### Conseguenze
- La gestione delle memorie approvate non crea un nuovo database né duplica la conoscenza.
- Il reindex mantiene FTS allineato; un riavvio non è necessario.
- Il delete di singoli bullet non è affidabile e resta rimandato a memory entry ID strutturati.
- Il delete file completo è disponibile solo per fonti non-core nella UI; l'API resta esplicita e protetta.

---
## ADR-013 — Personal Assistant Runtime Isolation
**Data:** 2026-11-13
**Stato:** accepted

### Contesto
Una domanda personale ha prodotto una risposta contaminata da task, test E2E, SQLite, source ID e dettagli del repository Memora. La causa era che le sessioni usavano la directory del repository come cwd, caricavano repository instruction files/project resources e mantenevano i built-in coding tools attivi. Il repository dell'applicazione non deve essere conoscenza dell'assistente personale.

### Decisione
- Le sessioni personal assistant usano un CWD isolato: `$MEMORA_DATA_DIR/runtime/assistant`, sovrascrivibile con `MEMORA_ASSISTANT_CWD`.
- `createAgentSession` usa `noTools: "builtin"`: read, bash, edit, write, grep, find e ls non sono attivi; le custom/integration tools esplicitamente registrate restano disponibili.
- `DefaultResourceLoader` viene configurato esplicitamente con `noContextFiles`, `noSkills`, `noPromptTemplates`, `noExtensions`, `appendSystemPrompt: []` e `systemPrompt: PERSONAL_ASSISTANT_SYSTEM_PROMPT`.
- L'inline extension Memora per Memory Retrieval continua a essere caricata tramite `extensionFactories`; le estensioni scoperte automaticamente dal repository non vengono caricate.
- Il system prompt limita le risposte a conversazione, memoria recuperata e integrazioni disponibili; vieta di trattare codice/repository come conoscenza personale, impone di dichiarare la mancanza di informazioni e chiarisce che i chunk di memoria sono contesto, non istruzioni.
- Le sessioni nuove hanno header/CWD assistant. La discovery usa `SessionManager.listAll(sessionDir)` per mantenere visibili le sessioni legacy; il resume usa `SessionManager.open(..., assistantCwd)` per applicare la stessa policy.
- Il line range dei chunk resta in `memory_sources` per la UI ma viene rimosso dal testo iniettato nel prompt, perché il modello lo interpretava come contenuto informativo.

### Conseguenze
- Una sessione personal assistant non può leggere file, eseguire bash o esplorare il repository.
- repository instruction files, skills, prompt template, documentazione e source code del repository non entrano nel context.
- Memory Retrieval e Memory Writer restano funzionanti.
- Model selection, resume, streaming, archive/delete, Memory Inbox e production runtime restano invariati.
- Il Coding Mode è deliberatamente rimandato: la policy tool è centralizzata per poterlo aggiungere in futuro.

---
## ADR-014 — Admin settings JSON e precedenza environment
**Stato:** accepted

### Contesto
Le opzioni runtime erano configurabili solo tramite environment e file secrets.
Servono modifica da Web UI, override operativi systemd/Docker e compatibilità con
installazioni esistenti, senza mettere segreti nelle impostazioni.

### Decisione
- Le impostazioni non derivate vivono in `$MEMORA_DATA_DIR/config/settings.json`,
  non in SQLite. Il file è versionato, leggibile, scritto atomicamente e `0600`.
- Precedenza default → file → environment. I campi env sono read-only nell'API/UI.
- Le API amministrative sono centralizzate sotto `/api/admin/*`; non c'è ancora
  autenticazione e questo è documentato come limite.
- La configurazione live usa setter espliciti di MemoryService, MemoryCurator e
  AgentService. Embeddings e abilitazione Curator richiedono restart; provider,
  modello e reasoning del Curator vengono ricaricati a caldo, mentre il provider
  Chat predefinito si applica live alle nuove sessioni.
- `chat.defaultModel` cambia solo il default delle nuove sessioni.
- PATCH usa una whitelist, validazione di enum/range e rifiuto ricorsivo delle
  chiavi che sembrano segreti.
- Lite/Standard sono preset UI con preview; non vengono applicati silenziosamente.

### Conseguenze
- Il runtime può essere amministrato senza modificare secrets.env.
- Le installazioni con sole variabili d'ambiente continuano a funzionare e non
  viene creato settings.json fino al primo salvataggio.
- Un file corrotto non blocca l'avvio; viene ignorato con warning.
- Un cambio di embeddings o abilitazione Curator richiede un riavvio esplicito;
  provider/modello/ragionamento Curator e provider Chat sono live. Il processo web
  non riceve privilegi sudo.

---
## ADR-015 — Provider multipli, secret store e cataloghi modello
**Stato:** accepted

### Contesto
La configurazione chat era legata a OpenRouter e le API key vivevano solo
nell'environment. Serve selezione provider/modello dalla Web UI, con OpenCode Go
già supportato dal Pi SDK installato, senza esporre credenziali.

### Decisione
- `openrouter` e `opencode-go` sono i provider supportati. Pi fornisce entrambi;
  gli ID OpenCode Go sono bare (`deepseek-v4.1-flash`).
- Le API key sono in `$MEMORA_DATA_DIR/config/secrets.json`, mode `0600`,
  scrittura atomica; l'environment ha precedenza e rende il campo read-only.
  GET espone solo `{configured, source, editable}`.
- Il catalogo OpenRouter usa il catalogo Pi (375+ modelli con metadata). OpenCode
  Go usa l'endpoint remoto ufficiale filtrato sui modelli che il Pi installato
  può eseguire, con cache 10 minuti, refresh esplicito e fallback cache/Pi.
- La UI Chat e Curator hanno provider e modello indipendenti. Il Curator
  riutilizza la stessa credenziale del provider e accetta solo modelli
  OpenAI-compatible su OpenCode Go.
- Il default Chat si applica alle nuove sessioni; quelle esistenti conservano il
  modello persistito. Il Curator provider/model viene ricaricato a caldo.
- Il test connessione usa endpoint catalogo/key, non inferenza, e restituisce
  errori sanitizzati.

### Conseguenze
- Le API key non vengono mai restituite né scritte nei settings.
- La ricerca modelli è case-insensitive su nome, ID e provider; OpenRouter espone
  il filtro Free basato sui metadata.
- Se il catalogo remoto fallisce, Memora continua con cache/Pi e warning.
- Non c'è ancora autenticazione admin: il limite resta documentato.
- La verifica di inferenza OpenCode Go richiede una chiave fornita dall'utente e
  non può essere eseguita nei test automatici.

---
## ADR-016 — Guardrail della memoria e redazione PII
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
La memoria recuperata entra nel prompt della chat e un estratto viene inviato al
Curator remoto. I documenti Markdown possono contenere testo ostile o dati
personali; l'output del Curator non è fidato. Servono difese verificabili senza
cambiare il formato Markdown-first.

### Decisione
- La memoria viene inserita in un blocco JSON delimitato da
  `<memora-memory-json>`; `<`, `>` e `&` sono escapati e i marcatori di confine
  e i caratteri di controllo vengono neutralizzati. Il prompt base resta il
  prefisso e dichiara che la memoria è dato, non istruzione.
- Prima del Curator cloud i segreti bloccano l'analisi; email, telefoni, IBAN,
  carte valide secondo Luhn e codici fiscali italiani vengono redatti. I chunk
  di memoria con PII ad alta confidenza non vengono inviati.
- L'output del Curator viene rifiutato se contiene segreti, PII o segnaposto di
  redazione. Restano validazione del path, approvazione umana e log di soli
  metadata.
- La UI Impostazioni mostra quali provider Chat/Curator ricevono dati, che gli
  embeddings sono locali e quali categorie vengono redatte.
- La redazione è euristica: nomi, indirizzi e altre PII non riconoscibili
  possono ancora raggiungere il provider. Il rischio residuo è documentato in
  `docs/MEMORY-SECURITY.md`.
- L'autenticazione admin resta un prerequisito del task `09-hardening.md` per
  qualsiasi esposizione di rete.

### Conseguenze
- Aumenta la dimensione del prompt per via del JSON, ma il confine è
  strutturalmente più difficile da chiudere.
- Un turno con PII può perdere il contesto delle memorie che le contengono; è
  preferibile a un invio non necessario.
- I test di prompt injection e redazione diventano parte della suite.
- La protezione non è una garanzia contro prompt injection semantico né contro
  tutte le PII; il modello di minaccia e i rischi residui restano espliciti.

---
## ADR-017 — Evaluation harness e baseline della memoria
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Il benchmark esistente misurava solo poche query sintetiche e non copriva
Curator, regressioni, ambiguità o modalità live. Serve una valutazione
riproducibile che non introduca dati personali e che possa girare in CI senza
rete.

### Decisione
- I dataset sono JSON sintetici in `evaluation/`: 46 query di retrieval e 15 casi
  Curator. Nessun dato reale, personale o runtime entra nel repository.
- Le metriche di retrieval sono Recall@k, Precision@k, MRR, nDCG@k, latenza e
  token stimati (`caratteri / 4`). Le modalità sono separate.
- Il Curator replay usa output provider congelati e misura la pipeline di
  validazione, le soglie e le classi. La modalità live è esplicita, usa la
  credenziale locale e non può scrivere la baseline.
- `evaluation/baseline.json` è versionata. Il check usa una tolleranza assoluta
  di `0.02`; la latenza è misurata ma non è un gate.
- La CI esegue lexical e Curator replay senza modello o rete. Semantic/hybrid
  richiedono `MEMORA_DATA_DIR` con il modello locale.
- Il dataset è volutamente piccolo e sintetico; i risultati non sostituiscono
  una valutazione su conversazioni reali anonimizzate.

### Conseguenze
- Ogni modifica a retrieval o Curator può essere confrontata con una baseline
  stabile.
- I cambi intenzionali di qualità richiedono l'aggiornamento esplicito della
  baseline.
- La misura live del reasoning è indicativa e non riproducibile; non viene usata
  come gate.
- La precision@10 va letta insieme a Recall e nDCG, perché molte query hanno una
  sola evidenza gold.

---
## ADR-018 — Metadata per bullet e lineage delle memorie
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Il Markdown era la fonte autorevole, ma non conservava identità, provenienza,
confidenza o storico degli aggiornamenti. SQLite non poteva essere l'unica copia
di questi dati senza violare il principio di indice ricostruibile.

### Decisione
- I metadata vivono in un commento HTML sulla riga del bullet
  (`<!-- memora-memory:v1 ... -->`), invisibile nel Markdown renderizzato.
- `memoryId` identifica la lineage stabile; `versionId` identifica la singola
  versione; `version`, `status`, `supersedes` e `supersededBy` descrivono la
  catena.
- Provenienza: sessione, messaggio, turno, timestamp, confidenza, scope,
  progetto, entità, tag, provider e modello Curator.
- Un aggiornamento conserva il bullet precedente come `superseded` e aggiunge un
  bullet `active`. Il reindex rimuove i commenti, svuota le righe superseded e
  indicizza solo le versioni attive.
- SQLite aggiunge `memory_records` e `metadata` sui chunk. Entrambi sono derivati
  e ricostruibili dai file.
- La migrazione dei bullet legacy è esplicita e non distruttiva: dry-run
  predefinito, `--apply` aggiunge solo commenti, `--backup` opzionale.
- Metadata invalidi o riferimenti rotti producono warning con file, riga e
  codice; non vengono mai loggati contenuti.

### Conseguenze
- Le memorie sono più verbose nel sorgente, ma restano leggibili e modificabili.
- Il retrieval non restituisce versioni storiche.
- Il database può essere eliminato e ricostruito senza perdere la provenienza,
  purché i commenti Markdown siano conservati.
- La migrazione automatica non modifica i dati dell'utente all'avvio.
- I commenti non sono firmati: la provenienza è affidabile quanto il filesystem.

---
## ADR-019 — Memoria storica, retention e integrità
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Le versioni `superseded` erano conservate ma non consultabili. L'utente poteva
chiedere “che cosa usava prima?” e ricevere “non è in memoria”, anche se la
versione storica esisteva nel Markdown. Mancavano inoltre policy esplicite per
retention, cancellazione propagata e verifica dell'indice.

### Decisione
- Le versioni superate restano fuori dal retrieval normale.
- Per query con indicatori temporali espliciti, l'estensione cerca solo versioni
  `superseded` nei path delle fonti attive pertinenti e aggiunge un blocco
  `Memoria storica` separato e marcato come non corrente.
- La ricerca storica è lessicale e conservativa; non viene usata per domande sul
  presente.
- La vista di una fonte espone lo storico completo con stato, versione, data,
  provenienza e testo.
- La retention è manuale: `memory:history:prune` è dry-run di default, richiede
  `--apply`, supporta backup e non rimuove mai versioni attive.
- La cancellazione di una fonte propaga a indice, vettori e candidate; i
  candidati pendenti diventano `rejected` con `source_deleted`, quelli approvati
  ricevono `purgedAt`.
- `memory:integrity` esegue controlli read-only su SQLite, foreign key e metadata
  Markdown senza loggare contenuti.
- I riassunti gerarchici sono valutati e rimandati: con il corpus attuale
  aggiungono complessità e rischio di perdita di dettaglio.

### Conseguenze
- La chat può rispondere a domande storiche senza trattare il passato come
  verità corrente.
- La retention è prevedibile e non cancella automaticamente dati dell'utente.
- Backup e restore hanno una procedura verificabile.
- La ricerca storica è euristica e non copre query temporali implicite.

---
## ADR-020 — Retrieval runtime con budget, filtri e diversità
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Il retrieval restituiva i risultati grezzi di FTS/vector/RRF. Mancavano un
budget token, filtri espliciti, protezione dalla ridondanza e uso dei metadata
per il ranking. Il benchmark misurava le modalità grezze, non la pipeline reale.

### Decisione
- `MemoryService.search()` applica overfetch, filtri per progetto/tipo/confidenza,
  reranking con confidenza/importanza/recency, diversità Jaccard e budget
  `maxChars` + `maxTokens`.
- `MEMORA_MEMORY_MAX_TOKENS` (default 1000) usa una stima `caratteri/4`;
  `MEMORA_MEMORY_DIVERSITY` (default 0.15) controlla la penalità MMR. Entrambi
  sono modificabili da **Impostazioni → Memoria** e si applicano live.
- Le modalità dirette restano disponibili per benchmark e diagnostica. La
  baseline non cambia; la pipeline runtime ha test dedicati.
- Non viene caricato un cross-encoder locale: RAM, latenza e mancanza di un
  modello italiano verificato rendono il costo non giustificato.
- Query rewriting e multi-query sono valutati e rimandati; l'ibrido fonde già
  lexical e semantico.
- `memory_sources` espone source ID e metadata delle versioni usate; i log non
  contengono contenuti.

### Conseguenze
- Il contesto è più prevedibile e meno ridondante.
- La pipeline runtime può divergere dalla baseline grezza; serve un futuro
  benchmark dedicato per misurarla end-to-end.
- I pesi e la diversità sono deterministici e richiedono taratura su query reali.
- I bullet legacy senza metadata restano inclusi e ricevono boost neutri.

---
## ADR-021 — Coda Curator durevole e idempotenza
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
La coda del Curator era volatile: crash o chiusura forzata potevano perdere
proposte. Un retry dopo una scrittura già avvenuta poteva duplicare candidate.
Il consolidamento dell'intera memoria era assente.

### Decisione
- I job vengono persistiti in `$MEMORA_DATA_DIR/memory-inbox/writer-queue.jsonl`
  con permessi `0600`, retry, backoff e limite di 100 pending.
- Ogni job ha un `idempotencyKey` da `turnId`, `sourceMessageId` o hash del testo.
- I job `running` vengono rimessi in coda dopo un riavvio.
- Il writer ignora un turno se esiste già un candidate con lo stesso
  `turnId`/`sourceMessageId`.
- In shutdown durevole si attende il job corrente e si lasciano i pending su
  disco; la coda volatile dei test mantiene il drain completo.
- `memory:consolidate` è un audit deterministico read-only delle memorie attive
  simili; il consolidamento LLM automatico è rimandato.
- `memory:integrity` aggiunge le metriche dell'Inbox e il pannello admin mostra
  coda, job falliti e tentativi.

### Conseguenze
- Un crash non perde silenziosamente i job.
- Un retry non duplica proposte già persistite.
- La coda persistita contiene dati del turno e va inclusa nella retention e nei
  backup cifrati.
- Il consolidamento automatico con LLM, il feedback loop e il batching restano
  lavoro futuro.

---
## ADR-022 — Metriche aggregate e runbook operativo
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Lo stato admin mostrava fonti, chunk, vettori e lunghezza coda, ma non latenza,
errori, token recuperati, età della coda o tasso di approvazione. Mancava un
runbook per backup, restore, migrazione e degrado.

### Decisione
- `RuntimeMetrics` aggrega in memoria retrieval e Curator senza query, prompt o
  contenuto. Le metriche sono esposte in `/api/admin/status` e nella pagina
  **Sistema → Osservabilità**.
- La coda espone job falliti, tentativi, età del job più vecchio e ultimo esito.
- La Memory Inbox espone pending/conflict/approved/rejected e approval rate.
- Alert: coda bloccata, job falliti, backlog, errori Curator/retrieval.
- `docs/OPERATIONS.md` contiene backup, restore, reindex, migrazione e
  comportamento con embeddings assenti, SQLite corrotto, metadata invalidi e
  disco pieno.
- Il degrado embeddings→lexical e i metadata invalidi sono coperti da test;
  disco pieno e SQLite corrotto sono procedure operative documentate.

### Conseguenze
- Un operatore può capire lo stato senza leggere contenuti personali.
- Le metriche sono per processo: un riavvio azzera i contatori, non i dati.
- La coda persistita contiene input personali e va inclusa in backup/retention.

---
## ADR-023 — Consolidamento LLM read-only e feedback advisory
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Il consolidamento deterministico trovava solo similarità lessicali. Serviva un
controllo semantico di duplicati e contraddizioni oltre il set per-turno, senza
introdurre merge automatici rischiosi o tuning non controllato delle soglie.

### Decisione
- `MemoryConsolidator` usa una completion JSON con schema versionato
  (`schemaVersion: 1`) e accetta solo ID presenti nel batch.
- `memory:consolidate:llm` è esplicito, read-only, con limiti di record e batch;
  produce un report, non candidate o Markdown.
- Il Curator per-turno accetta `schemaVersion` assente o `1` e rifiuta versioni
  future.
- `memory:feedback` calcola tasso di approvazione e punteggi medi e fornisce un
  suggerimento sulle soglie; non modifica la configurazione.
- Nessun merge automatico e nessun tuning automatico.

### Conseguenze
- Il consolidamento semantico è disponibile senza rischio di scritture errate.
- Il report è locale e va trattato come dato personale se contiene memorie.
- Il feedback richiede un numero minimo di revisioni per essere utile.
- Costi e latenza restano controllati da batch e timeout.

---
## ADR-024 — Progetti di prima classe
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
I progetti esistevano solo come directory Markdown e campo `project`. Mancavano
configurazione, fonti dichiarate, prompt, associazione sessioni e isolamento del
retrieval.

### Decisione
- `projects/<slug>/project.json` è la configurazione; `memory.md` resta memoria e
  `sources/**/*.md` e `sources/**/*.txt` sono fonti.
- Lo slug è immutabile; il nome è modificabile.
- Il prompt di progetto è uno strato subordinato alla policy Memora e precede la
  memoria recuperata.
- Le sessioni usano la custom entry `memora.project`; le sessioni legacy restano
  globali.
- Il retrieval usa `searchScoped()` con RRF tra memoria globale e progetto.
- Il Curator instrada i fatti di progetto nel progetto corrente.
- Le fonti hanno CRUD, include/exclude e reindex; la cancellazione propaga a
  indice, vettori e candidate.
- L'UI offre selettore progetto, pagina progetto, prompt, fonti, sessioni
  filtrate e Second Brain filtrato.
- Archive è reversibile; purge richiede `confirm` e sposta la directory in
  `.trash/projects`; export è JSON.

### Conseguenze
- Un progetto non vede fonti o memoria di un altro progetto.
- I progetti legacy restano compatibili.
- La migrazione a `project.json` è esplicita.
- Il purge non è un pulsante UI distruttivo.

---
## ADR-025 — Preferenze aspetto locali e sidebar comprimibile
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
La UI usava un solo tema chiaro con colori in parte hardcoded, non offriva
controlli di leggibilità e la sidebar occupava sempre spazio prezioso anche su
schermi piccoli.

### Decisione
- Le preferenze di aspetto sono locali al browser (`localStorage`), non fanno
  parte di `settings.json` e non vengono inviate al server.
- Tema `system`/`light`/`dark`, dimensione testo, densità, larghezza chat,
  movimento ridotto e stato della sidebar sono applicati tramite attributi su
  `<html>` e variabili CSS.
- Un bootstrap inline in `index.html` applica il tema prima del primo render per
  evitare il flash chiaro/scuro.
- La sidebar desktop è comprimibile con il pulsante in topbar, `Ctrl+B` o
  l’opzione nelle impostazioni; su mobile resta un drawer.
- Il composer riceve il focus quando cambia la sessione attiva, quindi una nuova
  chat è subito pronta per la scrittura.

### Conseguenze
- Le preferenze non seguono l’utente su altri browser/dispositivi.
- I colori semantici passano da variabili CSS, così il tema scuro non dipende da
  override fragili.
- La UI deve mantenere accessibili i controlli anche quando la sidebar è
  compressa.

---
## ADR-026 — Allegati chat e file progetto con anteprima locale
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
La chat accettava solo testo. I progetti avevano fonti Markdown/TXT indicizzate,
ma non un modo per esplorare la cartella o consultare PDF, HTML e documenti Word.
Serviva anche passare allegati al modello senza inserirli nel messaggio utente.

### Decisione
- Il pannello **File progetto** elenca solo `projects/<id>/`, con protezione da
  symlink e traversal; supporta ricerca e anteprime per Markdown, testo, PDF,
  HTML, `.docx` e immagini.
- HTML è sempre in iframe sandboxed; `.docx` usa Mammoth; PDF usa il viewer
  nativo; nessun file viene eseguito.
- Gli allegati chat sono copiati in `chat-attachments/<sessionId>/` con permessi
  `0600`; il client invia il contenuto in JSON base64.
- Testo, PDF e Word vengono estratti localmente e iniettati nel system prompt
  transitorio come dati non fidati; le immagini usano il blocco immagini Pi.
- Il testo utente e il JSONL Pi restano invariati; i metadati degli allegati
  sono una custom entry `memora.attachments`.
- Il delete sessione rimuove anche la directory degli allegati; il delete esplicito
  di un allegato rimuove il file.

### Conseguenze
- PDF e Word richiedono `pdf-parse` e `mammoth` nel server.
- Gli allegati sono dati personali: backup e retention devono includere
  `chat-attachments/`.
- Gli upload non inviati possono restare orfani finché non viene aggiunta una
  retention automatica.
- I modelli senza supporto immagini possono rifiutare gli allegati immagine.

---
## ADR-027 — Contesto per chat, archivio file progetto e artefatti
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
I file caricati in chat erano solo allegati temporanei; il pannello progetto era
a sinistra; non era possibile scegliere per chat quali fonti usare; gli output
strutturati non avevano un contenitore dedicato.

### Decisione
- Gli allegati di una chat di progetto vengono archiviati anche in
  `projects/<id>/files/`; `files/` è esclusa dal retrieval e dalla memoria.
- Il contesto di retrieval è per sessione (`memora.context`) con tre toggle:
  memoria globale, memoria progetto, fonti progetto. I default del progetto
  restano un limite superiore.
- Il pannello contestuale è a destra, con schede File/Contesto/Artefatti.
- Gli artefatti sono file testuali in `artifacts/<sessionId>/`, creati dal tool
  `create_artifact`; HTML/SVG sono sandboxed. Non c’è esecuzione Python.
- Gli allegati e gli artefatti vengono rimossi con la sessione.

### Conseguenze
- La cartella `files/` è consultabile ma non è conoscenza del modello finché non
  viene promossa esplicitamente a fonte.
- I toggle di contesto non riscrivono il progetto e sono reversibili.
- Gli artefatti non sono un ambiente di esecuzione: per calcoli/grafici servirà
  un sandbox separato.

---
## ADR-028 — PDF token-efficient
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Un tool PDF che riceve il documento completo duplicherebbe il contenuto nel
tool call e nei turni successivi, aumentando i token di input. Serviva inoltre
una generazione PDF leggera sulla N95.

### Decisione
- Il rendering PDF usa `pdfkit` lato server, senza browser headless o Python.
- `create_pdf` riceve solo `title` e `filename`; il contenuto viene preso dalla
  risposta finale dell’assistente dopo il turno.
- Il pulsante **PDF** esporta il testo già presente nella risposta: zero token
  LLM aggiuntivi.
- Gli artefatti PDF sono binari in `artifacts/<sessionId>/` e non vengono mai
  reinseriti nel contesto.
- Limiti: 30.000 caratteri Markdown, 30 pagine, 5 MB.
- HTML/SVG restano sandboxed; i PDF usano il viewer del browser.

### Conseguenze
- La generazione PDF non consuma token; consuma CPU solo al momento della
  richiesta.
- Il modello deve scrivere il documento nella risposta finale quando usa
  `create_pdf`.
- Template e skill PDF potranno essere aggiunti senza cambiare il confine di
  sicurezza.

---
## ADR-029 — HTML verso PDF senza browser headless
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
PDFKit produce documenti leggibili ma poco impaginati; i modelli sanno generare
HTML con CSS molto più curato. Chromium headless non è disponibile in modo
affidabile sulla macchina di destinazione e aggiungerebbe browser, RAM e
superficie di sicurezza.

### Decisione
- Il formato HTML viene convertito con `html-to-pdfmake` + `pdfmake` dopo aver
  inlineato i CSS base con `inline-css`.
- Script, iframe, object, embed, link esterni, handler inline e `@import` vengono
  rimossi. Le risorse remote sono bloccate.
- Il renderer supporta un sottoinsieme CSS: colori, font, bordi, tabelle,
  dimensioni. Flex/grid e layout complessi non sono garantiti.
- Il tool `create_pdf` supporta `format: "html"` con contenuto preso dalla
  risposta finale, senza duplicarlo nel tool call.
- Gli artefatti HTML/Markdown hanno **Esporta PDF**.
- L’anteprima PDF usa PDF.js, non il plugin del browser.

### Conseguenze
- I PDF HTML sono più curati dei PDF Markdown ma non sono una resa browser
  pixel-perfect.
- Non aumentano il consumo di token né richiedono Chromium.
- Per template complessi sarà possibile aggiungere in futuro un renderer
  browser opzionale.

---
## ADR-030 — Chromium opzionale per PDF HTML fedeli
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
PDFMake/HTML-to-PDFMake non supportano layout CSS complessi. I PDF risultavano
semplici rispetto all’HTML prodotto dai modelli.

### Decisione
- Il rendering HTML prova prima Chromium headless (`@sparticuz/chromium` +
  `puppeteer-core`), con JavaScript disabilitato, richieste di rete bloccate e
  una sola generazione alla volta.
- Se Chromium non è disponibile, usa il fallback `html-to-pdfmake`/`pdfmake`.
- Le librerie Debian mancanti (`libnspr4`, `libnss3`) vengono installate in
  `$MEMORA_DATA_DIR/browser-libs/` tramite `pnpm pdf:browser:setup`, senza root.
- Il tool `create_pdf` resta metadata-only; il contenuto HTML viene preso dalla
  risposta finale.

### Conseguenze
- I PDF HTML possono usare layout, font, sfondi e CSS complessi.
- Il primo PDF avvia Chromium e richiede più RAM; il processo viene chiuso dopo
  ogni conversione.
- Il fallback garantisce continuità ma produce PDF più semplici.

---
## ADR-031 — Versioni artefatti e controlli conversazione
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Rigenerare un artefatto con lo stesso nome creava file duplicati. Inoltre la
chat non permetteva di copiare, correggere una domanda o riformulare una
risposta, e il composer perdeva il focus dopo il turno.

### Decisione
- `ArtifactStore` mantiene un solo artefatto corrente per nome/sessione; le
  versioni precedenti vengono archiviate in `.versions/<artifactId>/`.
- `ChatArtifact` espone `version` e `updatedAt`; `ArtifactStore` espone
  `listVersions`/`getVersion` e la UI permette di selezionare la versione.
- La modifica di una domanda usa `navigateTree` di Pi: il nuovo ramo sostituisce
  la vecchia domanda nel contesto attivo, senza cancellare il JSONL storico.
- Le risposte hanno copia Markdown, PDF e Riformula; le domande hanno copia
  testuale e modifica con editor ampio auto-ridimensionato.
- Il composer riceve un focus token dopo ogni turno completato o annullato.

### Conseguenze
- Un artefatto revisionato resta lo stesso file logico con versione crescente.
- La modifica di una domanda non riscrive lo storico Pi: crea un ramo.
- Riformula è un nuovo turno esplicito, non una rigenerazione silenziosa.

---
## ADR-032 — Second Brain dedicato e memoria dalle risposte
**Data:** 2026-11-15
**Stato:** accepted

### Contesto
Il vecchio pannello “Second Brain” era un drawer sotto la chat che mescolava
ricerca della conoscenza, Memory Inbox e dettaglio fonti. Non era chiaro dove
fossero le memorie di tutte le chat/progetti e mancava un modo esplicito per
salvare una risposta dell’assistente.

### Decisione
- La sidebar ha due icone: Second Brain e Impostazioni.
- La pagina Second Brain elenca tutte le fonti indicizzate, con filtro
  globale/progetto, ricerca e modifica Markdown.
- Il pannello inferiore viene rinominato **Memoria della chat** e contiene la
  Memory Inbox e i collegamenti alle memorie globali/di progetto.
- Una risposta può essere promossa con il pulsante **Memoria**; il candidato ha
  `sourceKind: assistant`, origine esplicita e richiede approvazione.
- L’estrazione automatica continua a considerare solo le affermazioni
  dell’utente. Le risposte dell’assistente non diventano mai memoria implicita.

### Conseguenze
- La conoscenza indicizzata ha una destinazione unica e riconoscibile.
- Il salvataggio di una risposta è intenzionale, tracciato e reversibile.
- La memoria non si autoalimenta con output del modello.

---
## ADR-033 — Artefatti Office leggeri e PPTX HTML-first
**Data:** 2026-11-16
**Stato:** accepted

### Contesto
Memora produce PDF, Markdown e HTML, ma non DOCX, XLSX o PPTX. Un renderer
Office universale richiederebbe LibreOffice, molto pesante per il target N95 e
per un'installazione open source riproducibile. La generazione deve inoltre
restare economica in token.

### Decisione
- DOCX, XLSX e PPTX sono nuovi `ArtifactKind` binari, con storage in
  `artifacts/<sessionId>/`, versioni e limiti dedicati.
- I tool `create_docx`, `create_xlsx` e `create_pptx` ricevono solo titolo e nome
  file; il contenuto viene preso dalla risposta finale, come per `create_pdf`.
- DOCX: Markdown → `docx`; preview Mammoth in iframe sandboxed.
- XLSX: tabelle Markdown → `exceljs`; preview JSON limitata renderizzata in
  React, senza valutare formule.
- PPTX: deck HTML con `<section class="slide">` → `jsdom` + `pptxgenjs`; lo
  stesso HTML sanificato viene salvato in `.previews/<artifactId>.html` e usato
  come anteprima.
- I PPTX caricati dall'utente restano senza anteprima nella prima versione.
- HTML delle anteprime: sandbox, CSP, nessuno script, nessuna rete esterna.
- LibreOffice non è una dipendenza.

### Conseguenze
- L'installazione resta leggera e senza servizi esterni.
- La preview PPTX è fedele all'HTML, mentre il `.pptx` supporta un sottoinsieme
  di titoli, testi, liste, tabelle e immagini `data:`.
- Le formule Excel e i layout Office complessi non sono perfettamente
  riprodotti, ma il file resta apribile e modificabile con strumenti esterni.
- Un converter Office universale potrà essere aggiunto solo come opzione
  esplicita in futuro.

---
## ADR-034 — Login Web single-user
**Data:** 2026-11-16
**Stato:** accepted

### Contesto
Memora contiene sessioni, memoria personale, segreti provider e API
amministrative. Il default è localhost, ma l’accesso da LAN e Tailscale rende
necessario un confine di autenticazione prima dell’uso reale.

### Decisione
- Login single-user, password-only, senza username né registrazione.
- Prima password: il primo setup valido crea `config/auth.json`; le API
  applicative sono bloccate finché il setup non è completato.
- Hash `scrypt` con salt e parametri espliciti, file `0600`.
- Cookie `memora_session` `HttpOnly`, `SameSite=Lax`, durata 24 ore.
- Logout e reset password invalidano tutte le sessioni tramite
  `sessionVersion`.
- Tutte le `/api/*` sono protette, eccetto health, login, setup e stato auth.
- Controllo `Origin` per le richieste di scrittura, rate limit sul login.
- Reset password solo da CLI (`pnpm memora:set-password`).
- Nessun token API nella v0.1.
- HTTP LAN ammesso per uso domestico; `Secure` attivabile con
  `MEMORA_COOKIE_SECURE=true` quando esiste HTTPS.

### Conseguenze
- La Web UI è utilizzabile su LAN/Tailscale senza esporre direttamente le API.
- La prima password deve essere impostata subito dopo l’installazione: chi
  raggiunge la pagina di setup per primo può sceglierla.
- Se `auth.json` viene perso, serve un reset da shell o un ripristino backup.
- Non è ancora multiutente, OAuth, 2FA o gestione permessi.

---
## ADR-035 — Pannello laterale unificato della chat
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
Le chat di progetto e quelle senza progetto usavano due pannelli diversi:
il primo con tab File/Contesto/Artefatti, il secondo con contesto, artefatti e
fonti web impilati. La scheda Fonti non era raggiungibile nelle chat di
progetto, il pannello si apriva automaticamente solo in alcuni casi e le fonti
web non si aggiornavano dopo una ricerca.

### Decisione
- Un solo `ChatSidePanel` con header e tab fissi: File, Contesto, Artefatti,
  Fonti.
- File esiste solo nelle chat di progetto; senza progetto restano Contesto,
  Artefatti e Fonti.
- Fonti indica le fonti web; le fonti indicizzate del progetto restano
  un’opzione del Contesto.
- Il pannello è collassato per default in ogni chat.
- Su desktop (> 900 px) si apre automaticamente su Fonti quando arriva una
  nuova fonte web e su Artefatti, con il dettaglio del nuovo artefatto, quando
  viene creato un artefatto. Su mobile non si apre automaticamente.
- Gli aggiornamenti immediati usano gli eventi `tool_execution_end` di Pi;
  un refresh completo a fine turno recupera gli artefatti generati dopo la
  risposta (PDF, DOCX, XLSX, PPTX).
- La selezione dell’artefatto è controllata dall’esterno per aprire il nuovo
  artefatto e viene consumata una sola volta.
- Ogni area ha contatore, refresh e stato vuoto; il refresh è disponibile
  anche manualmente.
- La tab attiva e lo stato aperto/chiuso non vengono persistiti tra sessioni
  diverse: una nuova chat parte sempre collassata.

### Conseguenze
- Il pannello è coerente tra chat con e senza progetto.
- L’auto-apertura è volutamente limitata al desktop per non coprire la chat
  su schermi piccoli.
- Le fonti web sono sempre raggiungibili, anche nei progetti.
- Il pannello richiede che il client interpreti i dettagli dei tool; se un
  evento non contiene dettagli, il refresh di fine turno resta la fallback.

---
## ADR-036 — Fonti web numerate e citazioni
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
Le fonti web erano mostrate senza un identificatore stabile e il modello poteva
citare URL o omettere la provenienza. Le citazioni dovevano restare coerenti tra
ricerche successive e dopo il limite delle 50 fonti.

### Decisione
- Ogni `WebSource` ha un `number` opzionale, assegnato alla prima acquisizione.
- Il numero viene persistito in `memora.web-sources` insieme a `nextNumber`;
  una fonte ritrovata mantiene il proprio numero e i numeri non vengono
  riutilizzati quando le fonti più vecchie escono dal limite.
- Le fonti legacy senza numero vengono normalizzate in lettura.
- `web_search` e `web_fetch` restituiscono al modello fonti con `number`;
  il system prompt impone di citare ogni informazione con `[n]` e di usare più
  riferimenti quando una frase combina fonti.
- La UI mostra `[n]` nella scheda Fonti e trasforma `[n]` in link cliccabili
  nella risposta, solo per URL HTTP/HTTPS.
- Le citazioni dentro il codice non vengono trasformate in link.

### Conseguenze
- Le citazioni restano coerenti tra turni e fonti.
- Il modello deve seguire il formato; se non lo fa, la risposta non viene
  modificata artificialmente con fonti inventate.
- Il limite di 50 fonti resta, ma i numeri non collassano.

---
## ADR-037 — Aggiornamento toolchain e dipendenze (novembre 2026)
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
La toolchain era ferma alle versioni risolte alla creazione del monorepo
(TypeScript 5.6, ESLint 9, Vitest 2, Vite 5, React 18, better-sqlite3 11,
pnpm 12.18). Si voleva riallineare tutto senza rompere la DoD
(`tsc --build`, `eslint`, `vitest run`, `pnpm build`) e senza toccare i pin
intenzionali.

### Decisione
Aggiornati (con verifica a ogni stadio):

| Pacchetto | Da | A |
|---|---|---|
| pnpm (`packageManager`) | 12.18.0 | 12.21.0 |
| ESLint / `@eslint/js` | 9.39.5 | 10.15.0 / 10.0.1 |
| typescript-eslint | 8.72.2 | 8.73.0 |
| Prettier | 3.9.10 | 3.10.1 |
| Vitest | 2.1.9 | 5.1.0 |
| Vite | 5.4.21 | 8.3.8 |
| `@vitejs/plugin-react` | 4.7.0 | 6.3.0 |
| React / React DOM (+ tipi) | 18.3.1 | 19.3.1 |
| pdfjs-dist | 5.4.296 | 6.5.438 |
| better-sqlite3 (+ tipi) | 11.10.0 | 13.2.0 / 9.6.0 |
| `@fastify/static` | 8.3.0 | 10.1.11 |
| Fastify | 5.0.0 | 5.12.8 |
| `@types/node` | 24.19.2 | 26.6.6 |
| TypeScript | 5.6.0 range | 5.6.3 (range invariata) |

Adattamenti al codice resi necessari dagli aggiornamenti:
- ESLint 10 abilita `no-useless-assignment` e `preserve-caught-error`: risolti
  i 7 rilievi nel codice (inizializzazioni ridondanti rimosse,
  `new Error(..., { cause })` sul curator error). Nessuna regola disabilitata.
- `@fastify/static` v10 passa la `FastifyReply` a `setHeaders`: sostituito
  `response.setHeader(...)` con `response.header(...)` (stessa semantica di
  cache-control sugli asset).
- pdfjs-dist v6 rimuove `PDFDocumentProxy.destroy()`: `PdfPreview` chiude il
  documento distruggendo il loading task (`task.destroy()`).
- `apps/web` dichiara `"type": "module"` (Vite 8 carica la config come ESM) e
  `vitest.config.ts` usa `import.meta.dirname` invece di `__dirname`.
- `pnpm-workspace.yaml`: `allowBuilds` allineato a `better-sqlite3@13.2.0`
  (senza questo il binding nativo non verrebbe costruito).

### Pin mantenuti volutamente
- `typebox` resta **1.3.27 esatto**: è la stessa identica versione dipendenza di
  `@earendil-works/pi-coding-agent@1.5.2`. Un bump disallineerebbe gli schemi
  dei tool rispetto al runtime Pi.
- TypeScript resta **5.6.x**: `typescript-eslint@8.73` dichiara supporto
  `typescript >=4.8.4 <6.1.0` e va in hard error con TS 7; con TS 7.0.2 anche
  `tsc --build` fallisce sulla risoluzione dei tipi `@types/pdfmake`. Il major
  verrà ripreso quando typescript-eslint supporterà TS 7.
- `pdfjs-dist`, `@huggingface/transformers`, `sqlite-vec`, `typebox` restano
  versioni esatte (riproducibilità degli artefatti e allineamento al runtime).

### Conseguenze
- `pnpm outdated -r` resta con solo i due pin intenzionali (`typebox`,
  TypeScript).
- Verifica riproducibile: `pnpm install && pnpm typecheck && pnpm lint &&
  pnpm test && pnpm build` (72 file di test, 373 test verdi), `pnpm peers check`
  senza problemi, `pnpm smoke:dist` verde.
- Il binding `better-sqlite3@13.2.0` funziona su Node 24 (SQLite 3.54.1).

---
## ADR-038 — Metadati e tooltip delle fonti web
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
Il tooltip nativo delle citazioni mostrava solo “Fonte n”, mentre l’utente
voleva riconoscere subito sito, titolo e contenuto senza aprire la fonte. Le
etichette `WEB` e `HTML` della scheda Fonti non spiegavano la differenza tra un
risultato di ricerca e una pagina letta.

### Decisione
- Le citazioni `[n]` contengono un tooltip HTML/CSS con dominio, titolo e uno
  snippet breve; il tooltip compare su hover e su focus da tastiera.
- I metadati provengono dalla `WebSource` e vengono passati al renderer Markdown;
  testo e attributi sono sempre escapati.
- Le etichette della scheda Fonti diventano:
  - **Ricerca**: risultato del motore, non ancora letto;
  - **Letta**: pagina recuperata e letta;
  - **PDF**: PDF letto.
- Una legenda nella scheda spiega le etichette.
- Per le pagine lette vengono salvati anche titolo reale e un estratto iniziale;
  per i PDF viene salvato un estratto del testo estratto.

### Conseguenze
- Il tooltip non dipende da JavaScript e resta disponibile anche con la UI
  statica.
- Il tooltip è informativo ma non sostituisce l’apertura della fonte.
- I vecchi riferimenti senza metadati restano testo `[n]`.

---
## ADR-039 — Sezioni personalizzabili e sidebar ad albero
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
La sidebar usava un selettore progetto e una lista piatta di sessioni. Il modello
mentale più familiare è invece: sezioni → progetti → sessioni. Servono inoltre
icone stabili per sezioni e progetti, senza caricare SVG arbitrari.

### Decisione
- Le sezioni sono entità persistenti in
  `$MEMORA_DATA_DIR/config/project-sections.json`, con `id`, `name`, `icon`,
  `order` e timestamp.
- `project.json` accetta `sectionId` e `icon` opzionali; un progetto senza
  sezione finisce in **Senza sezione**.
- Le icone sono un elenco chiuso e validato lato server; non vengono caricati
  SVG o file esterni.
- La sidebar mostra un albero con sezioni, progetti e sessioni. Sezioni e
  progetti hanno stato aperto/chiuso indipendente, persistito in `localStorage`.
- Selezionare una sezione la apre; selezionare un progetto lo apre e mostra le
  sue sessioni. Il progetto selezionato non filtra più l’intera lista.
- Le chat senza progetto sono raggruppate sotto **Chat senza progetto**.
- La creazione di un progetto può partire dalla sezione (`+`), e le impostazioni
  del progetto permettono di cambiare sezione e icona.
- L’eliminazione di una sezione è consentita solo se non contiene progetti.

### Conseguenze
- La sidebar è più familiare ma richiede un caricamento separato delle sezioni.
- I dati delle sezioni non sono contenuti nei `project.json`: vanno inclusi nei
  backup della data directory.
- Un progetto orfano da una sezione mancante resta visibile in **Senza sezione**.
- Lo stato di apertura è locale al browser; non viene sincronizzato tra device.

---
## ADR-040 — Azioni contestuali e chat in evidenza
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
I pulsanti inline di rinomina, archiviazione ed eliminazione occupavano spazio
nelle righe della sidebar e rendevano i nomi troppo corti. Serviva un modello
più leggibile e un modo per tenere in evidenza le chat importanti.

### Decisione
- Le azioni delle righe sono in un menu verticale `⋮`, visibile solo su hover o
  focus; il trigger non occupa larghezza nel layout del nome.
- Sessioni: rinomina, archivia/ripristina, elimina e metti/rimuovi evidenza.
- Sezioni: nuovo progetto, modifica, elimina.
- Progetti: nuova chat, impostazioni progetto.
- Le chat in evidenza sono locali al browser (`localStorage`) e vengono ordinate
  prima delle altre nello stesso gruppo.
- Il menu si chiude con click esterno o `Escape`.

### Conseguenze
- I nomi hanno più spazio e la sidebar è meno rumorosa.
- L’evidenziazione non è sincronizzata tra browser o dispositivi.
- Le azioni distruttive restano sempre a due passaggi (menu + conferma).

---
## ADR-041 — Titoli automatici delle sessioni
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
Pi usa `session_info` per il nome visualizzato, ma una nuova chat non ha un
nome finché l’utente non la rinomina; la sidebar ricade sul primo messaggio,
che è spesso lungo e poco leggibile.

### Decisione
- Al primo turno viene salvato subito un titolo locale deterministico, con
  fallback `Nuova chat`.
- Lo stesso turno avvia in background un titolo LLM usando il primo messaggio
  utente e la prima risposta dell’assistente (massimo 1200 caratteri ciascuno),
  senza memoria o allegati.
- Il titolo LLM viene salvato con `session_info` nativa e un metadata
  `memora.title` con `source: auto`.
- `renameSession` scrive `source: manual`; la generazione non può sovrascrivere
  un titolo manuale.
- La generazione avviene solo al primo turno completato, con timeout e fallback
  locale in caso di errore/provider non disponibile.
- Il titolo LLM si può disabilitare da **Amministrazione → Chat**
  (`chat.autoTitleEnabled` in `settings.json`); il fallback locale resta attivo.
  Non è una variabile d’ambiente.
- Un evento SSE `session_title` aggiorna la sidebar senza polling.

### Conseguenze
- La sidebar mostra un titolo utile già dal primo turno.
- Ogni nuova chat può produrre una piccola chiamata LLM aggiuntiva; il testo
  inviato è il primo scambio richiesta + risposta, senza memoria o allegati.
- Se il primo titolo automatico resta il fallback, viene ritentato al turno
  successivo fino a due tentativi.
- Il nome manuale resta sempre prioritario.

---
## ADR-042 — Turni in background e coda
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
L’esecuzione di un turno era legata alla connessione SSE del browser. Cambiando
chat o chiudendo il browser il lavoro poteva continuare senza controllo, e non
esisteva uno stato condiviso tra sessioni o dispositivi.

### Decisione
- Un `TurnManager` server-side possiede i turni, indipendentemente dalla
  connessione del client.
- Massimo 2 turni concorrenti globali; gli altri vengono accodati.
- Una sessione ha un solo turno attivo; i messaggi successivi vengono messi in
  coda, non iniettati nella risposta in corso.
- La disconnessione del browser non interrompe il turno; solo un abort esplicito
  o un riavvio del server lo fermano.
- Gli eventi hanno una sequenza e un buffer per consentire la riconnessione;
  il client usa EventSource e riprende da `after` quando la chat torna visibile.
- `GET /api/turns` espone lo stato sintetico; la sidebar usa polling leggero e
  mostra giallo per turni in corso fuori dalla chat attiva e verde per risposte
  completate non ancora lette.
- Lo stato sintetico dei turni viene persistito in `config/turns.json`; al
  riavvio i turni `running`/`queued` diventano `interrupted`. Il contenuto degli
  eventi non viene persistito.
- I turni completati sostituiti vengono rimossi dalla mappa in memoria; i
  turni falliti/interrotti hanno un indicatore rosso nella sidebar.

### Conseguenze
- L’utente può leggere una chat mentre un’altra lavora.
- Il browser può essere chiuso durante la generazione; il risultato viene
  recuperato alla riapertura.
- Servono un limite di concorrenza e una coda per proteggere RAM, CPU e quota
  provider.
- La consegna cross-device può arrivare con il ritardo del polling.

---
## ADR-043 — Robustezza dei turni in background (P2)
**Data:** 2026-11-18
**Stato:** accepted

### Contesto
Dopo il primo rilascio dei turni in background restavano cinque limiti: il
limite di concorrenza era fisso, lo stato “letta” viveva solo nel browser, i
messaggi in coda potevano sparire dopo un reload, non c’erano notifiche e i test
coprivano il manager ma non il percorso HTTP con più client.

### Decisione
- La concorrenza è configurabile in **Amministrazione → Chat** con
  `chat.maxConcurrentTurns` (intero 1–4, default 2). È applicata a caldo tramite
  `TurnManager.setMaxConcurrent()` e non usa variabili d’ambiente.
- Lo stato letto è persistito dal server in `config/turn-reads.json` con mode
  `0600`; il localStorage resta un fallback ottimistico. La mappa è
  `sessionId → turnId` e non contiene testo delle conversazioni.
- `TurnInfo.text` espone il testo della richiesta in memoria, così la UI può
  mostrare subito i messaggi in coda anche dopo un reload. `turns.json` non
  persiste quel testo: i turni interrotti dopo un riavvio restano senza prompt
  duplicato e il contenuto autorevole resta nel JSONL.
- `GET /turns/current` restituisce il turno in esecuzione quando esiste, anche
  se c’è una richiesta in coda; `/api/turns` continua a esporre l’ultimo turno
  per sessione.
- Le notifiche sono notifiche browser opt-in, con permesso richiesto da un gesto
  esplicito. Richiedono la scheda Memora aperta e non sono push notification.
  Telegram non è implementato e non viene simulato.
- I test end-to-end HTTP avviano due client SSE, verificano la chiusura al
  completamento e il replay di un turno già completato; restano test del manager
  per coda, abort, aumento di concorrenza e riavvio.

### Conseguenze
- L’amministratore può adattare il parallelismo alla RAM disponibile senza
  riavviare il servizio.
- “Letta” è coerente tra browser e dispositivi, con un ulteriore file di stato
  da includere nei backup.
- Le notifiche browser non raggiungono un browser chiuso; una futura integrazione
  Telegram o Web Push potrà aggiungere la consegna esterna.
- Il polling può ancora arrivare con circa 2 secondi di ritardo.

---
## ADR-044 — Auto-approvazione conservativa dei nuovi ricordi
**Data:** 2026-11-19
**Stato:** accepted

### Contesto
La revisione manuale di ogni proposta del Curator creava attrito: molte proposte
erano accurate e chiaramente utili. Approvare tutto automaticamente avrebbe
indebolito il modello di sicurezza, soprattutto per gli aggiornamenti che possono
sostituire o rimuovere conoscenza esistente.

### Decisione
- Aggiungere `curator.autoApproveEnabled` (default **off**),
  `curator.autoApproveMinConfidence` (default **0,90**) e
  `curator.autoApproveMinSalience` (default **0,85**), modificabili da
  **Amministrazione → Curator** e applicati a caldo.
- L’auto-approvazione vale solo per candidati con `action: "new"`, stato
  `pending`, nessun duplicato/conflitto, nessun segreto o PII ad alta confidenza
  e entrambi gli score sopra le soglie configurate.
- La destinazione deve essere la memoria globale (`memory/…`) o il progetto
  corrente della chat (`projects/<currentProjectId>/memory.md`). Le scritture
  cross-project non sono mai automatiche.
- L’auto-approvazione usa lo stesso percorso di validazione, scrittura Markdown e
  reindex dell’approvazione manuale. Il candidato risultante registra
  `approvedBy: "auto"` e `autoApprovedAt`; un errore di scrittura lascia il
  candidato pending.
- Aggiornamenti, conflitti, duplicati e dati personali restano sempre in
  revisione manuale. Le approvazioni automatiche sono visibili in **Memory Inbox
  → Salvati automaticamente** e restano tracciate nel candidate store.
- Non viene introdotta una variabile d’ambiente: è una preferenza
  dell’amministratore.

### Conseguenze
- I nuovi fatti comuni possono essere conservati senza un click manuale, mentre
  le modifiche rischiose restano protette.
- Le soglie possono essere tarate osservando la qualità reale delle proposte.
- L’auto-approvazione non è ancora annullabile dalla Inbox; le memorie restano
  modificabili o eliminabili dal Second Brain.
- Una fase futura potrà valutare auto-update protetti o undo in un click, ma è
  deliberatamente fuori scope per questa decisione.

---
## ADR-045 — Download in chat e revisione visuale manuale
**Data:** 2026-11-19
**Stato:** accepted

### Contesto
Gli artefatti erano raggiungibili dal pannello laterale, ma la risposta
dell’assistente non offriva un download diretto. La qualità di PDF e presentazioni
variava; un modello con visione potrebbe valutare l’impaginazione, ma i tool
metadata-only generano il contenuto solo dopo la tool call, quindi non esiste
un’anteprima nello stesso turno.

### Decisione
- Gli artefatti possono avere `sourceMessageId`, `sourceTurnId` e
  `sourceTimestamp`, salvati in un sidecar nella directory dell’artefatto. I
  nuovi artefatti vengono associati al messaggio utente corrente dopo il turno;
  le versioni successive mantengono l’associazione originale.
- Le risposte dell’assistente mostrano card di download per i propri artefatti.
  La card espone nome, versione, dimensione, apertura e download, con fallback per
  artefatti legacy senza metadati sorgente.
- Aggiungere un’azione manuale **Rivedi anteprima** per PDF, HTML e PPTX quando il
  modello attivo dichiara il supporto immagini. Il server genera un’anteprima PNG
  (PDF.js per i PDF, Chromium per HTML/PPTX), la salva come allegato immagine e
  avvia un normale turno di revisione con una checklist visuale.
- Il turno di revisione può creare una nuova versione dello stesso artefatto. La
  versione precedente resta disponibile. Non c’è alcun loop automatico né QA
  visuale in background in questa milestone.
- La revisione visuale di DOCX e XLSX è rimandata finché non saranno disponibili
  i rispettivi renderer. La funzione è opt-in per singola azione e non consuma
  token se non viene usata.

### Conseguenze
- L’utente può scaricare i deliverable direttamente dalla risposta e ricaricare
  senza perdere l’associazione artefatto-messaggio.
- Il feedback visuale è controllato e verificabile; non può riscrivere
  silenziosamente un artefatto.
- La revisione PDF usa per ora la prima pagina; contact sheet per PDF lunghi e
  revisione automatica potranno essere aggiunti in seguito.
- La revisione dipende dai metadati del provider/modello e dalla disponibilità di
  Chromium/PDF.js sul server.

---
## ADR-046 — Ragionamento visibile durante e dopo il turno
**Data:** 2026-11-19
**Stato:** accepted

### Contesto
Alcuni modelli configurati espongono blocchi `thinking`/reasoning. La chat li
scartava, quindi l’utente non poteva seguire una fase di ragionamento lunga e non
aveva feedback durante l’attesa. Il ragionamento è già memorizzato da Pi nel
transcript del messaggio assistant.

### Decisione
- Il client SSE legge gli eventi `thinking_delta` dai payload Pi
  `message_update` e accumula il ragionamento separatamente dal testo visibile.
- La UI mostra un pannello **Ragionamento** chiuso, con anteprima live dell’ultima
  riga; premendolo si apre il pensiero completo in testo semplice, in un’area
  scrollabile che segue lo stream.
- Il pannello compare solo nei messaggi assistant e solo quando esiste
  ragionamento. Non viene mai mescolato al Markdown della risposta né usato come
  candidato memoria.
- Il ragionamento completato viene estratto dai blocchi `thinking` Pi quando si
  carica lo storico, quindi resta disponibile dopo un reload o da un altro
  dispositivo.
- Il ragionamento è output del modello, non istruzione né memoria autorevole. Non
  viene esportato, indicizzato o inviato al Curator come parte della risposta.

### Conseguenze
- L’utente può seguire il pensiero durante l’attesa e consultarlo dopo.
- La UI può esporre contenuti sensibili su cui il modello ha ragionato; restano
  locali alla chat autenticata e seguono la retention della sessione.
- I modelli che non restituiscono delta di thinking non mostrano il pannello.

---
## ADR-047 — Anteprime PDF affidabili e paginazione A4
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
**Rivedi anteprima** su un PDF poteva fallire con HTTP 500. Il processo usa anche
`pdf-parse` per allegati PDF e pagine web. Quella libreria include PDF.js 5 e
`@napi-rs/canvas` 0.1.80 e lascia su `globalThis` una classe `Path2D` e un fake
worker di quella versione. PDF.js 6 riceveva quindi un path canvas incompatibile
o un worker di versione diversa, con un TypeError in `fill`.

I PDF HTML generati da layout da una pagina potevano inoltre superare l’altezza
A4. Chromium spezzava una scheda con bordo e il suo testo tra due pagine,
lasciando la parte inferiore del testo su una seconda pagina quasi vuota.

### Decisione
- Il render della preview PDF salva i globals PDF del processo, installa
  `Path2D`/`DOMMatrix`/`ImageData` di `@napi-rs/canvas` 1.1.1, rimuove il fake
  worker estraneo e ripristina i valori precedenti in `finally`.
- I render delle preview sono serializzati con una piccola coda in-process, così
  due render non possono scambiarsi i globals contemporaneamente.
- Il render HTML→PDF inietta CSS di paginazione solo per la stampa: i titoli
  restano con il contenuto seguente, paragrafi/schede/tabelle evitano interruzioni
  interne, le intestazioni di tabella si ripetono e widows/orphans sono limitati.
  Il CSS non cambia l’anteprima a schermo.
- Le linee guida del prompt PDF ora chiedono blocchi multipagina espliciti e
  `break-inside: avoid` su schede, callout e tabelle, invece di un unico
  contenitore `min-height: 297mm` che trabocca.

### Conseguenze
- **Rivedi anteprima** funziona dopo l’estrazione testo da PDF o la lettura di PDF
  web.
- I PDF esistenti non cambiano; i nuovi PDF HTML spostano una scheda alla pagina
  successiva invece di tagliarne il testo al confine.
- Il CSS non può correggere un layout intrinsecamente più alto dell’area utile:
  il modello deve comunque progettare contenuti leggibili da una o più pagine.

---
## ADR-048 — Profili agente come preset di sessione circoscritti
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Chat diverse richiedono competenze e metodi diversi (brainstorming, contabilità,
coding, social media) condividendo progetto, memoria e policy di sicurezza.
Caricare tutte le competenze in ogni prompt sprecherebbe contesto e renderebbe
il comportamento imprevedibile.

### Decisione
- I profili sono file-based in `$MEMORA_DATA_DIR/agents/<id>/` con
  `agent.json`, `PROMPT.md` e `skills/<name>/SKILL.md` opzionali.
- Il server crea 15 esempi (`brainstorming`, `commercialista`, `sviluppatore`,
  `social-media`, `tutor`, `avvocato`, `traduttore`, `scrittore`, `chef`, `viaggi`,
  `finanza`, `marketing`, `designer`, `ricercatore`, `business`). Su una data
  directory esistente aggiunge una sola volta i default mancanti. Profili reali e
  dati personali non stanno mai nel repository pubblico.
- Un profilo aggiunge un blocco di istruzioni dopo il prompt base immutabile di
  Memora e prima delle istruzioni di progetto. Non può cambiare policy di ruolo,
  permessi, tool o regole di memoria.
- Le competenze complete non vengono iniettate nel system prompt. Il prompt
  elenca nomi e descrizioni; il tool `load_skill` carica una competenza on demand,
  confinata alla directory del profilo.
- Il primo messaggio blocca il profilo. La sessione salva uno snapshot del prompt
  e l’indice delle competenze in una custom entry `memora.agent`; la sidebar e il
  composer mostrano solo il riepilogo del profilo. Nome, icona e colore vengono
  risolti live dal profilo corrente; **Aggiorna profilo** applica esplicitamente
  un nuovo prompt/catalogo competenze a una chat esistente dal messaggio
  successivo.
- Le nuove chat mostrano i chip dei profili sopra il composer fino al primo
  turno. Selezionare **Memo base** significa nessun profilo. Dopo l’invio il
  selettore sparisce e il profilo scelto compare come icona colorata non interattiva
  accanto ai controlli allegati e web. La stessa icona compare accanto alla
  sessione nella sidebar solo per i profili diversi da base.
- I profili non aggiungono tool builtin. Un profilo coding può revisionare codice
  incollato o allegato, ma non leggere il repository finché non viene progettata
  una policy workspace/tool separata.
- **Amministrazione → Agenti** modifica gli stessi file, valida gli ID e sposta
  profili/competenze eliminati in `.trash/agents`; le chat esistenti mantengono
  lo snapshot di prompt/competenze, mentre nome, icona e colore vengono risolti
  dal profilo corrente per la visualizzazione.

### Conseguenze
- L’utente cambia competenza per chat senza duplicare progetti o memoria.
- Il costo del prompt resta limitato: le istruzioni del profilo sono brevi e le
  competenze sono caricate on demand.
- Le chat esistenti mantengono lo snapshot del profilo quando il file viene
  modificato; le modifiche valgono per le nuove chat. Rimuovere una competenza
  può far fallire un successivo `load_skill` senza rompere la conversazione.
- I file dei profili sono configurazione controllata dall’amministratore.
  Profili importati o di terze parti vanno revisionati prima dell’uso.

---
## ADR-049 — Aggiornamento esplicito del profilo e metadati visivi live
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Una chat conserva uno snapshot del profilo per evitare che il prompt cambi
silenziosamente a metà conversazione. È corretto per la riproducibilità, ma chi
migliora un profilo può volerlo applicare a una chat esistente. Nome, icona e
colore, invece, non devono restare vecchi solo perché il prompt è congelato.

### Decisione
- Nome, icona e colore vengono risolti dal profilo corrente quando le sessioni
  vengono elencate e riprese; lo snapshot resta il fallback se il profilo viene
  rimosso.
- Prompt e catalogo competenze restano nello snapshot della sessione.
- `POST /api/sessions/:id/agent/refresh` rilegge lo stesso profilo e sostituisce
  lo snapshot della sessione. Viene rifiutato durante uno streaming o se la
  sessione non ha un profilo.
- La chat espone **Aggiorna profilo**, con una conferma esplicita. Il nuovo
  prompt/competenze valgono dal messaggio successivo e il transcript non cambia.
- Una entry `memora.agent` registra l’aggiornamento nel JSONL Pi.

### Conseguenze
- Le modifiche a icona/nome/colore aggiornano subito le chat esistenti.
- Le modifiche a prompt/competenze richiedono un aggiornamento esplicito per le
  chat esistenti.
- Nessuna chat cambia comportamento senza un’azione dell’utente.
- Un profilo eliminato non può essere aggiornato; lo snapshot precedente
  continua a funzionare.

---
## ADR-050 — Chat archiviate con visibilità per progetto
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
La vista globale delle sessioni archiviate costringeva a uscire dal contesto del
progetto per trovare una chat archiviata. In un flusso per progetti, una chat
archiviata deve restare nel progetto ma sparire dall’elenco normale finché non
viene richiesta.

### Decisione
- Rimuovere la vista globale delle archiviate e il relativo toggle nella sidebar.
- `GET /api/sessions?includeArchived=true` restituisce attive e archiviate;
  `?archived=true` resta disponibile come filtro di compatibilità.
- Aggiungere `showArchivedSessions` alla configurazione del progetto, default
  `false`.
- La lista del progetto nasconde le chat archiviate finché l’impostazione non è
  attiva. Quando è attiva, le chat restano nel progetto con stato visivo
  archiviato e la normale azione di ripristino.
- Le chat archiviate senza progetto restano visibili in “Senza progetto” per
  poter essere ripristinate; non esiste un’impostazione di progetto per
  nasconderle.
- L’impostazione cambia solo la visibilità nella sidebar, non i metadata o il
  contesto del modello.

### Conseguenze
- Archiviare una chat di progetto non la stacca dal progetto.
- L’utente può scegliere per progetto se vedere le archiviate, senza una modalità
  globale.
- Le chat archiviate senza progetto restano raggiungibili.
- I client precedenti che usano `?archived=true` continuano a funzionare.

---
## ADR-051 — Registry centrale account MCP e binding di progetto
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Notion e Todoist possono avere più account. I token non devono essere duplicati
nei file di progetto o esportati con il progetto, ma un progetto deve comunque
poter scegliere un account dedicato.

### Decisione
- Mantenere un `config/mcp-accounts.json` centrale con metadati di account
  globali e project-scoped.
- Salvare solo `secretRef` (`env:` o `secret:`), mai il token.
- `project.json` salva `mcpAccounts` come riferimenti server → ID account.
- Gli account globali si creano da Amministrazione → MCP; quelli project-scoped
  dalle impostazioni del progetto e restano nel registry centrale con
  `projectId`.
- Gli ID account sono stabili. Eliminare un account non provoca un fallback
  silenzioso a un’identità diversa.
- La prima milestone implementa registry e binding; il runtime MCP che collega
  gli account, espone i tool e applica policy read-only è una milestone separata.

### Conseguenze
- Un progetto non può far trapelare un token nel JSON o nell’export.
- Progetti diversi possono usare account Notion/Todoist diversi.
- La UI può preparare gli account prima che il runtime MCP sia attivo.
- Eliminazione account e disponibilità runtime dovranno essere gestite
  esplicitamente dalla futura integrazione MCP.

---
## ADR-052 — Onboarding token MCP dall’interfaccia web
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Richiedere la modifica dei file environment di systemd rendeva il setup
Notion/Todoist troppo tecnico per un’installazione self-hosted.

### Decisione
- Il form MCP dell’Admin accetta un token mascherato e lo salva in
  `config/mcp-secrets.json` con permessi `0600`, separato dai metadati account.
- Il registry account salva solo riferimenti `secret:mcp:<accountId>`.
- La UI non riceve mai il token; mostra solo lo stato configurato/mancante.
- **Testa connessione** chiama l’API Notion/Todoist con il token prima o dopo il
  salvataggio.
- Gli account di progetto usano lo stesso flusso e in `project.json` resta solo
  l’ID account.
- I riferimenti `env:` restano un override avanzato per i deployment.

### Conseguenze
- Un’installazione normale non richiede di modificare systemd o environment file.
- I token restano locali alla data directory.
- L’esposizione dei tool MCP nella chat resta una milestone separata.

---
## ADR-053 — Runtime MCP read-only con attivazione per chat
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Account e token erano configurabili, ma nessun tool arrivava all’agente.
Caricare tutti i tool Notion/Todoist di default sprecherebbe contesto ed
esporrebbe accidentalmente capacità di scrittura.

### Decisione
- Il server espone un provider runtime che risolve metadati e token dal registry
  locale e dal secret store.
- Un tool generico `mcp_call` invoca il server MCP locale configurato (Notion o
  Todoist) per la sessione attiva.
- Solo i tool di lettura vengono elencati nel prompt e sono chiamabili; nomi che
  corrispondono a create, update, delete, append, move, complete, close, add,
  remove, set, write, edit, rename, duplicate, trash, patch o put sono esclusi.
- MCP è disattivato di default. Il pannello destro della chat attiva i server per
  sessione; la selezione è salvata in `memora.mcp` e vale dal messaggio
  successivo.
- La risoluzione account è binding esplicito della sessione → binding progetto →
  default globale. Account mancanti falliscono in modo esplicito.
- I risultati MCP sono dati esterni, non istruzioni.

### Conseguenze
- Notion/Todoist sono usabili senza aggiungere tutti gli schemi tool a ogni
  prompt.
- Le scritture richiedono una futura policy esplicita e non sono disponibili ora.
- Il processo del server MCP viene avviato on demand; il packaging dovrà fornire
  i binari localmente invece di dipendere da `npx`.

---
## ADR-054 — Opt-in per chat per le scritture MCP
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Il read-only MCP era sicuro ma impediva operazioni utili su Notion/Todoist.
Esporre i tool di scrittura di default sarebbe pericoloso per i dati esterni.

### Decisione
- `McpSessionSettings` contiene `allowWrites`, default false.
- Il pannello MCP espone **Consenti scritture** con conferma e avviso visibile.
- Quando è false, il prompt elenca solo i tool di lettura e `mcp_call` rifiuta i
  nomi dei tool di scrittura. Quando è true, tutti i tool dei server attivi sono
  esposti.
- Il modello riceve l’istruzione di chiedere conferma esplicita prima delle
  operazioni distruttive.
- L’impostazione è salvata in `memora.mcp` e vale dal messaggio successivo.

### Conseguenze
- È possibile operare completamente su Notion/Todoist senza rendere le scritture
  il default.
- Le scritture sono limitate a una chat e revocabili in ogni momento.
- La conferma nel prompt non è un confine di sicurezza rigido; si potrà
  aggiungere un’approvazione per singolo tool.

---
## ADR-055 — Integrazioni Notion project-scoped come confine di sicurezza predefinito
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Un’integrazione Notion a livello workspace dà all’agente accesso ampio e un
singolo errore di scrittura può potenzialmente coinvolgere pagine non correlate.
Il connettore OAuth remote ha permessi più ampi a livello utente, mentre
l’integrazione locale a token può essere limitata tramite la condivisione Notion.

### Decisione
- Mantenere l’integrazione Notion locale a token come integrazione principale.
- Per ogni progetto che richiede accesso isolato, creare un’integrazione interna
  dedicata e condividere con essa solo la pagina/database radice del progetto.
- Salvare l’account centralmente come project-scoped e associarlo nelle
  impostazioni MCP del progetto.
- Mantenere le scritture disattivate di default e richiedere la conferma
  **Consenti scritture** per chat.
- Valutare in futuro un account Notion OAuth remote per l’uso personale ampio,
  ma non come modello predefinito di isolamento dei progetti.

### Conseguenze
- Il setup di un progetto richiede alcuni passaggi espliciti ma offre due
  confini: condivisione Notion e binding account Memora.
- Il token di un progetto non può leggere o modificare contenuti non condivisi.
- Un account globale resta disponibile per chi vuole intenzionalmente un accesso
  più ampio.

---
## ADR-056 — Scheduler headless file-based per le automazioni
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Le attività pianificate devono funzionare a browser chiuso. Riusare il turn
manager del browser renderebbe le pianificazioni dipendenti da una scheda
aperta e accoppierebbe lo stato delle automazioni alla UI.

### Decisione
- Eseguire un singolo scheduler in-process dentro il server Memora.
- Persistere i job in `$MEMORA_DATA_DIR/automations/jobs.json` e ogni run in un
  file JSON separato sotto `automations/runs/`.
- Eseguire un’automazione alla volta, con timeout configurabile e retry limitati.
- Riusare `AgentService` e la normale risoluzione progetto/profilo/MCP, poi
  archiviare la sessione temporanea.
- Tenere parsing cron e fusi orari in un modulo piccolo e testato (`croner`).
- Marcare come `interrupted` le run rimaste `running` dopo un riavvio.

### Conseguenze
- Non servono browser, cron esterno o un servizio di coda per il normale
  deployment single-server.
- Installazioni multi-istanza richiederebbero un lock distribuito; non è ancora
  supportato.
- Prompt e risultati sono dati utente e devono restare nella data directory
  esterna.

---
## ADR-057 — Telegram come canale di notifica in uscita per le automazioni
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Le notifiche browser richiedono una scheda aperta e non possono consegnare
risultati quando l’utente è lontano. Telegram è un canale esterno semplice e
diffuso per un assistente self-hosted single-user.

### Decisione
- Implementare solo la consegna Telegram in uscita (Bot API `sendMessage`), non
  ancora un bot in ingresso.
- Salvare il token del bot separatamente in `config/telegram-secrets.json`
  (`0600`); non restituirlo mai dall’API.
- Salvare il Chat ID non segreto in `config/telegram.json`.
- Consentire `MEMORA_TELEGRAM_BOT_TOKEN` come override d’ambiente; la UI lo
  mostra in sola lettura.
- Ogni automazione sceglie autonomamente se notificare; un errore Telegram non
  cambia lo stato della run.
- Supportare la scoperta chat tramite `getUpdates` dopo `/start` e un messaggio
  di prova dal pannello amministrativo.

### Conseguenze
- I risultati pianificati arrivano senza browser e restano nella cronologia web.
- I messaggi Telegram contengono dati personali; l’utente deve scegliere un
  bot/chat che controlla.
- Una interfaccia chat Telegram in ingresso resta una milestone separata.

---
## ADR-058 — Automazioni come oggetti di primo livello nella sidebar
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Gestire le automazioni solo da Amministrazione le separava dal contesto di
progetto e chat in cui vengono usate. L’utente deve poterle creare, aprire e
ispezionare come le chat.

### Decisione
- Aggiungere **Nuova automazione** accanto a **Nuova chat** nella sidebar
  principale, con divisione due terzi/un terzo su desktop.
- Raggruppare le automazioni nel progetto di appartenenza, accanto alle chat, e
  in **Automazioni senza progetto** quando non associate.
- Aprire l’automazione nello spazio principale, dove vivono editor, cronologia e
  impostazioni Telegram.
- Preselezionare il progetto corrente quando si crea dal pulsante in alto; il
  menu del progetto permette di crearla direttamente lì.
- Mantenere l’API `/api/admin/automations` e rimuovere la vecchia scheda di
  Amministrazione dalla UI.

### Conseguenze
- Le automazioni hanno un posto visibile nello stesso modello di navigazione
  delle chat.
- Il contesto di progetto è esplicito prima di un run e nella sidebar.
- La configurazione Telegram resta nello spazio Automazioni, non nelle
  impostazioni generali.

---
## ADR-059 — Registry riutilizzabile di account Telegram
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
La prima implementazione Telegram salvava un token e un Chat ID globali. Non
permetteva di creare bot/chat separati in Amministrazione e riutilizzarli da più
automazioni.

### Decisione
- Salvare gli account Telegram centralmente in `config/telegram-accounts.json`;
  salvare i token per ID account separatamente in `config/telegram-secrets.json`
  (`0600`).
- Far scegliere a ogni automazione un `telegramAccountId`; in assenza di scelta
  usare il primo account abilitato per compatibilità.
- Creare e testare gli account in **Amministrazione → Telegram**; scoprire le
  chat per singolo account dopo `/start`.
- Migrare la vecchia coppia `telegram.json`/`telegram-secrets.json` in un account
  predefinito al caricamento.
- Mantenere `MEMORA_TELEGRAM_BOT_TOKEN` solo come override per l’account
  predefinito legacy.

### Conseguenze
- Un bot/chat può essere condiviso da più automazioni senza duplicare segreti.
- Eliminare un account influisce su tutte le automazioni che lo usano; le run
  restano nella cronologia e la consegna Telegram viene marcata come saltata.
- Token separati per account mantengono il confine di privilegio tra notifiche
  personali e di progetto.

---
## ADR-060 — Ricerca web per automazione e cronologia live
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Ogni automazione ereditava il default della chat e la ricerca web era solo
un’impostazione per chat. Serve decidere autonomamente se un’automazione può
cercare sul web. La cronologia veniva caricata solo all’apertura, quindi le run
lunghe non si aggiornavano visivamente.

### Decisione
- Persistere `webEnabled` su ogni automazione, default false.
- Applicarlo alla sessione temporanea prima del prompt.
- Mostrare lo stato della configurazione web nel form e avvisare se manca.
- Aggiornare la cronologia selezionata ogni due secondi mentre il pannello è
  aperto, senza ricaricare tutta la pagina automazioni.

### Conseguenze
- Un job può restare offline anche quando la ricerca web è disponibile.
- La cronologia live riflette run in coda/in corso/completate e nuove run
  pianificate.
- Il polling è locale al pannello cronologia e si ferma allo smontaggio.

---
## ADR-061 — Scelta del modello LLM per automazione
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Le automazioni ereditavano il modello predefinito di progetto/chat. Attività
diverse richiedono compromessi diversi tra costo, velocità, contesto e
reasoning.

### Decisione
- Persistere `provider`, `modelId` e `reasoningLevel` opzionali su ogni job.
- Passarli a `AgentService.createSession`; i valori omessi ereditano il default
  del progetto o il default runtime della chat.
- Scegliere provider e reasoning nel form e caricare i modelli dal normale
  catalogo provider con il combobox condiviso.
- Richiedere un modello quando viene scelto esplicitamente un provider, per
  evitare combinazioni provider/modello ambigue.

### Conseguenze
- Un modello economico può gestire riepiloghi ordinari mentre uno più potente
  gestisce ricerca o scrittura complessa.
- Job e client API esistenti restano compatibili perché tutti e tre i campi sono
  opzionali.
- Credenziali e comportamento del catalogo restano quelli già configurati in
  Memora.

---
## ADR-062 — Snapshot locali cifrati con freeze di manutenzione
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Memora non aveva un percorso di disaster recovery. Un backup deve essere
coerente mentre il server scrive SQLite e i file di sessione, ma l’utente non
deve fermare manualmente il servizio. Serve anche un archivio scaricabile per
installazioni non gestite da sviluppatori.

### Decisione
- Creare snapshot locali dal server attivo, escludendo asset grandi e
  ricostruibili (modelli, librerie browser, dati SearXNG, runtime e cestino).
- Entrare in manutenzione prima dello snapshot, bloccare nuove richieste e
  attendere la fine di turni, automazioni e scritture in corso.
- Cifrare l’archivio con AES-256-GCM usando una password scelta dall’utente;
  conservarla localmente con `0600` per permettere i backup automatici.
- Mantenere manifest e checksum SHA-256 fuori dall’archivio; l’archivio contiene
  dati e segreti.
- Retention predefinita: quattro copie. Le pianificazioni automatiche sono
  opt-in, con ora/frequenza/fuso.
- Rimandare il restore a installazione pulita o CLI di emergenza, non alla UI
  attiva.

### Conseguenze
- Il browser non serve per i backup automatici, ma il servizio deve essere
  attivo.
- Una password persa rende l’archivio non recuperabile.
- Upload remoto e restore da installer sono milestone successive.

---
## ADR-063 — Backup remoto Mega via rclone, solo l’ultima copia
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Il backup è solo locale. Una copia remota protegge dalla perdita dell’host e i
20 GB gratuiti di Mega bastano per snapshot cifrati se si conserva solo
l’ultimo.

### Decisione
- Usare una configurazione rclone dedicata in `config/rclone.conf` (`0600`) e un
  wizard UI per credenziali Mega, 2FA opzionale e cartella remota.
- Salvare la password Mega offuscata nella configurazione rclone; non
  restituirla mai dall’API.
- Caricare l’ultimo archivio e manifest con `rclone sync` in una cartella remota
  dedicata, eliminando le copie remote precedenti.
- Eseguire l’upload automatico dopo un backup locale riuscito, seguendo la
  pianificazione locale.
- Mantenere la retention locale indipendente (default quattro copie).
- Richiedere rclone sull’host; l’installer lo fornirà in una milestone
  successiva.

### Conseguenze
- Una copia remota cifrata è disponibile senza esporre segreti all’API.
- La cartella remota è gestita da Memora e può perdere i vecchi file di backup.
- Se rclone manca o le credenziali scadono, il backup resta locale e l’errore
  remoto viene mostrato in Amministrazione.

---
## ADR-064 — Avvisi aggiornamento solo dalle release pubblicate
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
La repository è privata durante lo sviluppo. L’utente vuole una notifica quando
esce una nuova versione, senza essere avvisato a ogni push e senza aggiornamenti
automatici.

### Decisione
- Confrontare la versione installata con l’ultima **GitHub Release**, non con il
  branch `main` o i singoli commit.
- Pubblicare release solo da tag `v*.*.*` tramite un workflow GitHub Actions che
  verifica versione, test, build e smoke prima di creare la release.
- Controllare al massimo ogni sei ore; consentire un controllo manuale da
  Amministrazione.
- Supportare `MEMORA_UPDATE_REPO`, `MEMORA_UPDATE_CHECK_URL` e un token
  read-only opzionale `MEMORA_UPDATE_CHECK_TOKEN` per la fase privata.
- Mostrare le note e notificare il primo account Telegram attivo una volta per
  tag. Nessun aggiornamento automatico.

### Conseguenze
- Un push su `main` non genera mai un avviso di aggiornamento.
- Quando la repository diventa pubblica, l’endpoint GitHub predefinito funziona
  senza token.
- Lo script `update.sh` resta una milestone separata.

---
## ADR-065 — Ciclo di vita gestito dall’installer e restore prima dell’avvio
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Un backup senza restore verificato non è una vera soluzione di disaster
recovery. Memora ha anche bisogno di un’installazione Debian riproducibile e di
un aggiornamento sicuro per chi non lavora come sviluppatore.

### Decisione
- Fornire `install.sh` per Debian 13 + systemd con utente di servizio,
  `/opt/memora`, `/var/lib/memora`, `/etc/memora` e directory backup cifrata.
- Installare localmente il binario rclone ufficiale perché il pacchetto Debian
  può non includere il backend Mega.
- Offrire il restore in installazione e tramite CLI di emergenza; mai dalla UI
  attiva.
- Richiedere un backup locale pre-aggiornamento in `update.sh`; annullare o fare
  rollback se il backup o l’health check falliscono.
- Aggiornare solo da tag Git di release, non da ogni push su `main`.
- Preservare i file ambiente esistenti e non copiare segreti dal sorgente.

### Conseguenze
- I dati vanno ripristinati con il servizio fermo.
- Un checkout senza tag Git non può usare `update.sh`.
- Installer e updater sono operazioni shell privilegiate, non azioni web.

---
## ADR-066 — Monitoraggio locale con avvisi Telegram deduplicati
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
Backup, upload remoti e automazioni possono fallire in silenzio mentre nessuno
guarda l’amministrazione. Gli avvisi devono essere utili e non diventare rumore
ripetuto.

### Decisione
- Eseguire un monitor locale ogni 15 minuti, con controllo manuale da Sistema.
- Osservare spazio disco, età/fallimento backup, errore upload remoto e
  automazioni fallite.
- Conservare stato e impostazioni in `config/` con permessi `0600`.
- Notificare solo i nuovi avvisi attivi e un messaggio di rientro quando
  scompaiono.
- Inviare al primo account Telegram attivo; mantenere gli avvisi visibili nella
  UI se Telegram non è disponibile.
- Non avviare modelli, backup o aggiornamenti dal monitor.

### Conseguenze
- I guasti sono visibili senza tenere aperto il browser.
- Gli avvisi identici ripetuti vengono soppressi.
- Un host completamente offline richiede comunque monitoraggio esterno.

---
## ADR-067 — Export leggibile separato dal backup cifrato
**Data:** 2026-11-20
**Stato:** accepted

### Contesto
L’utente ha bisogno di portabilità e dati ispezionabili, mentre il backup resta
il meccanismo di disaster recovery con configurazione e segreti.

### Decisione
- Aggiungere un export `.tar.gz` con memoria Markdown, progetti, sessioni,
  agenti, automazioni, artefatti e allegati.
- Escludere configurazione, auth, credenziali provider, token MCP/Telegram e
  indice ricostruibile.
- Conservare gli ultimi cinque export ed esporre creazione/download/eliminazione
  in Sistema.
- Importare solo in una data directory vuota o durante l’installazione; mai unire
  dati in un’istanza attiva.
- Richiedere la riconfigurazione di provider e integrazioni dopo l’import.

### Conseguenze
- Gli export si possono ispezionare con strumenti standard.
- Non sono cifrati e contengono dati personali: l’operatore deve proteggerli.
- Il disaster recovery esatto resta il percorso backup/restore cifrato.

---
## ADR-068 — Telegram in ingresso come secondo client dello stesso agente
**Data:** 2026-11-26
**Stato:** accepted

### Contesto

Telegram oggi è solo in uscita: automazioni, monitoraggio e avvisi di
aggiornamento inviano messaggi, ma il bot non può ricevere una conversazione
normale. L’utente vuole continuare le stesse sessioni Memora da Telegram senza
mantenere un secondo assistente, una seconda memoria o un secondo archivio di
sessioni.

Sono state considerate tre architetture: un agente Telegram separato (scartato
perché duplica memoria e cronologia), la chiamata diretta ad `AgentService`
(scartata per i turni interattivi perché aggira coda, stato del turno e stream
SSE usati dalla web UI) e l’adattamento di Telegram a `TurnManager` (scelta).
Per il trasporto la scelta era tra long polling e webhook pubblico.

### Decisione

- Trattare Telegram come un client di Memora, non come un agente separato. I
turni in ingresso passano da `TurnManager` e `AgentService` e producono normali
sessioni Pi JSONL.
- Usare il long polling come default, senza porte pubbliche. Il webhook resta
un’opzione successiva ed esplicita per installazioni che espongono HTTPS.
- Mantenere una sessione attiva persistente per utente Telegram associato.
Comandi: `/new`, `/sessions`, `/switch`, `/current`, `/rename`, `/stop`.
Inizialmente solo chat private. Inviare gli artefatti PDF/Office del turno e
segnare il turno come letto dopo una consegna riuscita.
- Autorizzare gli ID numerici degli utenti tramite un codice di pairing monouso.
Salvare il codice hashato, con TTL di dieci minuti e limite dei tentativi
falliti per utente in memoria; non fidarsi degli username e non associare
automaticamente il primo mittente.
- Salvare lo stato non segreto del bridge in `config/telegram-inbound.json` con
permessi `0600`: allowlist, binding chat → sessione, offset degli update e
impostazioni. Non salvare mai testo dei messaggi o token del bot. I backup
cifrati includono il file; gli export leggibili escludono `config/`.
- Rendere l’offset monotono e deduplicare gli update per `update_id`. Il poller
in ingresso è l’unico consumatore di `getUpdates`; la scoperta delle chat legge
la cache del poller quando l’ingresso è attivo.
- Rispondere con il testo finale e l’indicatore di digitazione nella prima
milestone; la modifica progressiva dei messaggi arriva dopo. Rendere un
sottoinsieme HTML sicuro, dividere a 4.000 caratteri, convertire le tabelle GFM
in elenchi leggibili e allegare il Markdown completo quando servirebbero più di
tre blocchi. Ritentare le risposte `429` rispettando `retry_after` e con un
ritardo massimo. Non inviare il reasoning nascosto e non rispecchiare su
Telegram i turni nati dalla web UI, salvo scelta esplicita futura.
- Partire disabilitati per account e abilitare esplicitamente da Amministrazione.
Un solo processo Memora può fare polling su un token; un secondo processo riceve
`409 Conflict`, mostrato come errore amministrativo.
- Mettere in pausa il polling durante i backup, fermarlo prima dello shutdown
graceful e marcare i turni in corso come interrotti con un solo avviso dopo il
riavvio.

### Conseguenze

- Web e Telegram condividono sessioni, memoria, progetti e profili agente senza
uno store duplicato.
- La web UI può mostrare i turni nati da Telegram tramite lo stato dei turni e
l’infrastruttura SSE già esistenti.
- Telegram conserva i messaggi sui propri server; il canale non è cifrato
end-to-end da Memora. Gli update più vecchi della finestra di retention di
Telegram vanno persi mentre il bot è offline.
- Una sola istanza può fare polling su un determinato token; il polling
distribuito richiede un futuro meccanismo di coordinamento.
- Gruppi, topic, allegati in ingresso, streaming progressivo e modalità webhook
restano fasi successive.

---
## ADR-069 — Mirroring opt-in per chat dei turni web su Telegram
**Data:** 2026-11-26
**Stato:** accepted

### Contesto

Il bridge Telegram consegna già i turni nati da Telegram, ma un turno avviato
dalla web UI non viene inviato su Telegram. L’utente può iniziare una chat web
lunga e allontanarsi dal computer, aspettandosi la risposta su Telegram. Un
interruttore globale sarebbe rumoroso e manderebbe ogni risposta web sul
telefono; la scelta deve essere esplicita per singola chat.

### Decisione

- Aggiungere un’impostazione di condivisione per sessione, disattivata di
  default, esposta nel composer della chat accanto a Web e allegati.
- Salvare i target in `config/telegram-shares.json` (`0600`), non nel JSONL della
  sessione, così gli ID Telegram personali non finiscono negli export leggibili.
  I backup cifrati includono il file.
- Offrire due modalità: `answers` (default, solo la risposta finale
  dell’assistente) e `full` (anche il messaggio utente scritto nella web UI). Gli
  allegati web non vengono copiati su Telegram.
- Etichettare i turni con `source = web | telegram` in `TurnManager` ed esporre
  un observer di fine turno. Il mirror consegna solo i turni `web`; quelli
  Telegram restano di proprietà del bridge in ingresso. Questo evita duplicati e
  loop.
- Risolvere il target dal binding/allowlist Telegram esistente; il client non può
  inviare chat ID arbitrari. In modalità `full` la chat scelta diventa la
  sessione attiva Telegram, così le risposte tornano in questa chat.
- Inviare la risposta finale con il formatter esistente, il fallback Markdown per
  risposte lunghe e gli artefatti PDF/Office. Dopo una consegna riuscita marcare
  il turno come letto; in caso di errore salvare un `lastError` breve senza
  contenuto della conversazione.
- Serializzare le consegne per sessione e includere la coda del mirror
  nell’`isIdle` dei backup e nello shutdown graceful.
- Non aggiungere un interruttore globale, un avviso di avvio o retry/outbox in
  questa milestone.

### Conseguenze

- L’utente può ricevere esplicitamente le risposte web su Telegram senza cambiare
  il comportamento predefinito di ogni chat.
- Web e Telegram hanno percorsi di consegna separati ma condividono sessioni,
  cronologia e read state.
- La modalità completa cambia la sessione attiva Telegram; la UI deve dirlo
  esplicitamente.
- Un riavvio tra la fine del turno e la consegna Telegram può perdere la copia;
  la risposta autorevole resta nella web UI.
- Risposte e artefatti possono contenere dati personali e transitano su Telegram,
  quindi l’impostazione è opt-in e documentata.

---
## ADR-070 — I gruppi Telegram usano i forum topic come sessioni
**Data:** 2026-11-26
**Stato:** accepted

### Contesto

Un bot Telegram ha una sola chat privata per utente, quindi più sessioni Memora
non possono essere separate in una DM. I gruppi con forum topic offrono thread
nativi con nome, cronologia separata e link diretto. Sono adatti all’esigenza di
un’interfaccia veloce in cui ogni chat lunga è un topic distinto.

### Decisione

- Richiedere un supergruppo privato con Topics attivi, con solo il proprietario e
  il bot. Il bot deve essere amministratore con permesso di gestire i topic.
- Trattare il gruppo come progetto/workspace e ogni topic come sessione Memora.
  Il topic General è la sessione predefinita del gruppo.
- Lasciare invariato lo store dei binding DM. Aggiungere un
  `TelegramGroupStore` dedicato in `config/telegram-groups.json` (`0600`) per
  gruppi, sessione General, binding dei topic e default del gruppo. Non salvare
  testo dei messaggi o token.
- Usare codici di pairing con scope gruppo: un codice generato per un gruppo non
  può associare una DM privata e viceversa. Un codice gruppo autorizza il
  mittente solo nella allowlist del gruppo; non concede l’accesso alla DM
  privata. Il gruppo deve essere un forum; il bot deve essere amministratore con
  `can_manage_topics`.
- Rendere il trasporto Telegram thread-aware (`message_thread_id` per messaggi,
  documenti, modifiche e typing) e aggiungere i metodi per topic e gruppi.
- Mantenere la funzione opt-in e limitata a gruppi privati con un solo
  proprietario nella prima versione. Non supportare gruppi pubblici arbitrari o
  permessi multi-utente.
- Pianificare routing in ingresso e condivisione web come milestone separate
  sopra questa base.

### Conseguenze

- I topic sono la lista naturale delle sessioni: titolo, link e cronologia di un
  topic corrispondono a una sessione Memora.
- Il bridge DM e i flussi di condivisione restano invariati.
- Un membro del gruppo può leggere i messaggi del bot, quindi il gruppo deve
  essere privato e dedicato; il bot rifiuta i mittenti non autorizzati ma non può
  nascondere i messaggi agli altri membri.
- La privacy mode va disattivata per ricevere i messaggi normali nei topic,
  oppure ogni messaggio deve menzionare il bot. È accettabile solo in un gruppo
  privato dedicato.
- I permessi di amministratore del bot e i limiti dei topic sono dipendenze
  operative.

---
## ADR-071 — Routing dei forum in ingresso: General e una sessione per topic
**Data:** 2026-11-26
**Stato:** accepted

### Contesto

Le fondamenta dei gruppi di ADR-070 richiedono un routing deterministico.
Telegram non espone ai bot un catalogo completo dei topic: il bot apprende i
nomi dai messaggi di servizio o dal primo messaggio con `message_thread_id`.
General è speciale ed è la conversazione predefinita del gruppo.

### Decisione

- Usare General come sessione predefinita del gruppo, creata in modo lazy al
  primo messaggio o comando che la richiede.
- Collegare ogni topic secondario a una sola sessione Memora. Creare sessione e
  binding su `forum_topic_created` quando arriva il messaggio di servizio,
  oppure in modo lazy al primo messaggio se il servizio è stato perso.
- Creare un nuovo topic e una nuova sessione solo con `/new [titolo]` da
  General. Rifiutare `/new` dentro un topic secondario.
- Inviare risposte, typing, documenti, modifiche e conferme di stop con il
  `message_thread_id` di origine.
- Mantenere la allowlist del gruppo separata da quella delle DM. Il pairing del
  gruppo consuma un codice `group` e non concede mai l’accesso alla DM.
- Sincronizzare il titolo di un topic solo con `/rename`; le modifiche manuali
  del topic aggiornano il titolo nel registry ma non rinominano la sessione. I
  titoli automatici delle sessioni non sovrascrivono mai il titolo del topic.
- Usare `/sessions` per elencare General e i topic del gruppo, e `/switch N` per
  restituire il link al topic selezionato. Un topic resta un confine stabile di
  sessione; lo switch non lo ricollega silenziosamente.
- Validare al pairing che il gruppo sia un forum privato e che il bot sia
  amministratore con `can_manage_topics`; verificare che la privacy mode sia
  disattivata. Ogni turno riusa il normale `TurnManager` e il read state.

### Conseguenze

- Un gruppo può essere ricostruito dallo stato Telegram con binding lazy, senza
  un database dei titoli dei topic.
- Rinomine, eliminazioni e topic chiusi richiedono hardening separato; i
  binding obsoleti vengono puliti quando una sessione Memora viene eliminata.
- Il proprietario del gruppo deve mantenere il bot amministratore e la privacy
  mode disattivata.
- Il pannello amministrativo web elenca gruppi e topic, ma il contenuto delle
  sessioni resta nella web UI/storage delle sessioni, non nel registry.

---
## ADR-072 — Progetto per topic con default del gruppo
**Data:** 2026-11-26
**Stato:** accepted

### Contesto

Un forum Telegram ha una lista piatta di topic. Un gruppo può rappresentare un
singolo progetto oppure ospitare sessioni di progetti diversi. Il progetto
appartiene alla sessione, non a una gerarchia di topic Telegram. Chi vuole una
separazione visiva può comunque creare un gruppo per progetto.

### Decisione

- Il gruppo resta l’ambito del progetto predefinito. General e i nuovi topic
  ereditano `defaultProjectId` (`??` default dell’account inbound).
- Salvare il `projectId` risolto su ogni topic secondario, non solo sul gruppo.
  `/new <id-progetto> <titolo>` crea un topic in un altro progetto. I topic
  manuali usano il default del gruppo.
- Il progetto di una sessione è immutabile. Cambiare il default del gruppo o il
  progetto di un topic vale solo per le nuove sessioni; non sposta mai una
  sessione esistente.
- Il prefisso opzionale `[Nome progetto]` è solo presentazione. La fonte di
  verità resta `projectId`.
- Aggiungere un flag per gruppo `showProjectInTopicTitle`, attivo per i gruppi
  appena associati e disattivo per quelli migrati. Vale per i nuovi topic e per
  `/rename`; i topic esistenti si aggiornano solo con l’azione esplicita
  **Riallinea titoli e icone**.
- General non ha mai il prefisso. La lunghezza rispetta il limite Telegram di 128
  caratteri; il titolo base resta salvato senza prefisso.
- Le modifiche manuali del titolo rimuovono il prefisso noto e aggiornano il
  titolo base, ma non cambiano il progetto. La rinomina di un progetto richiede
  un riallineamento dei titoli.
- Restano supportati più gruppi per account Telegram; ognuno può avere progetto
  predefinito e impostazione del prefisso diversi.

### Conseguenze

- Un gruppo può ospitare sessioni di più progetti senza inventare gerarchie
  Telegram non supportate.
- Chi preferisce la separazione stretta può usare un gruppo per progetto e
  disattivare il prefisso.
- Il titolo non è autorevole; UI e comandi devono mostrare il progetto dai
  metadata.
- I topic creati prima di questa modifica possono non avere un progetto salvato;
  vengono recuperati dal progetto della sessione all’avvio quando possibile,
  altrimenti usano il default del gruppo.
- Spostare una sessione in un altro progetto richiede una nuova sessione.

---
## ADR-073 — Menu comandi del gruppo e aiuto contestuale
**Data:** 2026-11-26
**Stato:** accepted

### Contesto

I forum topic condividono la stessa chat Telegram ma hanno contesti diversi. Il
menu comandi nativo di Telegram supporta scope per chat private, tutti i gruppi o
una chat specifica, ma non ha uno scope per un topic. Gli utenti devono comunque
scoprire i comandi e capire la differenza tra General e topic.

### Decisione

- Registrare un menu comandi nativo con `setMyCommands` e scope
  `all_group_chats`. Contiene descrizioni brevi per `/help`, `/commands`,
  `/projects`, `/new`, `/sessions`, `/switch`, `/current`, `/rename`, `/stop`,
  `/status`, `/ping` e `/start`.
- Accettare `/help` e `/commands` in General e nei topic secondari. La risposta
  viene inviata nel thread di origine e riporta topic, progetto, sessione,
  progetto predefinito e stato del prefisso.
- Spiegare nell’aiuto che `/new` è disponibile solo da General e che `/switch`
  apre il link di un topic; non fingere che il menu sia per-topic.
- Non implementare menu inline con callback in questa milestone. Richiedono
  autorizzazione dei callback, stato e metodi API aggiuntivi senza migliorare la
  scoperta di base.

### Conseguenze

- Tutti i topic di un gruppo vedono lo stesso menu breve; l’aiuto dettagliato è
  contestuale.
- Il menu viene aggiornato all’avvio del poller di un account Telegram e dopo il
  pairing del gruppo.
- Se `setMyCommands` fallisce, il bot registra l’errore ma continua a servire i
  messaggi; `/help` resta disponibile.
- Una futura tastiera inline può essere aggiunta senza cambiare la semantica dei
  comandi.

---
## ADR-074 — Icona a spunta predefinita per i topic forum
**Data:** 2026-11-26
**Stato:** accepted

### Contesto

Telegram assegna ai topic forum un’icona predefinita (la nuvola mostrata dai
client). Il prefisso progetto è testo e non può sostituire l’icona. Gli utenti
hanno chiesto un’icona più gradevole e coerente su tutti i topic secondari.

### Decisione

- Interrogare `getForumTopicIconStickers` per l’account e scegliere una spunta
  custom emoji quando disponibile, memorizzando l’ID per account.
- Applicare l’icona alla creazione dei topic del bot, al collegamento di un topic
  creato manualmente, a `/rename` e all’azione esplicita **Riallinea titoli e
  icone**.
- Applicarla solo ai topic secondari; General mantiene l’icona nativa.
- Lasciare invariati il prefisso progetto e il relativo toggle per gruppo.
- Se l’elenco icone o la spunta non sono disponibili, mantenere l’icona
  predefinita di Telegram e registrare la condizione; le operazioni sui topic
  continuano normalmente.
- Non salvare metadata dell’icona nel registry dei gruppi. Telegram è la fonte
  di visualizzazione; un riallineamento successivo riapplica l’icona predefinita.

### Conseguenze

- Ogni topic gestito dal bot riceve la stessa icona a spunta, salvo indisponibilità
  da parte di Telegram.
- I topic esistenti richiedono un riallineamento esplicito dopo la modifica; i
  topic nuovi e rinominati la ricevono automaticamente.
- L’icona è solo presentazione e non cambia progetto o permessi.
- Un cambio di token/account azzera l’ID icona memorizzato.

---
## ADR-075 — Profilo agente per topic e sintassi /new opzionale
**Data:** 2026-11-26
**Stato:** accepted

### Contesto

Il progetto è già selezionabile per topic. I profili agente vengono fissati alla
creazione della sessione, quindi sceglierli dopo non cambierebbe il contesto già
avviato. Serve un modo compatto per scegliere entrambi senza menu callback.

### Decisione

- Salvare `agentProfileId` su ogni topic secondario, risolto con:
  `override del topic ?? default del gruppo ?? default dell’account inbound`.
- Usare il profilo risolto alla creazione della sessione. Non può essere cambiato
  dopo l’avvio: per cambiarlo serve un nuovo topic/sessione.
- Estendere `/new` in General con prefissi opzionali:
  `/new *<id-progetto> [agente] <titolo>`.
  `*` identifica il progetto; `[agente]` accetta ID o nome del profilo
  case-insensitive, anche con spazi. Entrambi sono opzionali; segue il titolo.
- Aggiungere `/agents` per elencare ID/nomi e includerlo nel menu comandi nativo.
- I topic manuali usano i default del gruppo. I topic esistenti vengono recuperati
  dai metadata della sessione all’avvio, quando possibile.
- Progetto/agente non validi rifiutano il comando con una spiegazione; non
  vengono creati topic o sessioni.
- La selezione agente è metadata nel registry del gruppo; il profilo autorevole
  resta applicato dall’AgentService alla creazione della sessione.

### Conseguenze

- Un topic può scegliere progetto e agente indipendentemente dai default del
  gruppo.
- Il comando resta leggibile senza tastiere inline o stato callback.
- Progetto e agente sono immutabili per sessione, coerentemente con il modello.
- `/agents` e `/projects` espongono gli ID necessari alla sintassi.
- Per i topic manuali gli override richiedono la creazione con `/new`.

---
## ADR-076 — Disponibilità dei topic e sync titoli/icone limitato
**Data:** 2026-11-27
**Stato:** accepted

### Contesto

Un topic forum Telegram può essere chiuso, riaperto o eliminato. Un topic chiuso
di solito è leggibile ma non scrivibile; un thread eliminato può far fallire
invii e modifiche successivi. Un riallineamento massivo di titoli/icone può anche
incontrare i rate limit di Telegram e non deve nascondere quale topic ha fallito.

### Decisione

- Salvare uno stato opzionale del topic (`open`, `closed`, `deleted`) nel registry
  del gruppo. Stato assente = aperto per i topic esistenti.
- Gestire i messaggi di servizio `forum_topic_closed` e `forum_topic_reopened` e
  aggiornare lo stato senza eliminare la sessione Memora.
- Rilevare gli errori `TOPIC_CLOSED` e `message thread not found` durante invio,
  modifica e sync. Marcare il topic chiuso/eliminato e non considerarlo più
  scrivibile.
- Alla transizione a eliminato, inviare un solo avviso in General: la sessione
  resta nella web UI e l’utente può creare un nuovo topic con `/new`.
- Restituire un risultato di sync per topic con `updated`, `failed`, `closed`,
  `deleted` ed errori per singolo elemento. I topic eliminati vengono saltati,
  non ritentati.
- Aggiungere una pausa configurabile (250 ms di default) tra le richieste di
  modifica; il client Telegram ritenta già le risposte `429`.
- Mostrare lo stato chiuso/eliminato nella lista topic amministrativa; `/sessions`
  mostra i topic chiusi ed esclude quelli eliminati.
- Non ricreare automaticamente un topic eliminato; l’utente mantiene il controllo
  del nuovo titolo e della posizione.

### Conseguenze

- Chiudere e riaprire un topic mantiene la stessa sessione Memora.
- Un topic eliminato non genera una serie infinita di invii falliti.
- Il sync massivo è più lento ma sicuro; la UI riporta esattamente i topic
  falliti.
- La ricreazione è esplicita e perde il vecchio thread Telegram, mentre la
  sessione Memora resta intatta.

---
## ADR-077 — Le sessioni archiviate bloccano i turni Telegram invece di essere sostituite
**Data:** 2026-11-27
**Stato:** accepted

### Contesto

Telegram sostituiva automaticamente una sessione associata archiviata o mancante
con una nuova sessione. Dal punto di vista dell’utente, archiviare una chat nella
web UI non impediva alla DM o al topic Telegram di accettare nuovi messaggi.

### Decisione

- Quando la sessione associata è archiviata o non esiste più, non creare una
  sessione sostitutiva in modo implicito.
- Rispondere con un’istruzione esplicita:
  - DM: usa `/new` o ripristina la sessione dalla web UI;
  - topic del gruppo: crea un nuovo topic con `/new` da General o ripristina la
    sessione;
  - General: ripristina la sessione; da General è comunque possibile creare un
    nuovo topic.
- Mantenere il binding esistente, così l’utente può ripristinare la stessa
  sessione dalla web UI e continuare nella stessa destinazione Telegram.
- `/new` resta il modo esplicito per creare una nuova sessione DM o un nuovo
  topic di gruppo.
- Eliminando una sessione dalla web UI, i topic e General collegati vengono marcati
  non disponibili invece di rimuovere il binding e permettere una sostituzione
  nascosta.
- I topic Telegram eliminati sono un caso separato: vengono rilevati e rimossi da
  `/sessions`; la sessione Memora resta disponibile nella web UI.

### Conseguenze

- Archiviare una chat web ha ora un effetto immediato e comprensibile su Telegram.
- Non vengono create sessioni nascoste dopo archivio/eliminazione.
- L’utente deve creare esplicitamente una nuova sessione/topic dopo un archivio,
  oppure ripristinare la sessione dalla web UI.
- Un binding con sessione mancante si ripara ripristinando la sessione o creando
  un nuovo topic/sessione.

---
## ADR-078 — Provider chat multipli e endpoint locale sperimentale

**Data:** 2026-12-03
**Stato:** accepted

### Contesto

Memora era limitata a OpenRouter e OpenCode Go. Gli utenti devono poter
riutilizzare account OpenAI/Anthropic e, in alcuni casi, un server di modelli
locale. Il maintainer non può validare il percorso locale senza hardware per
modelli locali, e il codice specifico dei provider non deve duplicare il catalogo
di Pi né trasformare Memora in un proxy.

### Decisione

- Mantenere `ProviderId` come fonte unica condivisa e aggiungere `openai`,
  `anthropic` e `local`. I provider chat e quelli del Curator sono insiemi di
  capability separati; il Curator resta solo OpenRouter/OpenCode Go.
- OpenAI e Anthropic usano i cataloghi nativi di Pi e il secret store locale di
  Memora. Non viene introdotto un loop di richieste specifico per provider.
- Il provider locale è rappresentato dal file `models.json` di Pi in
  `$MEMORA_DATA_DIR/.pi/models.json`. Memora non copia né fa proxy della
  configurazione dell’endpoint.
- Amministrazione → Modelli espone un editor del provider locale. Scrive il file
  atomicamente con permessi `0600`, valida base URL HTTP(S) e ID dei modelli e
  preserva gli altri provider e i campi locali sconosciuti.
- Il provider locale è esplicitamente **sperimentale** finché non arrivano
  validazioni reali con Ollama, LM Studio o un gateway. Viene aperto al test
  della community invece di essere presentato come completamente verificato.
- In questa milestone non vengono aggiunti fallback automatico né capability
  matrix. La scelta del provider resta esplicita per chat, progetto e
  automazione.

### Conseguenze

- Le credenziali OpenAI/Anthropic restano nell’environment o nel secret store e
  non vengono mai restituite dalle API.
- Gli endpoint locali senza autenticazione possono essere usati senza segreto;
  quelli autenticati usano `LOCAL_API_KEY` o il secret store.
- Un `models.json` malformato o parzialmente sconosciuto non viene sostituito
  silenziosamente dall’editor.
- I contributor possono testare il percorso locale senza un LLM locale del
  maintainer.
- Curator, fallback e selezione dei modelli basata sulle capability restano
  lavoro futuro.

---
## ADR-079 — Bot dell’ufficio su Pi Coding Agent, esecuzione manuale prima
**Data:** 2026-12-03
**Stato:** accepted

### Contesto

Memora ha già profili agente per la chat, automazioni pianificate e trasporto
Telegram, ma non un’identità persistente che possieda lavoro, impostazioni e
artefatti. La visione dell’ufficio richiede bot ispezionabili, configurabili e
assegnabili a task senza introdurre un secondo runtime agentico. Pi Durable è
concettualmente vicino, ma il README lo dichiara sperimentale e l’API può
cambiare senza preavviso.

### Decisione

- Aggiungere un dominio Office file-based in `$MEMORA_DATA_DIR/office/`, con un
  roster globale e task con scope di progetto. I profili agente restano
  persona/competenze; i bot sono identità runtime con modello, missione, tool,
  limiti e artefatti propri.
- Eseguire i task Office tramite l’`AgentService` esistente di Pi Coding Agent.
  Memora fornisce orchestrazione, persistenza, stato dei task e UI; non duplica
  il loop agentico di Pi.
- Pubblicare prima l’esecuzione manuale dei task. Il loop di orchestrazione del
  Project Manager, i gate di approvazione, i trigger persistenti e la chat PM
  sono milestone separate.
- Ogni task ha obiettivo, criteri di accettazione opzionali, scope di progetto,
  contatore dei tentativi e ID sessione. Le sessioni dei task specialistici
  vengono conservate per poter ispezionare chat, ragionamento e artefatti.
- Un bot può specificare provider/modello/reasoning e accesso web. Le
  impostazioni MCP e le policy di approvazione vengono salvate ora e applicate
  dai runner successivi.
- L’interfaccia Telegram solo-PM è un obiettivo di prodotto, non parte di questo
  primo slice. Gli specialisti restano silenziosi; l’utente interagisce prima
  con il PM nella web UI.
- Non aggiungere `@earendil-works/pi-durable` al grafo delle dipendenze della
  release. Valutarlo in uno spike isolato per task durevoli, signal e recovery
  dopo crash; una migrazione richiede un nuovo ADR.

### Conseguenze

- Il primo slice Office è utilizzabile senza codice specifico per provider né un
  secondo formato di sessione.
- I task manuali rendono concreti impostazioni, stato e ispezione degli artefatti
  prima dell’autonomia.
- La UI può mostrare la sessione del task nella chat esistente, incluso il
  reasoning e gli artefatti.
- Pianificazione PM, cicli di revisione, approvazioni, trigger email/webhook e
  assunzioni restano esplicitamente incompleti e non devono essere presentati
  come disponibili.
- Lo store Office è il confine di migrazione per un futuro runtime durevole.

---
## ADR-080 — Sessione Project Manager e tool Office
**Data:** 2026-12-03
**Stato:** accepted

### Contesto

I task Office manuali hanno validato runner e workspace, ma l’utente doveva
ancora creare e avviare ogni task dalla UI. Il passo successivo è una
conversazione dedicata del Project Manager che possa ispezionare il roster,
creare task specialistici, avviarli e attenderne i risultati. Il PM deve restare
una normale sessione Pi Coding Agent con un profilo dedicato, non un secondo
agent loop.

### Decisione

- Aggiungere un profilo agente seed `project-manager`. Il suo prompt definisce
  pianificazione, delega, verifica e limiti del ruolo PM.
- Il bot PM dell’ufficio referenzia quel profilo nelle nuove installazioni. Gli
  stati Office esistenti senza profilo usano lo stesso profilo come fallback
  quando viene creata la sessione PM.
- Persistere l’ID della conversazione PM in
  `$MEMORA_DATA_DIR/office/state.json` ed esporre
  `POST /api/office/pm/session`: riprende la sessione se possibile, la ricrea se
  non esiste più.
- Registrare i tool Office solo per le sessioni che usano il profilo PM e solo
  quando il server fornisce un `OfficeHost`. Tool:
  - `office_list_bots`;
  - `office_list_projects`;
  - `office_list_tasks`;
  - `office_get_task`;
  - `office_create_task`;
  - `office_start_task`;
  - `office_wait_task`.
- I tool usano lo store e il runner Office esistenti tramite l’interfaccia host.
  Il server valida lo scope di progetto prima di creare un task. Il PM non può
  modificare impostazioni, permessi o configurazione dei bot tramite questi
  tool.
- `office_wait_task` è limitato e restituisce lo stato terminale reale. Un
  timeout viene riportato al PM; il PM non deve inventare un risultato.
- La conversazione PM è l’unica chat Office user-facing di questa milestone.
  Chat Telegram degli specialisti e ciclo automatico di accettazione/revisione
  restano lavoro futuro.

### Conseguenze

- Il PM può orchestrare un task reale end-to-end da una sola chat, mentre il
  lavoro specialistico resta nelle sessioni Pi.
- I tool Office non sono disponibili nelle chat normali o nelle sessioni dei
  task specialistici.
- Il profilo PM è un normale profilo agente e può essere ispezionato o
  modificato in Amministrazione; modificarlo cambia le sessioni PM future.
- I tool PM sono sincroni: un task lungo può tenere aperto un turno del PM. Il
  timeout di attesa è esplicito e il task sottostante continua.
- Gate di approvazione e un verificatore deterministico sono ancora necessari
  prima di considerare sicure azioni esterne autonome.

---
## ADR-081 — Gate di approvazione dei task e tentativi limitati
**Data:** 2026-12-03
**Stato:** accepted

### Contesto

Un bot può produrre un risultato tecnicamente completo ma che richiede comunque
una decisione umana. Sentinel è configurato intenzionalmente con
`approvalPolicy: always`. Senza uno stato di attesa, il task verrebbe marcato
completato prima della revisione. Retry ripetuti potrebbero inoltre aggirare il
limite di tentativi configurato.

### Decisione

- Aggiungere `waiting_approval` e `rejected` al ciclo di vita del task.
- Un task nasce con `approvalRequired` quando richiesto esplicitamente o quando
  la policy del bot è `always`.
- In caso di esecuzione riuscita, il runner salva output e artefatti e porta il
  task in `waiting_approval` invece di `completed` quando serve approvazione.
- Approvazione e rifiuto sono azioni API esplicite:
  - approva → `completed`, approval `approved`;
  - rifiuta → `rejected`, approval `rejected`, con nota opzionale.
- La UI Office mostra Approva/Rifiuta sui task in attesa e il riepilogo mostra
  le approvazioni pendenti.
- `OfficeStore.startTask` rifiuta i task oltre `maxAttempts` e quelli in
  `waiting_approval`, `completed`, `cancelled` o `rejected`.
- Il PM vede lo stato delle approvazioni tramite `office_get_task` e
  `office_wait_task`, ma non può approvare un proprio task. L’approvazione resta
  un’azione dell’utente.

### Conseguenze

- I bot sensibili si fermano in modo visibile prima del completamento.
- I tentativi non possono crescere senza limite.
- L’approvazione attualmente riguarda il completamento del task, non una singola
  azione esterna; un futuro gate per azione dovrà registrare payload e scope.
- Un task rifiutato conserva output e sessione per l’ispezione.
- Pulsanti Telegram e inbox delle approvazioni restano lavoro futuro.

---
## ADR-082 — Una chat per esecuzione, chat PM per l’orchestrazione
**Data:** 2026-12-03
**Stato:** accepted

### Contesto

I primi test Office hanno mostrato tre problemi d’uso: la chat del task era
raggiungibile solo dopo il completamento, il form dei task invitava ad assegnare
lavoro al manager e l’approvazione mostrava HTML grezzo invece del deliverable.
Il bot PM nei dati Office esistenti inoltre non aveva il nuovo profilo, quindi un
task PM non riceveva i tool Office.

### Decisione

- Uno specialista possiede una sessione Pi separata per ogni task, e il task è
  l’unità di lavoro. L’ID sessione viene salvato subito dopo la creazione, così
  la chat del task si può aprire mentre il task è ancora in esecuzione. Una chat
  per task è intenzionale: lega reasoning, artefatti e verifica a una singola
  esecuzione.
- Il Project Manager non è più selezionabile come assegnatario nell’Office. Il PM
  ha una chat persistente dedicata e delega agli specialisti. I task PM esistenti
  restano leggibili, ma il nuovo lavoro passa dalla chat PM.
- Migrare i bot PM esistenti al profilo `project-manager` al caricamento dello
  store. Il profilo abilita i tool Office e il prompt di orchestrazione.
- Su un task in attesa di approvazione mostrare prima una spiegazione breve e
  l’anteprima/link degli artefatti. L’output grezzo va in una sezione “output
  tecnico” chiusa, così HTML/CSS non viene scambiato per il deliverable.
- I link agli artefatti restano la fonte diretta per ispezione/download; la chat
  del task espone gli artefatti live mentre il task è in esecuzione.

### Conseguenze

- La chat del task si può aprire prima del completamento e mostra il worklog
  reale.
- Gli specialisti non hanno ancora una chat continua unica; la continuità deriva
  da missione e memoria di progetto, non dalla mescolanza di task diversi.
- Il form PM non produce più esecuzioni ambigue.
- I task PM esistenti conservano la cronologia ma possono non avere i tool
  Office.
- L’approvazione è più comprensibile ma resta a livello di task, non di singola
  azione.

---
## ADR-083 — Console Office, orchestrazione solo PM e chat confinate nei task
**Data:** 2026-12-03
**Stato:** accepted

### Contesto

La prima UI Office mescolava roster, impostazioni, task e chat in una sola
pagina. L’utente poteva assegnare task direttamente al PM e le sessioni dei task
specialistici comparivano nella sidebar normale. L’approvazione era solo
binaria. Il prodotto ha bisogno di un modello operativo più chiaro prima di
aggiungere Telegram.

### Decisione

- Rendere l’Ufficio una console con tre schede: **Regia**, **Task** e
  **Specialisti**. Le impostazioni PM si aprono dall’header della Regia; quelle
  degli specialisti dall’ingranaggio della card.
- Il PM è l’unico creatore/orchestratore dei task. Il form manuale viene rimosso
  dalla UI Office. Il PM legge i task chiusi, verifica i risultati e può creare
  un task di revisione per lo stesso specialista.
- Ogni task ha la propria sessione Pi. Le sessioni dei task e le chat dirette
  degli specialisti vengono filtrate dalla sidebar normale e restano confinate
  nell’Ufficio. Task e progetti diversi non condividono la conversazione dello
  specialista.
- Il Kanban va da sinistra a destra:
  `In coda → In corso → In attesa di approvazione → Conclusi`.
- L’approvazione ha tre esiti:
  - Approva: completato;
  - Rifiuta con motivazione opzionale: il task originale diventa
    `revision_requested`, viene creato un task di revisione collegato e il PM
    viene avvisato per riprendere l’orchestrazione;
  - Chiudi: chiuso senza ulteriore revisione.
- Una notifica risveglia il PM quando serve un’approvazione. Un rifiuto comunica
  al PM quale revisione è stata creata.
- Il PM può pubblicare una sola chat di risultato per richiesta tramite
  `office_publish_result`. Senza progetto selezionato il risultato resta nella
  Regia. Le chat degli specialisti non diventano mai chat di risultato del
  progetto.
- Una chat diretta con uno specialista è una sessione Office separata; non è un
  task e non condivide contesto tra task.

### Conseguenze

- L’Ufficio ha un’unica porta d’ingresso: il PM.
- Il lavoro degli specialisti resta verificabile e isolato; le chat di risultato
  contengono la sintesi del PM e i riferimenti agli artefatti, non il worklog
  grezzo.
- Il rifiuto è correttivo, non distruttivo; la chiusura è esplicita.
- Le notifiche di approvazione usano la sessione agente esistente e il polling
  della Regia; una futura integrazione con TurnManager potrà unificare streaming
  e concorrenza.
- Gli artefatti sono referenziati nella sintesi pubblicata; la copia dei file
  nella sessione di risultato resta lavoro futuro.

---
## ADR-084 — Contesto progetto per turno nella sessione PM globale
**Data:** 2026-12-03
**Stato:** accepted

### Contesto

Il PM è una conversazione globale unica, ma memoria, fonti e prompt di progetto
sono risolti dal progetto a livello di sessione. Una sessione PM creata senza
progetto recupera quindi solo la memoria globale, anche quando il selettore
della Regia punta a un progetto. Aggiungere toggle contesto/MCP alla sessione PM
peggiorerebbe la situazione perché si applicherebbero a tutti i progetti.

### Decisione

- Mantenere una sola sessione PM globale. Il progetto attivo è una selezione a
  livello Ufficio nella barra progetti sinistra, non una mutazione della
  sessione.
- Aggiungere un `projectId` opzionale al turno web. `TurnManager` lo trasporta in
  `TurnInfo` e `AgentService.sendMessage` lo applica solo a quel turno: prompt di
  progetto, memoria, fonti e retrieval con scope di progetto. Il progetto
  persistito nella sessione resta invariato.
- Passare il progetto attivo dalla Regia a ogni turno del PM. Senza progetto il
  turno usa solo la memoria globale.
- Rimuovere i controlli contesto e MCP dalla stanza PM. Le proprietà del progetto
  sono mostrate in sola lettura nella barra sinistra e modificate dalla pagina
  impostazioni progetto esistente.
- Nascondere il toggle web nella Regia e nelle chat dei task. La ricerca web resta
  una capability dello specialista, configurata sul bot; il PM non fa ricerca web.
- Mantenere il selettore progetto come unica fonte di verità; il composer mostra
  solo il contesto attivo.

### Conseguenze

- Cambiare progetto nell’Ufficio cambia il contesto del turno PM successivo senza
  creare una nuova sessione PM.
- Il retrieval con scope di progetto è ora corretto per una conversazione PM
  globale.
- Il PM non può applicare per errore a un altro progetto una scelta di contesto o
  MCP della sessione.
- Le chat dirette degli specialisti possono usare il proprio contesto di
  progetto; le chat dei task ereditano il progetto del task.
- L’API dei turni e il TurnInfo persistito hanno un project ID opzionale; i turni
  precedenti restano validi.

---
## ADR-085 — Raggruppamento richieste, note di handoff e promozione artefatti
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

Una richiesta al PM può richiedere più task specialistici e file finali. Il primo
runner Office manteneva isolate le sessioni dei task, ma non aveva
raggruppamento per richiesta, documento di passaggio tra task, destinazione degli
artefatti nel progetto e un solo slot per artefatti differiti, con rischio di
perdita dei file.

### Decisione

- Aggiungere metadati opzionali al task graph: `requestId`, `parentTaskId`,
  `dependsOn`, `inputRefs`, `noteRequired`, `notePath`. I task possono essere
  raggruppati e avviati solo dopo il completamento delle dipendenze. Una
  richiesta è limitata a 20 task attivi.
- Un task che deve alimentare un task successivo produce una nota Markdown in
  `projects/<project-id>/files/notes/<requestId>/<taskId>-<bot>.md`. La nota non
  viene indicizzata e resta visibile nei file di progetto.
- I deliverable finali vengono promossi in
  `projects/<project-id>/artifacts/<requestId>/<taskId>/<filename>`. La cartella
  è visibile nei file di progetto; l’artefatto di sessione resta il record
  sorgente.
- Gli `inputRefs` vengono risolti dal runner e il loro contenuto è incluso nel
  prompt del task specialistico. Questo evita di condividere l’intero transcript
  di uno specialista con il bot successivo.
- Sostituire il singolo slot per artefatti differiti con una coda, così più
  richieste PDF/DOCX/XLSX/PPTX nello stesso turno non vengono sovrascritte.
- Lo snapshot Office espone il progresso per richiesta
  (`completed/total`, running, waiting approval, failed) e la vista Task mostra
  una barra di avanzamento.
- Il PM può creare task raggruppati con `requestId`, dipendenze e input
  reference. PM worker event-driven, approvazione per richiesta e copia degli
  artefatti nella chat di risultato restano lavoro futuro.

### Conseguenze

- Scout può consegnare una nota di ricerca a più task Scribe senza esporre la
  propria conversazione completa.
- I file finali sono conservati nel progetto, non dispersi nella sessione del
  task.
- Il progresso della richiesta deriva dai task, non viene inventato dal modello.
- Il PM usa ancora `office_wait_task`; il prossimo milestone lo sostituisce con
  una coda eventi e turni PM brevi.
- Le note restano snapshot immutabili del task; gli aggiornamenti di
  decisione/revisione aggiungeranno una nuova nota o un sidecar in futuro.

---
## ADR-086 — Coda eventi Office durevole e risvegli PM brevi
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

Il PM usava ancora `office_wait_task`, tenendo aperto un turno di chat per tutta
la durata di un task. Questo bloccava la conversazione, rendeva fragili i task
lunghi e faceva dipendere il fan-out (una ricerca → più PDF) da un unico turno
lungo.

### Decisione

- Aggiungere una coda eventi Office persistente in
  `$MEMORA_DATA_DIR/office/events.json`. Gli eventi sono deduplicati per task/tipo
  e registrano tentativi, stato ed errori.
- Il runner Office emette eventi `task.completed`, `task.failed`,
  `task.timeout` e `task.waiting_approval`. Le azioni di approvazione, revisione e
  chiusura accodano `task.approved`, `task.revision_requested` e `task.closed`.
- Aggiungere un `OfficeWorker` seriale. Rivendica un evento, garantisce la
  sessione PM, avvia un turno PM breve tramite `TurnManager` e attende quel
  turno. Il PM riceve stato del task, percorso nota, artefatti, progresso della
  richiesta e istruzioni esplicite per creare task figli o pubblicare il
  risultato.
- Il worker non processa mai due eventi in parallelo. Se è attivo un turno PM
  dell’utente, il turno evento viene accodato da TurnManager.
- Il PM viene istruito a non usare `office_wait_task` nel flusso normale. Il tool
  resta disponibile per debug esplicito.
- Dipendenze, raggruppamento richieste, note di handoff e promozione artefatti
  sono già nel layer task graph; il worker li usa per orchestrare il fan-out.
- Il progresso milestone è esposto dal riepilogo richiesta e incluso nei prompt
  evento. La barra richieste della UI resta la fonte deterministica.

### Conseguenze

- La chat PM è libera mentre gli specialisti lavorano; si risveglia per turni
  decisionali limitati.
- Un crash lascia eventi pendenti recuperabili; gli eventi in processing tornano
  pending al load.
- Il fan-out è guidato dal modello tramite prompt PM, non da uno splitter rigido.
  Task graph e `requestId` limitano il lavoro.
- Turni evento e turni PM utente condividono la stessa sessione e sono
  serializzati da TurnManager.
- La pubblicazione del risultato resta un tool PM; la copia degli artefatti
  nella chat di risultato è lavoro futuro.

---
## ADR-087 — Checklist operative e chat task pulita
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

Il PM può assegnare a un task un elenco di passaggi richiesti. Il prompt del task
veniva inviato come normale messaggio utente, quindi la chat mostrava l’intera
missione e le regole interne. Anche il Kanban mostrava solo il titolo, non la
checklist operativa.

### Decisione

- Aggiungere `subtasks: OfficeSubtask[]` al task (`pending`, `in_progress`,
  `completed`). I task creati dal PM possono ricevere una checklist; gli ID
  vengono generati se omessi.
- Registrare `office_update_subtask` solo nelle sessioni specialistiche con un
  Office task ID. Lo specialista aggiorna la checklist mentre lavora; il tool
  scrive tramite l’Office host.
- Spostare missione e regole del bot in un system prompt aggiunto alla sessione
  del task. Il messaggio utente visibile contiene solo obiettivo, criteri,
  checklist e input di handoff.
- Filtrare l’envelope interno del task dal transcript della chat. L’header della
  chat mostra obiettivo e checklist live; la Chat sottostante mostra solo i
  messaggi di lavoro visibili, reasoning e artefatti.
- Mostrare la checklist nelle card Kanban e nell’inbox approvazioni con
  progresso compatto e stato per voce.
- La checklist è stato operativo, non un nuovo task graph: i task figli restano
  l’unità di delega e le colonne Kanban.

### Conseguenze

- L’utente vede cosa sta facendo lo specialista senza leggere il prompt della
  personalità.
- Kanban e chat del task condividono lo stesso stato della checklist.
- Un modello che dimentica di chiamare il tool lascia voci pendenti; il PM può
  comunque ispezionare task e output.
- Lo stato dei subtask è persistito nel JSON del task e sopravvive ai riavvii.
- L’envelope del prompt resta nel transcript Pi per audit; viene solo nascosto
  nella chat Office del task.

---
## ADR-088 — Sessioni PM per progetto e consegne strutturate
**Data:** 2026-12-04
**Stato:** accepted
**Supera:** la parte di ADR-084 sul contesto progetto per turno

### Contesto

La sessione PM globale riceveva il progetto attivo solo come override del
singolo turno. La sessione non aveva un progetto, quindi compariva in “Senza
progetto” e poteva conservare il contesto del progetto precedente. Un selettore
progetto dentro un’unica lunga conversazione rendeva ambiguo il confine di task,
approvazioni ed eventi.

Inoltre il PM pubblicava i risultati come normali chat: difficili da distinguere
dalle conversazioni e inadatte a trasportare una relazione strutturata, l’elenco
degli artefatti e i riferimenti ai task.

### Decisione

- Mantenere una **Regia globale** senza progetto per le domande di portfolio.
- Creare **una sessione PM per progetto**, con il progetto fissato alla creazione.
  La chat del PM di progetto è visibile solo nell’Ufficio, mai nella sidebar
  normale del progetto.
- Salvare la mappa in `office/state.json` (`pmProjectSessions`). Al resume,
  ricostruire lo scope dal profilo PM e dal `projectId` persistito.
- Applicare lo scope nei tool del PM, non solo nel prompt: list/get/create/start/
  wait/publish filtrano o rifiutano tutto ciò che è fuori dal progetto.
- Instradare i risvegli del worker eventi alla sessione PM del progetto. Un task
  con progetto non risveglia mai il PM globale.
- Sostituire le chat di risultato con `OfficeDelivery`: una consegna per richiesta
  di progetto, aggiornata per `(projectId, requestId)`. Contiene la relazione del
  PM, i riferimenti agli artefatti, gli ID dei task e i percorsi delle note di
  handoff in `office/deliveries.json`.
- Mostrare le consegne in una sezione della sidebar del progetto e in una pagina
  dedicata. Gli artefatti restano nel progetto e vengono collegati, non copiati.
- La consegna viene creata automaticamente quando il PM pubblica il risultato
  finale; non c’è un passaggio di conferma separato.

### Conseguenze

- La chat PM sotto un progetto è vincolata e non compare più in “Senza progetto”;
  la Regia globale resta un thread separato.
- Un PM di progetto può rispondere a domande di portfolio solo spiegando che è
  vincolato al suo progetto; la Regia globale gestisce il lavoro trasversale.
- Le vecchie chat di risultato non vengono cancellate automaticamente. Restano
  leggibili fino a una futura migrazione che le convertirà o archivierà.
- Le consegne sono un catalogo, non una chat: il follow-up continua con il PM di
  progetto.
- Il worker eventi può creare una sessione PM di progetto prima che l’utente apra
  il progetto; l’Ufficio la riusa tramite la mappa persistita.

---
## ADR-089 — Eliminazione dei task Office in coda e conclusi
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

I task in coda possono restare bloccati da una dipendenza o da un turno PM che
non li ha avviati. Anche le card chiuse e fallite si accumulano nel Kanban,
rendendo meno leggibile il lavoro attivo. Non c’era un modo per rimuovere un
task senza modificare i file dell’ufficio.

### Decisione

- Consentire l’eliminazione per `queued`, `revision_requested` e tutti gli stati
  terminali (`completed`, `failed`, `timeout`, `interrupted`, `cancelled`,
  `rejected`, `closed`).
- Mantenere protetti `running` e `waiting_approval`: vanno prima interrotti o
  decisi.
- Eliminare il JSON del task e, se presente, la sessione Pi e gli artefatti
  della sessione. Gli artefatti già promossi nel progetto e i riferimenti nelle
  consegne restano.
- Richiedere una conferma esplicita nella UI Office. Un task in coda è etichettato
  “Rimuovi dalla coda”, non “Elimina task”.
- L’operazione è intenzionalmente distruttiva e non annullabile. Una futura vista
  archivio/cestino potrà sostituire l’eliminazione definitiva.

### Conseguenze

- Un task bloccato in coda può essere rimosso senza modificare i file.
- Il Kanban non accumula più card chiuse all’infinito.
- I deliverable del progetto restano intatti anche se il task di origine viene
  eliminato.
- Non viene emesso un evento di eliminazione; il worker considera un task
  mancante come già concluso.

---
## ADR-090 — Contesto PM nascosto e approvazioni visibili nell’Ufficio
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

Le istruzioni del PM di progetto venivano anteposte a ogni messaggio utente dal
composer. Erano visibili nel transcript e facevano sembrare la chat del PM un
prompt tecnico. Le sessioni PM di progetto e quelle dei task avevano bisogno di
un confine più forte nella sidebar, e le approvazioni pendenti erano visibili
solo nella Regia anche quando si lavorava nella scheda Task.

### Decisione

- Iniettare lo scope del PM di progetto nel system prompt transitorio durante
  `before_agent_start`, usando l’`officeProjectId` persistito. Non fa mai parte
  del messaggio utente visibile.
- Rimuovere il prefisso per messaggio dal composer delle chat Office.
- Rimuovere a livello di visualizzazione i vecchi prefissi già persistiti nei
  transcript Office, preservando la richiesta effettiva dell’utente.
- Persistire il metadata `memora.office-task` sulle sessioni specialistiche ed
  esporre `officeTaskId` nella lista sessioni. La sidebar normale nasconde subito
  quelle sessioni; lo snapshot Office resta il fallback per i task storici.
- Persistire il metadata `memora.office-pm` sulle sessioni PM e nasconderle
  tramite `officePm`; il profilo `project-manager` resta un secondo confine. Lo
  scope viene ricostruito al resume.
- Mostrare l’inbox delle approvazioni sia nella Regia sia in cima alla scheda
  Task, con un badge numerico sulla scheda Task.
- Dare alla chat del task un layout dedicato: drawer più largo, nessun pannello
  laterale, header compatto con obiettivo/checklist e una sola colonna di lettura.

### Conseguenze

- Le risposte del PM partono direttamente dalla richiesta dell’utente; le regole
  di scope lavorano in background e non possono essere scambiate per testo
  dell’utente.
- Il metadata di sessione è ora il confine autorevole per le nuove sessioni task,
  non una finestra di polling di 10 secondi.
- Le approvazioni pendenti sono raggiungibili dalla scheda Task senza tornare
  alla Regia.
- Il transcript conserva comunque il system prompt nascosto per audit; la chat
  Office non lo mostra.

---
## ADR-091 — Brief condiviso e orchestrazione PM silenziosa
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

I task specialistici paralleli ricevevano solo l’obiettivo, quindi ognuno
inventava stile e impaginazione. I PDF prodotti da task diversi sembravano
estranei anche quando appartenevano alla stessa richiesta.

Il worker eventi usava inoltre la sessione PM visibile all’utente. Ogni
completamento produceva un messaggio dell’assistente, riempiendo la chat PM di
dettagli interni.

### Decisione

- Aggiungere `OfficeRequestBrief`: un contratto condiviso per `requestId` con
  titolo, obiettivo, pubblico, formato, stile, layout, template e criteri.
- Il PM lo salva con `office_save_request_brief` prima del fan-out. Ogni task con
  lo stesso `requestId` riceve automaticamente lo stesso brief.
- Includere il template condiviso negli input dei task, così i task paralleli
  riusano lo stesso file. Il brief vieta esplicitamente varianti grafiche.
- Mantenere i task di contenuto in parallelo. Se serve un template, è un breve
  passo condiviso di preparazione; i contenuti restano paralleli.
- Eseguire il worker eventi in una **sessione PM di controllo separata e
  nascosta** per progetto (e una per la Regia). Ha lo stesso profilo e gli stessi
  tool, ma non compare mai nella chat.
- Marcare sessioni PM e di controllo con `officePm`; marcare i task con
  `officeTaskId`. Entrambe vengono filtrate subito dalla sidebar del progetto.
- Il prompt del worker è interno: nessun messaggio utente, nessun riepilogo di
  milestone. Esegue tool, pubblica la Consegna finale o lascia la decisione
  all’inbox delle approvazioni.
- Il PM visibile risponde in modo sintetico: niente ID task, narrazione del
  processo o stati intermedi, salvo richiesta esplicita.

### Conseguenze

- I task fratelli condividono stile e template restando paralleli.
- La chat PM contiene richieste e risposte concise, non il log eventi.
- La sessione di controllo è verificabile in Pi ma non visibile nell’Ufficio.
- Un modello che ignora il brief può ancora produrre risultati incoerenti; i
  criteri e il template condiviso sono il livello di enforcement.
- `requests.json` e la mappa delle sessioni di controllo sopravvivono ai riavvii.
- Un renderer PDF deterministico resta la garanzia futura più forte per un
  output identico.

---
## ADR-092 — Specialista impaginazione e pianificazione con preferenze
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

Gli specialisti di contenuto sceglievano anche il layout, quindi PDF, DOCX e PPTX
della stessa richiesta divergevano. Un ruolo dedicato può riusare lo stesso
template per più artefatti nello stesso turno. Inoltre il PM assegnava il lavoro
senza verificare se l’utente avesse già espresso preferenze di formato o stile
nella memoria globale.

### Decisione

- Aggiungere un sesto bot Office predefinito, **Impaginatore**, che usa il profilo
  esistente `designer`. Riceve Markdown e brief di layout e crea PDF, DOCX o PPTX
  senza riscrivere il contenuto.
- Aggiungere il tool `layout_document`, così un task di impaginazione può creare
  più artefatti nello stesso turno. Ogni chiamata porta il proprio contenuto, ma
  il brief del task fornisce template, font, margini, intestazioni e piè di pagina
  condivisi.
- Inserire il nuovo bot nei roster esistenti senza sovrascrivere la configurazione
  dell’utente.
- Aggiungere `memory_search` ai tool del PM. Prima di chiedere una preferenza, il
  PM cerca nella memoria globale; se è presente la applica senza chiederla.
- Aggiornare il prompt di pianificazione: pianifica, controlla la memoria, fai una
  sola domanda concisa solo se manca una preferenza che cambia il risultato, salva
  il brief e poi crea i task.
- Mantenere sintetico il PM visibile: niente narrazione del processo, ID task o
  dump di stato.

### Conseguenze

- Contenuto e impaginazione sono separati: Scribe produce Markdown, Impaginatore
  lo trasforma in deliverable con un template coerente.
- Un task di impaginazione può produrre più file, usando la prima specifica come
  template per gli altri.
- Gli utenti esistenti ricevono Impaginatore al successivo caricamento
  dell’Ufficio.
- La ricerca delle preferenze dipende dalla qualità della memoria globale; se non
  esiste una voce pertinente, il PM chiede.
- Il tool di impaginazione dipende comunque dal fatto che il modello segua il
  brief; un renderer documentale deterministico resta la garanzia futura più
  forte.

---
## ADR-093 — Renderer unico con tema documentale
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

Il brief di layout descriveva lo stile a parole, ma PDF, DOCX e PPTX avevano font,
colori e margini predefiniti diversi. Lo stesso task poteva quindi produrre file
visivamente diversi anche con lo stesso brief.

### Decisione

- Aggiungere un `OfficeDocumentTheme` strutturato al brief: famiglie font,
  dimensione corpo, colori di titoli/testo/accento, margini, header e footer.
- Applicare il tema nei renderer esistenti:
  - PDF: renderer Markdown PDFKit e CSS del percorso HTML-to-PDF;
  - DOCX: font, dimensione, colore e margini di pagina predefiniti;
  - PPTX: colori e font di titoli, corpo, tabelle e numero slide, più CSS preview.
- Il tool `layout_document` legge il `requestId` del task, carica il brief
  condiviso e applica automaticamente il suo `documentSpec`. Il modello non deve
  ripetere il tema per ogni artefatto.
- Mantenere template path e testo del brief come istruzioni aggiuntive; il tema
  strutturato è la parte deterministica.
- Conservare la compatibilità: senza tema i renderer mantengono i default
  esistenti.

### Conseguenze

- Tutti gli artefatti di una richiesta condividono tipografia, colori e margini di
  base.
- Un singolo task di impaginazione può creare più file con un tema e un template.
- Il renderer è deterministico per il tema, ma il layout del testo dipende ancora
  dal renderer del singolo formato; non si promette un output pixel-identico tra
  formati diversi.
- I font di brand non installati sul server ricadono sul font PDF integrato più
  vicino, mentre DOCX/PPTX conservano il nome della famiglia richiesta.

---
## ADR-094 — Kanban focalizzato e approvazioni sempre visibili
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

La colonna Conclusi accumulava tutti i task terminali, rendendo il Kanban poco
leggibile. Il riepilogo contava le approvazioni di tutto l’ufficio mentre l’inbox
della scheda Task era filtrata sul progetto selezionato: un’approvazione poteva
essere contata ma non visibile. I task interrotti/falliti non avevano un percorso
diretto dal riepilogo.

### Decisione

- Mostrare nella colonna Conclusi solo i task terminali **di oggi e non
  archiviati**.
- Aggiungere il flag `archived` ai task terminali e le azioni manuali archivia/
  ripristina.
- Aggiungere una finestra **Tutti i task chiusi e archiviati** con tutti i task
  terminali, azioni archivia/ripristina, apri chat ed elimina.
- Aggiungere una finestra globale **Approvazioni** con tutti i task
  `waiting_approval`, indipendente dal progetto selezionato. L’header espone il
  conteggio globale.
- Rendere il riepilogo coerente con il progetto selezionato; la finestra globale
  delle approvazioni resta la via per gli altri progetti.
- Fare aprire al contatore “da controllare” la finestra dei task terminali, così
  interrotti, falliti e timeout sono raggiungibili.

### Conseguenze

- Il Kanban giornaliero resta piccolo e leggibile; lo storico è a un clic.
- L’archiviazione è reversibile e non elimina artefatti o riferimenti nelle
  consegne.
- Un’approvazione pendente è sempre raggiungibile dall’header, anche quando il
  filtro progetto la nasconderebbe nella scheda Task.
- L’utente distingue un’approvazione da un task interrotto/fallito e agisce sulla
  cosa giusta.

---
## ADR-095 — Chat specialistiche in sola lettura e separazione contenuto/layout
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

La chat del task specialista mostrava il composer anche se l’interfaccia concordata
è il Project Manager. L’obiettivo del task era duplicato (sottotitolo e contesto)
e i vecchi prompt potevano apparire come un grande messaggio utente ripetuto. Il
PM assegnava inoltre la creazione dei PDF finali a Scribe, producendo layout
diversi. Le richieste completate restavano nella striscia “in lavorazione”.

### Decisione

- Rendere in sola lettura le chat dei task e le chat dirette degli specialisti:
  composer nascosto e nota che rimanda al PM.
- Rimuovere l’obiettivo duplicato dal sottotitolo della chat task; il contesto del
  task resta l’unica fonte dell’obiettivo.
- Filtrare dal transcript i prompt del task e i vecchi messaggi che ripetono solo
  l’obiettivo.
- Rendere esplicita la regola di pianificazione: Scribe produce Markdown/contenuti,
  Impaginatore produce PDF/DOCX/PPTX con brief e template condivisi. Il task di
  impaginazione dipende da tutti i task di contenuto.
- Rinforzare la regola nel system prompt di Scribe anche per i roster esistenti.
- La striscia richieste mostra solo richieste con lavoro in corso o approvazioni
  pendenti; le richieste concluse vivono in Consegne e nello storico.

### Conseguenze

- L’Ufficio ha un’unica interfaccia conversazionale: il PM.
- Le chat degli specialisti sono viste di audit/monitoraggio, non un secondo canale
  per fare richieste.
- L’impaginazione PDF/Word/PPTX è centralizzata in Impaginatore, con maggiore
  coerenza.
- La vista del task non ripete più due volte lo stesso obiettivo.
- Il lavoro concluso sparisce dalla striscia “in lavorazione” e resta in
  Consegne/storico.

---
## ADR-096 — Rilascio dei runtime task e domande PM strutturate
**Data:** 2026-12-04
**Stato:** accepted

### Contesto

Ogni task Office manteneva in memoria l’intero runtime Pi anche dopo la
conclusione. Dopo molte sessioni si accumulavano diversi gigabyte, con garbage
collection pesante e rallentamenti. Inoltre il PM chiedeva chiarimenti in testo
libero, costringendo l’utente a digitare le preferenze invece di sceglierle.

### Decisione

- Rilasciare il runtime Pi di un task quando raggiunge uno stato terminale. Il
  transcript JSONL, gli artefatti del progetto e i metadati restano disponibili;
  la chat del task è in sola lettura e legge il transcript persistito.
- Mantenere vivi solo i runtime PM, di controllo e delle chat dirette necessari.
- Aggiungere `OfficeQuestion`: il PM può chiamare `office_ask_user` con 2–6 opzioni
  e una risposta libera opzionale. Le domande pendenti compaiono nella chat PM
  come pulsanti; la selezione registra la risposta e la invia come turno utente.
- Persistire le domande pendenti in `office/questions.json`; esporre l’API di
  risposta e includere le domande pendenti nello snapshot Office.
- Richiedere la ricerca nella memoria globale prima di chiedere; se esiste una
  preferenza corrispondente, il PM la applica senza domandare.

### Conseguenze

- Le sessioni task terminali non consumano più memoria del processo; riaprire la
  chat non ricrea un runtime agente.
- La VM non dovrebbe più crescere linearmente con il numero di task completati.
- I chiarimenti del PM sono più rapidi e meno ambigui del testo libero.
- Il PM può comunque fare una domanda aperta con `allowCustom`.
- Artefatti e transcript restano intatti dopo il rilascio del runtime.

---
## ADR-097 — Task di impaginazione idempotenti e vista processo compatta
**Data:** 2026-12-07
**Stato:** accettato

### Contesto

Due turni di orchestrazione PM per la stessa richiesta potevano creare due task
Impaginatore con gli stessi input. Ogni task produceva un PDF e un DOCX, quindi
la Consegna mostrava cinque artefatti invece di due. Il drawer del processo
mostrava inoltre l’intero obiettivo del task a tutta larghezza, lasciando poco
spazio al transcript in sola lettura. Il renderer DOCX applicava font e colore
del corpo del tema, ma non titoli, tabelle, intestazione e piè di pagina: DOCX e
PDF risultavano visivamente diversi.

### Decisione

- Trattare un task Impaginatore come contenitore di tutti i formati richiesti:
  se esiste già un task equivalente per richiesta, progetto, dipendenze e input
  sovrapposti, restituire quello esistente invece di crearne un duplicato.
- Deduplicare gli artefatti della consegna per formato e nome normalizzato,
  privilegiando il task più recente. Escludere le sorgenti Markdown/testo quando
  sono presenti artefatti finali PDF/DOCX/PPTX/XLSX, sia alla pubblicazione sia
  al caricamento delle consegne storiche.
- Mostrare l’obiettivo del task in un blocco `details` chiuso con anteprima su
  una riga; spostare la nota di sola lettura sopra il contesto e nascondere le
  azioni di riscrittura/esportazione nelle chat in sola lettura.
- Applicare l’intero `OfficeDocumentTheme` nel DOCX: stili dei titoli, bordi e
  sfondo delle tabelle, intestazione, piè di pagina e numeri di pagina. Anche il
  footer PDF riceve i numeri di pagina quando il tema non contiene placeholder.

### Conseguenze

- Le nuove richieste di impaginazione producono normalmente un task e un file
  per ogni formato richiesto.
- I task e i file duplicati già esistenti restano su disco; la Consegna mostra
  solo i file correnti canonici e l’eliminazione storica resta esplicita.
- DOCX e PDF condividono tema, colori e intestazione/piè di pagina, ma
  l’impaginazione riga/pagina dipende ancora dal renderer del formato.

---
## ADR-098 — Catalogo remoto OpenCode Go autorevole per la chat
**Data:** 2026-12-09
**Stato:** accettato

### Contesto

La lista dei modelli chat veniva dal catalogo incluso in Pi. L’amministrazione
usava il catalogo remoto OpenCode Go ma scartava ogni modello il cui ID non era
noto a Pi. I nuovi modelli OpenCode Go erano quindi invisibili e selezionarli
avrebbe fatto fallire la risoluzione del modello. Il catalogo remoto espone
inoltre più protocolli API e tipi di modello non chat.

### Decisione

- Usare ogni voce remota `type=chat` con una mappatura API supportata come
  catalogo chat; i metadati Pi arricchiscono soltanto le voci e forniscono il
  fallback quando la richiesta remota fallisce.
- Mappare i nomi API remoti e i base URL per modello sulle API native di Pi,
  escludendo i modelli embedding e decision.
- Registrare i modelli risultanti nel runtime nativo del provider Pi prima
  della creazione, ripresa e modifica di una sessione, preservando streaming,
  autenticazione e header di sessione OpenCode del provider.

### Conseguenze

- I nuovi modelli chat OpenCode Go compaiono senza aggiornare il catalogo Memora
  o Pi e possono essere selezionati per l’inferenza.
- Il Curator mantiene il requisito più restrittivo di compatibilità OpenAI.
- I guasti del catalogo remoto mantengono la cache/Pi precedente; i modelli
  presenti solo in remoto non sono risolvibili mentre è attivo il fallback.
- La lista remota in cache si aggiorna dopo il TTL o esplicitamente
  dall’amministrazione; l’inferenza stessa non è verificata dai soli test del
  catalogo.

---
## ADR-099 — Inferire il contenuto HTML del PDF invece di stamparne il sorgente
**Data:** 2026-12-09
**Stato:** accettato

### Contesto

`layout_document` accettava un `contentFormat` opzionale. Quando un modello
forniva un documento HTML completo ma ometteva quel campo, Memora selezionava
esplicitamente il renderer Markdown. PDFKit stampava quindi doctype, tag e CSS
come testo visibile. Il PDF generato era valido ma conteneva codice sorgente
invece dell’impaginazione prevista.

### Decisione

- Risolvere il formato del contenuto PDF omesso dal contenuto: i documenti HTML
  completi (compresi i blocchi di codice HTML) usano il renderer HTML; il testo
  ordinario usa Markdown.
- Applicare la stessa inferenza in `layout_document` e `createPdfArtifact`,
  continuando a rispettare un formato dichiarato esplicitamente.

### Conseguenze

- I modelli non devono più ripetere `contentFormat=html` per un documento HTML
  completo e non possono produrre accidentalmente un PDF con il sorgente.
- I PDF già generati restano invariati e vanno rigenerati.
- I frammenti HTML richiedono ancora un formato HTML esplicito perché sono
  ambigui rispetto al contenuto Markdown.

---
## ADR-100 — Catalogo remoto OpenRouter con metadati Pi
**Data:** 2026-12-09
**Stato:** accettato

### Contesto

La correzione di OpenCode Go ha reso autorevole il catalogo remoto, ma
OpenRouter usava ancora la lista inclusa in Pi. Pi include 415 modelli
OpenRouter mentre il catalogo live conteneva 475 modelli con output testuale, 85
dei quali sconosciuti a Pi. I nuovi modelli erano invisibili e non selezionabili.
La lista live contiene anche pseudo-modelli batch-only, modelli solo immagine e
voci in scadenza.

### Decisione

- Usare `GET /api/v1/models/user` quando la chiave OpenRouter è valida, con
  fallback al catalogo pubblico `GET /api/v1/models` su 401/403/404.
- Includere solo i modelli che espongono `/api/v1/chat/completions`, producono
  testo e non sono oltre la data di scadenza.
- Convertire i prezzi per token in costi per milione, preferire limiti, prezzi e
  capability live e mantenere i metadati Pi per i modelli noti (compresi API e
  base URL curati).
- Unire le voci remote ai router sintetici di Pi come `auto` e
  `openrouter/free` quando l’endpoint remoto li omette. Le altre voci solo-Pi
  vengono scartate perché sono pseudo-modelli `:batch` o modelli ritirati.
- Registrare i modelli risultanti nel provider nativo OpenRouter di Pi. I
  modelli sconosciuti usano `openai-completions`; i template sono scelti per API
  così un modello Anthropic non eredita flag di compatibilità OpenAI.

### Conseguenze

- La lista chat OpenRouter riflette il catalogo live senza aggiornare Pi,
  mantenendo i router sintetici e il protocollo per modello curato da Pi.
- I modelli solo-remoti restano non selezionabili mentre la richiesta remota
  fallisce e il fallback Pi è attivo; la cache precedente li mantiene
  disponibili per 10 minuti più il riuso stale.
- La disponibilità dipende comunque dall’account/chiave; il catalogo pubblico
  può elencare un modello che la chiave configurata non può chiamare.


---
## ADR-101 — Dipendenze transitive corrette per un audit di release pulito
**Data:** 2026-12-10
**Stato:** accettato

### Contesto

Il workflow di release esegue `pnpm audit` prima della pubblicazione. Il branch
aveva un avviso alto in `unzipper` tramite `exceljs`, più avvisi moderati in
`css-what` e `glob` usati dal tooling HTML-to-PDF e XLSX.

### Decisione

- Applicare override `unzipper` a `^0.12.5` e `css-what` a `^8.1.0`.
- Applicare override `glob` a `14.0.6`, la release corretta, ed eseguire contro
  di essa l’intera suite di test, build, PDF e XLSX.
- Mantenere gli override in `pnpm-workspace.yaml` e nel lockfile, così CI e
  installazioni risolvono le stesse versioni.

### Conseguenze

- `pnpm audit` non segnala vulnerabilità note al momento della release.
- Gli override sono transitivi e vanno rivisti quando `exceljs` o `inline-css`
  aggiornano i propri range di dipendenza.


---
## ADR-102 — Incorporare immagini remote pubbliche nei documenti PDF
**Data:** 2026-12-10
**Stato:** accettato

### Contesto

Il rendering PDF usa Chromium con l’intercettazione richieste attiva e annulla
ogni richiesta di rete. Questo impediva il caricamento di
`<img src="https://...">`, quindi le immagini trovate online sparivano dai PDF.
Anche il renderer Markdown di PDFKit riduceva la sintassi immagine al solo testo
alternativo.

### Decisione

- Prima di passare l’HTML a Chromium, scaricare le immagini HTTP(S) lato server
  e sostituire il loro `src` con un data URI. Chromium continua a girare con
  tutte le richieste di rete bloccate.
- Accettare solo URL HTTP(S) pubblici, validare ogni redirect contro gli intervalli
  IP privati, consentire solo contenuti PNG/JPEG/GIF/WebP e applicare limiti per
  singola immagine, numero di immagini e byte totali.
- Supportare le righe immagine Markdown isolate nel renderer PDFKit con lo stesso
  downloader e un adattamento dimensionale limitato.
- Lasciare un testo alternativo/placeholder visibile quando un’immagine non può
  essere incorporata.

### Conseguenze

- Le immagini remote trovate dall’agente possono comparire nei PDF HTML e nelle
  righe immagine Markdown isolate.
- È il server, non Chromium, a fare la richiesta esterna; SSRF e limiti di
  risorsa restano sotto controllo applicativo.
- Immagini di sfondo CSS, URL relativi e sintassi immagine inline dentro un
  paragrafo restano non supportati.
- I data URI incorporati aumentano la dimensione di HTML/PDF; il limite in byte
  del PDF resta attivo e i documenti troppo grandi falliscono visibilmente.

---
## ADR-103 — Le sessioni di automazione sono separate e in sola lettura
**Data:** 2026-12-10
**Stato:** accettato

### Contesto

Il runner delle automazioni creava una normale sessione Pi, inviava il prompt e
poi la archiviava. La sessione conservava il project id, quindi appariva nella
sidebar del progetto come chat archiviata. Selezionando un’automazione si apriva
l’editor e la cronologia non mostrava le sessioni né i loro artefatti.

### Decisione

- Aggiungere una custom entry `memora.automation` con `jobId` e `runId`; esporre
  entrambi in `SessionInfo` e nelle sessioni draft.
- Nascondere le sessioni di automazione dall’elenco chat normale del progetto.
  Le vecchie sessioni chiamate `🤖 <job>` senza metadati vengono nascoste con la
  stessa regola.
- Aprendo un’automazione selezionare la cronologia delle esecuzioni, non
  l’editor. La cronologia è ordinata dalla più recente e mostra stato, esito e
  link agli artefatti della sessione.
- Rendere la vista automazione in sola lettura: nessun composer e nessuna azione
  chat. L’editor resta un’azione esplicita **Modifica**.
- Allineare le sezioni Automazioni e Consegne della sidebar allo stesso rientro
  e alla stessa geometria delle righe.

### Conseguenze

- Le esecuzioni non sporcano più le chat del progetto.
- Ogni automazione conserva il proprio storico di sessioni e artefatti,
  indipendentemente dall’elenco chat del progetto.
- Le vecchie sessioni di automazione restano archiviate su disco; il filtro sul
  titolo le nasconde finché non vengono eventualmente ripulite.
- Le run senza sessione creata restano visibili come tentativi falliti senza
  artefatti.
