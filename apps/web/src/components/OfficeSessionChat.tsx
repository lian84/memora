import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ChatAttachment, OfficeQuestion, OfficeTask, ProjectRecord } from '@memora/shared';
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
  turnProjectId?: string;
  showPanel?: boolean;
  showWebToggle?: boolean;
  showTelegramShare?: boolean;
  readOnly?: boolean;
  question?: OfficeQuestion | null;
  assistantLabel?: string;
  onAnswerQuestion?: (question: OfficeQuestion, answer: string) => void;
  composerContext?: ReactNode;
  onClose?: () => void;
  onTurnComplete?: () => void;
  className?: string;
}

function stripLegacyOfficePrefix(content: string): string {
  const [first, ...rest] = content.split('\n\n');
  if (!first || rest.length === 0) return content;
  if (first.startsWith('Contesto fissato:') || first.startsWith('Sei la Regia globale.')) return rest.join('\n\n');
  return content;
}

function hideLegacyWorkerTurns<T extends { role: 'user' | 'assistant'; content: string }>(messages: T[]): T[] {
  const visible: T[] = [];
  let skipNextAssistant = false;
  for (const message of messages) {
    if (message.role === 'user' && message.content.startsWith('Evento Office:')) {
      skipNextAssistant = true;
      continue;
    }
    if (skipNextAssistant && message.role === 'assistant') {
      skipNextAssistant = false;
      continue;
    }
    skipNextAssistant = false;
    visible.push(message);
  }
  return visible;
}

export function OfficeSessionChat({ sessionId, task = null, title, subtitle, projects = [], turnProjectId, composerContext, onClose, onTurnComplete, className, showPanel, showWebToggle, showTelegramShare, readOnly = false, question = null, onAnswerQuestion, assistantLabel = 'Memo' }: OfficeSessionChatProps) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<DisplayChatMessage[]>([]);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [error, setError] = useState<string | null>(null);

  const taskObjective = task?.objective.trim() ?? '';
  const taskObjectivePreview = taskObjective.replace(/\s+/g, ' ').trim();
  const load = useCallback(async () => {
    if (!sessionId) { setMessages([]); setLoading(false); return; }
    try {
      const mapped = (await getSessionMessages(sessionId))
        .map((message, index) => ({ ...message, content: message.role === 'user' ? stripLegacyOfficePrefix(message.content) : message.content, id: `office-${message.timestamp}-${index}` }))
        .filter(message => !(message.role === 'user' && (message.content.includes('TASK ASSEGNATO') || message.content.includes('MISSIONE DEL BOT') || message.content.includes('REGOLE DI LAVORO') || (taskObjective.length > 20 && message.content.trim().startsWith(taskObjective.slice(0, 80))))));
      const next = hideLegacyWorkerTurns(mapped);
      setMessages(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [sessionId, taskObjective]);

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
    <section className={`office-session-chat${task ? ' is-task' : ''}${className ? ` ${className}` : ''}`} aria-label={title}>
      <header className="office-session-chat-header">
        <div>
          <span className="office-eyebrow">{t('Ufficio')}</span>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {onClose && <button type="button" className="admin-secondary" onClick={onClose}>{t('Chiudi')}</button>}
      </header>
      {readOnly && <div className="office-readonly-note">{t('Chat in sola lettura. Per richieste e modifiche usa il Project Manager.')}</div>}
      {task && (
        <div className="office-task-context">
          <details>
            <summary title={t('Mostra obiettivo del task')}>
              <span className="office-task-context-label">{t('Obiettivo del task')}</span>
              <span className="office-task-context-preview">{taskObjectivePreview}</span>
              <span className="office-task-context-chevron" aria-hidden="true">▸</span>
            </summary>
            <p className="office-task-context-body">{taskObjective}</p>
          </details>
          <OfficeSubtaskChecklist subtasks={task.subtasks ?? []} />
        </div>
      )}
      {question && <div className="office-question-prompt"><strong>{question.question}</strong></div>}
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
          onRefreshMessages={task ? load : undefined}
          project={null}
          projects={projects}
          agentProfiles={[]}
          agent={null}
          allowAgentPicker={false}
          turnProjectId={turnProjectId}
          showPanel={showPanel ?? false}
          readOnly={readOnly}
          quickReplies={question?.options.map((label, index) => ({ id: `${question.id}:${index}`, label })) ?? []}
          onQuickReply={(_id, label) => { if (question) onAnswerQuestion?.(question, label); }}
          assistantLabel={assistantLabel}
          showWebToggle={showWebToggle}
          showTelegramShare={showTelegramShare}
          composerContext={composerContext}
        />
      )}
    </section>
  );
}
