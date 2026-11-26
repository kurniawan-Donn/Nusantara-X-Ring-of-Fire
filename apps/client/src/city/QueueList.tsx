import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { QUEUES, type CityState, type ResourceAmounts, type SpeedupQueue } from '@nusantarax/shared';
import type { PanelTarget } from './panelTarget';
import { formatClock } from './hooks';
import { firstPlot, plotName } from './plots';
import { QueueActions } from './QueueActions';
import { RecommendCards, TradeCard, useHideSuggestions } from './RecommendCards';
import { cityTradeSuggestion } from '../market/marketView';
import { cardsForSlots, cityRecommendations } from './recommendView';

interface Props {
  city: CityState;
  /** Predicted resources now (suggestions, Phase 11C-UI). */
  amounts: ResourceAmounts;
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
  /** Empty, open build slot (suggestion cards). */
  buildSlot?: number;
}

/**
 * The queues with countdowns (REAL time, decision K3): two build slots (Phase 11B-2; slot 2 locked
 * until HQ 4), training and healing. Busy rows have "Percepat" or "Selesaikan gratis".
 */
export function QueueList({ city, amounts, serverNow, onOpen }: Props) {
  const { t } = useTranslation();
  const [hideSuggestions, setHideSuggestions] = useHideSuggestions();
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
      ...(!q && !locked ? { buildSlot: slot } : {}),
    });
  }
  // Phase 11C-UI: suggestions in the empty, open build slots (computed locally from the city state).
  const emptySlots = buildRows.flatMap((r) => (r.buildSlot ? [r.buildSlot] : []));
  const cards = !hideSuggestions && emptySlots.length > 0 ? cardsForSlots(cityRecommendations(city, amounts), emptySlots) : new Map();
  // Phase 11D: a trade card for the bottleneck of the next upgrade: in the first empty slot, or under the
  // build slots when every slot is busy (the trade is then for the next card the stock cannot pay).
  const trade = !hideSuggestions ? cityTradeSuggestion(city, amounts) : null;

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
      {emptySlots.length > 0 && (
        <button type="button" className="link-button recommend-toggle" onClick={() => setHideSuggestions(!hideSuggestions)}>
          {hideSuggestions ? t('recommend.show') : t('recommend.hide')}
        </button>
      )}
      {rows.map((row) => {
        if (row.id === 'training' && trade && emptySlots.length === 0) {
          return (
            <Fragment key="trade-and-training">
              <TradeCard trade={trade} onOpen={onOpen} />
              {renderRow(row)}
            </Fragment>
          );
        }
        return renderRow(row);
      })}
    </div>
  );

  function renderRow(row: Row) {
    if (!row.startsAt || !row.endsAt) {
      return (
        <div key={row.id} className="queue-slot">
          <div className={`queue queue-empty hud-muted${row.locked ? ' queue-locked' : ''}`} data-testid={`queue-${row.id}`}>
            {row.title}
          </div>
          {row.buildSlot && trade && row.buildSlot === emptySlots[0] && <TradeCard trade={trade} onOpen={onOpen} />}
          {row.buildSlot && <RecommendCards cards={cards.get(row.buildSlot) ?? []} onOpen={onOpen} />}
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
  }
}
