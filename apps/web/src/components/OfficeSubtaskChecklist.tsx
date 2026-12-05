import type { OfficeSubtask, OfficeSubtaskStatus } from '@memora/shared';
import { useI18n } from '../i18n';

const LABELS: Record<OfficeSubtaskStatus, string> = {
  pending: 'Da fare',
  in_progress: 'In corso',
  completed: 'Completato',
};

export function OfficeSubtaskChecklist({ subtasks, compact = false }: { subtasks: OfficeSubtask[]; compact?: boolean }) {
  const { t } = useI18n();
  if (subtasks.length === 0) return null;
  const completed = subtasks.filter(item => item.status === 'completed').length;
  return (
    <div className={`office-subtasks${compact ? ' is-compact' : ''}`} aria-label={t('Checklist del task')}>
      <div className="office-subtasks-header"><span>{t('Checklist')}</span><strong>{completed}/{subtasks.length}</strong></div>
      <ul>
        {subtasks.map(item => (
          <li className={`is-${item.status}`} key={item.id}>
            <span className="office-subtask-icon" aria-label={t(LABELS[item.status])}>{item.status === 'completed' ? '✓' : item.status === 'in_progress' ? '◐' : '○'}</span>
            <span>{item.title}</span>
            {!compact && <small>{t(LABELS[item.status])}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}
