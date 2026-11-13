import {
  BUILD_CURVES,
  buildCurveMultiplier,
  curvedCost,
  LEGACY_V1_PRODUCTION,
  legacyUpgradeCost,
  openPlotCount,
  PRODUCTION_BUILDING_KEYS,
  RESOURCE_KEYS,
  type ProductionBuildingKey,
  type ProductionLevel,
  type ResourceAmounts,
} from '@nusantarax/shared';

/**
 * Phase 11A-1 — per-instance tables of the production buildings (`npm run balance -- --production-tables`).
 *
 * "Standard path": at HQ level L every open production plot is built up to level L.
 * With n(L) open plots of a type and the v1.0 single building as reference:
 *   1. production  n(L) × perHour(L)          within 0.9–1.1 × v1.0 production at L;
 *   2. investment  n(L) × Σ_{l≤L} cost(l)     within 0.9–1.25 × v1.0 (each resource, and build time);
 *   3. perHour, cost and duration strictly increase with the level;
 *   4. every instance uses the same table (instance #2 costs what #1 costs).
 * Feasible only because every type opens with two plots (a 1 → 2 jump between consecutive HQ
 * levels cannot keep per-instance numbers increasing). The bands used here are slightly tighter
 * than the conditions so rounding never pushes a value out; formulas/productionTables.ts
 * re-checks the written tables against the exact conditions.
 */

const MAX_LEVEL = 10;
/** Minimum growth per level of each sequence (strictly increasing with margin). */
const STEP = 1.02;
const PRODUCTION_BAND = [0.905, 1.095] as const;
const INVEST_BAND = [0.91, 1.24] as const;
const FACTOR_STEP = 0.01;

const levels = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);

/** n(L) for L = 1..10. */
function openCounts(key: ProductionBuildingKey): number[] {
  return levels.map((l) => openPlotCount(key, l));
}

/**
 * Sequence x(L) ≥ x(L−1) × STEP inside [lo(L), hi(L)], as close as possible to target(L):
 * a backward pass lowers each upper bound so later levels stay reachable, a forward pass clamps.
 */
function monotoneChain(lo: number[], hi: number[], target: number[]): number[] {
  const ub = [...hi];
  for (let i = ub.length - 2; i >= 0; i--) ub[i] = Math.min(ub[i] as number, (ub[i + 1] as number) / STEP);
  const out: number[] = [];
  for (let i = 0; i < lo.length; i++) {
    const min = Math.max(lo[i] as number, i > 0 ? (out[i - 1] as number) * STEP : 0);
    if (min > (ub[i] as number) + 1e-9) throw new Error(`production chain infeasible at index ${i}`);
    out.push(Math.min(Math.max(target[i] as number, min), ub[i] as number));
  }
  return out;
}

/** Per-instance hourly output for levels 1..10. */
function solveProduction(key: ProductionBuildingKey): number[] {
  const n = openCounts(key);
  const first = n.findIndex((c) => c > 0);
  const base = LEGACY_V1_PRODUCTION.buildings[key].basePerHour;
  const ref = (l: number) => base * LEGACY_V1_PRODUCTION.productionGrowth ** (l - 1);
  const constrained = levels.slice(first);
  const chain = monotoneChain(
    constrained.map((l) => (PRODUCTION_BAND[0] * ref(l)) / (n[l - 1] as number)),
    constrained.map((l) => (PRODUCTION_BAND[1] * ref(l)) / (n[l - 1] as number)),
    constrained.map((l) => ref(l) / (n[l - 1] as number)),
  );
  // Levels before the type opens (an instance passes through them): same growth as v1.0.
  const before = levels.slice(0, first).map((l) => (chain[0] as number) * LEGACY_V1_PRODUCTION.productionGrowth ** (l - 1 - first));
  return strictlyIncreasing([...before, ...chain].map((v) => Math.round(v)));
}

/**
 * Per-level multipliers m(l) on the v1.0 per-level value (cost or duration), so that the
 * per-instance increments m(l) × ref(l) strictly increase and n(L) × cumulative / v1.0 cumulative
 * stays in INVEST_BAND for every open L where v1.0 pays something (ref > 0), minimising Σ (factor − 1)². Dynamic programming over
 * the cumulative factor f(L) on a 0.01 grid, state (f(L−1), f(L)).
 */
function solveInvestment(key: ProductionBuildingKey, ref: (level: number) => number): number[] {
  const n = openCounts(key);
  // First constrained level: the type is open and v1.0 pays something at that level.
  const first = Math.max(
    n.findIndex((c) => c > 0),
    levels.findIndex((l) => ref(l) > 0),
  );
  const cum10 = (l: number) => levels.filter((q) => q <= l).reduce((s, q) => s + ref(q), 0);
  const factors: number[] = [];
  for (let f = INVEST_BAND[0]; f <= INVEST_BAND[1] + 1e-9; f += FACTOR_STEP) factors.push(Math.round(f * 100) / 100);
  const firstN = n[first] as number;
  // Levels before the type opens: v1.0 per level / n(first) (cumulative factor exactly 1 there).
  const preMult = 1 / firstN;
  const preCum = first > 0 ? cum10(first) / firstN : 0; // cumulative per instance through level `first` (1-based)
  const preInc = first > 0 ? ref(first) / firstN : 0; // increment of level `first` (1-based) = last pre level
  const cumAt = (l: number, f: number) => (f * cum10(l)) / (n[l - 1] as number);
  const constrained = levels.slice(first); // 1-based levels ≥ first open level

  type State = { cost: number; path: number[]; cum: number; inc: number };
  let states = new Map<number, State>();
  for (let a = 0; a < factors.length; a++) {
    const f = factors[a] as number;
    const l = constrained[0] as number;
    const cum = cumAt(l, f);
    const inc = cum - preCum;
    if (inc <= preInc * STEP) continue;
    states.set(a, { cost: (f - 1) ** 2, path: [f], cum, inc });
  }
  for (let i = 1; i < constrained.length; i++) {
    const l = constrained[i] as number;
    const next = new Map<number, State>();
    for (const state of states.values()) {
      for (let c = 0; c < factors.length; c++) {
        const f = factors[c] as number;
        const cum = cumAt(l, f);
        const inc = cum - state.cum;
        if (inc <= state.inc * STEP) continue;
        const cost = state.cost + (f - 1) ** 2;
        const prev = next.get(c);
        // Same factor now: keep the cheaper path, or on a tie the one with the smaller increment (more room later).
        if (!prev || cost < prev.cost - 1e-12 || (Math.abs(cost - prev.cost) < 1e-12 && inc < prev.inc)) {
          next.set(c, { cost, path: [...state.path, f], cum, inc });
        }
      }
    }
    states = next;
  }
  let best: State | null = null;
  for (const state of states.values()) if (!best || state.cost < best.cost) best = state;
  if (!best) throw new Error(`investment infeasible for ${key}`);
  const mult = levels.slice(0, first).map(() => preMult);
  let prevCum = preCum;
  constrained.forEach((l, i) => {
    const cum = cumAt(l, best.path[i] as number);
    mult.push((cum - prevCum) / ref(l));
    prevCum = cum;
  });
  return mult;
}

/** Makes a rounded sequence strictly increasing by bumping equal or lower values. */
function strictlyIncreasing(values: number[], step = 1): number[] {
  const out: number[] = [];
  for (const v of values) out.push(out.length > 0 && v <= (out[out.length - 1] as number) ? (out[out.length - 1] as number) + step : v);
  return out;
}

/**
 * Phase 11B-1b (P5): the generated tables carry the build curves of BUILD_CURVES on top of the 11A-1
 * solution. Production per hour and the cost of levels 1–5 stay exactly as solved in 11A-1; costs of
 * levels 6–10 get the cost curve (rounded to 10 per resource), durations get the duration curve and
 * ×productionDurationFactor at every level. Sequences are kept strictly increasing.
 */
export function solveProductionTables(): Record<ProductionBuildingKey, ProductionLevel[]> {
  const base = solveBaseTables();
  const result = {} as Record<ProductionBuildingKey, ProductionLevel[]>;
  for (const key of PRODUCTION_BUILDING_KEYS) {
    const rows = base[key];
    const costs = rows.map((row, i) => curvedCost(row.cost, i + 1));
    for (const resource of RESOURCE_KEYS) {
      const values = costs.map((c) => c[resource]);
      const firstPaid = values.findIndex((v) => v > 0);
      if (firstPaid < 0) continue;
      const fixed = [...values.slice(0, firstPaid), ...strictlyIncreasing(values.slice(firstPaid), 10)];
      fixed.forEach((v, i) => ((costs[i] as ResourceAmounts)[resource] = v));
    }
    const durations = strictlyIncreasing(
      rows.map((row, i) => Math.round(row.durationSec * buildCurveMultiplier(BUILD_CURVES.duration, i + 1) * BUILD_CURVES.productionDurationFactor)),
    );
    result[key] = rows.map((row, i) => ({ perHour: row.perHour, cost: costs[i] as ResourceAmounts, durationSec: durations[i] as number }));
  }
  return result;
}

/** The 11A-1 solution (before the 11B-1b curves): conditions 1–4 in the header. */
export function solveBaseTables(): Record<ProductionBuildingKey, ProductionLevel[]> {
  const result = {} as Record<ProductionBuildingKey, ProductionLevel[]>;
  for (const key of PRODUCTION_BUILDING_KEYS) {
    const legacy = LEGACY_V1_PRODUCTION.buildings[key];
    const perHour = solveProduction(key);
    const costMult = solveInvestment(key, (l) => LEGACY_V1_PRODUCTION.costGrowth ** (l - 1));
    const timeMult = solveInvestment(key, (l) => LEGACY_V1_PRODUCTION.durationGrowth ** (l - 1));
    // Geothermal of v1.0 comes from the rule (share of the Obsidian cost from level 5, rounded to 10):
    // its own multipliers, so its cumulative ratio stays in the band from the first level it is paid.
    const legacyGeo = (l: number) => legacyUpgradeCost(key, l).geothermal;
    const geoMult = solveInvestment(key, legacyGeo);
    const rule = LEGACY_V1_PRODUCTION.geothermalRequirement;
    const costs: Record<keyof ResourceAmounts, number[]> = { food: [], obsidian: [], sulfur: [], geothermal: [] };
    for (const resource of RESOURCE_KEYS) {
      const raw = levels.map((l, i) => Math.round(legacy.baseCost[resource] * LEGACY_V1_PRODUCTION.costGrowth ** (l - 1) * (costMult[i] as number)));
      costs[resource] = legacy.baseCost[resource] > 0 ? strictlyIncreasing(raw) : raw;
    }
    const geo = levels.map((l, i) => (costs.geothermal[i] as number) + Math.round(legacyGeo(l) * (geoMult[i] as number)));
    const geoFixed = [...geo.slice(0, rule.fromLevel - 1), ...strictlyIncreasing(geo.slice(rule.fromLevel - 1))];
    const durations = strictlyIncreasing(levels.map((l, i) => Math.round(legacy.baseDurationSec * LEGACY_V1_PRODUCTION.durationGrowth ** (l - 1) * (timeMult[i] as number))));
    result[key] = levels.map((_, i) => ({
      perHour: perHour[i] as number,
      cost: { food: costs.food[i] as number, obsidian: costs.obsidian[i] as number, sulfur: costs.sulfur[i] as number, geothermal: geoFixed[i] as number },
      durationSec: durations[i] as number,
    }));
  }
  return result;
}

/** Source of packages/shared/src/config/productionTables.ts. */
export function productionTablesSource(tables: Record<ProductionBuildingKey, ProductionLevel[]>): string {
  const lines = [
    '// GENERATED by `npm run balance -- --production-tables` (tools/balance/src/sim/cityTables.ts).',
    '// Do not edit by hand: change the solver or LEGACY_V1_PRODUCTION and regenerate. Checked by',
    '// formulas/productionTables.ts (checkProductionTables) in the shared tests.',
    "import type { ProductionBuildingKey } from './buildings';",
    "import type { ResourceAmounts } from './resources';",
    '',
    '/** One level of one production building instance (Phase 11A-1). */',
    'export interface ProductionLevel {',
    '  /** Hourly output (game time) at this level. */',
    '  perHour: number;',
    '  /** Cost of raising one instance TO this level. */',
    '  cost: ResourceAmounts;',
    '  /** Build time TO this level in game seconds, before faction bonus and TIME_SCALE. */',
    '  durationSec: number;',
    '}',
    '',
    '/** Index 0 = level 1. Every instance of a type uses the same table. */',
    'export const PRODUCTION_TABLES: Readonly<Record<ProductionBuildingKey, readonly ProductionLevel[]>> = {',
  ];
  for (const key of PRODUCTION_BUILDING_KEYS) {
    lines.push(`  ${key}: [`);
    for (const row of tables[key]) {
      const c = row.cost;
      lines.push(`    { perHour: ${row.perHour}, cost: { food: ${c.food}, obsidian: ${c.obsidian}, sulfur: ${c.sulfur}, geothermal: ${c.geothermal} }, durationSec: ${row.durationSec} },`);
    }
    lines.push('  ],');
  }
  lines.push('};', '');
  return lines.join('\n');
}
