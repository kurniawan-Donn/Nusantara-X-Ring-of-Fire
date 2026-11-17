import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QUEUES, type CityState, type SpeedupQueue } from '@nusantarax/shared';
import { newRequestKey } from '../inventory/InventoryContext';
import { formatGameDuration } from '../inventory/format';
import { FormError } from '../ui/FormError';
import { useCity } from './CityContext';
import { useAction } from './panelParts';
import { useSpeedupPicker } from './SpeedupPicker';
import { showFreeFinish } from './speedupView';

/**
 * "Percepat" (opens the picker) and, for a build with at most 5 game minutes left, "Selesaikan
 * gratis" (Phase 11B-2). Used in the HUD queue list and in the building/training/hospital panels.
 */
export function QueueActions({ city, queue, serverNow, compact = false }: { city: CityState; queue: SpeedupQueue; serverNow: number; compact?: boolean }) {
  const { t } = useTranslation();
  const { freeFinish } = useCity();
  const picker = useSpeedupPicker();
  const { busy, error, run } = useAction();
  // One key per free-finish intent, reused if the click is retried.
  const [key, setKey] = useState(newRequestKey);
  const free = showFreeFinish(city, queue, serverNow);
  const size = compact ? 'button button-small' : 'button';
  return (
    <div className="queue-actions">
      {free && queue.kind === 'build' ? (
        <button
          type="button"
          className={`${size} button-primary`}
          disabled={busy}
          title={t('speedup.freeTitle', { time: formatGameDuration(t, QUEUES.freeFinishSeconds) })}
          onClick={() =>
            void run(async () => {
              await freeFinish(queue.slot, key);
              setKey(newRequestKey());
            })
          }
        >
          {t('speedup.free')}
        </button>
      ) : (
        <button type="button" className={size} onClick={() => picker.open(queue)}>
          {t('speedup.open')}
        </button>
      )}
      <FormError messageKey={error} />
    </div>
  );
}
