import { useTranslation } from 'react-i18next';
import { QUEUES, type CityState, type SpeedupQueue } from '@nusantarax/shared';
import type { PanelTarget } from './panelTarget';
import { formatClock } from './hooks';
import { firstPlot, plotName } from './plots';
import { QueueActions } from './QueueActions';

interface Props {
  city: CityState;
  serverNow: number;
  onOpen: (target: PanelTarget) => void;
}

interface Row {
  id: string;
  title: string;
  /** Present when the row is busy. */
  startsAt?: string;
  endsAt?: string;
  queue: SpeedupQueue;
  target: PanelTarget;
  locked?: boolean;
}

/**
 * The queues with countdowns (REAL time, decision K3): two build slots (Phase 11B-2; slot 2 locked
 * until HQ 4), training and healing. Busy rows have "Percepat" or "Selesaikan gratis".
 */
export function QueueList({ city, serverNow, onOpen }: Props) {
  const { t } = useTranslation();
  const { trainingQueue, healingQueue } = city;

  const buildRows: Row[] = [];
  for (let slot = 1; slot <= QUEUES.maxBuildSlots; slot++) {
    const q = city.queues.find((x) => x.slot === slot);
    const locked = !q && slot > 1 && !city.secondQueueUnlocked;
    buildRows.push({
      id: `build-${slot}`,
      title: q
        ? t('city.queue.item', { name: plotName(t, q.plotId), level: q.toLevel })
        : locked
          ? t('city.queue.locked', { level: QUEUES.secondBuildQueueHqLevel })
          : t('city.queue.emptySlot', { slot }),
      startsAt: q?.startsAt,
      endsAt: q?.endsAt,
      queue: { kind: 'build', slot },
      target: { plotId: q?.plotId ?? 'hq', tab: 'building' },
      locked,
    });
  }

  const rows: Row[] = [
    ...buildRows,
    {
      id: 'training',
      title: trainingQueue
        ? t('military.queue.training', { count: trainingQueue.count, name: t(`units.${trainingQueue.unitType}.name`), tier: trainingQueue.tier })
        : t('military.queue.trainingEmpty'),
      startsAt: trainingQueue?.startsAt,
      endsAt: trainingQueue?.endsAt,
      queue: { kind: 'train' },
      target: { plotId: firstPlot('barracks'), tab: 'train' },
    },
    {
      id: 'healing',
      title: healingQueue ? t('military.queue.healing', { count: healingQueue.items.reduce((sum, s) => sum + s.count, 0) }) : t('military.queue.healingEmpty'),
      startsAt: healingQueue?.startsAt,
      endsAt: healingQueue?.endsAt,
      queue: { kind: 'heal' },
      target: { plotId: firstPlot('field_hospital'), tab: 'heal' },
    },
  ];

  return (
    <div className="queue-list">
      {rows.map((row) => {
        if (!row.startsAt || !row.endsAt) {
          return (
            <div key={row.id} className={`queue queue-empty hud-muted${row.locked ? ' queue-locked' : ''}`} data-testid={`queue-${row.id}`}>
              {row.title}
            </div>
          );
        }
        const start = Date.parse(row.startsAt);
        const end = Date.parse(row.endsAt);
        const remaining = end - serverNow;
        const progress = Math.min(1, Math.max(0, (serverNow - start) / Math.max(1, end - start)));
        return (
          <div key={row.id} className="queue-row">
            <button type="button" className="queue" onClick={() => onOpen(row.target)}>
              <span className="queue-title">{row.title}</span>
              <span className="queue-time" data-testid={`queue-${row.id}`}>
                {remaining > 0 ? formatClock(remaining) : t('city.queue.finishing')}
              </span>
              <span className="progress" aria-hidden="true">
                <span className="progress-fill" style={{ width: `${progress * 100}%` }} />
              </span>
            </button>
            {remaining > 0 && <QueueActions city={city} queue={row.queue} serverNow={serverNow} compact />}
          </div>
        );
      })}
    </div>
  );
}
