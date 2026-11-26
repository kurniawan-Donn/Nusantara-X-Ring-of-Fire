import { useTranslation } from 'react-i18next';
import { Drawer } from '../ui/Drawer';
import {
  BUILDINGS,
  buildQueueInput,
  checkBuild,
  checkUpgrade,
  ECONOMY,
  FACTIONS,
  hospitalCapacity,
  isPlotOpen,
  lodgeCapacity,
  marketDailyQuota,
  marketFee,
  levelOf,
  plotById,
  plotHqLevel,
  productionPerHour,
  protectedAmount,
  trainingBatchLimit,
  upgradeCost,
  upgradeDurationMs,
  warehouseCapacity,
  type BuildingKey,
  type BuildingInstance,
  type CityState,
  type ResourceAmounts,
} from '@nusantarax/shared';
import { FormError } from '../ui/FormError';
import { useCity } from './CityContext';
import { HospitalTab } from './HospitalTab';
import { LodgePanel } from './LodgePanel';
import { formatClock } from './hooks';
import { CostList, QueueStatus, RefundHint, useAction } from './panelParts';
import { QueueActions } from './QueueActions';
import { tabsFor, type PanelTab, type PanelTarget } from './panelTarget';
import { MarketPanel } from '../market/MarketPanel';
import { firstPlot, plotName, ruinVersion } from './plots';
import { TrainingTab } from './TrainingTab';
import { TroopsTab } from './TroopsTab';
import { WorkerRow } from './WorkerRow';

interface Props {
  plotId: string;
  tab: PanelTab;
  city: CityState;
  amounts: ResourceAmounts;
  serverNow: number;
  onTab: (tab: PanelTab) => void;
  onClose: () => void;
  /** Open another plot's panel (e.g. the Warehouse when it is too small). */
  onOpenPlot: (plotId: string) => void;
  /** Phase 11D: Ember Market panel filled in (trade card). */
  market?: PanelTarget['market'];
}

/** Panel of one plot (Phase 11A-1): its building instance, or the empty/locked/ruin plot. */
export function BuildingPanel({ plotId, tab, city, amounts, serverNow, onTab, onClose, onOpenPlot, market }: Props) {
  const { t } = useTranslation();
  const plot = plotById(plotId);
  const building = city.buildings.find((b) => b.plotId === plotId) ?? null;
  const level = building?.level ?? 0;
  const version = plot ? ruinVersion(plot) : null;
  const buildingKey = !version && plot?.buildingType ? (plot.buildingType as BuildingKey) : null;
  const tabs = tabsFor(buildingKey, level);
  const active = tabs.includes(tab) ? tab : 'building';

  return (
    <Drawer
      className="building-panel"
      title={plot ? plotName(t, plot) : plotId}
      subtitle={version ? t('city.ruin', { version }) : level > 0 ? t('city.level', { level }) : t('city.notBuilt')}
      onClose={onClose}
    >
      {tabs.length > 1 && (
        <div className="tabs" role="tablist">
          {tabs.map((id) => (
            <button key={id} type="button" role="tab" className="tab" aria-selected={active === id} onClick={() => onTab(id)}>
              {t(`panel.tabs.${id}`)}
            </button>
          ))}
        </div>
      )}

      {active === 'building' && !buildingKey && plot?.buildingType && (
        <>
          <p className="building-description">{t(`buildings.${plot.buildingType}.description`)}</p>
          <p className="hud-muted">{t('city.tooltip.ruin', { version })}</p>
        </>
      )}
      {active === 'building' && buildingKey && plot && !building && !isPlotOpen(plot, levelOf(city.buildings, 'hq')) && (
        // Locked plot: only its requirement (Phase 11A-2).
        <>
          <p className="building-description">{t(`buildings.${buildingKey}.description`)}</p>
          <p className="blocked-reason">{t('upgradeBlocked.locked', { level: plotHqLevel(plot) ?? 0 })}</p>
        </>
      )}
      {active === 'building' && buildingKey && plot && (building || isPlotOpen(plot, levelOf(city.buildings, 'hq'))) && (
        <UpgradeTab
          plotId={plotId}
          buildingKey={buildingKey}
          building={building}
          city={city}
          amounts={amounts}
          serverNow={serverNow}
          onOpenPlot={onOpenPlot}
        />
      )}
      {active === 'building' && buildingKey === 'ember_market' && building && building.level > 0 && (
        <MarketPanel city={city} amounts={amounts} serverNow={serverNow} {...(market ? { prefill: market } : {})} />
      )}
      {active === 'train' && <TrainingTab city={city} amounts={amounts} serverNow={serverNow} />}
      {active === 'troops' && <TroopsTab city={city} />}
      {active === 'heal' && <HospitalTab city={city} amounts={amounts} serverNow={serverNow} />}
    </Drawer>
  );
}

interface EffectLine {
  labelKey: string;
  current: string;
  next?: string;
}

function UpgradeTab({
  plotId,
  buildingKey,
  building,
  city,
  amounts,
  serverNow,
  onOpenPlot,
}: Omit<Props, 'tab' | 'onTab' | 'onClose'> & { buildingKey: BuildingKey; building: BuildingInstance | null }) {
  const { t, i18n } = useTranslation();
  const { upgrade, build, cancelUpgrade } = useCity();
  const { busy, error, run } = useAction();

  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const config = BUILDINGS[buildingKey];
  const bonuses = FACTIONS[city.faction].bonuses;
  const level = building?.level ?? 0;
  const nextLevel = level + 1;
  const hasNext = nextLevel <= ECONOMY.maxBuildingLevel;
  const queued = city.queues.find((q) => q.plotId === plotId) ?? null;
  const input = { buildings: city.buildings, ...buildQueueInput(city), amounts };
  const check = building && level > 0 ? checkUpgrade(input, building.id) : checkBuild(input, plotId);

  // What this building does now vs. after the next level.
  const effects: EffectLine[] = [];
  const line = (labelKey: string, value: (lvl: number) => number) =>
    effects.push({ labelKey, current: fmt.format(value(level)), next: hasNext ? fmt.format(value(nextLevel)) : undefined });
  if (config.production) {
    const output = (lvl: number) => productionPerHour(buildingKey, lvl, bonuses)?.perHour ?? 0;
    effects.push({
      labelKey: `city.effect.production.${config.production.resource}`,
      current: t('hud.perHour', { value: fmt.format(output(level)) }),
      next: hasNext ? t('hud.perHour', { value: fmt.format(output(nextLevel)) }) : undefined,
    });
  }
  if (buildingKey === 'warehouse') {
    line('city.effect.capacity', warehouseCapacity);
    line('city.effect.protected', protectedAmount);
  }
  if (buildingKey === 'hq') line('city.effect.levelCap', (lvl) => lvl);
  if (buildingKey === 'barracks') line('city.effect.trainingBatch', trainingBatchLimit);
  if (buildingKey === 'field_hospital') line('city.effect.woundedCapacity', hospitalCapacity);
  if (buildingKey === 'survivor_lodge') line('city.effect.lodgeCapacity', lodgeCapacity);
  if (buildingKey === 'ember_market') {
    const pct = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent', maximumFractionDigits: 0 });
    effects.push({ labelKey: 'city.effect.marketFee', current: level > 0 ? pct.format(marketFee(level)) : '—', next: hasNext ? pct.format(marketFee(nextLevel)) : undefined });
    line('city.effect.marketQuota', marketDailyQuota);
  }

  const cost = hasNext ? upgradeCost(buildingKey, nextLevel) : null;
  const durationMs = hasNext ? upgradeDurationMs(buildingKey, nextLevel, bonuses, city.timeScale) : 0;
  const blockedText = !check.ok
    ? t(`upgradeBlocked.${check.reason}`, { level: check.requiredWarehouseLevel ?? check.requiredHqLevel ?? 0 })
    : null;
  // Phase 11B-1b: a cost above the Warehouse capacity links to the Warehouse.
  const warehouse = city.buildings.find((b) => b.key === 'warehouse') ?? null;
  const showWarehouse = !check.ok && check.reason === 'warehouse_too_small' && buildingKey !== 'warehouse';

  return (
    <>
      <p className="building-description">{t(`buildings.${buildingKey}.description`)}</p>

      {effects.length > 0 && (
        <table className="effects">
          <thead>
            <tr>
              <th />
              <th>{t('city.now')}</th>
              {hasNext && <th>{t('city.next', { level: nextLevel })}</th>}
            </tr>
          </thead>
          <tbody>
            {effects.map((effect) => (
              <tr key={effect.labelKey}>
                <th scope="row">{t(effect.labelKey)}</th>
                <td>{effect.current}</td>
                {hasNext && <td className="effect-next">{effect.next}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {building && level > 0 && buildingKey !== 'survivor_lodge' && <WorkerRow city={city} building={building} />}

      {queued ? (
        <>
          <QueueStatus
            title={t('city.inProgress', { level: queued.toLevel })}
            endsAt={queued.endsAt}
            serverNow={serverNow}
            busy={busy}
            onCancel={() => void run(() => cancelUpgrade(queued.slot))}
          >
            <QueueActions city={city} queue={{ kind: 'build', slot: queued.slot }} serverNow={serverNow} />
          </QueueStatus>
          <RefundHint cost={upgradeCost(queued.buildingKey, queued.toLevel)} />
        </>
      ) : hasNext && cost ? (
        <section className="panel-section">
          <h3>{level === 0 ? t('city.buildCost') : t('city.upgradeCost', { level: nextLevel })}</h3>
          <CostList cost={cost} amounts={amounts} />
          <p className="hud-muted">{t('city.duration', { time: formatClock(durationMs) })}</p>
          {blockedText && <p className="blocked-reason">{blockedText}</p>}
          {showWarehouse && (
            <button type="button" className="button" onClick={() => onOpenPlot(warehouse?.plotId ?? firstPlot('warehouse'))}>
              {t('city.openWarehouse')}
            </button>
          )}
          <button
            type="button"
            className="button button-primary"
            disabled={!check.ok || busy}
            onClick={() => void run(() => (building && level > 0 ? upgrade(building.id) : build(plotId)))}
          >
            {busy ? t('common.loading') : level === 0 ? t('city.build') : t('city.upgradeTo', { level: nextLevel })}
          </button>
        </section>
      ) : (
        <p className="hud-muted">{t('upgradeBlocked.max_level')}</p>
      )}

      <FormError messageKey={error} />
      {building && level > 0 && buildingKey === 'survivor_lodge' && <LodgePanel city={city} amounts={amounts} serverNow={serverNow} onOpenPlot={onOpenPlot} />}
    </>
  );
}
