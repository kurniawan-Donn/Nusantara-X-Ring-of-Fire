import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BUILDING_KEYS, BUILDINGS, type BuildingKey } from '@nusantarax/shared';
import { cityBridge, type CityViewModel } from '../game/cityBridge';
import { PhaserGame } from '../game/PhaserGame';
import { FormError } from '../ui/FormError';
import { ResourceBar } from '../ui/ResourceBar';
import { BuildingPanel } from './BuildingPanel';
import { BuildQueue } from './BuildQueue';
import { useCity } from './CityContext';
import { CompletionToast } from './CompletionToast';
import { predictResources, useServerNow } from './hooks';

/** City screen: Phaser canvas + resources, queue, building panel and completion toast. */
export function CityView() {
  const { t } = useTranslation();
  const { city, clockOffsetMs, loadError, lastCompleted } = useCity();
  const [selected, setSelected] = useState<BuildingKey | null>(null);
  const serverNow = useServerNow(clockOffsetMs);

  // Canvas clicks select buildings (or clear the selection).
  useEffect(() => cityBridge.onSelect(setSelected), []);

  // Translate everything the scene draws, then hand it over.
  const view = useMemo<CityViewModel | null>(() => {
    if (!city) return null;
    return {
      selected,
      buildings: BUILDING_KEYS.map((key) => {
        const level = city.buildings[key];
        const locked = city.buildings.hq < BUILDINGS[key].requiredHqLevel;
        const upgrading = city.queue?.buildingKey === key;
        const status = level > 0 ? 'built' : locked ? 'locked' : 'empty';
        const second =
          status === 'built'
            ? t('city.levelShort', { level }) + (upgrading ? ' ↑' : '')
            : status === 'locked'
              ? t('city.lockedShort', { level: BUILDINGS[key].requiredHqLevel })
              : upgrading
                ? t('city.buildingShort')
                : t('city.emptyShort');
        return { key, level, status, upgrading, label: `${t(`buildings.${key}.name`)}\n${second}` };
      }),
    };
  }, [city, selected, t]);

  useEffect(() => {
    if (view) cityBridge.setView(view);
  }, [view]);

  const amounts = city ? predictResources(city, serverNow) : null;

  return (
    <>
      <PhaserGame />

      {city && amounts && (
        <div className="hud hud-top-right">
          <ResourceBar city={city} amounts={amounts} />
          <BuildQueue city={city} serverNow={serverNow} onOpen={setSelected} />
        </div>
      )}
      {!city && loadError && (
        <div className="hud hud-top-right">
          <FormError messageKey={loadError} />
        </div>
      )}

      {city && amounts && selected && (
        <BuildingPanel
          key={selected}
          buildingKey={selected}
          city={city}
          amounts={amounts}
          serverNow={serverNow}
          onClose={() => setSelected(null)}
        />
      )}

      <CompletionToast notice={lastCompleted} />
    </>
  );
}
