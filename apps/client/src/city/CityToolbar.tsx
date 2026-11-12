import { useTranslation } from 'react-i18next';
import { cityBridge } from '../game/cityBridge';
import { HudSlot } from '../ui/HudLayout';

/** City tools at the bottom of the left column (Phase 11A-2): back to the HQ, build mode. */
export function CityToolbar({ buildMode, onBuildMode }: { buildMode: boolean; onBuildMode: (on: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <HudSlot name="leftBottom">
      <div className="hud city-toolbar">
        <button type="button" className="button button-small" onClick={() => cityBridge.focusHq.emit()}>
          {t('city.toolbar.toHq')}
        </button>
        <button
          type="button"
          className={`button button-small${buildMode ? ' button-primary' : ''}`}
          aria-pressed={buildMode}
          title={t('city.toolbar.buildModeHint')}
          onClick={() => onBuildMode(!buildMode)}
        >
          {t(buildMode ? 'city.toolbar.buildModeOn' : 'city.toolbar.buildMode')}
        </button>
      </div>
    </HudSlot>
  );
}
