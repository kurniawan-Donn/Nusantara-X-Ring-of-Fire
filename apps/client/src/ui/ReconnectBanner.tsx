import { useTranslation } from 'react-i18next';
import { useServerStatus } from '../net/useServerStatus';
import { HudSlot } from './HudLayout';

/** Top of the right column while the connection is lost; Socket.IO keeps retrying on its own. */
export function ReconnectBanner() {
  const { t } = useTranslation();
  const { state, attempts, wasConnected } = useServerStatus();
  if (state === 'connected' || !wasConnected) return null;
  return (
    <HudSlot name="notices">
      <div className="hud reconnect-banner" role="alert" data-testid="reconnect-banner">
        <strong>{t('connection.lostTitle')}</strong>
        <span>{attempts > 0 ? t('connection.retrying', { count: attempts }) : t('connection.retryingFirst')}</span>
      </div>
    </HudSlot>
  );
}
