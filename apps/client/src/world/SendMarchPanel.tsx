import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Drawer } from '../ui/Drawer';
import {
  levelOf,
  buildTimeline,
  carryCapacity,
  campAttackStaminaCost,
  checkMarch,
  FACTIONS,
  findPath,
  isInEruptionArea,
  pathTouchesEruptionArea,
  gatherDurationMs,
  isPassableAt,
  isRevealed,
  marchSpeedProfile,
  zoneAt,
  maxMarches,
  UNITS,
  type MarchKind,
  type TilePoint,
  type UnitStack,
  type World,
  type WorldResponse,
} from '@nusantarax/shared';
import { useCity } from '../city/CityContext';
import { eruptionNow, formatClock, useServerNow } from '../city/hooks';
import { useAction } from '../city/panelParts';
import { FormError } from '../ui/FormError';
import { attackTargetAt, myZone } from './attackTarget';
import { BattlePreview } from './BattlePreview';
import { staminaNow, staminaWaitMs } from '../city/stamina';

interface Props {
  kind: MarchKind;
  target: TilePoint;
  world: World;
  fog: Uint8Array;
  data: WorldResponse;
  onClose: () => void;
  onSent: () => void;
  onOpenHospital: () => void;
}

const key = (s: { unitType: string; tier: number }) => `${s.unitType}:${s.tier}`;

/**
 * Choose troops for a gather/scout march. Estimates (path, travel time, cargo, gathering time) use
 * the same shared functions as the server; the server still decides.
 */
export function SendMarchPanel({ kind, target, world, fog, data, onClose, onSent, onOpenHospital }: Props) {
  const { t, i18n } = useTranslation();
  const { city, sendMarch, clockOffsetMs } = useCity();
  const serverNow = useServerNow(clockOffsetMs, 1000);
  const { busy, error, run } = useAction();
  const [selected, setSelected] = useState<Record<string, number>>({});
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);

  const home = data.myCity;
  const node = data.resourceNodes.find((n) => n.x === target.x && n.y === target.y) ?? null;
  const available: UnitStack[] = (city?.troops ?? [])
    .filter((row) => row.count > 0 && (kind === 'scout' ? !UNITS[row.unitType].combat : UNITS[row.unitType].combat))
    .map((row) => ({ unitType: row.unitType, tier: row.tier, count: row.count }));
  const troops: UnitStack[] = available.map((row) => ({ ...row, count: Math.min(row.count, selected[key(row)] ?? 0) })).filter((row) => row.count > 0);
  const bonuses = city ? FACTIONS[city.faction].bonuses : null;

  // A* on the 160 × 64 map takes a few ms; this panel only re-renders on input or new server data.
  const estimate = (() => {
    if (!home || troops.length === 0) return null;
    const speed = marchSpeedProfile(troops, bonuses, city?.territoryBonuses.marchSpeed ?? 1);
    const path = findPath(world, home, target, speed);
    if (!path) return { path: null, travelMs: 0 };
    return { path, travelMs: buildTimeline(world, path, speed, city?.timeScale ?? 1).at(-1) ?? 0 };
  })();

  const attackTarget = kind === 'attack' || kind === 'garrison' ? attackTargetAt(world, data, target) : null;
  // Phase 11B-1c: predicted stamina (camp attacks only).
  const stamina = city ? staminaNow(city.stamina, serverNow, city.timeScale) : null;
  const camp = data.camps.find((c) => c.x === target.x && c.y === target.y) ?? null;
  const targetCity = data.cities.find((c) => target.x - c.x >= 0 && target.x - c.x <= 1 && target.y - c.y >= 0 && target.y - c.y <= 1) ?? null;
  const ownCityTile = home && target.x - home.x >= 0 && target.x - home.x <= 1 && target.y - home.y >= 0 && target.y - home.y <= 1;
  const occupied = !!node && data.marches.some((m) => m.kind === 'gather' && m.status !== 'returning' && m.target.x === target.x && m.target.y === target.y);
  const check = checkMarch({
    kind,
    available,
    troops,
    activeMarches: city?.marches.length ?? 0,
    targetValid: isPassableAt(world, target.x, target.y) && (kind === 'attack' || !ownCityTile),
    targetVisible: isRevealed(fog, world, target.x, target.y),
    node: node ? { occupied } : null,
    hasPath: estimate === null ? true : estimate.path !== null,
    bonuses,
    attackTarget,
    attackerZone: myZone(world, data),
    hqLevel: city ? levelOf(city.buildings, 'hq') : 1,
    hasAlliance: !!city?.alliance,
    stamina: stamina?.value ?? 0,
  });
  const staminaCost = kind === 'attack' && attackTarget?.kind === 'camp' ? campAttackStaminaCost(attackTarget.level) : 0;
  const carry = carryCapacity(troops, bonuses);
  // Ring of Fire: warn (never block) when the route or the target enters the area during a warning or eruption.
  const eruptionStage = city ? eruptionNow(city.eruption, serverNow).stage : 'idle';
  const touchesArea = isInEruptionArea(world, target.x, target.y) || (estimate?.path ? pathTouchesEruptionArea(world, estimate.path) : false);
  const eruptionRisk = touchesArea && (eruptionStage === 'warning' || eruptionStage === 'eruption') ? eruptionStage : null;
  const cargo = node ? Math.min(carry, node.amount) : 0;
  // Territory gathering bonus by the point's zone (fixed on arrival on the server).
  const gatherBonus = node && city ? (city.territoryBonuses.gather[zoneAt(world, target.x, target.y)] ?? 1) : 1;
  const gatherMs = node ? gatherDurationMs(cargo, node.level, city?.timeScale ?? 1, gatherBonus) : 0;
  const travelMs = estimate?.travelMs ?? 0;

  const set = (row: UnitStack, value: number) =>
    setSelected((prev) => ({ ...prev, [key(row)]: Math.max(0, Math.min(row.count, Math.floor(value) || 0)) }));

  const fortress = data.fortresses.find((f) => f.x === target.x && f.y === target.y) ?? null;
  const attackLabel = fortress
    ? t('world.fortress', { zone: t(`zones.${fortress.zone}`) })
    : camp
    ? t('march.target.camp', { level: camp.level })
    : targetCity
      ? t('march.target.city', { name: targetCity.username })
      : t('march.target.gather', { x: target.x, y: target.y });
  const title =
    kind === 'gather' && node
      ? t('march.send.gatherTitle', { resource: t(`resources.${node.resource}`), level: node.level })
      : kind === 'attack'
        ? t('march.send.attackTitle', { target: attackLabel })
        : kind === 'garrison'
          ? t('march.send.garrisonTitle', { target: attackLabel })
        : t('march.send.scoutTitle', { x: target.x, y: target.y });

  return (
    <Drawer className="march-panel" title={title} subtitle={t('world.coords', { x: target.x, y: target.y })} onClose={onClose}>
      <section className="panel-section">
        <h3>{t('march.send.troops')}</h3>
        {available.length === 0 ? (
          <p className="hud-muted">{t(kind === 'scout' ? 'march.send.noScouts' : 'march.send.noTroops')}</p>
        ) : (
          <ul className="heal-list">
            {available.map((row) => (
              <li key={key(row)}>
                <span className="heal-name">
                  {t(`units.${row.unitType}.name`)} T{row.tier}
                  <span className="hud-muted"> · {t('march.send.inCity', { count: row.count })}</span>
                </span>
                <input
                  type="number"
                  className="number-input"
                  min={0}
                  max={row.count}
                  value={Math.min(row.count, selected[key(row)] ?? 0)}
                  onChange={(e) => set(row, Number(e.target.value))}
                  aria-label={t('military.amountLabel')}
                />
                <button type="button" className="button button-small" onClick={() => set(row, row.count)}>
                  {t('military.all')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {troops.length > 0 && (
        <dl className="info-list">
          {kind === 'gather' && (
            <>
              <dt>{t('march.send.carry')}</dt>
              <dd>{fmt.format(carry)}</dd>
              {node && (
                <>
                  <dt>{t('march.send.cargo')}</dt>
                  <dd>{t('march.send.cargoValue', { amount: fmt.format(cargo), resource: t(`resources.${node.resource}`), left: fmt.format(node.amount) })}</dd>
                  <dt>{t('march.send.gatherTime')}</dt>
                  <dd>
                    {formatClock(gatherMs)}
                    {gatherBonus > 1 && <span className="bonus-tag"> {t('march.send.gatherBonus', { pct: Math.round((gatherBonus - 1) * 100) })}</span>}
                  </dd>
                </>
              )}
            </>
          )}
          {kind === 'garrison' && fortress && (
            <>
              <dt>{t('march.send.garrisonRoom')}</dt>
              <dd>{fmt.format(Math.max(0, fortress.capacity - (fortress.garrisonUnits ?? 0)))}</dd>
            </>
          )}
          {kind === 'attack' && !fortress && (
            <>
              <dt>{t('march.send.lootCapacity')}</dt>
              <dd>{fmt.format(carry)}</dd>
            </>
          )}
          {staminaCost > 0 && stamina && (
            <>
              <dt>{t('march.send.staminaCost')}</dt>
              <dd className={stamina.value + 1e-9 < staminaCost ? 'cost-short' : undefined}>{t('march.send.staminaValue', { cost: staminaCost, have: stamina.shown })}</dd>
            </>
          )}
          <dt>{t('march.send.travel')}</dt>
          <dd>{estimate?.path ? formatClock(travelMs) : '—'}</dd>
          <dt>{t('march.send.total')}</dt>
          <dd>{estimate?.path ? formatClock(travelMs * 2 + gatherMs) : '—'}</dd>
        </dl>
      )}

      {kind === 'attack' && <p className="hud-muted small">{t('march.send.attackNote')}</p>}
      {/* Phase 11C-UI: win chance for camps, cities (not my own) and fortresses. */}
      {kind === 'attack' && city && attackTarget && (attackTarget.kind === 'camp' || attackTarget.kind === 'fortress' || (attackTarget.kind === 'city' && !attackTarget.mine)) && (
        <BattlePreview target={target} troops={troops} serverNow={serverNow} city={city} onOpenHospital={onOpenHospital} />
      )}
      {eruptionRisk && <p className="march-warning" role="alert">{t(`eruption.sendWarning.${eruptionRisk}`)}</p>}
      {!check.ok && !(check.reason === 'no_troops' && troops.length === 0) && (
        <p className="blocked-reason">
          {t(`marchBlocked.${check.reason}`, {
            max: maxMarches(city ? levelOf(city.buildings, 'hq') : 1),
            cost: staminaCost,
            have: stamina?.shown ?? 0,
            time: formatClock(stamina && city ? staminaWaitMs(stamina.value, staminaCost, city.timeScale) : 0),
          })}
        </p>
      )}
      <button
        type="button"
        className="button button-primary"
        disabled={!check.ok || busy}
        onClick={() =>
          void run(async () => {
            await sendMarch({ kind, target, troops });
            onSent();
          })
        }
      >
        {busy ? t('common.loading') : t(`march.send.submit.${kind}`)}
      </button>
      <FormError messageKey={error} />
    </Drawer>
  );
}
