import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ChatAttachment, OfficeTask, ProjectRecord } from '@memora/shared';
import { Chat, appendOptimisticTurn, updateStreamingPlaceholder, type DisplayChatMessage } from './Chat';
import { getSessionMessages } from '../lib/api';
import { useI18n } from '../i18n';
import { OfficeSubtaskChecklist } from './OfficeSubtaskChecklist';

interface OfficeSessionChatProps {
  sessionId: string | null;
  task?: OfficeTask | null;
  title: string;
  subtitle?: string;
  projects?: ProjectRecord[];
  promptPrefix?: string;
  turnProjectId?: string;
  showPanel?: boolean;
  showWebToggle?: boolean;
  showTelegramShare?: boolean;
  composerContext?: ReactNode;
  onClose?: () => void;
  onTurnComplete?: () => void;
  className?: string;
}

export function OfficeSessionChat({ sessionId, task = null, title, subtitle, projects = [], promptPrefix, turnProjectId, composerContext, onClose, onTurnComplete, className, showPanel, showWebToggle, showTelegramShare }: OfficeSessionChatProps) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<DisplayChatMessage[]>([]);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) { setMessages([]); setLoading(false); return; }
    try {
      const next = (await getSessionMessages(sessionId))
        .map((message, index) => ({ ...message, id: `office-${message.timestamp}-${index}` }))
        .filter(message => !(message.role === 'user' && (message.content.includes('TASK ASSEGNATO') || message.content.includes('MISSIONE DEL BOT') || message.content.includes('REGOLE DI LAVORO'))));
      setMessages(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => { setLoading(Boolean(sessionId)); void load(); }, [load, sessionId]);

  const startTurn = useCallback((text: string, assistantId: string, timestamp: number, attachments: ChatAttachment[] = []) => {
    setMessages(previous => appendOptimisticTurn(previous, text, assistantId, timestamp, attachments));
  }, []);

  const streaming = useCallback((assistantId: string, content: string, isStreaming: boolean) => {
    setMessages(previous => updateStreamingPlaceholder(previous, assistantId, content, isStreaming));
  }, []);

  const complete = useCallback(() => {
    void load().then(() => onTurnComplete?.());
  }, [load, onTurnComplete]);

  return (
    <section className={`office-session-chat${className ? ` ${className}` : ''}`} aria-label={title}>
      <header className="office-session-chat-header">
        <div>
          <span className="office-eyebrow">{t('Ufficio')}</span>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {onClose && <button type="button" className="admin-secondary" onClick={onClose}>{t('Chiudi')}</button>}
      </header>
      {task && (
        <div className="office-task-context">
          <strong>{task.objective}</strong>
          <OfficeSubtaskChecklist subtasks={task.subtasks ?? []} />
        </div>
      )}
      {error && <div className="admin-alert is-error" role="alert">{error}</div>}
      {!sessionId || loading ? (
        <div className="office-chat-loading">{t('Caricamento chat…')}</div>
      ) : (
        <Chat
          sessionId={sessionId}
          messages={messages}
          onStartTurn={startTurn}
          onStreamingUpdate={streaming}
          onTurnComplete={complete}
          onSessionTitle={() => void load()}
          onRefreshMessages={load}
          project={null}
          projects={projects}
          agentProfiles={[]}
          agent={null}
          allowAgentPicker={false}
          promptPrefix={promptPrefix}
          turnProjectId={turnProjectId}
          showPanel={showPanel}
          showWebToggle={showWebToggle}
          showTelegramShare={showTelegramShare}
          composerContext={composerContext}
        />
      )}
    </section>
  );
}
