import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { armyPower, BUILDING_KEYS, BUILDINGS, UNITS, type CityState } from '@nusantarax/shared';
import { cityBridge, type CityViewModel } from '../game/cityBridge';
import { PhaserGame } from '../game/PhaserGame';
import { FormError } from '../ui/FormError';
import { ResourceBar } from '../ui/ResourceBar';
import { BuildingPanel } from './BuildingPanel';
import { useCity } from './CityContext';
import { CompletionToast } from './CompletionToast';
import { predictResources, useServerNow } from './hooks';
import { useAction } from './panelParts';
import type { PanelTarget } from './panelTarget';
import { QueueList } from './QueueList';

/** Development only: amount added to every resource by the dev button. */
const DEV_RESOURCE_GRANT = 10_000;

/** City screen: Phaser canvas + resources, queues, army summary, building panel and toast. */
export function CityView() {
  const { t } = useTranslation();
  const { city, clockOffsetMs, loadError, lastCompleted } = useCity();
  const [panel, setPanel] = useState<PanelTarget | null>(null);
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
      <PhaserGame />

      {city && amounts && (
        <div className="hud hud-top-right">
          <ResourceBar city={city} amounts={amounts} />
          <ArmySummary city={city} onOpen={() => setPanel({ key: 'barracks', tab: 'troops' })} />
          <QueueList city={city} serverNow={serverNow} onOpen={setPanel} />
          {import.meta.env.DEV && <DevResourcesButton />}
        </div>
      )}
      {!city && loadError && (
        <div className="hud hud-top-right">
          <FormError messageKey={loadError} />
        </div>
      )}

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

      <CompletionToast notice={lastCompleted} />
    </>
  );
}

/** Power (combat units only) and unit counts. */
function ArmySummary({ city, onOpen }: { city: CityState; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const combat = city.troops.filter((row) => UNITS[row.unitType].combat).reduce((sum, row) => sum + row.count, 0);
  const scouts = city.troops.filter((row) => !UNITS[row.unitType].combat).reduce((sum, row) => sum + row.count, 0);
  const wounded = city.troops.reduce((sum, row) => sum + row.wounded, 0);
  return (
    <button type="button" className="army-summary" onClick={onOpen}>
      <span>
        {t('hud.power')}: <strong data-testid="army-power">{fmt.format(armyPower(city.troops))}</strong>
      </span>
      <span className="hud-muted">{t('hud.troops', { value: fmt.format(combat) })}</span>
      {scouts > 0 && <span className="hud-muted">{t('hud.scouts', { value: fmt.format(scouts) })}</span>}
      {wounded > 0 && <span className="hud-muted">{t('hud.wounded', { value: fmt.format(wounded) })}</span>}
    </button>
  );
}

/** Development only: +10,000 of every resource (server refuses outside development). */
function DevResourcesButton() {
  const { t, i18n } = useTranslation();
  const { devAddResources } = useCity();
  const { busy, error, run } = useAction();
  const amount = new Intl.NumberFormat(i18n.resolvedLanguage).format(DEV_RESOURCE_GRANT);
  return (
    <div className="dev-row">
      <button
        type="button"
        className="button button-small dev-button"
        disabled={busy}
        onClick={() =>
          void run(() =>
            devAddResources({ food: DEV_RESOURCE_GRANT, obsidian: DEV_RESOURCE_GRANT, sulfur: DEV_RESOURCE_GRANT, geothermal: DEV_RESOURCE_GRANT }),
          )
        }
      >
        {t('dev.addResources', { amount })}
      </button>
      <FormError messageKey={error} />
    </div>
  );
}
