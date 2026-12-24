import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkMigration, COMBAT, levelOf, MIGRATION, scaleDuration, SHIELD } from '@nusantarax/shared';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useCity } from './CityContext';
import { formatClock } from './hooks';
import { formatGameDuration } from '../inventory/format';
import { useAction } from './panelParts';
import { FormError } from '../ui/FormError';
import { NoticeToast } from '../ui/NoticeToast';

/**
 * Migration to Sumbawa (HQ lv6, once): shown while the city is still in Lombok. Explains what is
 * missing with the same checkMigration the server uses, and asks for confirmation.
 */
export function MigrationButton() {
  const { t } = useTranslation();
  const { city, refresh } = useCity();
  const auth = useAuth();
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [movedAt, setMovedAt] = useState<number | null>(null);
  if (movedAt !== null) return <NoticeToast className="toast-items" notice={{ text: t('migration.done', { zone: t(`zones.${MIGRATION.zone}`) }), id: movedAt }} />;
  if (!city || city.migrationUsed || !COMBAT.pvpSafeZones.includes(city.zone)) return null;

  const check = checkMigration({
    hqLevel: levelOf(city.buildings, 'hq'),
    used: city.migrationUsed,
    zone: city.zone,
    activeMarches: city.marches.length,
    incomingAttacks: city.incomingAttacks.length,
  });
  // Real time (like every countdown), with the game time it stands for.
  const shield = formatClock(scaleDuration(SHIELD.newcomerMs, city.timeScale));

  return (
    <>
      <button type="button" className="button button-small" onClick={() => setOpen(true)}>
        {t('migration.button')}
      </button>
      {open && (
        <div className="confirm-box migration-box" role="dialog" aria-label={t('migration.title')}>
          <h3>{t('migration.title')}</h3>
          <p className="small">{t('migration.explain', { zone: t(`zones.${MIGRATION.zone}`), shield, game: formatGameDuration(t, SHIELD.newcomerMs / 1000) })}</p>
          {!check.ok && <p className="blocked-reason">{t(`migrationBlocked.${check.reason}`, { level: MIGRATION.hqLevel })}</p>}
          <div className="button-row">
            <button
              type="button"
              className="button button-small button-primary"
              disabled={!check.ok || busy}
              onClick={() =>
                void run(async () => {
                  await api('POST', '/api/city/migrate', null);
                  setOpen(false);
                  setMovedAt(Date.now());
                  await Promise.all([refresh(), auth.refresh()]);
                })
              }
            >
              {t('migration.confirm')}
            </button>
            <button type="button" className="button button-small" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
          </div>
          <FormError messageKey={error} />
        </div>
      )}
    </>
  );
}
