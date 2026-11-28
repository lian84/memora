import { useState } from 'react';
import { PROJECT_ICON_NAMES, type ProjectIcon } from '@memora/shared';
import { AppIcon } from './AppIcon';
import { useI18n } from '../i18n';

interface IconPickerProps {
  value: ProjectIcon;
  onChange: (value: ProjectIcon) => void;
  label?: string;
  compact?: boolean;
}

export function IconPicker({ value, onChange, label, compact = false }: IconPickerProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (compact) {
    return (
      <div className="icon-picker-compact">
        <button type="button" className="icon-picker-trigger" aria-expanded={open} aria-label={label ?? t('Icona')} onClick={() => setOpen(current => !current)}>
          <AppIcon name={value} size={17} />
          <span>{t(value)}</span>
          <span className="icon-picker-trigger-chevron" aria-hidden="true">▾</span>
        </button>
        {open && (
          <div className="icon-picker-popover" role="group" aria-label={label ?? t('Icona')}>
            {PROJECT_ICON_NAMES.map(icon => (
              <button
                key={icon}
                type="button"
                className={`icon-picker-option${icon === value ? ' is-selected' : ''}`}
                aria-label={t(icon)}
                aria-pressed={icon === value}
                title={t(icon)}
                onClick={() => { onChange(icon); setOpen(false); }}
              >
                <AppIcon name={icon} size={16} />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="icon-picker" role="group" aria-label={label ?? t('Icona')}>
      {PROJECT_ICON_NAMES.map(icon => (
        <button
          key={icon}
          type="button"
          className={`icon-picker-option${icon === value ? ' is-selected' : ''}`}
          aria-label={t(icon)}
          aria-pressed={icon === value}
          title={t(icon)}
          onClick={() => onChange(icon)}
        >
          <AppIcon name={icon} size={16} />
        </button>
      ))}
    </div>
  );
}
