import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CHAT_PROVIDER_IDS,
  PROVIDER_LABELS,
  REASONING_LEVELS,
  type OfficeBot,
  type OfficeBotPatch,
  type OfficeSnapshot,
  type OfficeTask,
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
import { OfficeSessionChat } from './OfficeSessionChat';
import { OfficeSubtaskChecklist } from './OfficeSubtaskChecklist';
import { ConfirmDialog } from './ConfirmDialog';
import {
  approveOfficeTask,
  artifactPreviewUrl,
  projectFileUrl,
  artifactUrl,
  answerOfficeQuestion,
  archiveOfficeTask,
  closeOfficeTask,
  deleteOfficeTask,
  createOfficeDirectChat,
  ensureOfficePmSession,
  getOffice,
  listProjects,
  rejectOfficeTask,
  updateOfficeBot,
} from '../lib/api';

interface OfficePageProps {
  onClose?: () => void;
  onSessionsChanged?: () => void;
  onOpenProjectSettings?: (projectId: string) => void;
}

type OfficeTab = 'regia' | 'tasks' | 'specialists';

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

const TASK_LABELS: Record<OfficeTaskStatus, string> = {
  queued: 'In coda',
  running: 'In corso',
  waiting_approval: 'In attesa di approvazione',
  revision_requested: 'Revisione richiesta',
  completed: 'Completato',
  failed: 'Fallito',
  timeout: 'Timeout',
  interrupted: 'Interrotto',
  cancelled: 'Annullato',
  rejected: 'Rifiutato',
  closed: 'Chiuso',
};

function GearIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21h-4v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-2.8-2.8.1-.1A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.6-1H3v-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 2.8-2.8.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6V3h4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 2.8 2.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1v4h-.1a1.7 1.7 0 0 0-1.6 1Z" />
    </svg>
  );
}

const KANBAN_COLUMNS: Array<{ id: string; label: string; statuses: OfficeTaskStatus[] }> = [
  { id: 'queued', label: 'In coda', statuses: ['queued'] },
  { id: 'running', label: 'In corso', statuses: ['running'] },
  { id: 'approval', label: 'In attesa di approvazione', statuses: ['waiting_approval', 'revision_requested'] },
  { id: 'closed', label: 'Conclusi', statuses: ['completed', 'failed', 'timeout', 'interrupted', 'cancelled', 'rejected', 'closed'] },
];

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
  if (status === 'waiting_approval' || status === 'revision_requested') return 'is-approval';
  if (status === 'queued') return 'is-queued';
  if (status === 'failed' || status === 'timeout' || status === 'interrupted' || status === 'rejected') return 'is-failed';
  return '';
}

const TERMINAL_TASK_STATUSES: OfficeTaskStatus[] = ['completed', 'failed', 'timeout', 'interrupted', 'cancelled', 'rejected', 'closed'];
function isTerminalTask(task: OfficeTask): boolean {
  return TERMINAL_TASK_STATUSES.includes(task.status);
}

function BotSettingsDialog({ bot, onClose, onSaved }: { bot: OfficeBot; onClose: () => void; onSaved: (bot: OfficeBot) => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<BotDraft>(() => draftFromBot(bot));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const provider: ProviderId = draft.provider || 'openrouter';
  const { models, loading, error: modelsError, load } = useModels(provider);

  const save = async () => {
    if (!draft.name.trim() || !draft.mission.trim()) {
      setError(t('Nome e missione sono obbligatori.'));
      return;
    }
    setSaving(true);
    setError(null);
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
      onSaved(await updateOfficeBot(bot.id, patch));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="office-dialog-backdrop" role="presentation" onClick={() => { if (!saving) onClose(); }}>
      <section className="office-settings-dialog" role="dialog" aria-modal="true" aria-label={t('Impostazioni di {name}', { name: bot.name })} onClick={event => event.stopPropagation()}>
        <header>
          <div>
            <span className="office-eyebrow">{t('Ufficio')}</span>
            <h2>{t('Impostazioni di {name}', { name: bot.name })}</h2>
          </div>
          <button type="button" className="admin-secondary" onClick={onClose} disabled={saving}>{t('Chiudi')}</button>
        </header>
        {error && <div className="admin-alert is-error" role="alert">{error}</div>}
        <div className="admin-grid-2">
          <label className="admin-label">{t('Nome')}<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
          <label className="admin-label">{t('Stato')}<select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as OfficeBot['status'] })}><option value="active">{t('Attivo')}</option><option value="paused">{t('In pausa')}</option></select></label>
        </div>
        <label className="admin-label">{t('Descrizione')}<input value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></label>
        <label className="admin-label">{t('Missione')}<textarea value={draft.mission} onChange={event => setDraft({ ...draft, mission: event.target.value })} rows={7} /></label>
        <div className="admin-grid-2">
          <label className="admin-label">{t('Provider')}<select value={draft.provider} onChange={event => setDraft({ ...draft, provider: event.target.value as ProviderId | '', modelId: '' })}><option value="">{t('Default di sistema')}</option>{CHAT_PROVIDER_IDS.map(item => <option key={item} value={item}>{PROVIDER_LABELS[item]}</option>)}</select></label>
          <label className="admin-label">{t('Reasoning')}<select value={draft.reasoningLevel} onChange={event => setDraft({ ...draft, reasoningLevel: event.target.value as ReasoningLevel })}>{REASONING_LEVELS.map(level => <option key={level} value={level}>{level}</option>)}</select></label>
        </div>
        <div className="admin-label">{t('Modello')}
          {draft.provider ? <><ModelCombobox models={models as unknown as ProviderModel[]} provider={provider} value={draft.modelId} onChange={modelId => setDraft({ ...draft, modelId })} loading={loading} onRefresh={() => void load()} />{modelsError && <small className="admin-field-note">{modelsError}</small>}<small className="admin-field-note">{draft.modelId || t('Usa il modello predefinito del provider')}</small></> : <small className="admin-field-note">{t('Seleziona un provider per scegliere un modello specifico.')}</small>}
        </div>
        <div className="admin-grid-2">
          <label className="admin-label">{t('Memoria')}<select value={draft.memoryScope} onChange={event => setDraft({ ...draft, memoryScope: event.target.value as OfficeBot['memoryScope'] })}><option value="project">{t('Progetto')}</option><option value="global">{t('Globale')}</option><option value="bot">{t('Solo bot')}</option></select></label>
          <label className="admin-label">{t('Approvazioni')}<select value={draft.approvalPolicy} onChange={event => setDraft({ ...draft, approvalPolicy: event.target.value as OfficeBot['approvalPolicy'] })}><option value="external">{t('Solo azioni esterne')}</option><option value="always">{t('Sempre')}</option><option value="never">{t('Mai')}</option></select></label>
        </div>
        <div className="admin-grid-2">
          <label className="admin-label">{t('Timeout (minuti)')}<input type="number" min={1} max={120} value={draft.timeoutMinutes} onChange={event => setDraft({ ...draft, timeoutMinutes: Number(event.target.value) })} /></label>
          <label className="admin-label">{t('Tentativi massimi')}<input type="number" min={1} max={3} value={draft.maxAttempts} onChange={event => setDraft({ ...draft, maxAttempts: Number(event.target.value) })} /></label>
        </div>
        <label className="office-check"><input type="checkbox" checked={draft.web} onChange={event => setDraft({ ...draft, web: event.target.checked })} /> {t('Accesso web')}</label>
        <div className="admin-actions"><button type="button" className="admin-primary" onClick={() => void save()} disabled={saving}>{saving ? t('Salvo…') : t('Salva impostazioni')}</button></div>
      </section>
    </div>
  );
}

function TaskDecisionDialog({ task, action, onClose, onConfirm }: { task: OfficeTask; action: 'reject' | 'close'; onClose: () => void; onConfirm: (note: string) => Promise<void> }) {
  const { t } = useI18n();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try { await onConfirm(note.trim()); } catch (err) { setError(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); }
  };
  return (
    <div className="office-dialog-backdrop" role="presentation" onClick={() => { if (!busy) onClose(); }}>
      <section className="office-decision-dialog" role="dialog" aria-modal="true" aria-label={`${action === 'reject' ? t('Rifiuta e correggi') : t('Chiudi il task')}: ${task.objective}`} onClick={event => event.stopPropagation()}>
        <h2>{action === 'reject' ? t('Rifiuta e correggi') : t('Chiudi il task')}</h2>
        <p>{action === 'reject' ? t('Il PM userà la motivazione per preparare una revisione dello stesso lavoro. Il task originale resta nello storico.') : t('Il task verrà chiuso senza una nuova revisione. Output e artefatti restano consultabili.')}</p>
        {error && <div className="admin-alert is-error" role="alert">{error}</div>}
        <label className="admin-label">{t('Motivazione (opzionale)')}<textarea rows={3} value={note} onChange={event => setNote(event.target.value)} placeholder={action === 'reject' ? t('Cosa deve cambiare?') : t('Perché chiudiamo questo lavoro?')} /></label>
        <div className="admin-actions">
          <button type="button" className="admin-primary" onClick={() => void submit()} disabled={busy}>{busy ? t('Invio…') : action === 'reject' ? t('Rifiuta e crea revisione') : t('Chiudi task')}</button>
          <button type="button" className="admin-secondary" onClick={onClose} disabled={busy}>{t('Annulla')}</button>
        </div>
      </section>
    </div>
  );
}

function ApprovalInbox({ tasks, botName, onApprove, onReject, onClose }: {
  tasks: OfficeTask[];
  botName: Map<string, string>;
  onApprove: (task: OfficeTask) => void;
  onReject: (task: OfficeTask) => void;
  onClose: (task: OfficeTask) => void;
}) {
  const { t } = useI18n();
  if (tasks.length === 0) return null;
  return (
    <section className="office-approval-inbox" aria-label={t('Richieste di approvazione')}>
      <div className="office-section-heading"><h3>{t('Il PM chiede una decisione')}</h3><span>{tasks.length}</span></div>
      {tasks.map(task => (
        <article className="office-approval-card" key={task.id}>
          <div>
            <span className="office-task-bot">{botName.get(task.botId) ?? task.botId}</span>
            <h4>{task.objective}</h4>
            <OfficeSubtaskChecklist subtasks={task.subtasks ?? []} compact />
            {task.artifacts.length > 0 && <div className="office-artifacts">{task.artifacts.map(artifact => task.sessionId ? <span className="office-artifact" key={artifact.id}><a href={artifactPreviewUrl(task.sessionId, artifact.id)} target="_blank" rel="noreferrer">{artifact.name}</a><a href={artifactUrl(task.sessionId, artifact.id)} target="_blank" rel="noreferrer" aria-label={t('Scarica {name}', { name: artifact.name })}>↓</a>{artifact.projectPath && task.projectId && <a href={projectFileUrl(task.projectId, artifact.projectPath)} target="_blank" rel="noreferrer" aria-label={t('Apri nel progetto')}>↗</a>}</span> : null)}</div>}
          </div>
          <div className="office-approval-actions">
            <button type="button" className="admin-primary" onClick={() => onApprove(task)}>{t('Approva')}</button>
            <button type="button" className="admin-secondary" onClick={() => onReject(task)}>{t('Rifiuta e correggi')}</button>
            <button type="button" className="admin-secondary" onClick={() => onClose(task)}>{t('Chiudi')}</button>
          </div>
        </article>
      ))}
    </section>
  );
}

export function OfficePage({ onClose, onSessionsChanged, onOpenProjectSettings }: OfficePageProps) {
  const { t } = useI18n();
  const [snapshot, setSnapshot] = useState<OfficeSnapshot | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<OfficeTab>('regia');
  const [pmSessionId, setPmSessionId] = useState<string | null>(null);
  const [pmLoading, setPmLoading] = useState(true);
  const [pmProjectId, setPmProjectId] = useState(() => typeof window === 'undefined' ? '' : localStorage.getItem('memora-office-project') ?? '');
  const [settingsBotId, setSettingsBotId] = useState<string | null>(null);
  const [detailBotId, setDetailBotId] = useState<string | null>(null);
  const [chatTask, setChatTask] = useState<OfficeTask | null>(null);
  const [directChat, setDirectChat] = useState<{ sessionId: string; title: string } | null>(null);
  const [decision, setDecision] = useState<{ task: OfficeTask; action: 'reject' | 'close' } | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<OfficeTask | null>(null);
  const [closedOpen, setClosedOpen] = useState(false);
  const [approvalsOpen, setApprovalsOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [next, nextProjects] = await Promise.all([getOffice(), listProjects()]);
      setSnapshot(next);
      setProjects(nextProjects.filter(project => project.status !== 'archived'));
      setError(null);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { if (!quiet) setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const timer = window.setInterval(() => { void load(true); }, 2_000); return () => window.clearInterval(timer); }, [load]);
  useEffect(() => {
    let cancelled = false;
    setPmLoading(true);
    setPmSessionId(null);
    void ensureOfficePmSession(pmProjectId || undefined)
      .then(id => { if (!cancelled) { setPmSessionId(id); setPmLoading(false); } })
      .catch(err => { if (!cancelled) { setError(err instanceof Error ? err.message : String(err)); setPmLoading(false); } });
    return () => { cancelled = true; };
  }, [pmProjectId]);

  const pmProject = projects.find(project => project.id === pmProjectId) ?? null;
  const selectProject = (projectId: string) => {
    setPmProjectId(projectId);
    if (typeof window !== 'undefined') {
      if (projectId) localStorage.setItem('memora-office-project', projectId);
      else localStorage.removeItem('memora-office-project');
    }
  };
  useEffect(() => {
    if (loading || !pmProjectId) return;
    if (!projects.some(project => project.id === pmProjectId)) {
      setPmProjectId('');
      localStorage.removeItem('memora-office-project');
    }
  }, [loading, pmProjectId, projects]);

  const selectedSettingsBot = snapshot?.bots.find(bot => bot.id === settingsBotId) ?? null;
  const selectedDetailBot = snapshot?.bots.find(bot => bot.id === detailBotId) ?? null;
  const specialists = snapshot?.bots.filter(bot => bot.role === 'specialist') ?? [];
  const projectTasks = (snapshot?.tasks ?? []).filter(task => !pmProjectId || task.projectId === pmProjectId);
  const activeProjectTasks = projectTasks.filter(task => !task.archived);
  const pendingApprovals = activeProjectTasks.filter(task => task.status === 'waiting_approval');
  const allPendingApprovals = (snapshot?.tasks ?? []).filter(task => task.status === 'waiting_approval');
  const requests = (snapshot?.requests ?? []).filter(request => (!pmProjectId || request.projectId === pmProjectId) && (request.running > 0 || request.waitingApproval > 0));
  const allTerminalTasks = (snapshot?.tasks ?? []).filter(isTerminalTask);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayStartMs = todayStart.getTime();
  const todayClosedTasks = activeProjectTasks.filter(task => isTerminalTask(task) && (task.finishedAt ?? task.updatedAt) >= todayStartMs);
  const scopedSummary = snapshot ? {
    ...snapshot.summary,
    runningTasks: activeProjectTasks.filter(task => task.status === 'running').length,
    queuedTasks: activeProjectTasks.filter(task => task.status === 'queued').length,
    waitingApprovalTasks: pendingApprovals.length,
    failedTasks: activeProjectTasks.filter(task => ['failed', 'timeout', 'interrupted', 'rejected'].includes(task.status)).length,
    completedTasks: activeProjectTasks.filter(task => task.status === 'completed').length,
  } : null;

  const activeQuestion = snapshot?.questions?.find(question => question.sessionId === pmSessionId) ?? null;
  const activeTaskFor = (botId: string) => activeProjectTasks.find(task => task.botId === botId && (task.status === 'running' || task.status === 'queued' || task.status === 'waiting_approval'));
  const activeChatTask = chatTask ? snapshot?.tasks.find(task => task.id === chatTask.id) ?? chatTask : null;
  const botName = useMemo(() => new Map((snapshot?.bots ?? []).map(bot => [bot.id, bot.name])), [snapshot]);
  const projectName = useMemo(() => new Map(projects.map(project => [project.id, project.name])), [projects]);

  const decide = async (task: OfficeTask, action: 'approve' | 'reject' | 'close', note?: string) => {
    setError(null);
    setMessage(null);
    try {
      if (action === 'approve') await approveOfficeTask(task.id);
      else if (action === 'reject') {
        const result = await rejectOfficeTask(task.id, note);
        setMessage(t('Revisione creata per il task.'));
        setDecision(null);
        if (result.revision.sessionId) setChatTask(result.revision);
      } else {
        await closeOfficeTask(task.id, note);
        setDecision(null);
        setMessage(t('Task chiuso.'));
      }
      await load(true);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  };

  const isDeletableTask = (task: OfficeTask): boolean => ['queued', 'revision_requested', 'completed', 'failed', 'timeout', 'interrupted', 'cancelled', 'rejected', 'closed'].includes(task.status);
  const confirmDeleteTask = async () => {
    if (!taskToDelete) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteOfficeTask(taskToDelete.id);
      if (chatTask?.id === taskToDelete.id) setChatTask(null);
      setTaskToDelete(null);
      setMessage(t('Task eliminato.'));
      await load(true);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const toggleArchive = async (task: OfficeTask, archived: boolean) => {
    setError(null);
    try {
      await archiveOfficeTask(task.id, archived);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const openTaskChat = (task: OfficeTask) => { if (task.sessionId) setChatTask(task); };
  const statusOfBot = (bot: OfficeBot): string => {
    if (bot.status === 'paused') return 'paused';
    const task = activeTaskFor(bot.id);
    if (!task) return 'free';
    if (task.status === 'waiting_approval') return 'approval';
    if (task.status === 'running') return 'busy';
    return 'queued';
  };

  const openDirectChat = async (bot: OfficeBot) => {
    setError(null);
    try {
      const session = await createOfficeDirectChat(bot.id);
      setDirectChat({ sessionId: session.sessionId, title: session.title });
      onSessionsChanged?.();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  };

  return (
    <div className="office-page">
      <header className="office-header">
        <div className="office-title">
          <span className="office-eyebrow">{t('Memora Office')}</span>
          <h2>{t('Ufficio')}</h2>
        </div>
        <nav className="office-tabs" role="tablist" aria-label={t('Sezioni ufficio')}>
          <button type="button" role="tab" aria-selected={tab === 'regia'} className={tab === 'regia' ? 'is-active' : ''} onClick={() => setTab('regia')}>{t('Regia')}</button>
          <button type="button" role="tab" aria-selected={tab === 'tasks'} className={tab === 'tasks' ? 'is-active' : ''} onClick={() => setTab('tasks')}>{t('Task')}{pendingApprovals.length > 0 && <span className="office-tab-badge">{pendingApprovals.length}</span>}</button>
          <button type="button" role="tab" aria-selected={tab === 'specialists'} className={tab === 'specialists' ? 'is-active' : ''} onClick={() => setTab('specialists')}>{t('Specialisti')}</button>
        </nav>
        <div className="office-header-actions">
          <button type="button" className="admin-secondary office-settings-trigger" onClick={() => setSettingsBotId('pm')} title={t('Impostazioni Project Manager')} aria-label={t('Impostazioni Project Manager')}><GearIcon /> {t('PM')}</button>
          {allPendingApprovals.length > 0 && <button type="button" className="admin-secondary office-approval-trigger" onClick={() => setApprovalsOpen(true)}>{t('{count} da approvare', { count: allPendingApprovals.length })}</button>}
          {onClose && <button type="button" className="admin-secondary" onClick={onClose}>{t('Chiudi')}</button>}
        </div>
      </header>

      {snapshot && scopedSummary && (
        <div className="office-summary" aria-label={t('Riepilogo ufficio')}>
          <span><strong>{scopedSummary.activeBots}</strong> {t('bot attivi')}</span>
          <span><strong>{scopedSummary.runningTasks}</strong> {t('task in corso')}</span>
          <span><strong>{scopedSummary.queuedTasks}</strong> {t('in coda')}</span>
          <span><strong>{scopedSummary.waitingApprovalTasks}</strong> {t('da approvare')}</span>
          {scopedSummary.failedTasks > 0 && <button type="button" className="office-summary-alert" onClick={() => setClosedOpen(true)}><strong>{scopedSummary.failedTasks}</strong> {t('da controllare')}</button>}
        </div>
      )}
      {error && <div className="admin-alert is-error" role="alert">{error}</div>}
      {message && <div className="admin-alert is-success" role="status">{message}</div>}

      {loading && !snapshot ? <div className="office-loading">{t('Caricamento ufficio…')}</div> : null}

      {tab === 'regia' && (
        <div className="office-regia-layout">
          <aside className="office-project-rail" aria-label={t('Progetti')}>
            <div className="office-section-heading"><h3>{t('Progetti')}</h3><span>{projects.length}</span></div>
            <button type="button" className={`office-project-option${pmProjectId ? '' : ' is-active'}`} onClick={() => selectProject('')}><span className="office-project-option-icon">○</span><span><strong>{t('Nessun progetto')}</strong><small>{t('La Regia globale coordina il portfolio')}</small></span></button>
            {projects.map(project => (
              <button type="button" key={project.id} className={`office-project-option${pmProjectId === project.id ? ' is-active' : ''}`} onClick={() => selectProject(project.id)}>
                <span className="office-project-option-icon"><AppIcon name={project.icon ?? 'folder'} size={14} /></span>
                <span><strong>{project.name}</strong><small>{project.status === 'archived' ? t('Archiviato') : project.description || t('Progetto attivo')}</small></span>
              </button>
            ))}
            {pmProject ? (
              <div className="office-project-properties">
                <span className="office-eyebrow">{t('Progetto attivo')}</span>
                <strong>{pmProject.name}</strong>
                <p>{pmProject.description || t('Nessuna descrizione')}</p>
                <small>{t('Modello')}: {pmProject.defaults.model || t('default')}</small>
                <small>{t('Fonti')}: {pmProject.sources.include.join(', ') || t('nessuno')}</small>
                <small>{t('Memoria')}: {[pmProject.retrieval.includeGlobal && t('globale'), pmProject.retrieval.includeProjectMemory && t('progetto'), pmProject.retrieval.includeProjectSources && t('fonti')].filter(Boolean).join(' · ') || t('nessuna')}</small>
                <small>{t('MCP')}: {Object.keys(pmProject.mcpAccounts ?? {}).length ? Object.keys(pmProject.mcpAccounts ?? {}).join(', ') : t('nessuno')}</small>
                {onOpenProjectSettings && <button type="button" className="office-project-settings-link" onClick={() => onOpenProjectSettings(pmProject.id)}>{t('Impostazioni progetto')} →</button>}
              </div>
            ) : (
              <div className="office-project-properties is-empty"><strong>{t('Nessun progetto selezionato')}</strong><p>{t('La Regia globale lavora sul portfolio; seleziona un progetto per il suo PM e le sue Consegne.')}</p></div>
            )}
          </aside>
          <div className="office-regia-main">
            {pmLoading ? <div className="office-chat-loading">{t('Preparo la Regia…')}</div> : (
              <OfficeSessionChat
                sessionId={pmSessionId}
                title={pmProject ? `Project Manager · ${pmProject.name}` : 'Project Manager · Regia'}
                subtitle={pmProject ? t('PM del progetto: organizza il lavoro e pubblica una consegna quando la richiesta è conclusa.') : t('Regia globale: coordina i progetti e risponde alle richieste trasversali.')}
                projects={projects}
                className="office-pm-chat"
                showPanel={false}
                showWebToggle={false}
                showTelegramShare={false}
                question={activeQuestion}
                onAnswerQuestion={(question, answer) => { void answerOfficeQuestion(question.id, answer).then(() => load(true)).catch(err => setError(err instanceof Error ? err.message : String(err))); }}
                assistantLabel="Memo Bot"
                onTurnComplete={() => onSessionsChanged?.()}
              />
            )}
            <ApprovalInbox tasks={pendingApprovals} botName={botName} onApprove={task => void decide(task, 'approve')} onReject={task => setDecision({ task, action: 'reject' })} onClose={task => setDecision({ task, action: 'close' })} />
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <>
        <ApprovalInbox tasks={pendingApprovals} botName={botName} onApprove={task => void decide(task, 'approve')} onReject={task => setDecision({ task, action: 'reject' })} onClose={task => setDecision({ task, action: 'close' })} />
        {requests.length > 0 && (
          <section className="office-request-strip" aria-label={t('Richieste in lavorazione')}>
            {requests.map(request => (
              <article className="office-request-card" key={request.requestId}>
                <div><span className="office-eyebrow">{request.projectId ?? t('Nessun progetto')}</span><strong>{request.requestId}</strong></div>
                <div className="office-request-progress"><span>{request.completed}/{request.total}</span><progress max={request.total} value={request.completed} /></div>
                <small>{request.running > 0 ? t('{count} in corso', { count: request.running }) : request.waitingApproval > 0 ? t('{count} da approvare', { count: request.waitingApproval }) : t('Completata')}</small>
              </article>
            ))}
          </section>
        )}
        <div className="office-task-toolbar"><button type="button" className="office-closed-link" onClick={() => setClosedOpen(true)}>{t('Tutti i task chiusi e archiviati')} <span>{allTerminalTasks.length}</span></button></div>
        <section className="office-kanban" aria-label={t('Bacheca dei task')}>
          {KANBAN_COLUMNS.map(column => {
            const tasks = column.id === 'closed' ? todayClosedTasks : activeProjectTasks.filter(task => column.statuses.includes(task.status));
            return (
              <div className="office-kanban-column" key={column.id}>
                <div className="office-kanban-heading"><h3>{t(column.label)}</h3><span>{tasks.length}</span></div>
                <div className="office-kanban-cards">
                  {tasks.map(task => (
                    <article className={`office-kanban-card ${taskTone(task.status)}`} key={task.id}>
                      <div className="office-kanban-card-head"><span className="office-task-bot">{botName.get(task.botId) ?? task.botId}</span><span className={`office-task-status ${taskTone(task.status)}`}>{t(TASK_LABELS[task.status])}</span></div>
                      <h4>{task.objective}</h4>
                      <div className="office-task-meta">{task.projectId && <span>{projectName.get(task.projectId) ?? task.projectId}</span>}<span>{t('Tentativo {attempt}/{max}', { attempt: task.attempts, max: task.maxAttempts })}</span>{task.artifacts.length > 0 && <span>{t('{count} artefatti', { count: task.artifacts.length })}</span>}</div>
                      <OfficeSubtaskChecklist subtasks={task.subtasks ?? []} compact />
                      {task.status === 'waiting_approval' && <div className="office-approval-actions"><button type="button" className="admin-primary" onClick={() => void decide(task, 'approve')}>{t('Approva')}</button><button type="button" className="admin-secondary" onClick={() => setDecision({ task, action: 'reject' })}>{t('Rifiuta e correggi')}</button><button type="button" className="admin-secondary" onClick={() => setDecision({ task, action: 'close' })}>{t('Chiudi')}</button></div>}
                      {task.sessionId && <button type="button" className="office-task-link" onClick={() => openTaskChat(task)}>{t('Processo')}</button>}
                      {isDeletableTask(task) && <button type="button" className="office-task-delete" onClick={() => { setDeleteError(null); setTaskToDelete(task); }}>{task.status === 'queued' || task.status === 'revision_requested' ? t('Rimuovi dalla coda') : t('Elimina task')}</button>}
                    </article>
                  ))}
                  {tasks.length === 0 && <p className="office-empty">{t('Nessun task in questa colonna.')}</p>}
                </div>
              </div>
            );
          })}
        </section>
        </>
      )}

      {tab === 'specialists' && (
        <section className="office-specialists" aria-label={t('Specialisti')}>
          {selectedDetailBot ? (
            <div className="office-specialist-detail">
              <button type="button" className="office-back-button" onClick={() => setDetailBotId(null)}>‹ {t('Tutti gli specialisti')}</button>
              <header className="office-specialist-detail-head"><span className="office-bot-icon is-large" style={{ color: selectedDetailBot.color, backgroundColor: `${selectedDetailBot.color}18` }}><AppIcon name={selectedDetailBot.icon} size={26} /></span><div><span className="office-eyebrow">{t('Specialista')}</span><h2>{selectedDetailBot.name}</h2><p>{selectedDetailBot.description}</p></div><div className="office-detail-actions"><button type="button" className="admin-secondary" onClick={() => void openDirectChat(selectedDetailBot)}>{t('Chat diretta')}</button><button type="button" className="admin-secondary office-settings-trigger" onClick={() => setSettingsBotId(selectedDetailBot.id)}><GearIcon /> {t('Impostazioni')}</button></div></header>
              <div className="office-specialist-state">{t('Stato')}: <strong>{statusOfBot(selectedDetailBot) === 'busy' ? t('Occupato') : statusOfBot(selectedDetailBot) === 'approval' ? t('In attesa di approvazione') : statusOfBot(selectedDetailBot) === 'paused' ? t('In pausa') : t('Libero')}</strong></div>
              {(snapshot?.directSessions ?? []).some(session => session.botId === selectedDetailBot.id) && (
                <div className="office-direct-history"><h3>{t('Chat dirette')}</h3>{(snapshot?.directSessions ?? []).filter(session => session.botId === selectedDetailBot.id).map(session => <button type="button" className="admin-secondary" key={session.sessionId} onClick={() => setDirectChat({ sessionId: session.sessionId, title: session.title })}>{session.title} · {new Date(session.createdAt).toLocaleDateString()}</button>)}</div>
              )}
              <h3>{t('Task recenti')}</h3>
              <div className="office-specialist-tasks">
                {activeProjectTasks.filter(task => task.botId === selectedDetailBot.id).map(task => (
                  <article className="office-specialist-task" key={task.id}>
                    <div><span className={`office-task-status ${taskTone(task.status)}`}>{t(TASK_LABELS[task.status])}</span><h4>{task.objective}</h4><small>{task.projectId ? projectName.get(task.projectId) ?? task.projectId : t('Nessun progetto')} · {task.attempts}/{task.maxAttempts}</small><OfficeSubtaskChecklist subtasks={task.subtasks ?? []} compact /></div>
                    {task.sessionId && <button type="button" className="admin-secondary" onClick={() => openTaskChat(task)}>{t('Processo')}</button>}
                  </article>
                ))}
                {activeProjectTasks.every(task => task.botId !== selectedDetailBot.id) && <p className="office-empty">{t('Nessun task per questo specialista.')}</p>}
              </div>
            </div>
          ) : (
            <div className="office-specialist-grid">
              {specialists.map(bot => {
                const task = activeTaskFor(bot.id);
                const status = statusOfBot(bot);
                return (
                  <article className={`office-specialist-card is-${status}`} key={bot.id}>
                    <button type="button" className="office-specialist-card-main" onClick={() => setDetailBotId(bot.id)}>
                      <span className="office-bot-icon" style={{ color: bot.color, backgroundColor: `${bot.color}18` }}><AppIcon name={bot.icon} size={22} /></span>
                      <span><strong>{bot.name}</strong><small>{bot.description}</small>{task && <em>{task.objective}</em>}</span>
                      <span className={`office-status-pill is-${status}`}>{status === 'busy' ? t('Occupato') : status === 'approval' ? t('Da approvare') : status === 'paused' ? t('In pausa') : status === 'queued' ? t('In coda') : t('Libero')}</span>
                    </button>
                    <button type="button" className="office-gear" aria-label={t('Impostazioni di {name}', { name: bot.name })} onClick={() => setSettingsBotId(bot.id)}><GearIcon size={13} /></button>
                  </article>
                );
              })}
              {specialists.length === 0 && <p className="office-empty">{t('Nessuno specialista configurato.')}</p>}
            </div>
          )}
        </section>
      )}

      {chatTask && chatTask.sessionId && (
        <div className="office-chat-overlay" role="presentation" onClick={() => setChatTask(null)}>
          <div className="office-chat-drawer" role="dialog" aria-modal="true" aria-label={t('Chat del task')} onClick={event => event.stopPropagation()}>
            <OfficeSessionChat
              sessionId={chatTask.sessionId}
              task={activeChatTask}
              title={`${t('Processo')} · ${botName.get(chatTask.botId) ?? chatTask.botId}`}
              subtitle={t('Lavoro dello specialista · sola lettura')}
              readOnly
              projects={projects}
              turnProjectId={chatTask.projectId}
              showWebToggle={false}
              onClose={() => setChatTask(null)}
            />
          </div>
        </div>
      )}

      {directChat && (
        <div className="office-chat-overlay" role="presentation" onClick={() => setDirectChat(null)}>
          <div className="office-chat-drawer" role="dialog" aria-modal="true" aria-label={t('Chat diretta')} onClick={event => event.stopPropagation()}>
            <OfficeSessionChat sessionId={directChat.sessionId} title={directChat.title} subtitle={t('Chat diretta dello specialista, confinata nell’Ufficio.')} projects={projects} readOnly onClose={() => setDirectChat(null)} />
          </div>
        </div>
      )}

      {closedOpen && (
        <div className="office-chat-overlay" role="presentation" onClick={() => setClosedOpen(false)}>
          <section className="office-closed-dialog" role="dialog" aria-modal="true" aria-label={t('Tutti i task chiusi e archiviati')} onClick={event => event.stopPropagation()}>
            <header><div><span className="office-eyebrow">{t('Ufficio')}</span><h2>{t('Tutti i task chiusi e archiviati')}</h2></div><button type="button" className="admin-secondary" onClick={() => setClosedOpen(false)}>{t('Chiudi')}</button></header>
            <div className="office-closed-list">
              {allTerminalTasks.map(task => (
                <article className={`office-closed-row${task.archived ? ' is-archived' : ''}`} key={task.id}>
                  <div><span className={`office-task-status ${taskTone(task.status)}`}>{t(TASK_LABELS[task.status])}</span>{task.archived && <span className="office-archive-badge">{t('Archiviato')}</span>}<h4>{task.objective}</h4><small>{botName.get(task.botId) ?? task.botId} · {task.projectId ? projectName.get(task.projectId) ?? task.projectId : t('Nessun progetto')} · {new Date(task.finishedAt ?? task.updatedAt).toLocaleString()}</small></div>
                  <div className="office-closed-actions">
                    {task.sessionId && <button type="button" className="office-task-link" onClick={() => { setClosedOpen(false); openTaskChat(task); }}>{t('Processo')}</button>}
                    <button type="button" className="admin-secondary" onClick={() => void toggleArchive(task, !task.archived)}>{task.archived ? t('Ripristina') : t('Archivia')}</button>
                    <button type="button" className="office-task-delete" onClick={() => { setClosedOpen(false); setDeleteError(null); setTaskToDelete(task); }}>{t('Elimina')}</button>
                  </div>
                </article>
              ))}
              {allTerminalTasks.length === 0 && <p className="office-empty">{t('Nessun task chiuso.')}</p>}
            </div>
          </section>
        </div>
      )}

      {approvalsOpen && (
        <div className="office-chat-overlay" role="presentation" onClick={() => setApprovalsOpen(false)}>
          <section className="office-approvals-dialog" role="dialog" aria-modal="true" aria-label={t('Richieste di approvazione')} onClick={event => event.stopPropagation()}>
            <header><div><span className="office-eyebrow">{t('Ufficio')}</span><h2>{t('Richieste di approvazione')}</h2><p>{t('Tutte le richieste in attesa, anche degli altri progetti.')}</p></div><button type="button" className="admin-secondary" onClick={() => setApprovalsOpen(false)}>{t('Chiudi')}</button></header>
            <ApprovalInbox tasks={allPendingApprovals} botName={botName} onApprove={task => void decide(task, 'approve')} onReject={task => setDecision({ task, action: 'reject' })} onClose={task => setDecision({ task, action: 'close' })} />
            {allPendingApprovals.length === 0 && <p className="office-empty">{t('Nessuna richiesta in attesa di approvazione.')}</p>}
          </section>
        </div>
      )}

      {selectedSettingsBot && <BotSettingsDialog bot={selectedSettingsBot} onClose={() => setSettingsBotId(null)} onSaved={updated => { setSettingsBotId(null); setMessage(t('Impostazioni di {name} salvate.', { name: updated.name })); void load(true); }} />}
      {taskToDelete && (
        <ConfirmDialog
          title={taskToDelete.status === 'queued' || taskToDelete.status === 'revision_requested' ? t('Rimuovere il task dalla coda?') : t('Eliminare il task?')}
          confirmLabel={t('Elimina task')}
          busy={deleteBusy}
          error={deleteError}
          onClose={() => { if (!deleteBusy) { setTaskToDelete(null); setDeleteError(null); } }}
          onConfirm={() => void confirmDeleteTask()}
        >
          <p>{t('Il task verrà rimosso dall’Ufficio. Se esiste, verrà eliminata anche la sessione Pi collegata; gli artefatti già promossi nel progetto restano.')}</p>
          <p><strong>{taskToDelete.objective}</strong></p>
        </ConfirmDialog>
      )}
      {decision && <TaskDecisionDialog task={decision.task} action={decision.action} onClose={() => setDecision(null)} onConfirm={note => decide(decision.task, decision.action, note).then(() => setDecision(null))} />}
    </div>
  );
}
