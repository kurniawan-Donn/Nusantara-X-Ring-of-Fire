import { useTranslation } from 'react-i18next';
import type { BuildingKey, CityState } from '@nusantarax/shared';
import { formatClock } from './hooks';

interface Props {
  city: CityState;
  serverNow: number;
  onOpen: (key: BuildingKey) => void;
}

/** The single build queue slot with a countdown. */
export function BuildQueue({ city, serverNow, onOpen }: Props) {
  const { t } = useTranslation();
  const { queue } = city;

  if (!queue) {
    return <div className="queue queue-empty hud-muted">{t('city.queue.empty')}</div>;
  }

  const start = Date.parse(queue.startsAt);
  const end = Date.parse(queue.endsAt);
  const remaining = end - serverNow;
  const progress = Math.min(1, Math.max(0, (serverNow - start) / Math.max(1, end - start)));

  return (
    <button type="button" className="queue" onClick={() => onOpen(queue.buildingKey)}>
      <span className="queue-title">
        {t('city.queue.item', { name: t(`buildings.${queue.buildingKey}.name`), level: queue.toLevel })}
      </span>
      <span className="queue-time" data-testid="queue-countdown">
        {remaining > 0 ? formatClock(remaining) : t('city.queue.finishing')}
      </span>
      <span className="progress" aria-hidden="true">
        <span className="progress-fill" style={{ width: `${progress * 100}%` }} />
      </span>
    </button>
  );
}
