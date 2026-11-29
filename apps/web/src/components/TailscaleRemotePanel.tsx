import { useCallback, useEffect, useState } from 'react';
import type { TailscaleRemoteStatus } from '@memora/shared';
import { enableTailscaleRemote, getTailscaleStatus } from '../lib/api';
import { useI18n } from '../i18n';

const DOWNLOAD_URL = 'https://tailscale.com/download';
const ADMIN_URL = 'https://login.tailscale.com/admin/machines';
const DNS_URL = 'https://login.tailscale.com/admin/dns';

export function TailscaleRemotePanel() {
  const { t } = useI18n();
  const [status, setStatus] = useState<TailscaleRemoteStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatus(await getTailscaleStatus());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const activate = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await enableTailscaleRemote();
      setStatus(result.status);
      setMessage(result.ok ? t('Accesso remoto Tailscale attivato.') : result.message ?? t('Attivazione non riuscita.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const copyCommand = async () => {
    if (!status) return;
    try {
      await navigator.clipboard.writeText(status.command);
      setMessage(t('Comando copiato.'));
    } catch {
      setError(t('Impossibile copiare il comando.'));
    }
  };

  const running = status?.backendState === 'Running';
  const ready = Boolean(status?.installed && running);
  const serveUrl = status?.serve.url;

  return (
    <section className="admin-card tailscale-remote" aria-label={t('Accesso remoto Tailscale')}>
      <div className="admin-card-heading">
        <div>
          <h3>{t('Accesso remoto con Tailscale')}</h3>
          <p className="admin-card-description">{t('Espone Memora solo nel tuo tailnet Tailscale, senza aprire porte su Internet. L’accesso a Memora richiede comunque il login.')}</p>
        </div>
        <button type="button" className="admin-secondary" onClick={() => void load()} disabled={loading || busy}>
          {loading ? t('Controllo…') : t('Aggiorna stato')}
        </button>
      </div>

      {loading && <div className="admin-field-note">{t('Verifico Tailscale…')}</div>}
      {error && <div className="admin-alert is-error" role="alert">{error}</div>}
      {message && <div className="admin-alert is-success" role="status">{message}</div>}

      {status && !loading && (
        <>
          <div className="tailscale-status-grid">
            <span className={`tailscale-status${status.installed ? ' is-ok' : ' is-warn'}`}>{status.installed ? t('Installato') : t('Non installato')}</span>
            <span className={`tailscale-status${running ? ' is-ok' : ' is-warn'}`}>{running ? t('Connesso') : t('Non connesso')}</span>
            <span className={`tailscale-status${status.magicDnsEnabled ? ' is-ok' : ' is-warn'}`}>{t('MagicDNS')}</span>
            <span className={`tailscale-status${status.httpsAvailable ? ' is-ok' : ' is-warn'}`}>{t('HTTPS')}</span>
            <span className={`tailscale-status${status.serve.enabled ? ' is-ok' : ' is-warn'}`}>{status.serve.enabled ? t('Serve attivo') : t('Serve non attivo')}</span>
          </div>

          {status.dnsName && <p className="tailscale-name"><strong>{t('Nodo Tailscale')}:</strong> <code>{status.dnsName}</code>{status.version ? <span> · v{status.version}</span> : null}</p>}

          {serveUrl && (
            <div className="tailscale-url">
              <span>{t('URL remoto')}</span>
              <a href={serveUrl} target="_blank" rel="noopener noreferrer">{serveUrl} ↗</a>
            </div>
          )}

          {!status.installed && (
            <div className="tailscale-help">
              <p>{t('Installa Tailscale sul server e accedi con il tuo account. Poi torna qui per attivare Serve.')}</p>
              <div className="tailscale-links">
                <a href={DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">{t('Scarica Tailscale')} ↗</a>
                <a href={ADMIN_URL} target="_blank" rel="noopener noreferrer">{t('Apri Tailscale')} ↗</a>
              </div>
            </div>
          )}

          {status.installed && (!status.magicDnsEnabled || !status.httpsAvailable) && (
            <div className="admin-inline-warning">
              {t('Abilita MagicDNS e HTTPS nelle impostazioni DNS di Tailscale prima di attivare Serve.')}{' '}
              <a href={DNS_URL} target="_blank" rel="noopener noreferrer">{t('Apri impostazioni DNS')} ↗</a>
            </div>
          )}

          {status.installed && !status.serve.enabled && (
            <>
              <div className="tailscale-actions">
                <button type="button" className="admin-primary" onClick={() => void activate()} disabled={!ready || busy}>
                  {busy ? t('Attivazione…') : t('Attiva accesso remoto')}
                </button>
                <button type="button" onClick={() => void copyCommand()}>{t('Copia comando')}</button>
                <code>{status.command}</code>
              </div>
              <p className="admin-field-note">{t('Se il comando viene rifiutato, abilita una volta l’utente del servizio con: sudo tailscale set --operator=<utente>.')}</p>
            </>
          )}

          {status.installed && status.serve.enabled && (
            <p className="admin-field-note">{t('Tailscale Serve è configurato. Non viene mai usato Funnel: Memora resta raggiungibile solo dai dispositivi del tailnet.')}</p>
          )}

          {status.error && <p className="admin-field-note is-locked">{status.error}</p>}
          <p className="admin-field-note">
            {t('Tailscale non ha un accoppiamento separato per Memora: sul telefono installa Tailscale e accedi allo stesso tailnet.')}{' '}
            <a href={ADMIN_URL} target="_blank" rel="noopener noreferrer">{t('Gestisci i dispositivi')} ↗</a>
          </p>
        </>
      )}
    </section>
  );
}
