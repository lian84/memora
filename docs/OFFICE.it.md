# Memora Office

**Italiano** | [English](OFFICE.md)

Office è lo spazio di lavoro dei bot persistenti. È organizzato come una console
a tre schede: **Regia**, **Task** e **Specialisti**. Il Project Manager è l’unico
orchestratore; le chat degli specialisti restano dentro l’Ufficio.

## Stato attuale

Implementato:

- roster Office persistente con cinque bot predefiniti:
  - Project Manager;
  - Scout;
  - Scribe;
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
- chat Regia embedded con barra progetti a livello Ufficio; il progetto attivo
  fornisce memoria, fonti e prompt per singolo turno;
- tool PM per elencare bot/progetti/task, creare e avviare task, attendere i
  risultati e pubblicare una chat di risultato per richiesta;
- nessun pannello contesto/MCP e nessun toggle web nella Regia; le proprietà del
  progetto sono in sola lettura nella barra sinistra e si modificano dalle
  impostazioni progetto;
- Kanban da sinistra a destra con animazione dei cambi di stato;
- card specialista con stato libero/occupato/approvazione, storico task,
  ingranaggio impostazioni e chat diretta confinata nell’Ufficio;
- approvazione con tre esiti: Approva, Rifiuta con revisione, Chiudi;
- sessioni task e chat dirette filtrate dalla sidebar normale;
- la chat del task nasconde l’envelope interno/personalità e mostra
  obiettivo/checklist;
- gate di approvazione con anteprima artefatti; output tecnico grezzo chiuso;
- la ricerca web resta una capability dello specialista ed è nascosta dai
  composer del PM e dei task;
- metadati task graph (`requestId`, `dependsOn`, `inputRefs`, `noteRequired`) e
  progresso per richiesta nella vista Task;
- coda eventi durevole e PM worker seriale: il PM si risveglia in turni brevi
  quando un task completa, fallisce o richiede una decisione;
- checklist operative dei task visibili in Kanban e nella chat; gli specialisti
  le aggiornano con `office_update_subtask`;
- note di handoff in `files/notes/<requestId>/` e deliverable finali promossi in
  `artifacts/<requestId>/` nel progetto;
- più artefatti differiti per turno vengono accodati invece di sovrascriversi.

Non ancora implementato:

- ciclo deterministico di accettazione e revisione con retry applicati;
- inbox delle approvazioni e gate per singole azioni esterne;
- trigger schedulati/email/webhook;
- chat Telegram solo-PM;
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
└── tasks/
    └── task_<uuid>.json
```

Output e file di handoff vivono nel progetto:

```text
projects/<project-id>/
├── artifacts/<requestId>/<taskId>/
└── files/notes/<requestId>/<taskId>-<bot>.md
```

`bots.json` e i file dei task hanno permessi `0600`. Lo store è file-based;
SQLite non è la fonte autorevole dell’ufficio.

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
POST  /api/office/bots/:id/chat
POST  /api/office/pm/session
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

La sessione PM usa il profilo seed `project-manager` e riceve otto tool Office,
inclusi lista progetti e pubblicazione risultato. Può creare e avviare task,
attendere un tempo limitato, leggere i risultati e pubblicare una chat di sintesi
nel progetto selezionato. Senza progetto il risultato resta nella Regia. Il PM
non ottiene la chat degli specialisti né la possibilità di cambiare la
configurazione.

## Sicurezza e limiti

- Nessuna API key viene salvata nei file Office.
- I bot usano solo i tool della sessione configurata; il runner non concede
  filesystem o shell.
- L’approvazione ha tre esiti: approva, rifiuta con revisione collegata e
  chiudi senza revisione. Un futuro gate dovrà approvare la singola azione
  esterna e il payload.
- Le sessioni task e le chat dirette sono nascoste dalla sidebar normale e
  restano nell’Ufficio.
- Un bot in pausa non può ricevere nuovi task.
- Un task non può superare il limite di tentativi configurato.
- I task con `approvalRequired` si fermano in `waiting_approval`; solo l’utente
  può approvarli o rifiutarli. L’approvazione mostra prima gli artefatti e chiude
  l’output tecnico grezzo.
- I task in esecuzione vengono interrotti al riavvio, non ripresi in modo
  silenzioso.
- L’output del task è limitato nello storage; il transcript completo resta nei
  file di sessione Pi.

## Prossime milestone

1. Request graph deterministico e decisioni per richiesta.
2. Coalescing eventi e policy notifiche milestone.
3. Copia degli artefatti nella chat di risultato.
4. Chat PM Telegram.
2. Chat PM Telegram e notifiche Office.
3. Trigger persistenti schedule/email/webhook.
4. Proposte e assunzione controllata di bot.
5. Budget, quote e metriche.
6. Copia degli artefatti nella chat di risultato pubblicata.
7. Spike opzionale Pi Durable e decisione runtime.

Vedi [ADR-079](DECISIONS.it.md) per la decisione architetturale.
