# Memora Office

**Italiano** | [English](OFFICE.md)

Office è lo spazio di lavoro dei bot persistenti. Ogni bot ha identità, modello,
missione, tool, limiti e task propri. Il primo slice è un runner manuale di task;
il loop autonomo del Project Manager è la milestone successiva.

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
- creazione manuale di task con obiettivo, criteri di accettazione e progetto;
- esecuzione del task tramite l’`AgentService` esistente di Pi Coding Agent;
- stato, tentativi, output, ID sessione e artefatti del task; la chat del task
  è raggiungibile mentre il task è in esecuzione e aggiorna transcript/artefatti
  live;
- pulsante **Ufficio** nella sidebar e workspace Office;
- apertura della sessione del task nella chat normale, dove sono disponibili
  reasoning e artefatti;
- una chat dedicata del **Project Manager** con tool Office per elencare bot e
  task, creare e avviare task specialistici e attenderne i risultati;
- gate di approvazione: i task possono attendere approvazione prima del
  completamento, con azioni esplicite di approvazione/rifiuto, contatore delle
  approvazioni pendenti e anteprima degli artefatti; l’output tecnico grezzo è
  chiuso;
- il PM è una chat dedicata e non viene offerto come assegnatario dei task; i bot
  PM esistenti vengono migrati al profilo `project-manager`.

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
└── tasks/
    └── task_<uuid>.json
```

`bots.json` e i file dei task hanno permessi `0600`. Lo store è file-based;
SQLite non è la fonte autorevole dell’ufficio.

Un bot è un’identità runtime, non un sostituto del profilo agente. L’eventuale
`agentProfileId` aggiunge persona e competenze; la missione fornisce il ruolo
Office.

## Ciclo di vita del task

```text
queued → running → waiting_approval → completed
                 │                    └→ rejected
                 ├→ failed
                 ├→ timeout
                 ├→ interrupted (riavvio del servizio)
                 └→ cancelled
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
POST  /api/office/tasks/:id/reject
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

La sessione PM usa il profilo seed `project-manager` e riceve sette tool Office,
inclusa la lista progetti, così può scegliere il progetto corretto prima di
creare un task. Può creare task, avviarli, attendere un tempo limitato e leggere
il risultato. Il PM non ottiene la chat degli specialisti né la possibilità di
cambiare la configurazione.

## Sicurezza e limiti

- Nessuna API key viene salvata nei file Office.
- I bot usano solo i tool della sessione configurata; il runner non concede
  filesystem o shell.
- Il workflow di approvazione attuale riguarda il completamento del task; un
  futuro gate dovrà approvare la singola azione esterna e il payload.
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

1. Ciclo deterministico di accettazione e revisione con limiti applicati.
2. Inbox e gate R2/R3 per singole azioni.
3. Chat solo-PM su Telegram e worklog degli specialisti.
4. Trigger persistenti schedule/email/webhook.
5. Proposte e assunzione controllata di bot.
6. Budget, quote e metriche.
7. Spike opzionale Pi Durable e decisione runtime.

Vedi [ADR-079](DECISIONS.it.md) per la decisione architetturale.
