import type { AgentService } from '@memora/agent';
import type { OfficeBot, OfficeRequestBrief, OfficeTask, OfficeTaskArtifact } from '@memora/shared';
import { importProjectArtifact, readProjectFile, saveProjectNote } from './project-files.js';
import type { OfficeStore } from './office-store.js';

export class OfficeRunnerError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 400
  ) {
    super(message);
    this.name = 'OfficeRunnerError';
  }
}

export interface OfficeRunnerOptions {
  store: OfficeStore;
  agentService: AgentService;
  log?: (event: string, details?: Record<string, unknown>) => void;
  onApprovalRequired?: (task: OfficeTask, bot: OfficeBot) => void;
  onTaskFinished?: (task: OfficeTask) => void;
}

function safeError(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 4_000);
}

function botSystemPrompt(bot: OfficeBot): string {
  return `Sei ${bot.name}, ${bot.role === 'manager' ? 'il manager' : 'uno specialista'} dell'ufficio Memora.

MISSIONE DEL BOT
${bot.mission}

REGOLE DI LAVORO
- Lavora esclusivamente sul task assegnato e non inventare dati, fonti o artefatti.
- Usa gli strumenti disponibili solo quando servono e rispetta i permessi del bot.
- Se manca un'informazione essenziale, dichiarala come blocco invece di indovinare.
- Consegna un risultato finale utile e verificabile; se produci un documento, crea un artefatto con un nome chiaro.
- Se il task ha una checklist, aggiorna ogni voce con office_update_subtask quando la inizi e quando la completi.
- Chiudi con un riepilogo breve, le fonti o i file prodotti e gli eventuali limiti.${bot.id === 'scribe' ? '\n- Non creare PDF, DOCX o PPTX: produci Markdown e testi; l’impaginazione finale spetta a Impaginatore.' : ''}`;
}

async function taskPrompt(dataDir: string, task: OfficeTask, brief?: OfficeRequestBrief): Promise<string> {
  const inputs: string[] = [];
  if (task.projectId) {
    const refs = [...(task.inputRefs ?? [])];
    if (brief?.templatePath && !refs.includes(brief.templatePath)) refs.push(brief.templatePath);
    for (const ref of refs) {
      try {
        const file = await readProjectFile(dataDir, task.projectId, ref);
        inputs.push(`--- ${ref} ---\n${file.buffer.toString('utf8').slice(0, 30_000)}`);
      } catch {
        inputs.push(`--- ${ref} ---\n(input non leggibile)`);
      }
    }
  }
  const checklist = (task.subtasks ?? []).map(item => `- ${item.id}: ${item.title} [${item.status}]`).join('\n');
  const sharedBrief = brief ? `\n\nBRIEF CONDIVISO DELLA RICHIESTA\nTitolo: ${brief.title}\nObiettivo: ${brief.objective}${brief.audience ? `\nPubblico: ${brief.audience}` : ''}${brief.format ? `\nFormato: ${brief.format}` : ''}${brief.style ? `\nStile: ${brief.style}` : ''}${brief.layout ? `\nLayout: ${brief.layout}` : ''}${brief.templatePath ? `\nTemplate: ${brief.templatePath}` : ''}${brief.documentSpec ? `\nTema strutturato: ${JSON.stringify(brief.documentSpec)}` : ''}${brief.acceptanceCriteria ? `\nCriteri comuni: ${brief.acceptanceCriteria}` : ''}\nREGOLA: tutti i task di questa richiesta devono rispettare lo stesso brief, lo stesso template e lo stesso stile. Non creare varianti grafiche autonome.` : '';
  return `TASK ASSEGNATO
Obiettivo: ${task.objective}${task.acceptanceCriteria ? `\nCriteri di accettazione:\n${task.acceptanceCriteria}` : ''}${task.revisionFeedback ? `\nFeedback della revisione precedente:\n${task.revisionFeedback}` : ''}${checklist ? `\n\nCHECKLIST OPERATIVA\n${checklist}\nAggiorna le voci con office_update_subtask.` : ''}${sharedBrief}${inputs.length > 0 ? `\n\nINPUT DI HANDOFF\n${inputs.join('\n\n')}` : ''}`;
}

/** Esecuzione headless di un task dell'ufficio tramite l'AgentService Pi esistente. */
export class OfficeRunner {
  private readonly store: OfficeStore;
  private readonly agentService: AgentService;
  private readonly log: (event: string, details?: Record<string, unknown>) => void;
  private readonly onApprovalRequired?: (task: OfficeTask, bot: OfficeBot) => void;
  private readonly onTaskFinished?: (task: OfficeTask) => void;
  private readonly active = new Set<string>();

  constructor(options: OfficeRunnerOptions) {
    this.store = options.store;
    this.agentService = options.agentService;
    this.log = options.log ?? (() => undefined);
    this.onApprovalRequired = options.onApprovalRequired;
    this.onTaskFinished = options.onTaskFinished;
  }

  isRunning(taskId: string): boolean {
    return this.active.has(taskId);
  }

  /** Avvia il task e restituisce subito lo stato running; l'esecuzione continua in background. */
  async start(taskId: string): Promise<OfficeTask> {
    const current = this.store.getTask(taskId);
    if (!current) throw new OfficeRunnerError('office_task_not_found', 'Task non trovato', 404);
    const bot = this.store.getBot(current.botId);
    if (!bot) throw new OfficeRunnerError('office_bot_not_found', 'Bot non trovato', 404);
    if (bot.status !== 'active')
      throw new OfficeRunnerError('office_bot_paused', 'Il bot è in pausa', 409);
    if (this.active.has(taskId))
      throw new OfficeRunnerError('office_task_busy', 'Task già in esecuzione', 409);
    const running = await this.store.startTask(taskId);
    this.active.add(taskId);
    void this.execute(taskId, bot, running).finally(() => this.active.delete(taskId));
    return running;
  }

  /** Attende un task fino allo stato terminale; usato dai tool del Project Manager. */
  async waitForTask(taskId: string, timeoutMs = 120_000): Promise<OfficeTask> {
    const deadline = Date.now() + Math.max(1_000, timeoutMs);
    for (;;) {
      const task = this.store.getTask(taskId);
      if (!task) throw new OfficeRunnerError('office_task_not_found', 'Task non trovato', 404);
      if (task.status === 'completed' || task.status === 'failed' || task.status === 'timeout' || task.status === 'interrupted' || task.status === 'cancelled' || task.status === 'waiting_approval' || task.status === 'rejected') return task;
      if (Date.now() >= deadline) {
        throw new OfficeRunnerError('office_task_wait_timeout', 'Il task non è terminato entro il timeout', 408);
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }

  private notifyFinished(taskId: string): void {
    const task = this.store.getTask(taskId);
    if (!task) return;
    try { this.onTaskFinished?.(task); } catch (error) { this.log('office_task_event_failed', { taskId, error: safeError(error) }); }
  }

  private async execute(taskId: string, bot: OfficeBot, task: OfficeTask): Promise<void> {
    let sessionId: string | undefined;
    let timedOut = false;
    try {
      const created = await this.agentService.createSession(
        bot.modelId,
        bot.provider,
        bot.reasoningLevel,
        task.projectId,
        bot.agentProfileId,
        { autoTitle: false, taskId: task.id, extraSystemPrompt: botSystemPrompt(bot) }
      );
      sessionId = created.sessionId;
      await this.store.setTaskSession(taskId, sessionId);
      if (bot.tools.web) await this.agentService.setSessionWebEnabled(sessionId, true);
      if (bot.tools.mcp.enabled.length > 0) {
        await this.agentService.setSessionMcp(
          sessionId,
          bot.tools.mcp.enabled,
          bot.tools.mcp.allowWrites === true
        );
      }

      let timeoutHandle: NodeJS.Timeout | undefined;
      const timeout = new Promise<'timeout'>((resolve) => {
        timeoutHandle = setTimeout(() => {
          timedOut = true;
          void this.agentService.abort(sessionId!).catch(() => undefined);
          resolve('timeout');
        }, bot.limits.timeoutMinutes * 60_000);
      });
      let outcome: 'completed' | 'timeout';
      try {
        const brief = task.requestId ? this.store.getRequestBrief(task.requestId) : undefined;
        const sending = this.agentService
          .sendMessage(sessionId, await taskPrompt(this.agentService.dataDir, task, brief), () => undefined)
          .then(() => 'completed' as const)
          .catch((error: unknown) => {
            if (timedOut) return 'timeout' as const;
            throw error;
          });
        outcome = await Promise.race([sending, timeout]);
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }

      const output = await this.lastAssistantText(sessionId);
      const artifacts = await this.artifacts(sessionId, task);
      const notePath = outcome === 'completed' ? await this.writeHandoffNote(task, output, artifacts, task.approvalRequired || bot.approvalPolicy === 'always' ? 'waiting_approval' : 'completed') : undefined;
      if (outcome === 'timeout') {
        await this.store.finishTask(taskId, {
          status: 'timeout',
          error: `Timeout dopo ${bot.limits.timeoutMinutes} minuti`,
          sessionId,
          ...(output ? { output } : {}),
          artifacts,
        });
        this.notifyFinished(taskId);
      } else if (task.approvalRequired || bot.approvalPolicy === 'always') {
        const now = Date.now();
        await this.store.finishTask(taskId, {
          status: 'waiting_approval',
          sessionId,
          ...(output ? { output } : {}),
          artifacts,
          approval: { status: 'pending', requestedAt: now },
        });
        try { this.onApprovalRequired?.(this.store.getTask(taskId) ?? task, bot); } catch (error) { this.log('office_approval_notify_failed', { taskId, error: safeError(error) }); }
      } else {
        await this.store.finishTask(taskId, {
          status: 'completed',
          sessionId,
          ...(output ? { output } : {}),
          artifacts,
        });
      }
      if (notePath) await this.store.setTaskNotePath(taskId, notePath).catch(() => undefined);
      this.notifyFinished(taskId);
      this.log('office_task_finished', { taskId, botId: bot.id, status: outcome, approvalRequired: task.approvalRequired });
    } catch (error) {
      if (sessionId) await this.agentService.abort(sessionId).catch(() => undefined);
      const output = sessionId ? await this.lastAssistantText(sessionId).catch(() => '') : '';
      const artifacts = sessionId ? await this.artifacts(sessionId, task).catch(() => []) : [];
      await this.store
        .finishTask(taskId, {
          status: 'failed',
          error: safeError(error),
          ...(sessionId ? { sessionId } : {}),
          ...(output ? { output } : {}),
          artifacts,
        })
        .catch(() => undefined);
      this.log('office_task_failed', { taskId, botId: bot.id, error: safeError(error) });
    } finally {
      // Il transcript resta nel JSONL e gli artefatti sono già persistiti.
      // Rilasciare il runtime evita di accumulare una sessione Pi completa per
      // ogni task concluso nella memoria del processo.
      if (sessionId) this.agentService.dispose(sessionId);
    }
  }

  private async lastAssistantText(sessionId: string): Promise<string> {
    try {
      const messages = await this.agentService.getSessionMessages(sessionId);
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index];
        if (message?.role === 'assistant' && message.content.trim()) return message.content.trim();
      }
    } catch {
      // Il task può essere ancora in fase di chiusura; il risultato vuoto non blocca gli artefatti.
    }
    return '';
  }

  private async artifacts(sessionId: string, task: OfficeTask): Promise<OfficeTaskArtifact[]> {
    try {
      const artifacts = await this.agentService.listArtifacts(sessionId);
      const result: OfficeTaskArtifact[] = [];
      for (const artifact of artifacts) {
        let projectPath: string | undefined;
        if (task.projectId) {
          try {
            const full = await this.agentService.getArtifact(sessionId, artifact.id);
            const imported = await importProjectArtifact(
              this.agentService.dataDir,
              task.projectId,
              task.requestId ?? task.id,
              task.id,
              artifact.name,
              full.buffer,
            );
            projectPath = imported.path;
          } catch (error) {
            this.log('office_artifact_promotion_failed', { taskId: task.id, artifactId: artifact.id, error: safeError(error) });
          }
        }
        result.push({
          id: artifact.id,
          name: artifact.name,
          kind: artifact.kind,
          version: artifact.version,
          ...(projectPath ? { projectPath } : {}),
        });
      }
      return result;
    } catch {
      return [];
    }
  }

  private async writeHandoffNote(task: OfficeTask, output: string, artifacts: OfficeTaskArtifact[], status: 'completed' | 'waiting_approval'): Promise<string | undefined> {
    if (!task.projectId || !task.noteRequired || !output.trim()) return undefined;
    const content = `---\ntaskId: ${task.id}\nrequestId: ${task.requestId ?? ''}\nprojectId: ${task.projectId}\nbotId: ${task.botId}\nstatus: ${status}\ncreatedAt: ${new Date().toISOString()}\nartifacts:\n${artifacts.map(artifact => `  - ${artifact.name}${artifact.projectPath ? ` (${artifact.projectPath})` : ''}`).join('\n') || '  []'}\n---\n\n${output.trim()}\n`;
    try {
      return await saveProjectNote(this.agentService.dataDir, task.projectId, task.requestId ?? task.id, task.id, task.botId, content);
    } catch (error) {
      this.log('office_note_write_failed', { taskId: task.id, error: safeError(error) });
      return undefined;
    }
  }
}
