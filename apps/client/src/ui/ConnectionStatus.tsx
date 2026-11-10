import { useTranslation } from 'react-i18next';
import { useServerStatus } from '../net/useServerStatus';

/** Connection line in the left HUD (always mounted: it owns the socket). `compact` = dot only. */
export function ConnectionStatus({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const { state, timeScale } = useServerStatus();

  if (compact) {
    return (
      <div className="hud-row" title={`${t('connection.label')}: ${t(`connection.${state}`)}`}>
        <span className={`status-dot status-${state}`} aria-hidden="true" />
        <span className="sr-only" data-testid="connection-state">
          {t(`connection.${state}`)}
        </span>
      </div>
    );
  }
  return (
    <div className="hud-row">
      <span className={`status-dot status-${state}`} aria-hidden="true" />
      <span>
        {t('connection.label')}: <strong data-testid="connection-state">{t(`connection.${state}`)}</strong>
      </span>
      {state === 'connected' && timeScale !== null && (
        <span className="hud-muted">· {t('server.timeScale', { value: timeScale })}</span>
      )}
    </div>
  );
}
