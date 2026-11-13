import { useTranslation } from 'react-i18next';
import { useCity } from './CityContext';
import { formatClock, useServerNow } from './hooks';
import { staminaNow } from './stamina';

/** Stamina in the left HUD (Phase 11B-1c): value / max, bar, and when it is full again. */
export function StaminaStatus() {
  const { t, i18n } = useTranslation();
  const { city, clockOffsetMs } = useCity();
  const serverNow = useServerNow(clockOffsetMs, 1000);
  if (!city) return null;
  const s = staminaNow(city.stamina, serverNow, city.timeScale);
  const share = Math.min(1, s.value / s.max);
  // The local wall clock of the moment it is full (server time minus the clock offset).
  const fullClock = s.fullAt === null ? null : new Date(s.fullAt - clockOffsetMs).toLocaleTimeString(i18n.resolvedLanguage, { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="stamina-status" data-testid="stamina-status" title={t('hud.stamina.hint', { rate: city.stamina.regenPerHour })}>
      <div className="stamina-row">
        <span>{t('hud.stamina.label')}</span>
        <strong>{t('hud.stamina.value', { value: s.shown, max: s.max })}</strong>
      </div>
      <div className="stamina-bar" aria-hidden="true">
        <div className="stamina-fill" style={{ width: `${share * 100}%` }} />
      </div>
      <div className="hud-muted stamina-full">
        {fullClock === null ? t('hud.stamina.full') : t('hud.stamina.fullIn', { time: formatClock(s.fullInMs), clock: fullClock })}
      </div>
    </div>
  );
}
