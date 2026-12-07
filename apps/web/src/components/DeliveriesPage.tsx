import { useCallback, useEffect, useMemo, useState } from 'react';
import type { OfficeDelivery, ProjectRecord } from '@memora/shared';
import { listOfficeDeliveries, listProjects, projectFileUrl } from '../lib/api';
import { useI18n } from '../i18n';
import { renderMarkdown } from '../lib/markdown';
import { AppIcon } from './AppIcon';

interface DeliveriesPageProps {
  projectId: string;
  focusDeliveryId?: string | null;
  onClose?: () => void;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString();
}

/** Difesa UI per le consegne storiche create prima della deduplica server. */
function uniqueArtifacts(artifacts: OfficeDelivery['artifacts']): OfficeDelivery['artifacts'] {
  const unique = [...new Map(artifacts.map(artifact => [`${artifact.kind ?? ''}:${artifact.name.trim().toLowerCase()}`, artifact])).values()];
  const finalFiles = unique.filter(artifact => artifact.kind && artifact.kind !== 'markdown' && artifact.kind !== 'text');
  return finalFiles.length > 0 ? finalFiles : unique;
}

export function DeliveriesPage({ projectId, focusDeliveryId = null, onClose }: DeliveriesPageProps) {
  const { t } = useI18n();
  const [deliveries, setDeliveries] = useState<OfficeDelivery[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(focusDeliveryId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const initializedFocus = useMemo(() => ({ value: false }), []);

  const load = useCallback(async () => {
    try {
      const [nextDeliveries, nextProjects] = await Promise.all([listOfficeDeliveries(projectId), listProjects()]);
      setDeliveries(nextDeliveries);
      setProjects(nextProjects);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => { void load(); }, 5_000);
    return () => window.clearInterval(timer);
  }, [load]);
  useEffect(() => {
    if (initializedFocus.value) return;
    initializedFocus.value = true;
    if (focusDeliveryId && deliveries.some(delivery => delivery.id === focusDeliveryId)) setSelectedId(focusDeliveryId);
    else if (deliveries.length === 1) setSelectedId(deliveries[0]!.id);
  }, [deliveries, focusDeliveryId, initializedFocus]);
  useEffect(() => {
    if (!focusDeliveryId) return;
    if (deliveries.some(delivery => delivery.id === focusDeliveryId)) setSelectedId(focusDeliveryId);
  }, [deliveries, focusDeliveryId]);

  const project = projects.find(item => item.id === projectId) ?? null;
  const selected = deliveries.find(delivery => delivery.id === selectedId) ?? null;
  const selectedArtifacts = useMemo(() => uniqueArtifacts(selected?.artifacts ?? []), [selected]);

  return (
    <section className="deliveries-page" aria-label={t('Consegne del progetto')}>
      <header className="deliveries-header">
        <div>
          <span className="office-eyebrow">{t('Progetto')}</span>
          <h2>{t('Consegne')}{project ? ` · ${project.name}` : ''}</h2>
          <p>{t('Le relazioni finali delle richieste concluse, con artefatti e collegamenti al lavoro svolto.')}</p>
        </div>
        {onClose && <button type="button" className="admin-secondary" onClick={onClose}>{t('Chiudi')}</button>}
      </header>
      {error && <div className="admin-alert is-error" role="alert">{error}</div>}
      {loading && deliveries.length === 0 ? <div className="office-loading">{t('Caricamento consegne…')}</div> : (
        <div className="deliveries-layout">
          <aside className="deliveries-list" aria-label={t('Elenco consegne')}>
            <div className="office-section-heading"><h3>{t('Richieste concluse')}</h3><span>{deliveries.length}</span></div>
            {deliveries.map(delivery => (
              <button type="button" key={delivery.id} className={`delivery-list-item${delivery.id === selectedId ? ' is-active' : ''}`} onClick={() => setSelectedId(delivery.id)}>
                <span className="delivery-list-icon"><AppIcon name="briefcase" size={15} /></span>
                <span><strong>{delivery.title}</strong><small>{formatDate(delivery.updatedAt)} · {delivery.requestId}</small></span>
              </button>
            ))}
            {deliveries.length === 0 && <p className="office-empty">{t('Nessuna consegna per questo progetto.')}</p>}
          </aside>
          <div className="deliveries-detail">
            {selected ? (
              <article className="delivery-card">
                <header>
                  <div>
                    <span className="office-eyebrow">{t('Consegna')} · {selected.requestId}</span>
                    <h3>{selected.title}</h3>
                    <small>{t('Aggiornata')}: {formatDate(selected.updatedAt)}</small>
                  </div>
                  <span className="delivery-status">{t('Conclusa')}</span>
                </header>
                <section className="delivery-summary">
                  <h4>{t('Relazione')}</h4>
                  <div className="delivery-summary-text" dangerouslySetInnerHTML={{ __html: renderMarkdown(selected.summary) }} />
                </section>
                {selectedArtifacts.length > 0 && (
                  <section className="delivery-artifacts">
                    <h4>{t('Artefatti')}</h4>
                    <div className="office-artifacts">
                      {selectedArtifacts.map(artifact => (
                        <a className="office-artifact delivery-artifact" key={`${artifact.projectPath}-${artifact.name}`} href={projectFileUrl(selected.projectId, artifact.projectPath)} target="_blank" rel="noreferrer">
                          <span>{artifact.name}</span><small>{artifact.projectPath}</small><span aria-hidden="true">↗</span>
                        </a>
                      ))}
                    </div>
                  </section>
                )}
                {selected.notePaths.length > 0 && (
                  <section className="delivery-notes">
                    <h4>{t('Note di handoff')}</h4>
                    <div className="office-artifacts">
                      {selected.notePaths.map(note => <a className="office-artifact" key={note} href={projectFileUrl(selected.projectId, note)} target="_blank" rel="noreferrer">{note.split('/').pop()}</a>)}
                    </div>
                  </section>
                )}
                <section className="delivery-tasks">
                  <h4>{t('Task della richiesta')}</h4>
                  <div className="delivery-task-list">{selected.taskIds.map(taskId => <code key={taskId}>{taskId}</code>)}</div>
                </section>
              </article>
            ) : (
              <div className="deliveries-empty"><AppIcon name="briefcase" size={28} /><h3>{t('Seleziona una consegna')}</h3><p>{t('Qui trovi la relazione finale e gli artefatti delle richieste chiuse dal PM.')}</p></div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
