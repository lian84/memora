# Memora Office

**Italiano** | [English](OFFICE.md)

Office è lo spazio di lavoro dei bot persistenti. È organizzato come una console
a tre schede: **Regia**, **Task** e **Specialisti**. Il Project Manager è l’unico
orchestratore; le chat degli specialisti restano dentro l’Ufficio.

## Stato attuale

Implementato:

- roster Office persistente con sei bot predefiniti:
  - Project Manager;
  - Scout;
  - Scribe;
  - Impaginatore;
  - Librarian;
  - Sentinel;
- provider, modello, reasoning, missione, scope memoria, policy di
  approvazione, accesso web e limiti per ogni bot;
- creazione dei task solo tramite i tool del PM;
- esecuzione del task tramite l’`AgentService` esistente di Pi Coding Agent;
- stato, tentativi, output, ID sessione e artefatti del task; la chat del task
  è raggiungibile mentre il task è in esecuzione e aggiorna transcript/artefatti
  live;
- pulsante **Ufficio** nella sidebar e console Office a schede;
- Regia globale più una sessione PM dedicata per ogni progetto; le sessioni PM
  di progetto vivono solo nell’Ufficio, mai nella sidebar del progetto;
- un PM di progetto ha un `projectId` fissato: non può creare, leggere o
  pubblicare task di altri progetti; la Regia globale vede il portfolio;
- pianificazione PM con `memory_search` sulla memoria globale prima di chiedere
  una preferenza; chiede solo se manca, con opzioni selezionabili tramite
  `office_ask_user`. Scribe produce Markdown/contenuti;
  Impaginatore produce PDF/DOCX/PPTX;
- tool PM per elencare bot/progetti/task, definire un brief condiviso, creare e
  avviare task, attendere i risultati e pubblicare una **Consegna** strutturata
  per richiesta;
- un `OfficeRequestBrief` per richiesta con stile, layout, template, tema
  documentale strutturato e criteri comuni; ogni task con lo stesso `requestId`
  lo riceve;
- una sessione PM di controllo separata e nascosta per l’orchestrazione eventi,
  così i turni del worker non compaiono nella chat PM utente;
- nessun pannello contesto/MCP e nessun toggle web nella Regia; le proprietà del
  progetto sono in sola lettura nella barra sinistra e si modificano dalle
  impostazioni progetto;
- Kanban da sinistra a destra con animazione dei cambi di stato;
- card specialista con stato libero/occupato/approvazione, storico task,
  ingranaggio impostazioni e chat diretta confinata nell’Ufficio; le chat task e
  dirette degli specialisti sono in sola lettura;
- approvazione con tre esiti: Approva, Rifiuta con revisione, Chiudi;
- Kanban Conclusi mostra solo i task di oggi non archiviati; una finestra espone
  tutti i chiusi/archiviati con azioni di archiviazione/ripristino;
- una finestra globale delle approvazioni mostra quelle di tutti i progetti;
- sessioni task, chat dirette e sessioni PM filtrate dalla sidebar normale;
- i pulsanti dello storico aprono una vista **Processo** in sola lettura con
  obiettivo comprimibile; il PM è etichettato **Memo Bot**;
- i task di impaginazione equivalenti sono idempotenti e gli artefatti della
  Consegna sono deduplicati per formato/nome; il Markdown sorgente è nascosto
  quando esistono i file finali;
- la chat del task nasconde l’envelope interno/personalità e mostra
  obiettivo/checklist, con un layout di lettura dedicato più largo, senza pannello
  laterale e senza composer;
- le istruzioni di scope del PM di progetto vivono nel system prompt transitorio
  e non compaiono come prefisso del messaggio utente;
- le nuove sessioni task hanno `officeTaskId` e le sessioni PM hanno `officePm`;
  entrambe sono nascoste subito dalla sidebar normale;
- inbox delle approvazioni sia nella Regia sia in cima alla scheda Task, con
  badge numerico sulla scheda Task;
- gate di approvazione con anteprima artefatti; output tecnico grezzo chiuso;
- la ricerca web resta una capability dello specialista ed è nascosta dai
  composer del PM e dei task;
- metadati task graph (`requestId`, `dependsOn`, `inputRefs`, `noteRequired`) e
  progresso per richiesta attiva nella vista Task;
- coda eventi durevole e PM worker seriale: il PM si risveglia in turni brevi
  quando un task completa, fallisce o richiede una decisione;
- checklist operative dei task visibili in Kanban e nella chat; gli specialisti
  le aggiornano con `office_update_subtask`;
- note di handoff in `files/notes/<requestId>/` e deliverable finali promossi in
  `artifacts/<requestId>/` nel progetto;
- il bot Impaginatore converte Markdown in PDF, DOCX o PPTX con il template
  condiviso e il `documentSpec`; un task può creare più artefatti con
  `layout_document`, e il renderer applica la stessa tipografia, gli stessi colori
  e margini;
- sezione **Consegne** del progetto con una consegna strutturata per ogni
  richiesta PM conclusa: relazione, artefatti, task e link alle note;
- più artefatti differiti per turno vengono accodati invece di sovrascriversi;
- i task in coda, in revisione e terminali possono essere eliminati con conferma;
  i task in esecuzione o in attesa di approvazione restano protetti.

Non ancora implementato:

- ciclo deterministico di accettazione e revisione con retry applicati;
- inbox delle approvazioni e gate per singole azioni esterne;
- trigger schedulati/email/webhook;
- chat Telegram solo-PM;
- migrazione delle vecchie chat di risultato in Consegne;
- proposte e assunzione di nuovi bot;
- applicazione di budget e quote;
- delega bot-to-bot.

## Dati

Tutti i dati runtime restano fuori dal repository:

```text
$MEMORA_DATA_DIR/office/
├── bots.json
├── state.json
├── events.json
├── deliveries.json
├── requests.json
├── questions.json
└── tasks/
    └── task_<uuid>.json
```

Output e file di handoff vivono nel progetto:

```text
projects/<project-id>/
├── artifacts/<requestId>/<taskId>/
└── files/notes/<requestId>/<taskId>-<bot>.md
```

`bots.json`, `deliveries.json`, `requests.json` e i file dei task hanno permessi
`0600`. Lo store è file-based; SQLite non è la fonte autorevole dell’ufficio.
`state.json` mappa la sessione PM visibile, quella di controllo nascosta e i
thread di ogni progetto.

Un bot è un’identità runtime, non un sostituto del profilo agente. L’eventuale
`agentProfileId` aggiunge persona e competenze; la missione fornisce il ruolo
Office.

## Ciclo di vita del task

```text
queued → running → waiting_approval → completed
                 │                    ├→ revision_requested → nuova revisione in coda
                 │                    └→ closed
                 ├→ failed / timeout / interrupted / cancelled
```

Un task contiene:

```text
id, botId, projectId, objective, acceptanceCriteria
status, attempts, maxAttempts
sessionId, output, error, artifacts
createdAt, startedAt, finishedAt, updatedAt
```

Un task salva la sessione appena viene creata, quindi la chat è disponibile
mentre è in esecuzione. Un task completato conserva quella sessione per
ispezionare reasoning e artefatti. I task in esecuzione vengono marcati
`interrupted` al riavvio.

## API

```text
GET   /api/office
GET   /api/office/bots/:id
PATCH /api/office/bots/:id
POST  /api/office/tasks
GET   /api/office/tasks/:id
POST  /api/office/tasks/:id/run
POST  /api/office/tasks/:id/approve
POST  /api/office/tasks/:id/reject  (restituisce task + revisione)
POST  /api/office/tasks/:id/close
POST  /api/office/tasks/:id/archive  (body: { archived: boolean })
POST  /api/office/questions/:id/answer  (body: { answer })
DELETE /api/office/tasks/:id  (solo coda, revisione o terminali)
POST  /api/office/bots/:id/chat
POST  /api/office/pm/session  (body: { projectId? }; una sessione per progetto)
GET   /api/office/deliveries?projectId=<id>
GET   /api/office/deliveries/:id
```

Tutte le route usano il guard di autenticazione esistente. I project ID vengono
validati contro lo store dei progetti prima di creare il task.

## Esecuzione

Il runner chiama `AgentService.createSession` con le impostazioni del bot,
progetto e profilo agente opzionale. Abilita il web se configurato, invia il
prompt, attende il timeout del bot e salva l’ultimo testo dell’assistente e i
metadati degli artefatti.

Il prompt include missione, obiettivo e criteri di accettazione. Il runner non
invoca shell o tool di coding; le sessioni specialistiche usano la stessa policy
isolata delle normali sessioni Memora.

La sessione PM usa il profilo seed `project-manager` e riceve i tool Office,
inclusi lista progetti, brief condiviso e pubblicazione consegne. La sessione della Regia globale
non è vincolata a un progetto e gestisce il portfolio. Ogni progetto ha una
sessione PM dedicata con `projectId` fissato; i tool rifiutano task e consegne di
altri progetti. Può creare e avviare task, attendere un tempo limitato, leggere i
risultati e pubblicare una **Consegna** per richiesta con
`office_publish_result`. La consegna sostituisce la vecchia chat di risultato e
salva relazione, artefatti, ID dei task e percorsi delle note in
`deliveries.json`. Il PM non ottiene la chat degli specialisti né la possibilità
di cambiare la configurazione. Il worker eventi usa una sessione di controllo
separata con lo stesso profilo; i suoi turni sono nascosti dalla chat.

## Sicurezza e limiti

- Nessuna API key viene salvata nei file Office.
- I bot usano solo i tool della sessione configurata; il runner non concede
  filesystem o shell.
- L’approvazione ha tre esiti: approva, rifiuta con revisione collegata e
  chiudi senza revisione. Un futuro gate dovrà approvare la singola azione
  esterna e il payload.
- Le sessioni task, le chat dirette e le sessioni PM sono nascoste dalla
  sidebar normale e restano nell’Ufficio.
- Un bot in pausa non può ricevere nuovi task.
- Un task non può superare il limite di tentativi configurato.
- I task con `approvalRequired` si fermano in `waiting_approval`; solo l’utente
  può approvarli o rifiutarli. L’approvazione mostra prima gli artefatti e chiude
  l’output tecnico grezzo.
- I task in esecuzione vengono interrotti al riavvio, non ripresi in modo
  silenzioso.
- L’output del task è limitato nello storage; il transcript completo resta nei
  file di sessione Pi.
- Eliminare un task rimuove il JSON, la sessione Pi e gli artefatti della
  sessione; gli artefatti promossi nel progetto e i riferimenti nelle consegne
  restano.

## Prossime milestone

1. Request graph deterministico e decisioni per richiesta.
2. Coalescing eventi e policy notifiche milestone.
3. Migrazione delle vecchie chat di risultato in Consegne.
4. Chat PM Telegram e notifiche Office.
5. Trigger persistenti schedule/email/webhook.
6. Proposte e assunzione controllata di bot.
7. Budget, quote e metriche.
8. Spike opzionale Pi Durable e decisione runtime.

Vedi [ADR-079](DECISIONS.it.md) per la decisione architetturale.
