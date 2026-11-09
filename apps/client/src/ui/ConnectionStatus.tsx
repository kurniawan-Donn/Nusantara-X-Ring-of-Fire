import { useTranslation } from 'react-i18next';
import { useServerStatus } from '../net/useServerStatus';

export function ConnectionStatus() {
  const { t } = useTranslation();
  const { state, timeScale } = useServerStatus();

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
