import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CHAT_PROVIDER_IDS,
  PROVIDER_LABELS,
  REASONING_LEVELS,
  type OfficeBot,
  type OfficeBotPatch,
  type OfficeSnapshot,
  type OfficeTaskStatus,
  type ProjectRecord,
  type ProviderId,
  type ProviderModel,
  type ReasoningLevel,
} from '@memora/shared';
import { useI18n } from '../i18n';
import { useModels } from '../hooks/useModels';
import { ModelCombobox } from './ModelCombobox';
import { AppIcon } from './AppIcon';
import {
  artifactPreviewUrl,
  artifactUrl,
  approveOfficeTask,
  createOfficeTask,
  ensureOfficePmSession,
  getOffice,
  rejectOfficeTask,
  listProjects,
  runOfficeTask,
  updateOfficeBot,
} from '../lib/api';

interface OfficePageProps {
  onClose?: () => void;
  onOpenSession: (sessionId: string) => void;
}

interface BotDraft {
  name: string;
  description: string;
  mission: string;
  provider: ProviderId | '';
  modelId: string;
  reasoningLevel: ReasoningLevel;
  status: OfficeBot['status'];
  web: boolean;
  memoryScope: OfficeBot['memoryScope'];
  approvalPolicy: OfficeBot['approvalPolicy'];
  timeoutMinutes: number;
  maxAttempts: number;
}

const STATUS_LABELS: Record<OfficeTaskStatus, string> = {
  queued: 'In coda',
  running: 'In corso',
  completed: 'Completato',
  failed: 'Fallito',
  timeout: 'Timeout',
  interrupted: 'Interrotto',
  cancelled: 'Annullato',
  waiting_approval: 'In attesa di approvazione',
  rejected: 'Rifiutato',
};

function draftFromBot(bot: OfficeBot): BotDraft {
  return {
    name: bot.name,
    description: bot.description,
    mission: bot.mission,
    provider: bot.provider ?? '',
    modelId: bot.modelId ?? '',
    reasoningLevel: bot.reasoningLevel,
    status: bot.status,
    web: bot.tools.web,
    memoryScope: bot.memoryScope,
    approvalPolicy: bot.approvalPolicy,
    timeoutMinutes: bot.limits.timeoutMinutes,
    maxAttempts: bot.limits.maxAttempts,
  };
}

function taskTone(status: OfficeTaskStatus): string {
  if (status === 'running') return 'is-running';
  if (status === 'completed') return 'is-completed';
  if (status === 'failed' || status === 'timeout' || status === 'interrupted' || status === 'rejected') return 'is-failed';
  if (status === 'queued') return 'is-queued';
  if (status === 'waiting_approval') return 'is-approval';
  return '';
}

export function OfficePage({ onClose, onOpenSession }: OfficePageProps) {
  const { t } = useI18n();
  const [snapshot, setSnapshot] = useState<OfficeSnapshot | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const [draft, setDraft] = useState<BotDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [objective, setObjective] = useState('');
  const [criteria, setCriteria] = useState('');
  const [taskProjectId, setTaskProjectId] = useState('');
  const [creating, setCreating] = useState(false);
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [running, setRunning] = useState<Set<string>>(new Set());
  const [openingPm, setOpeningPm] = useState(false);

  const selectedBot = useMemo(
    () => snapshot?.bots.find((bot) => bot.id === selectedBotId) ?? null,
    [selectedBotId, snapshot]
  );
  const modelsProvider: ProviderId = draft?.provider || 'openrouter';
  const {
    models,
    loading: modelsLoading,
    error: modelsError,
    load: reloadModels,
  } = useModels(modelsProvider);
  const projectName = useMemo(
    () => new Map(projects.map((project) => [project.id, project.name])),
    [projects]
  );
  const botName = useMemo(
    () => new Map((snapshot?.bots ?? []).map((bot) => [bot.id, bot.name])),
    [snapshot]
  );

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [next, nextProjects] = await Promise.all([getOffice(), listProjects()]);
      setSnapshot(next);
      setProjects(nextProjects.filter((project) => project.status !== 'archived'));
      setSelectedBotId((current) =>
        current && next.bots.some((bot) => bot.id === current)
          ? current
          : (next.bots[0]?.id ?? null)
      );
      if (quiet)
        setRunning(
          (current) =>
            new Set(
              [...current].filter((id) =>
                next.tasks.some((task) => task.id === id && task.status === 'running')
              )
            )
        );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      void load(true);
    }, 2_000);
    return () => window.clearInterval(timer);
  }, [load]);
  useEffect(() => {
    if (selectedBot) setDraft(draftFromBot(selectedBot));
  }, [selectedBot?.id]);

  const openPmChat = async () => {
    setOpeningPm(true);
    setError(null);
    try {
      const sessionId = await ensureOfficePmSession();
      onOpenSession(sessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setOpeningPm(false);
    }
  };

  const saveBot = async () => {
    if (!selectedBot || !draft) return;
    if (!draft.name.trim()) {
      setError(t('Il nome del bot è obbligatorio.'));
      return;
    }
    if (!draft.mission.trim()) {
      setError(t('La missione del bot è obbligatoria.'));
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const patch: OfficeBotPatch = {
        name: draft.name,
        description: draft.description,
        mission: draft.mission,
        provider: draft.provider || null,
        modelId: draft.modelId.trim() || null,
        reasoningLevel: draft.reasoningLevel,
        status: draft.status,
        tools: { web: draft.web },
        memoryScope: draft.memoryScope,
        approvalPolicy: draft.approvalPolicy,
        limits: { timeoutMinutes: draft.timeoutMinutes, maxAttempts: draft.maxAttempts },
      };
      const updated = await updateOfficeBot(selectedBot.id, patch);
      setDraft(draftFromBot(updated));
      setMessage(t('Impostazioni di {name} salvate.', { name: updated.name }));
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const createAndRun = async () => {
    if (!selectedBot) return;
    if (!objective.trim()) {
      setError(t('Inserisci l’obiettivo del task.'));
      return;
    }
    setCreating(true);
    setError(null);
    setMessage(null);
    try {
      const task = await createOfficeTask({
        botId: selectedBot.id,
        projectId: taskProjectId || null,
        objective: objective.trim(),
        acceptanceCriteria: criteria.trim() || null,
        approvalRequired,
      });
      setObjective('');
      setCriteria('');
      setApprovalRequired(false);
      await load(true);
      await startTask(task.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  const startTask = async (taskId: string) => {
    setRunning((current) => new Set(current).add(taskId));
    setError(null);
    setMessage(null);
    try {
      await runOfficeTask(taskId);
      setMessage(t('Task avviato. Lo stato si aggiorna automaticamente.'));
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setRunning((current) => {
        const next = new Set(current);
        next.delete(taskId);
        return next;
      });
    }
  };

  const decideTask = async (taskId: string, approve: boolean) => {
    setError(null);
    setMessage(null);
    try {
      await (approve ? approveOfficeTask(taskId) : rejectOfficeTask(taskId));
      setMessage(approve ? t('Task approvato.') : t('Task rifiutato.'));
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="office-page">
        <div className="office-loading">{t('Caricamento ufficio…')}</div>
      </div>
    );
  }

  return (
    <div className="office-page">
      <header className="office-header">
        <div>
          <span className="office-eyebrow">{t('Memora Office')}</span>
          <h2>{t('Ufficio')}</h2>
          <p>
            {t(
              'Bot specializzati, task e artefatti in un unico spazio. Il Project Manager coordina il lavoro; qui puoi ispezionare e configurare ogni bot.'
            )}
          </p>
        </div>
        <div className="office-header-actions">
          <button type="button" className="admin-primary" onClick={() => void openPmChat()} disabled={openingPm}>
            {openingPm ? t('Apro…') : t('Chat con il PM')}
          </button>
          <button
            type="button"
            className="admin-secondary"
            onClick={() => void load()}
            disabled={loading}
          >
            {t('Aggiorna')}
          </button>
          {onClose && (
            <button type="button" className="admin-secondary" onClick={onClose}>
              {t('Chiudi')}
            </button>
          )}
        </div>
      </header>

      {snapshot && (
        <div className="office-summary" aria-label={t('Riepilogo ufficio')}>
          <span>
            <strong>{snapshot.summary.activeBots}</strong> {t('bot attivi')}
          </span>
          <span>
            <strong>{snapshot.summary.runningTasks}</strong> {t('task in corso')}
          </span>
          <span>
            <strong>{snapshot.summary.queuedTasks}</strong> {t('in coda')}
          </span>
          <span>
            <strong>{snapshot.summary.completedTasks}</strong> {t('completati')}
          </span>
          {snapshot.summary.waitingApprovalTasks > 0 && (
            <span className="is-alert">
              <strong>{snapshot.summary.waitingApprovalTasks}</strong> {t('da approvare')}
            </span>
          )}
          {snapshot.summary.failedTasks > 0 && (
            <span className="is-alert">
              <strong>{snapshot.summary.failedTasks}</strong> {t('da controllare')}
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="admin-alert is-error" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="admin-alert is-success" role="status">
          {message}
        </div>
      )}

      <div className="office-layout">
        <section className="office-roster" aria-label={t('Bot dell’ufficio')}>
          <div className="office-section-heading">
            <h3>{t('Scrivanie')}</h3>
            <span>{snapshot?.bots.length ?? 0}</span>
          </div>
          <div className="office-bot-list">
            {snapshot?.bots.map((bot) => {
              const activeTask = snapshot.tasks.find(
                (task) =>
                  task.botId === bot.id && (task.status === 'running' || task.status === 'queued')
              );
              return (
                <button
                  key={bot.id}
                  type="button"
                  className={`office-bot-card${bot.id === selectedBotId ? ' is-selected' : ''}${bot.status === 'paused' ? ' is-paused' : ''}`}
                  onClick={() => setSelectedBotId(bot.id)}
                  aria-pressed={bot.id === selectedBotId}
                >
                  <span
                    className="office-bot-icon"
                    style={{ color: bot.color, backgroundColor: `${bot.color}18` }}
                  >
                    <AppIcon name={bot.icon} size={20} />
                  </span>
                  <span className="office-bot-main">
                    <strong>{bot.name}</strong>
                    <small>
                      {bot.role === 'manager' ? t('Manager') : t('Specialista')} ·{' '}
                      {bot.status === 'paused' ? t('In pausa') : t('Attivo')}
                    </small>
                    {activeTask && (
                      <small className="office-bot-current">
                        {t('Task: {title}', { title: activeTask.objective.slice(0, 70) })}
                      </small>
                    )}
                  </span>
                  <span
                    className={`office-status-dot ${activeTask?.status === 'running' ? 'is-running' : bot.status === 'paused' ? 'is-paused' : ''}`}
                    aria-label={
                      activeTask?.status === 'running'
                        ? t('In corso')
                        : bot.status === 'paused'
                          ? t('In pausa')
                          : t('Attivo')
                    }
                  />
                </button>
              );
            })}
            {snapshot?.bots.length === 0 && (
              <p className="office-empty">{t('Nessun bot configurato.')}</p>
            )}
          </div>
        </section>

        <section className="office-workspace" aria-label={t('Workspace del bot')}>
          {!selectedBot || !draft ? (
            <div className="office-empty">
              {t('Seleziona un bot per configurare il workspace.')}
            </div>
          ) : (
            <>
              <div className="office-bot-heading">
                <span
                  className="office-bot-icon is-large"
                  style={{ color: selectedBot.color, backgroundColor: `${selectedBot.color}18` }}
                >
                  <AppIcon name={selectedBot.icon} size={26} />
                </span>
                <div>
                  <span className="office-eyebrow">
                    {selectedBot.role === 'manager' ? t('Regia') : t('Specialista')}
                  </span>
                  <h3>{selectedBot.name}</h3>
                  <p>{selectedBot.description}</p>
                </div>
              </div>

              {selectedBot.role === 'manager' && (
                <div className="office-manager-note">
                  <strong>{t('Il Project Manager coordina, non esegue i task.')}</strong>
                  <p>{t('Per una richiesta usa la chat dedicata: il PM sceglierà gli specialisti, creerà i task e ti riporterà il risultato.')}</p>
                  <button type="button" className="admin-primary" onClick={() => void openPmChat()} disabled={openingPm}>
                    {openingPm ? t('Apro…') : t('Apri chat con il PM')}
                  </button>
                </div>
              )}
              <form
                className="office-task-form"
                hidden={selectedBot.role === 'manager'}
                onSubmit={(event) => {
                  event.preventDefault();
                  void createAndRun();
                }}
              >
                <div className="office-section-heading">
                  <h4>{t('Nuovo task')}</h4>
                  <span>{t('Manuale')}</span>
                </div>
                <label className="admin-label">
                  {t('Obiettivo')}
                  <textarea
                    value={objective}
                    onChange={(event) => setObjective(event.target.value)}
                    rows={3}
                    placeholder={t('Descrivi il risultato atteso…')}
                  />
                </label>
                <label className="admin-label">
                  {t('Criteri di accettazione')}
                  <textarea
                    value={criteria}
                    onChange={(event) => setCriteria(event.target.value)}
                    rows={2}
                    placeholder={t('Come sapremo che il task è completo?')}
                  />
                </label>
                <div className="office-task-form-row">
                  <label className="admin-label">
                    {t('Progetto')}
                    <select
                      value={taskProjectId}
                      onChange={(event) => setTaskProjectId(event.target.value)}
                    >
                      <option value="">{t('Nessun progetto')}</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="admin-primary"
                    disabled={creating || selectedBot.status === 'paused'}
                  >
                    {creating ? t('Avvio…') : t('Crea ed esegui')}
                  </button>
                </div>
                <label className="office-check">
                  <input
                    type="checkbox"
                    checked={approvalRequired}
                    onChange={(event) => setApprovalRequired(event.target.checked)}
                  />{' '}
                  {t('Richiedi approvazione prima di completare')}
                </label>
              </form>

              <details className="office-settings" open>
                <summary>{t('Impostazioni di {name}', { name: selectedBot.name })}</summary>
                <div className="admin-grid-2">
                  <label className="admin-label">
                    {t('Nome')}
                    <input
                      value={draft.name}
                      onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    />
                  </label>
                  <label className="admin-label">
                    {t('Stato')}
                    <select
                      value={draft.status}
                      onChange={(event) =>
                        setDraft({ ...draft, status: event.target.value as OfficeBot['status'] })
                      }
                    >
                      <option value="active">{t('Attivo')}</option>
                      <option value="paused">{t('In pausa')}</option>
                    </select>
                  </label>
                </div>
                <label className="admin-label">
                  {t('Descrizione')}
                  <input
                    value={draft.description}
                    onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                  />
                </label>
                <label className="admin-label">
                  {t('Missione')}
                  <textarea
                    value={draft.mission}
                    onChange={(event) => setDraft({ ...draft, mission: event.target.value })}
                    rows={6}
                  />
                </label>
                <div className="admin-grid-2">
                  <label className="admin-label">
                    {t('Provider')}
                    <select
                      value={draft.provider}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          provider: event.target.value as ProviderId | '',
                          modelId: '',
                        })
                      }
                    >
                      <option value="">{t('Default di sistema')}</option>
                      {CHAT_PROVIDER_IDS.map((provider) => (
                        <option key={provider} value={provider}>
                          {PROVIDER_LABELS[provider]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="admin-label">
                    {t('Reasoning')}
                    <select
                      value={draft.reasoningLevel}
                      onChange={(event) =>
                        setDraft({ ...draft, reasoningLevel: event.target.value as ReasoningLevel })
                      }
                    >
                      {REASONING_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="admin-label">
                  {t('Modello')}
                  {draft.provider ? (
                    <>
                      <ModelCombobox
                        models={models as unknown as ProviderModel[]}
                        provider={modelsProvider}
                        value={draft.modelId}
                        onChange={(modelId) => setDraft({ ...draft, modelId })}
                        loading={modelsLoading}
                        onRefresh={() => void reloadModels()}
                      />
                      {modelsError && <small className="admin-field-note">{modelsError}</small>}
                      <small className="admin-field-note">
                        {draft.modelId
                          ? draft.modelId
                          : t('Usa il modello predefinito del provider')}
                      </small>
                    </>
                  ) : (
                    <small className="admin-field-note">
                      {t('Seleziona un provider per scegliere un modello specifico.')}
                    </small>
                  )}
                </div>
                <div className="admin-grid-2">
                  <label className="admin-label">
                    {t('Memoria')}
                    <select
                      value={draft.memoryScope}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          memoryScope: event.target.value as OfficeBot['memoryScope'],
                        })
                      }
                    >
                      <option value="project">{t('Progetto')}</option>
                      <option value="global">{t('Globale')}</option>
                      <option value="bot">{t('Solo bot')}</option>
                    </select>
                  </label>
                  <label className="admin-label">
                    {t('Approvazioni')}
                    <select
                      value={draft.approvalPolicy}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          approvalPolicy: event.target.value as OfficeBot['approvalPolicy'],
                        })
                      }
                    >
                      <option value="external">{t('Solo azioni esterne')}</option>
                      <option value="always">{t('Sempre')}</option>
                      <option value="never">{t('Mai')}</option>
                    </select>
                  </label>
                </div>
                <div className="admin-grid-2">
                  <label className="admin-label">
                    {t('Timeout (minuti)')}
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={draft.timeoutMinutes}
                      onChange={(event) =>
                        setDraft({ ...draft, timeoutMinutes: Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="admin-label">
                    {t('Tentativi massimi')}
                    <input
                      type="number"
                      min={1}
                      max={3}
                      value={draft.maxAttempts}
                      onChange={(event) =>
                        setDraft({ ...draft, maxAttempts: Number(event.target.value) })
                      }
                    />
                  </label>
                </div>
                <label className="office-check">
                  <input
                    type="checkbox"
                    checked={draft.web}
                    onChange={(event) => setDraft({ ...draft, web: event.target.checked })}
                  />{' '}
                  {t('Accesso web')}
                </label>
                <div className="admin-actions">
                  <button
                    type="button"
                    className="admin-primary"
                    onClick={() => void saveBot()}
                    disabled={saving}
                  >
                    {saving ? t('Salvo…') : t('Salva impostazioni')}
                  </button>
                </div>
              </details>
            </>
          )}
        </section>
      </div>

      <section className="office-tasks" aria-label={t('Task dell’ufficio')}>
        <div className="office-section-heading">
          <h3>{t('Bacheca')}</h3>
          <span>{snapshot?.tasks.length ?? 0}</span>
        </div>
        {snapshot?.tasks.length === 0 && (
          <p className="office-empty">
            {t('Nessun task ancora. Creane uno dalla scrivania di un bot.')}
          </p>
        )}
        <div className="office-task-list">
          {snapshot?.tasks.map((task) => (
            <article key={task.id} className={`office-task-card ${taskTone(task.status)}`}>
              <div className="office-task-card-head">
                <div>
                  <span className="office-task-bot">{botName.get(task.botId) ?? task.botId}</span>
                  <h4>{task.objective}</h4>
                </div>
                <span className={`office-task-status ${taskTone(task.status)}`}>
                  {STATUS_LABELS[task.status]}
                </span>
              </div>
              <div className="office-task-meta">
                {task.projectId && <span>{projectName.get(task.projectId) ?? task.projectId}</span>}
                <span>
                  {t('Tentativo {attempt}/{max}', {
                    attempt: task.attempts,
                    max: task.maxAttempts,
                  })}
                </span>
                {task.artifacts.length > 0 && (
                  <span>{t('{count} artefatti', { count: task.artifacts.length })}</span>
                )}
              </div>
              {task.status === 'waiting_approval' && (
                <div className="office-approval-preview">
                  <strong>{t('Cosa stai approvando')}</strong>
                  <p>{t('Controlla gli artefatti qui sotto oppure apri la chat del task per vedere il risultato completo. L’output tecnico è separato per non confondere HTML, CSS o testo di servizio con il deliverable.')}</p>
                </div>
              )}
              {task.output && task.artifacts.length === 0 && task.status !== 'waiting_approval' && (
                <div className="office-task-output">{task.output}</div>
              )}
              {task.output && (task.artifacts.length > 0 || task.status === 'waiting_approval') && (
                <details className="office-task-technical">
                  <summary>{t('Output tecnico del task')}</summary>
                  <div className="office-task-output">{task.output}</div>
                </details>
              )}
              {task.error && <div className="office-task-error">{task.error}</div>}
              {task.artifacts.length > 0 && (
                <div className="office-artifacts">
                  {task.artifacts.map((artifact) =>
                    task.sessionId ? (
                      <span className="office-artifact" key={artifact.id}>
                        <a
                          href={artifactPreviewUrl(task.sessionId, artifact.id)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {artifact.name}
                        </a>
                        <a
                          href={artifactUrl(task.sessionId, artifact.id)}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={t('Scarica {name}', { name: artifact.name })}
                        >
                          ↓
                        </a>
                      </span>
                    ) : (
                      <span className="office-artifact" key={artifact.id}>
                        {artifact.name}
                      </span>
                    )
                  )}
                </div>
              )}
              <div className="office-task-actions">
                {task.status === 'waiting_approval' && (
                  <>
                    <button type="button" className="admin-primary" onClick={() => void decideTask(task.id, true)}>
                      {t('Approva')}
                    </button>
                    <button type="button" className="admin-secondary" onClick={() => void decideTask(task.id, false)}>
                      {t('Rifiuta')}
                    </button>
                  </>
                )}
                {task.sessionId && (
                  <button
                    type="button"
                    className="admin-secondary"
                    onClick={() => onOpenSession(task.sessionId!)}
                  >
                    {t('Apri chat')}
                  </button>
                )}
                {(task.status === 'queued' ||
                  task.status === 'failed' ||
                  task.status === 'timeout' ||
                  task.status === 'interrupted') && (
                  <button
                    type="button"
                    className="admin-secondary"
                    onClick={() => void startTask(task.id)}
                    disabled={running.has(task.id)}
                  >
                    {running.has(task.id) ? t('Avvio…') : t('Esegui')}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
