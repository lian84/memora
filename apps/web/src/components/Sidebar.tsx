import { useCallback, useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { SessionInfo, TurnStatus } from '../lib/api';
import type { AutomationJob } from '@memora/shared';
import type { OfficeDelivery, ProjectRecord, ProjectSection } from '@memora/shared';
import { SidebarTree } from './SidebarTree';
import { RowMenu } from './RowMenu';
import { SessionActionIcon } from './SessionActionIcon';
import { AppIcon } from './AppIcon';
import { useI18n } from '../i18n';

const PINNED_SESSIONS_KEY = 'memora-pinned-sessions';

function readPinnedSessions(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(PINNED_SESSIONS_KEY) ?? '[]');
    return Array.isArray(parsed) ? new Set(parsed.filter((value): value is string => typeof value === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function persistPinnedSessions(values: Set<string>): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(PINNED_SESSIONS_KEY, JSON.stringify([...values])); } catch { /* storage may be unavailable */ }
}

function PinIcon({ filled = false }: { filled?: boolean }) {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.7 6.2 6.8.6-5.1 4.5 1.5 6.7-5.9-3.5-5.9 3.5 1.5-6.7L3.5 9.8l6.8-.6Z" /></svg>;
}

interface SidebarProps {
  sessions: SessionInfo[];
  onSelect: (sessionId: string) => void;
  onCreate: () => Promise<unknown>;
  onRename: (sessionId: string, name: string) => Promise<void>;
  onArchive: (sessionId: string, archived: boolean) => Promise<void>;
  onDelete: (sessionId: string) => Promise<void>;
  selectedSessionId: string | null;
  loading: boolean;
  error: string | null;
  /** Drawer aperto su viewport mobile. */
  mobileOpen?: boolean;
  onClose?: () => void;
  onOpenSettings?: () => void;
  settingsActive?: boolean;
  projects?: ProjectRecord[];
  sections?: ProjectSection[];
  selectedProjectId?: string | null;
  onSelectProject?: (projectId: string | null) => void;
  onEditProject?: (projectId: string) => void;
  onDeleteProject?: (project: ProjectRecord) => void;
  onNewProject?: (sectionId?: string | null) => void;
  onCreateInProject?: (projectId: string) => Promise<unknown> | void;
  onNewSection?: () => void;
  onEditSection?: (section: ProjectSection) => void;
  onDeleteSection?: (section: ProjectSection) => void;
  turnStatuses?: Record<string, TurnStatus>;
  unreadSessions?: Set<string>;
  projectSettingsActive?: boolean;
  automations?: AutomationJob[];
  automationsActive?: boolean;
  selectedAutomationId?: string | null;
  onCreateAutomation?: () => void;
  onOpenAutomations?: () => void;
  onOpenOffice?: () => void;
  officeActive?: boolean;
  onNewAutomationInProject?: (projectId: string) => void;
  onSelectAutomation?: (job: AutomationJob) => void;
  deliveries?: OfficeDelivery[];
  onSelectDelivery?: (delivery: OfficeDelivery) => void;
  onOpenDeliveries?: (projectId: string) => void;
  onOpenSecondBrain?: () => void;
  secondBrainActive?: boolean;
  onLogout?: () => void;
  collapsed?: boolean;
}

export function Sidebar({
  sessions,
  onSelect,
  onCreate,
  onRename,
  onArchive,
  onDelete,
  selectedSessionId,
  loading,
  error,
  mobileOpen = false,
  onClose,
  onOpenSettings,
  settingsActive = false,
  projects = [],
  sections = [],
  selectedProjectId = null,
  onSelectProject,
  onEditProject,
  onNewProject,
  onCreateInProject,
  onNewSection,
  onEditSection,
  onDeleteSection,
  turnStatuses = {},
  unreadSessions = new Set(),
  automations = [],
  automationsActive = false,
  selectedAutomationId = null,
  onCreateAutomation,
  onOpenAutomations,
  onOpenOffice,
  officeActive = false,
  onNewAutomationInProject,
  onSelectAutomation,
  deliveries = [],
  onSelectDelivery,
  onOpenDeliveries,
  onOpenSecondBrain,
  secondBrainActive = false,
  onLogout,
  collapsed = false,
}: SidebarProps) {
  const { t } = useI18n();
  const [renameInput, setRenameInput] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SessionInfo | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [pinnedSessionIds, setPinnedSessionIds] = useState<Set<string>>(() => readPinnedSessions());

  const handleCreate = useCallback(async () => {
    await onCreate();
  }, [onCreate]);

  const handleRenameClick = useCallback((sessionId: string, currentName: string) => {
    if (renameInput === sessionId) {
      setRenameInput(null);
      setRenameValue('');
    } else {
      setRenameInput(sessionId);
      setRenameValue(currentName);
    }
  }, [renameInput]);

  const handleRenameSubmit = useCallback(async (sessionId: string) => {
    if (!renameValue.trim()) {
      setRenameInput(null);
      setRenameValue('');
      return;
    }
    try {
      await onRename(sessionId, renameValue.trim());
      setRenameInput(null);
      setRenameValue('');
    } catch {
      // useSessions espone l'errore nella sidebar; mantieni il campo aperto.
    }
  }, [onRename, renameValue]);

  const handleArchive = useCallback((sessionId: string, archived: boolean) => {
    void onArchive(sessionId, archived).catch(() => undefined);
    setRenameInput(null);
    setRenameValue('');
  }, [onArchive]);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget || deletingSessionId) return;
    const sessionId = deleteTarget.sessionId;
    setDeletingSessionId(sessionId);
    try {
      await onDelete(sessionId);
      setDeleteTarget(null);
    } catch {
      // L'errore leggibile è mostrato sia nella sidebar sia nel dialog.
    } finally {
      setDeletingSessionId(null);
    }
  }, [deleteTarget, deletingSessionId, onDelete]);

  const orderedSessions = useMemo(() => {
    if (pinnedSessionIds.size === 0) return sessions;
    return [...sessions].sort((a, b) => {
      const aPinned = pinnedSessionIds.has(a.sessionId) ? 1 : 0;
      const bPinned = pinnedSessionIds.has(b.sessionId) ? 1 : 0;
      return bPinned - aPinned;
    });
  }, [pinnedSessionIds, sessions]);

  const togglePinned = useCallback((sessionId: string) => {
    setPinnedSessionIds(current => {
      const next = new Set(current);
      if (next.has(sessionId)) next.delete(sessionId); else next.add(sessionId);
      persistPinnedSessions(next);
      return next;
    });
  }, []);

  const displayTitle = (session: SessionInfo) =>
    session.draft ? t('Nuova chat') : session.name ?? session.firstMessage ?? t('(nessun messaggio)');

  const renderSessionRows = (rows: SessionInfo[]): ReactNode => rows.map(session => {
    const isSelected = selectedSessionId === session.sessionId;
    const isRenaming = renameInput === session.sessionId;
    const isPinned = pinnedSessionIds.has(session.sessionId);
    const turnStatus = turnStatuses[session.sessionId];
    const isGeneratingElsewhere = (turnStatus === 'running' || turnStatus === 'queued') && selectedSessionId !== session.sessionId;
    const isUnread = turnStatus === 'completed' && unreadSessions.has(session.sessionId);
    const isError = turnStatus === 'failed' || turnStatus === 'interrupted';
    const title = displayTitle(session);
    return (
      <div
        key={session.sessionId}
        className={`session-row${isSelected ? ' is-selected' : ''}${isRenaming ? ' is-renaming' : ''}${isPinned ? ' is-pinned' : ''}${session.archived ? ' is-archived' : ''}`}
        onClick={() => { if (!isRenaming) onSelect(session.sessionId); }}
        title={session.agent ? `${title} · ${t('Chat con {name}', { name: session.agent.name })}` : title}
      >
        {isRenaming ? (
          <input
            className="session-rename-input"
            autoFocus
            value={renameValue}
            onChange={event => setRenameValue(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') void handleRenameSubmit(session.sessionId);
              if (event.key === 'Escape') { setRenameInput(null); setRenameValue(''); }
            }}
            onBlur={() => void handleRenameSubmit(session.sessionId)}
          />
        ) : (
          <>
            {session.agent && (
              <span
                className="session-agent-icon"
                role="img"
                style={{ '--agent-color': session.agent.color } as CSSProperties}
                title={t('Chat con {name}', { name: session.agent.name })}
                aria-label={t('Chat con {name}', { name: session.agent.name })}
              >
                <AppIcon name={session.agent.icon} size={14} />
              </span>
            )}
            <span className="session-title">{title}</span>
            {isUnread && <span className="session-status-dot is-completed" title={t('Risposta non letta')} aria-label={t('Risposta non letta')} />}
            {isGeneratingElsewhere && <span className="session-status-dot is-running" title={t('Risposta in corso in un’altra chat')} aria-label={t('Risposta in corso in un’altra chat')} />}
            {isError && <span className="session-status-dot is-error" title={t('Risposta interrotta o fallita')} aria-label={t('Risposta interrotta o fallita')} />}
            {isPinned && <span className="session-pin" title={t('In evidenza')}><PinIcon filled /></span>}
            <RowMenu
              label={`${t('Azioni chat')} ${title}`}
              items={[
                ...(!session.draft ? [{ label: t('Rinomina'), icon: <SessionActionIcon name="rename" />, onSelect: () => handleRenameClick(session.sessionId, title) }] : []),
                ...(!session.draft ? [{ label: t(session.archived ? 'Ripristina' : 'Archivia'), icon: <SessionActionIcon name={session.archived ? 'restore' : 'archive'} />, onSelect: () => handleArchive(session.sessionId, !session.archived) }] : []),
                { label: t(isPinned ? 'Rimuovi evidenza' : 'Metti in evidenza'), icon: <PinIcon filled={isPinned} />, onSelect: () => togglePinned(session.sessionId) },
                { label: t('Elimina definitivamente'), icon: <SessionActionIcon name="delete" />, danger: true, onSelect: () => setDeleteTarget(session) },
              ]}
            />
          </>
        )}
      </div>
    );
  });

  const renderAutomationRows = (rows: AutomationJob[]): ReactNode => rows.map(job => (
    <button
      type="button"
      key={job.id}
      className={`sidebar-automation-row${selectedAutomationId === job.id ? ' is-selected' : ''}${job.enabled ? '' : ' is-disabled'}`}
      onClick={() => onSelectAutomation?.(job)}
      title={`${t('Automazione')}: ${job.name} · ${job.cron} · ${job.timezone}`}
    >
      <span className="sidebar-automation-icon" aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 1.5" /></svg>
      </span>
      <span className="sidebar-automation-title">{job.name}</span>
      {!job.enabled && <span className="sidebar-automation-off">{t('Disattivata')}</span>}
    </button>
  ));

  return (
    <aside className={`sidebar${mobileOpen ? ' is-open' : ''}${collapsed ? ' is-collapsed' : ''}${automationsActive ? ' automations-active' : ''}`} aria-label={t('Barra chat e sessioni')}>
      <header className="sidebar-header">
        <div>
          <h1 className="sidebar-brand" aria-label={t('Memora')}>
            <img className="brand-logo brand-logo-light" src="/brand/memora-logo-light.png" alt="" aria-hidden="true" />
            <img className="brand-logo brand-logo-dark" src="/brand/memora-logo-dark.png" alt="" aria-hidden="true" />
          </h1>
          <p>{t('Chat & Progetti')}</p>
        </div>
        {onClose && (
          <button type="button" className="sidebar-close" aria-label={t('Chiudi pannello sessioni')} onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </header>
      <div className="sidebar-toolbar sidebar-toolbar-actions">
        <button type="button" className="new-chat-button" onClick={handleCreate} disabled={loading}>{t('Nuova chat')}</button>
        {onCreateAutomation && (
          <button type="button" className="new-automation-button" onClick={onCreateAutomation} title={t('Nuova automazione')} aria-label={t('Nuova automazione')}>
            <span aria-hidden="true">+</span>
            <span>{t('Automazione')}</span>
          </button>
        )}
        {onOpenOffice && (
          <button
            type="button"
            className={`new-office-button${officeActive ? ' is-active' : ''}`}
            onClick={onOpenOffice}
            title={t('Ufficio')}
            aria-label={t('Ufficio')}
            aria-current={officeActive ? 'page' : undefined}
          >
            <AppIcon name="briefcase" size={14} />
            <span>{t('Ufficio')}</span>
          </button>
        )}
      </div>
      {onOpenAutomations && (
        <button
          type="button"
          className={`sidebar-automations-link${automationsActive ? ' is-active' : ''}`}
          onClick={onOpenAutomations}
          title={t('Tutte le automazioni')}
          aria-current={automationsActive ? 'page' : undefined}
        >
          <span className="sidebar-automations-link-icon" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 1.5" /></svg>
          </span>
          <span>{t('Tutte le automazioni')}</span>
          {automations.length > 0 && <span className="sidebar-automations-link-count">{automations.length}</span>}
        </button>
      )}
      {error && <div role="alert" className="sidebar-error">{error}</div>}
      <div className="session-list">
        {loading && sessions.length === 0 && <div className="session-list-empty">{t('Caricamento sessioni...')}</div>}
        {!loading && error && <div className="session-list-empty">{t('Errore nel caricamento delle sessioni.')}</div>}
        {!loading && !error && (
          <SidebarTree
            sections={sections}
            projects={projects}
            sessions={orderedSessions}
            selectedProjectId={selectedProjectId}
            onSelectProject={projectId => onSelectProject?.(projectId)}
            onEditProject={projectId => onEditProject?.(projectId)}
            onNewProject={sectionId => onNewProject?.(sectionId)}
            onNewSection={() => onNewSection?.()}
            onEditSection={section => onEditSection?.(section)}
            onDeleteSection={section => onDeleteSection?.(section)}
            onNewChatInProject={projectId => onCreateInProject?.(projectId)}
            automations={automations}
            onNewAutomationInProject={projectId => onNewAutomationInProject?.(projectId)}
            deliveries={deliveries}
            onSelectDelivery={delivery => onSelectDelivery?.(delivery)}
            onOpenDeliveries={projectId => onOpenDeliveries?.(projectId)}
            renderSessions={renderSessionRows}
            renderAutomations={renderAutomationRows}
          />
        )}
      </div>
      {(onOpenSecondBrain || onOpenSettings) && (
        <div className="sidebar-footer-actions">
          {onOpenSecondBrain && (
            <button
              type="button"
              className={`sidebar-settings sidebar-icon-button${secondBrainActive ? ' is-active' : ''}`}
              aria-current={secondBrainActive ? 'page' : undefined}
              title={t('Second Brain')}
              aria-label={t('Second Brain')}
              onClick={onOpenSecondBrain}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9.5 4.5a3 3 0 0 0-5 2.2 3.3 3.3 0 0 0-1 5.8 3.4 3.4 0 0 0 1.2 5.3A3 3 0 0 0 9.5 21a3 3 0 0 0 2.5-1.4V5.9a2.6 2.6 0 0 0-2.5-1.4Z" />
                <path d="M14.5 4.5a3 3 0 0 1 5 2.2 3.3 3.3 0 0 1 1 5.8 3.4 3.4 0 0 1-1.2 5.3A3 3 0 0 1 14.5 21a3 3 0 0 1-2.5-1.4V5.9a2.6 2.6 0 0 1 2.5-1.4Z" />
                <path d="M7 9.5h2M15 9.5h2M7 14.5h2M15 14.5h2" />
              </svg>
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              className={`sidebar-settings sidebar-icon-button${settingsActive ? ' is-active' : ''}`}
              aria-current={settingsActive ? 'page' : undefined}
              title={t('Impostazioni')}
              aria-label={t('Impostazioni')}
              onClick={onOpenSettings}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.86 2.86-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.1A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.88.34l-.06.06-2.86-2.86.06-.06A1.7 1.7 0 0 0 4.7 15a1.7 1.7 0 0 0-1.56-1.03H3v-4h.1A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.88l-.06-.06L7.16 4.1l.06.06A1.7 1.7 0 0 0 9.1 4.5a1.7 1.7 0 0 0 1.03-1.56V3h4v.1A1.7 1.7 0 0 0 15.1 4.7a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.86 2.86-.06.06A1.7 1.7 0 0 0 19.5 9.1a1.7 1.7 0 0 0 1.56 1.03H21v4h-.1A1.7 1.7 0 0 0 19.4 15Z" />
              </svg>
            </button>
          )}
          {onLogout && (
            <button
              type="button"
              className="sidebar-settings sidebar-icon-button"
              title={t('Esci da Memora')}
              aria-label={t('Esci da Memora')}
              onClick={onLogout}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              </svg>
            </button>
          )}
        </div>
      )}
      {deleteTarget && (
        <div
          role="presentation"
          className="dialog-backdrop"
          onClick={() => { if (!deletingSessionId) setDeleteTarget(null); }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="delete-session-title" className="delete-dialog" onClick={event => event.stopPropagation()}>
            <h2 id="delete-session-title">{t('Eliminare definitivamente questa chat?')}</h2>
            <p>{t('Questa operazione non può essere annullata.')}</p>
            {error && <p role="alert" className="delete-dialog-error">{error}</p>}
            <div className="dialog-actions">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={Boolean(deletingSessionId)}>{t('Annulla')}</button>
              <button type="button" autoFocus className="delete-confirm-button" onClick={() => void handleDeleteConfirm()} disabled={Boolean(deletingSessionId)}>
                {deletingSessionId ? t('Eliminazione…') : t('Elimina definitivamente')}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
