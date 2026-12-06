import type { AgentService } from '@memora/agent';
import { OFFICE_PM_PROFILE_ID, type OfficeTask } from '@memora/shared';
import type { OfficeEvent, OfficeEventStore } from './office-events.js';
import type { OfficeStore } from './office-store.js';
import type { TurnManager } from './turn-manager.js';

export interface OfficeWorkerOptions {
  store: OfficeStore;
  events: OfficeEventStore;
  agentService: AgentService;
  turns: TurnManager;
  log?: (event: string, details?: Record<string, unknown>) => void;
  intervalMs?: number;
}

function eventLabel(type: OfficeEvent['type']): string {
  switch (type) {
    case 'task.completed': return 'Un task è stato completato';
    case 'task.failed': return 'Un task è fallito';
    case 'task.timeout': return 'Un task è andato in timeout';
    case 'task.waiting_approval': return 'Un task richiede una decisione';
    case 'task.approved': return 'Un task è stato approvato';
    case 'task.revision_requested': return 'Un task è stato rifiutato e richiede una revisione';
    case 'task.closed': return 'Un task è stato chiuso';
  }
}

function safe(value: string, max = 6_000): string {
  return value.trim().slice(0, max);
}

/** Worker seriale: traduce eventi Office in turni PM brevi. */
export class OfficeWorker {
  private readonly store: OfficeStore;
  private readonly events: OfficeEventStore;
  private readonly agentService: AgentService;
  private readonly turns: TurnManager;
  private readonly log: (event: string, details?: Record<string, unknown>) => void;
  private readonly intervalMs: number;
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  private busy = false;

  constructor(options: OfficeWorkerOptions) {
    this.store = options.store;
    this.events = options.events;
    this.agentService = options.agentService;
    this.turns = options.turns;
    this.log = options.log ?? (() => undefined);
    this.intervalMs = options.intervalMs ?? 1_500;
  }

  start(): void {
    if (this.timer) return;
    this.stopped = false;
    this.tick();
    this.timer = setInterval(() => { void this.tick(); }, this.intervalMs);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  private async tick(): Promise<void> {
    if (this.stopped || this.busy) return;
    this.busy = true;
    try {
      const event = this.events.listPending(1)[0];
      if (!event) return;
      await this.process(event);
    } catch (error) {
      this.log('office_worker_error', { error: error instanceof Error ? error.message : String(error) });
    } finally {
      this.busy = false;
    }
  }

  private async ensurePmSession(projectId?: string): Promise<string> {
    const existing = this.store.getPmControlSessionId(projectId);
    if (existing) {
      try {
        await this.agentService.resumeSession(existing);
        return existing;
      } catch {
        await this.store.clearPmControlSessionId(projectId);
      }
    }
    const pm = this.store.getBot('pm');
    if (!pm) throw new Error('office_pm_not_found');
    const created = await this.agentService.createSession(
      pm.modelId,
      pm.provider,
      pm.reasoningLevel,
      projectId,
      pm.agentProfileId ?? OFFICE_PM_PROFILE_ID,
      { autoTitle: false, officePm: true, ...(projectId ? { officeProjectId: projectId } : {}) },
    );
    await this.store.setPmControlSessionId(created.sessionId, projectId);
    await this.agentService.renameSession(created.sessionId, projectId ? 'PM Control · progetto' : 'PM Control · Regia').catch(() => undefined);
    return created.sessionId;
  }

  private prompt(event: OfficeEvent, task: OfficeTask): string {
    const snapshot = this.store.snapshot();
    const request = event.requestId ? snapshot.requests.find(item => item.requestId === event.requestId) : undefined;
    const progress = request ? `${request.completed}/${request.total} completati, ${request.running} in corso, ${request.waitingApproval} in attesa` : 'nessun progresso di richiesta disponibile';
    const artifacts = task.artifacts.map(artifact => `- ${artifact.name}${artifact.projectPath ? ` (${artifact.projectPath})` : ''}`).join('\n') || '- nessuno';
    return `Evento Office: ${eventLabel(event.type)}.

TASK
- id: ${task.id}
- requestId: ${task.requestId ?? 'nessuno'}
- bot: ${task.botId}
- progetto: ${task.projectId ?? 'nessuno'}
- stato: ${task.status}
- obiettivo: ${task.objective}
- tentativi: ${task.attempts}/${task.maxAttempts}
${task.notePath ? `- nota di handoff: ${task.notePath}` : ''}
- progresso richiesta: ${progress}

ARTEFATTI
${artifacts}

RISULTATO DEL TASK
${safe(task.output ?? task.error ?? '')}

ISTRUZIONI DA PROJECT MANAGER
- Sei in un turno interno di orchestrazione. Non scrivere messaggi all'utente e non produrre riepiloghi: usa i tool, aggiorna lo stato e termina.
- Sei il PM dell'ufficio. Leggi il risultato e verifica il lavoro.
- Se il task appena completato deve alimentare altre consegne, crea task figli con lo stesso requestId, dependsOn e inputRefs alla nota appena prodotta, poi avviali.
- Se la richiesta ha task ancora in corso, non attendere con office_wait_task: termina il turno e lascia che gli eventi successivi ti risveglino.
- Se tutti i task della richiesta sono completati, verifica il risultato e pubblica una sola Consegna nel progetto con office_publish_result, passando lo stesso requestId della richiesta.
- La Consegna sostituisce la vecchia chat di risultato: non creare sessioni di risultato separate.
- Se il task è in attesa di approvazione, non inviare messaggi: la scheda Task mostra già la decisione all'utente.
- Se il task è fallito, decidi se riprovare, creare una revisione o chiudere; non inventare un esito.
- Non creare task duplicati e non superare i limiti della richiesta.`;
  }

  private async process(event: OfficeEvent): Promise<void> {
    const claimed = await this.events.claim(event.id);
    if (!claimed) return;
    try {
      const task = this.store.getTask(claimed.taskId);
      if (!task) {
        await this.events.complete(claimed.id);
        return;
      }
      const pmSessionId = await this.ensurePmSession(claimed.projectId);
      const turn = this.turns.start(pmSessionId, this.prompt(claimed, task));
      const startedAt = Date.now();
      while (!this.stopped) {
        const current = this.turns.getTurn(turn.turnId);
        if (!current || current.status === 'completed') {
          await this.events.complete(claimed.id);
          return;
        }
        if (current.status === 'failed' || current.status === 'aborted' || current.status === 'interrupted') {
          await this.events.fail(claimed.id, current.error ?? current.status);
          return;
        }
        if (Date.now() - startedAt > 10 * 60_000) {
          await this.events.fail(claimed.id, 'office_worker_timeout');
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    } catch (error) {
      await this.events.fail(claimed.id, error instanceof Error ? error.message : String(error));
    }
  }
}
