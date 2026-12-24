import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RESOURCE_KEYS, type Recommendation, type TradeSuggestion } from '@nusantarax/shared';
import { useAuth } from '../auth/AuthContext';
import { cityBridge } from '../game/cityBridge';
import type { PanelTarget } from './panelTarget';
import { plotName } from './plots';
import { readHideSuggestions, writeHideSuggestions } from './recommendView';

const browserStorage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** "Hide suggestions" per player (Phase 11C-UI); storage rules in recommendView.ts. */
export function useHideSuggestions(): [boolean, (hidden: boolean) => void] {
  const { state } = useAuth();
  const playerId = state.status === 'authenticated' ? state.me.player.id : null;
  const [value, setValue] = useState(() => readHideSuggestions(browserStorage(), playerId));
  const [forPlayer, setForPlayer] = useState(playerId);
  if (forPlayer !== playerId) {
    setForPlayer(playerId);
    setValue(readHideSuggestions(browserStorage(), playerId));
  }
  const set = useCallback(
    (hidden: boolean) => {
      setValue(hidden);
      writeHideSuggestions(browserStorage(), playerId, hidden);
    },
    [playerId],
  );
  return [value, set];
}

/**
 * Suggestion cards in an empty build slot (Phase 11C-UI): "Ladang Abu #3 → Lv 5 · Pangan paling
 * kurang untuk Markas 8", with the shortfall when not affordable. A click moves the camera to the
 * plot and opens its panel.
 */
export function RecommendCards({ cards, onOpen }: { cards: readonly Recommendation[]; onOpen: (target: PanelTarget) => void }) {
  const { t, i18n } = useTranslation();
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  if (cards.length === 0) return null;
  return (
    <ul className="recommend-cards">
      {cards.map((r) => {
        const params = { ...r.params, ...(typeof r.params.resource === 'string' ? { resource: t(`resources.${r.params.resource}`) } : {}) };
        const missing = r.missing
          ? RESOURCE_KEYS.filter((k) => (r.missing?.[k] ?? 0) > 0)
              .map((k) => t('recommend.missingItem', { value: num.format(r.missing?.[k] ?? 0), resource: t(`resources.${k}`) }))
              .join(', ')
          : '';
        return (
          <li key={`${r.plotId}-${r.toLevel}`}>
            <button
              type="button"
              className={`recommend-card${r.affordable ? '' : ' recommend-card-waiting'}`}
              onClick={() => {
                cityBridge.focusPlot.emit(r.plotId);
                onOpen({ plotId: r.plotId, tab: 'building' });
              }}
            >
              <span className="recommend-title">
                {r.action === 'build' ? t('recommend.build', { name: plotName(t, r.plotId) }) : t('recommend.upgrade', { name: plotName(t, r.plotId), level: r.toLevel })}
              </span>
              <span className="recommend-reason">{t(`recommend.reason.${r.reason}`, params)}</span>
              {missing && <span className="recommend-missing">{t('recommend.missing', { list: missing })}</span>}
              <span className="recommend-go" aria-hidden="true">
                ›
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Trade card (Phase 11D): "Tukar 24.000 Obsidian → 9.600 Pangan · cukup untuk Ladang Abu #4 → Lv 7".
 * A click opens the Ember Market panel filled in (suggestTrade, shared with the bots).
 */
export function TradeCard({ trade, onOpen }: { trade: TradeSuggestion; onOpen: (target: PanelTarget) => void }) {
  const { t, i18n } = useTranslation();
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const goal = trade.goal.action === 'build' ? t('recommend.build', { name: plotName(t, trade.goal.plotId) }) : t('recommend.upgrade', { name: plotName(t, trade.goal.plotId), level: trade.goal.toLevel });
  return (
    <ul className="recommend-cards">
      <li>
        <button
          type="button"
          className="recommend-card recommend-card-trade"
          onClick={() => {
            cityBridge.focusPlot.emit('ember_market');
            onOpen({ plotId: 'ember_market', tab: 'building', market: { from: trade.from, to: trade.to, amount: trade.amount } });
          }}
        >
          <span className="recommend-title">
            {t('market.card', { amount: num.format(trade.amount), from: t(`resources.${trade.from}`), received: num.format(trade.received), to: t(`resources.${trade.to}`) })}
          </span>
          <span className="recommend-reason">{t('market.cardFor', { goal })}</span>
          <span className="recommend-go" aria-hidden="true">
            ›
          </span>
        </button>
      </li>
    </ul>
  );
}
