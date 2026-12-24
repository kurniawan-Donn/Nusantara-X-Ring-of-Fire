import { useTranslation } from 'react-i18next';
import { ERUPTION, scaleDuration, type CityState } from '@nusantarax/shared';
import { useToastVisible } from '../ui/useToastVisible';
import type { EruptionNotice } from './CityContext';
import { eruptionNow, formatClock } from './hooks';

const TOAST_MS = 6000;

/**
 * Ring of Fire's Wrath in the HUD: the current stage with its countdown (warning, eruption,
 * Eruption Material), or the time until the next warning. Click = show Tambora on the map.
 */
export function EruptionStatus({ city, serverNow, onFocus }: { city: CityState; serverNow: number; onFocus: (tile: { x: number; y: number }) => void }) {
  const { t } = useTranslation();
  const now = eruptionNow(city.eruption, serverNow);
  let text: string;
  if (now.stage === 'idle') {
    if (!now.next) return null;
    text = t('eruption.hud.next', { time: formatClock(now.next.warningAt - serverNow) });
  } else {
    text = t(`eruption.hud.${now.stage}`, { time: formatClock((now.endsAt ?? serverNow) - serverNow) });
  }
  return (
    <button type="button" className={`eruption-status eruption-${now.stage}`} data-testid="eruption-status" onClick={() => onFocus(city.eruption.center)}>
      <span>{text}</span>
      {now.stage === 'eruption' && city.eruption.cityInArea && <span> · {t('eruption.hud.cityPenalty')}</span>}
    </button>
  );
}

/** Global notice on every stage change pushed by the server. */
export function EruptionToast({ notice, timeScale }: { notice: EruptionNotice | null; timeScale: number }) {
  const { t } = useTranslation();
  const visible = useToastVisible(notice?.id ?? null, TOAST_MS);
  if (!notice || !visible) return null;
  return (
    <div className={`toast eruption-toast eruption-${notice.stage}`} role="alert">
      {/* Real time, like the countdown in the HUD (v1.1.1). */}
      {t(`eruption.toast.${notice.stage}`, { time: formatClock(scaleDuration(ERUPTION.warningMs, timeScale)) })}
    </div>
  );
}
