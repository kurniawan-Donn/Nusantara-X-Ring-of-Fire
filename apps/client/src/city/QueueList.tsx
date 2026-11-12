import { useTranslation } from 'react-i18next';
import type { CityState } from '@nusantarax/shared';
import type { PanelTarget } from './panelTarget';
import { formatClock } from './hooks';
import { firstPlot, plotName } from './plots';

interface Props {
  city: CityState;
  serverNow: number;
  onOpen: (target: PanelTarget) => void;
}

interface Row {
  id: 'building' | 'training' | 'healing';
  title: string;
  startsAt?: string;
  endsAt?: string;
  target: PanelTarget;
}

/** The three independent queues (building, training, healing) with countdowns. */
export function QueueList({ city, serverNow, onOpen }: Props) {
  const { t } = useTranslation();
  const { queue, trainingQueue, healingQueue } = city;

  const rows: Row[] = [
    {
      id: 'building',
      title: queue
        ? t('city.queue.item', { name: plotName(t, queue.plotId), level: queue.toLevel })
        : t('city.queue.empty'),
      startsAt: queue?.startsAt,
      endsAt: queue?.endsAt,
      target: { plotId: queue?.plotId ?? 'hq', tab: 'building' },
    },
    {
      id: 'training',
      title: trainingQueue
        ? t('military.queue.training', {
            count: trainingQueue.count,
            name: t(`units.${trainingQueue.unitType}.name`),
            tier: trainingQueue.tier,
          })
        : t('military.queue.trainingEmpty'),
      startsAt: trainingQueue?.startsAt,
      endsAt: trainingQueue?.endsAt,
      target: { plotId: firstPlot('barracks'), tab: 'train' },
    },
    {
      id: 'healing',
      title: healingQueue
        ? t('military.queue.healing', { count: healingQueue.items.reduce((sum, s) => sum + s.count, 0) })
        : t('military.queue.healingEmpty'),
      startsAt: healingQueue?.startsAt,
      endsAt: healingQueue?.endsAt,
      target: { plotId: firstPlot('field_hospital'), tab: 'heal' },
    },
  ];

  return (
    <div className="queue-list">
      {rows.map((row) => {
        if (!row.startsAt || !row.endsAt) {
          return (
            <div key={row.id} className="queue queue-empty hud-muted">
              {row.title}
            </div>
          );
        }
        const start = Date.parse(row.startsAt);
        const end = Date.parse(row.endsAt);
        const remaining = end - serverNow;
        const progress = Math.min(1, Math.max(0, (serverNow - start) / Math.max(1, end - start)));
        return (
          <button key={row.id} type="button" className="queue" onClick={() => onOpen(row.target)}>
            <span className="queue-title">{row.title}</span>
            <span className="queue-time" data-testid={`queue-${row.id}`}>
              {remaining > 0 ? formatClock(remaining) : t('city.queue.finishing')}
            </span>
            <span className="progress" aria-hidden="true">
              <span className="progress-fill" style={{ width: `${progress * 100}%` }} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
