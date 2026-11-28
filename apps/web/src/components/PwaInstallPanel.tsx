import { useState } from 'react';
import { useI18n } from '../i18n';
import { usePwaInstall } from '../hooks/usePwaInstall';

export function PwaInstallPanel() {
  const { t } = useI18n();
  const { canInstall, installed, install } = usePwaInstall();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const isIos = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);

  if (installed) return null;

  const handleInstall = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const outcome = await install();
      if (outcome === 'accepted') setMessage(t('Memora è stata aggiunta alla schermata Home.'));
      else if (outcome === 'dismissed') setMessage(t('Installazione annullata.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="admin-card pwa-install-card" aria-label={t('Installa Memora')}>
      <div className="pwa-install-copy">
        <span className="admin-eyebrow">{t('App')}</span>
        <h3>{t('Installa Memora')}</h3>
        <p>{t('Aggiungi Memora alla schermata Home per aprirla come un’app, senza la barra del browser.')}</p>
      </div>
      <div className="pwa-install-action">
        {canInstall && (
          <button type="button" className="admin-primary" onClick={() => void handleInstall()} disabled={busy}>
            {busy ? t('Installazione…') : t('Installa app')}
          </button>
        )}
        {!canInstall && (
          <p className="admin-field-note">
            {isIos
              ? t('Su iPhone/iPad: Condividi → Aggiungi alla schermata Home.')
              : t('Apri il menu del browser e scegli “Installa app” oppure “Aggiungi alla schermata Home”.')}
          </p>
        )}
        {message && <p className="admin-field-note" role="status">{message}</p>}
      </div>
    </section>
  );
}
