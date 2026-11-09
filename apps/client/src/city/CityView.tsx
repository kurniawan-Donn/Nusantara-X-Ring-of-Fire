import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BUILDING_KEYS, BUILDINGS } from '@nusantarax/shared';
import { cityBridge, type CityViewModel } from '../game/cityBridge';
import { BuildingPanel } from './BuildingPanel';
import { useCity } from './CityContext';
import { CityHud } from './CityHud';
import { predictResources, useServerNow } from './hooks';
import type { PanelTarget } from './panelTarget';

/** City view over the City scene: shared HUD plus the building panel. */
export function CityView({
  initialPanel = null,
  onFocusMarch,
}: {
  initialPanel?: PanelTarget | null;
  /** Switch to the map and look at a march. */
  onFocusMarch: (tile: { x: number; y: number }) => void;
}) {
  const { t } = useTranslation();
  const { city, clockOffsetMs } = useCity();
  const [panel, setPanel] = useState<PanelTarget | null>(initialPanel);
  const serverNow = useServerNow(clockOffsetMs);

  // Canvas clicks select buildings (or clear the selection).
  useEffect(() => cityBridge.onSelect((key) => setPanel(key ? { key, tab: 'building' } : null)), []);

  // Translate everything the scene draws, then hand it over.
  const view = useMemo<CityViewModel | null>(() => {
    if (!city) return null;
    return {
      selected: panel?.key ?? null,
      buildings: BUILDING_KEYS.map((key) => {
        const level = city.buildings[key];
        const locked = city.buildings.hq < BUILDINGS[key].requiredHqLevel;
        const upgrading = city.queue?.buildingKey === key;
        const status = level > 0 ? 'built' : locked ? 'locked' : 'empty';
        const busyMark =
          (key === 'barracks' && city.trainingQueue) || (key === 'field_hospital' && city.healingQueue) ? ' ⚙' : '';
        const second =
          status === 'built'
            ? t('city.levelShort', { level }) + (upgrading ? ' ↑' : '') + busyMark
            : status === 'locked'
              ? t('city.lockedShort', { level: BUILDINGS[key].requiredHqLevel })
              : upgrading
                ? t('city.buildingShort')
                : t('city.emptyShort');
        return { key, level, status, upgrading, label: `${t(`buildings.${key}.name`)}\n${second}` };
      }),
    };
  }, [city, panel?.key, t]);

  useEffect(() => {
    if (view) cityBridge.setView(view);
  }, [view]);

  const amounts = city ? predictResources(city, serverNow) : null;

  return (
    <>
      <CityHud onOpen={setPanel} onFocusMarch={onFocusMarch} />
      {city && amounts && panel && (
        <BuildingPanel
          key={panel.key}
          buildingKey={panel.key}
          tab={panel.tab}
          city={city}
          amounts={amounts}
          serverNow={serverNow}
          onTab={(tab) => setPanel({ key: panel.key, tab })}
          onClose={() => setPanel(null)}
        />
      )}
    </>
  );
}
