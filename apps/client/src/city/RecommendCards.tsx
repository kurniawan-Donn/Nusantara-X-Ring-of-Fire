import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RESOURCE_KEYS, type Recommendation } from '@nusantarax/shared';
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
 * Suggestion cards in an empty build slot (Phase 11C-UI): "Ladang Abu #3 → lv5 · Pangan paling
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
            </button>
          </li>
        );
      })}
    </ul>
  );
}
