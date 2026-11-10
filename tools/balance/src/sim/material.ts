import {
  buildTimeline,
  carryCapacity,
  createRng,
  ERUPTION,
  findCitySpot,
  findPath,
  gatherDurationMs,
  gatherRatePerHour,
  generateWorld,
  marchSpeedProfile,
  pickEruptionMaterialSpawns,
  scaleDuration,
  type TilePoint,
  type UnitStack,
  type ZoneKey,
} from '@nusantarax/shared';

/**
 * Section g — Eruption Material: how long a raider needs from Sumbawa Barat / Timur to a Material
 * point, against how long a gatherer stays there. A raid only happens if the raider arrives while
 * the gatherer is still gathering, i.e. raider travel < gathering time (the raider reacts the
 * moment the gatherer starts; anything later only makes it harder).
 */

const world = generateWorld();

/** Typical raider (what the test bots send: about 80% of a mixed army). */
export const RAIDER: UnitStack[] = [
  { unitType: 'infantry', tier: 2, count: 300 },
  { unitType: 'vehicle', tier: 2, count: 150 },
  { unitType: 'artillery', tier: 2, count: 150 },
];

/** Typical gatherers: a bot gatherer (≤ 300 units) and the late-stage march of section e. */
export const GATHERERS: { label: string; troops: UnitStack[] }[] = [
  { label: 'Bot pengumpul (300 Penjaga T1)', troops: [{ unitType: 'infantry', tier: 1, count: 300 }] },
  { label: 'March lanjut (400 Penjaga T2 + 200 Rover T2)', troops: [{ unitType: 'infantry', tier: 2, count: 400 }, { unitType: 'vehicle', tier: 2, count: 200 }] },
];

const SAMPLES = 12;

/** Travel times (game ms, TIME_SCALE=1) from sample city spots of a zone to sample Material points. */
export function travelSamples(zone: ZoneKey, troops: readonly UnitStack[] = RAIDER): number[] {
  const speed = marchSpeedProfile(troops, null);
  const out: number[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const home = findCitySpot(world, { cities: [], nodes: [] }, createRng(`city:${zone}:${i}`), [zone]) as TilePoint;
    const spots = pickEruptionMaterialSpawns(world, { cities: [], nodes: [] }, createRng(`material:${i}`));
    const target = spots[i % spots.length] as TilePoint;
    const path = findPath(world, home, target, speed);
    if (!path) continue;
    out.push(buildTimeline(world, path, speed, 1).at(-1) ?? 0);
  }
  return out.sort((a, b) => a - b);
}

export const median = (values: readonly number[]) => {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
};

export interface MaterialGatherRow {
  label: string;
  carry: number;
  /** Gathering a full load at a Material point (game ms). */
  gatherMs: number;
}

export function materialGather(): MaterialGatherRow[] {
  return GATHERERS.map((g) => {
    const carry = Math.min(carryCapacity(g.troops, null), ERUPTION.material.amount);
    return { label: g.label, carry, gatherMs: gatherDurationMs(carry, ERUPTION.material.level, 1) };
  });
}

/** Material window after the eruption (game ms). */
export const materialWindowMs = () => scaleDuration(ERUPTION.materialMs, 1);

/**
 * Highest gathering rate (per game hour) at which a gatherer with `carry` is still there when a
 * raider with `raiderTravelMs` arrives: carry / travel. Also as the point level whose rate is at or
 * below it (rate grows with level).
 */
export function contestThreshold(carry: number, raiderTravelMs: number): { maxRatePerHour: number; maxLevel: number; currentRate: number } {
  const maxRatePerHour = carry / (raiderTravelMs / 3_600_000);
  let maxLevel = 0;
  for (let level = 1; level <= 8; level++) if (gatherRatePerHour(level) <= maxRatePerHour) maxLevel = level;
  return { maxRatePerHour, maxLevel, currentRate: gatherRatePerHour(ERUPTION.material.level) };
}
