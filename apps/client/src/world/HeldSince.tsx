import { useTranslation } from 'react-i18next';
import { useCity } from '../city/CityContext';
import { useServerNow } from '../city/hooks';
import { formatGameDuration } from '../inventory/format';

/**
 * "Dikuasai sejak 14.05 (3 jam lalu)" under a fortress owner (Phase 11C-UI). The age is real time
 * (a clock in the world, decision K3). Capture ends at the winning battle, so there is no progress
 * to show (holding for 10 minutes is a v1.5 item).
 */
export function HeldSince({ since }: { since: string | null }) {
  const { t, i18n } = useTranslation();
  const { clockOffsetMs } = useCity();
  const serverNow = useServerNow(clockOffsetMs, 60_000);
  if (!since) return null;
  const at = Date.parse(since);
  const ago = Math.max(0, Math.round((serverNow - at) / 1000));
  const time = new Date(at).toLocaleString(i18n.resolvedLanguage, { dateStyle: 'short', timeStyle: 'short' });
  return (
    <span className="hud-muted small held-since">
      {' '}
      · {ago < 60 ? t('world.heldSinceNow', { time }) : t('world.heldSince', { time, ago: formatGameDuration(t, ago) })}
    </span>
  );
}
