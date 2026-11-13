import { useTranslation } from 'react-i18next';
import { cityBridge } from '../game/cityBridge';
import { HudSlot } from '../ui/HudLayout';

/** City tools at the bottom of the left column (Phase 11A-2): back to the HQ, build mode, show all names (11A-3). */
export function CityToolbar({
  buildMode,
  onBuildMode,
  showNames,
  onShowNames,
}: {
  buildMode: boolean;
  onBuildMode: (on: boolean) => void;
  showNames: boolean;
  onShowNames: (on: boolean) => void;
}) {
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
        <button
          type="button"
          className={`button button-small${showNames ? ' button-primary' : ''}`}
          aria-pressed={showNames}
          title={t('city.toolbar.showNamesHint')}
          onClick={() => onShowNames(!showNames)}
        >
          {t(showNames ? 'city.toolbar.showNamesOn' : 'city.toolbar.showNames')}
        </button>
      </div>
    </HudSlot>
  );
}
