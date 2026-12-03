import { useEffect, useState } from 'react';
import type { LocalProviderModel, LocalProviderStatus } from '@memora/shared';
import { getLocalProvider, saveLocalProvider } from '../lib/api';
import { useI18n } from '../i18n';

interface LocalProviderPanelProps {
  onSaved?: () => void;
}

function emptyModel(): LocalProviderModel {
  return { id: '', name: '' };
}

export function LocalProviderPanel({ onSaved }: LocalProviderPanelProps) {
  const { t } = useI18n();
  const [status, setStatus] = useState<LocalProviderStatus | null>(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [models, setModels] = useState<LocalProviderModel[]>([emptyModel()]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getLocalProvider()
      .then(result => {
        if (cancelled) return;
        setStatus(result);
        setBaseUrl(result.baseUrl ?? '');
        setModels(result.models.length > 0 ? result.models : [emptyModel()]);
      })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const updateModel = (index: number, patch: Partial<LocalProviderModel>) => {
    setModels(current => current.map((model, i) => i === index ? { ...model, ...patch } : model));
  };

  const save = async () => {
    const cleanModels = models
      .map(model => ({ id: model.id.trim(), name: model.name.trim() || model.id.trim(), ...(model.contextWindow !== undefined ? { contextWindow: model.contextWindow } : {}), ...(model.maxTokens !== undefined ? { maxTokens: model.maxTokens } : {}) }))
      .filter(model => model.id);
    if (!baseUrl.trim()) { setError(t('Inserisci la Base URL del provider locale.')); return; }
    if (cleanModels.length === 0) { setError(t('Inserisci almeno un modello locale.')); return; }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result = await saveLocalProvider({ baseUrl: baseUrl.trim(), models: cleanModels });
      setStatus(result);
      setBaseUrl(result.baseUrl ?? '');
      setModels(result.models.length > 0 ? result.models : [emptyModel()]);
      setMessage(t('Provider locale salvato. Riavvia Memora se il catalogo non si aggiorna.'));
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="admin-card local-provider-panel" aria-label={t('Provider locale OpenAI-compatible')}>
      <h3>{t('Provider locale OpenAI-compatible')}</h3>
      <p className="admin-card-description">
        {t('Configura un endpoint OpenAI-compatible come Ollama, LM Studio o un gateway personale. La configurazione viene salvata in .pi/models.json con permessi 0600 e non include API key.')}
      </p>
      {loading ? <p className="admin-field-note">{t('Caricamento…')}</p> : (
        <>
          <label className="admin-label">{t('Base URL')}
            <input value={baseUrl} onChange={event => { setBaseUrl(event.target.value); setMessage(null); }} placeholder="http://127.0.0.1:11434/v1" spellCheck={false} />
          </label>
          <div className="local-provider-models">
            <div className="admin-label">{t('Modelli')}</div>
            {models.map((model, index) => (
              <div className="local-provider-model" key={`local-model-${index}`}>
                <input aria-label={t('ID modello locale')} value={model.id} onChange={event => updateModel(index, { id: event.target.value })} placeholder="qwen3:8b" spellCheck={false} />
                <input aria-label={t('Nome modello locale')} value={model.name} onChange={event => updateModel(index, { name: event.target.value })} placeholder={t('Nome visualizzato')} />
                <input aria-label={t('Context window locale')} type="number" min={1} value={model.contextWindow ?? ''} onChange={event => updateModel(index, { contextWindow: event.target.value ? Number(event.target.value) : undefined })} placeholder={t('Contesto')} />
                <input aria-label={t('Max tokens locale')} type="number" min={1} value={model.maxTokens ?? ''} onChange={event => updateModel(index, { maxTokens: event.target.value ? Number(event.target.value) : undefined })} placeholder={t('Max output')} />
                <button type="button" aria-label={t('Rimuovi modello locale')} onClick={() => setModels(current => current.length === 1 ? [emptyModel()] : current.filter((_, i) => i !== index))}>×</button>
              </div>
            ))}
            <button type="button" className="admin-secondary" onClick={() => setModels(current => [...current, emptyModel()])} disabled={models.length >= 50}>{t('Aggiungi modello')}</button>
          </div>
          {status?.error && <div className="admin-inline-warning" role="alert">{status.error}</div>}
          {error && <div className="admin-alert is-error" role="alert">{error}</div>}
          {message && <div className="admin-alert is-success" role="status">{message}</div>}
          <div className="admin-actions">
            <button type="button" className="admin-primary" onClick={() => void save()} disabled={saving}>{saving ? t('Salvo…') : t('Salva provider locale')}</button>
          </div>
        </>
      )}
    </section>
  );
}
