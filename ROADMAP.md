# Roadmap

> Release pubblica corrente: **v0.5.0** — 10 dicembre 2026.
> P0 e P1 sono completati: installazione, aggiornamento, backup/restore e
> rollback sono stati validati manualmente su Debian 13, mentre il provider
> locale resta sperimentale e aperto al test della community.
> Le fasi 0–7 descrivono il percorso del nucleo; le caselle indicano ciò che è
> effettivamente completo. Le sezioni successive raccolgono integrazioni,
> hardening e stabilizzazione. Non sono promesse di date.
> L'ufficio è parte della release: roster, impostazioni, task manuali, chat PM,
> delega, approvazioni, Kanban e consegne sono operativi; trigger, notifiche
> Telegram del PM e budget/quote restano le milestone successive.
> Dettaglio funzionalità: [`docs/FEATURES.md`](docs/FEATURES.md).

## Fase 0 — Bootstrap

- [x] Monorepo pnpm
- [x] TypeScript strict
- [x] Lint, test e build
- [x] Endpoint di health
- [x] CI GitHub Actions

## Fase 1 — Pi Core

- [x] SDK ufficiale Pi
- [x] AgentService
- [x] Provider e modelli configurabili
- [x] Streaming e reasoning
- [x] Sessioni persistenti

## Fase 2 — Web Chat

- [x] Interfaccia React
- [x] Streaming delle risposte
- [x] Interruzione e ripresa
- [x] Contesto di sessione
- [x] Turni in background

## Fase 3 — Sessioni

- [x] JSONL Pi
- [x] Metadati e titoli automatici
- [x] Rinomina, archivio e ripristino
- [x] Sezioni e progetti nella sidebar
- [x] Chat archiviate per progetto

## Fase 4 — Second Brain

- [x] Scanner Markdown
- [x] SQLite FTS5
- [x] Ricerca ibrida e embedding locali opzionali
- [x] Fonti usate nel contesto
- [x] Memory Inbox e Memory Curator
- [x] Audit e integrità della memoria

## Fase 5 — Memoria e conoscenza

- [x] Candidati di memoria con deduplica e conflitti
- [x] Approvazione, modifica e rifiuto
- [x] Rilevamento segreti
- [x] Gestione delle fonti approvate
- [x] Isolamento del runtime dell'assistente
- [x] Produzione Fastify + React statico
- [x] systemd e graceful shutdown

## Fase 6 — Telegram

- [x] Notifiche e risultati delle automazioni in uscita
- [x] Invio di documenti PDF, DOCX, XLSX e PPTX
- [x] Account Telegram riutilizzabili
- [x] Polling in ingresso, pairing monouso e allowlist per ID numerico
- [x] Comandi di servizio, sessioni condivise e conversazione nello stesso backend della web UI
- [x] Allegati in ingresso e avviso dei turni interrotti dopo un riavvio
- [x] Condivisione Telegram opt-in delle risposte web, per singola chat
- [x] Gruppi privati con forum topic: General come sessione predefinita, un topic per sessione, progetto predefinito del gruppo con override per topic, prefisso progetto opzionale, pairing con scope gruppo e pannello amministrativo

## Fase 7 — Automazioni

- [x] Scheduler headless
- [x] Cron e timezone
- [x] Storico delle esecuzioni
- [x] Output Web e Telegram
- [x] Timeout e retry limitati
- [x] Modello, ragionamento, web e MCP per singolo job
- [x] Automazioni nella sidebar e pagina globale

## Fase 8 — Progetti, artefatti e agenti

- [x] Progetti con sezioni, fonti e file
- [x] Contesto e prompt di progetto
- [x] Artefatti HTML, PDF, DOCX, XLSX e PPTX
- [x] Versioning e preview degli artefatti
- [x] Profili agente, icone e skill
- [x] Editor dei profili in amministrazione

## Office e bot

- [x] Roster Office persistente con Project Manager, Scout, Scribe, Librarian e Sentinel
- [x] Impostazioni per bot: provider, modello, reasoning, missione, memoria, tool e limiti
- [x] Console Ufficio a schede Regia / Task / Specialisti
- [x] Creazione e orchestrazione dei task solo tramite Project Manager
- [x] Kanban da sinistra a destra con stati animati e assegnatario
- [x] Card specialista con storico, stato e chat diretta confinata nell’Ufficio
- [x] Sessioni task/chat dirette nascoste dalla sidebar normale
- [x] Chat Regia embedded, barra progetti e contesto progetto per turno
- [x] Contesto/MCP e ricerca web rimossi dalla Regia; web solo specialisti
- [x] Consegne strutturate per richiesta di progetto, con pagina dedicata
- [x] PM di progetto in sessione separata, solo nell’Ufficio
- [x] Task graph con requestId, dipendenze, input di handoff e progresso
- [x] Note di handoff in `files/notes/` e artefatti finali in `artifacts/`
- [x] Coda per più artefatti differiti
- [x] Event queue durevole e PM worker event-driven
- [x] Notifiche di completamento/approvazione via eventi
- [x] Checklist operative dei task in Kanban e chat, con aggiornamento dello specialista
- [x] Chat del task senza prompt interno/personalità
- [x] Approvazione a tre esiti con revisione collegata e chiusura
- [ ] Ciclo deterministico di verifica e correzione con retry applicati
- [ ] Inbox e gate delle singole azioni esterne
- [ ] Migrazione delle vecchie chat di risultato in Consegne
- [ ] Chat PM dedicata su Telegram
- [ ] Trigger persistenti schedule/email/webhook
- [ ] Proposte e assunzione controllata di nuovi bot
- [ ] Budget, quote e metriche dell'ufficio

## Provider LLM

- [x] OpenRouter e OpenCode Go come provider chat e Curator
- [x] OpenAI e Anthropic come provider chat, con secret store e catalogo Pi
- [x] Provider locale OpenAI-compatible configurabile
- [x] Editor del provider locale in amministrazione, scrittura atomica di `models.json` e validazione
- [ ] Test del provider locale con Ollama, LM Studio o un gateway reale (community)
- [ ] Fallback automatico tra provider/modelli
- [ ] Capability matrix per tool, vision, reasoning e context window

## Fase 9 — Integrazioni

- [x] Registro MCP e risoluzione degli account
- [x] Notion e Todoist in lettura
- [x] Scritture MCP esplicite per chat
- [x] Ricerca web Brave/SearXNG con citazioni numerate
- [x] Fonti web distinte tra ricerca, lettura e PDF
- [ ] Google Calendar
- [ ] Gmail
- [ ] Ingestione documentale più ampia oltre a fonti progetto e allegati chat

## Fase 10 — Hardening e operazioni

- [x] Login single-user e sessioni
- [x] Backup locali cifrati con retention
- [x] Backup remoto Mega/rclone con ultima copia
- [x] Export leggibile e import su installazione pulita
- [x] Monitoraggio locale con avvisi Telegram deduplicati
- [x] Controllo aggiornamenti dalle release GitHub
- [x] Helper systemd per l'aggiornamento dalla UI
- [x] Script di restore, backup e import/export
- [x] Validazione end-to-end di aggiornamento, restore e rollback su VM pulita (manuale, Debian 13)
- [ ] Gate di approvazione per le scritture MCP distruttive
- [ ] Security review completa
- [x] Audit dipendenze (pnpm audit, override e Dependabot)
- [ ] Audit licenze

## Fase 11 — Release e documentazione

- [x] Licenza AGPL-3.0-only
- [x] CONTRIBUTING con DCO, SECURITY, CODE_OF_CONDUCT
- [x] `install.sh` e `update.sh` con backup pre-aggiornamento
- [x] Configurazione di esempio in `.env.example`
- [x] Release pubbliche e workflow di release
- [x] README bilingue e documentazione operativa
- [x] Fix del fallback di versione in v0.1.2
- [x] Test dell'installer su Debian 13 pulita (validazione manuale P0)
- [ ] Traduzione completa di architettura, sicurezza e decisioni
- [ ] Immagine Docker/Compose opzionale, solo se richiesta

## Prossime priorità

1. Completare l'orchestrazione autonoma del Project Manager e il ciclo di
   verifica/correzione dei task.
2. Aggiungere inbox delle approvazioni, gate per azioni esterne, trigger
   persistenti e chat PM su Telegram.
3. Raccogliere test reali del provider locale (Ollama, LM Studio, gateway) e
   validare OpenAI/Anthropic con credenziali live.
4. Implementare l'installer SearXNG nativo con opzione `--web=...`.
5. Documentare e implementare il gate di approvazione per le scritture MCP
   distruttive.
6. Completare security review e audit licenze.
7. Riprendere Calendar/Gmail, ingestione documentale e condivisione web verso i
   topic Telegram/streaming progressivo.
8. Valutare un'immagine Docker/Compose solo su richiesta esplicita.

## Rimandato

- Condivisione web verso i topic Telegram e streaming progressivo.
- Calendar e Gmail.
- Docker/Compose come percorso di installazione principale.
- Multi-utente e permessi granulari.
- App mobile nativa.
