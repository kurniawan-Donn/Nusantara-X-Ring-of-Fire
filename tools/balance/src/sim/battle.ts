import { armyPower, RESOURCE_KEYS, resolveBattle, trainingCostPerUnit, type Tier, type UnitStack, type UnitType } from '@nusantarax/shared';

/**
 * Section c — battles between compositions of equal size. A composition is a recipe (shares of
 * types at a tier); it is scaled to a common budget (equal training cost) or a common power.
 */
export interface Composition {
  key: string;
  label: string;
  /** Share of each unit (type + tier); shares need not add up to 1. */
  parts: { unitType: UnitType; tier: Tier; share: number }[];
}

const pure = (unitType: UnitType, tier: Tier, label: string): Composition => ({ key: `${unitType}${tier}`, label, parts: [{ unitType, tier, share: 1 }] });

export const COMPOSITIONS: readonly Composition[] = [
  pure('infantry', 1, 'Penjaga T1'),
  pure('vehicle', 1, 'Rover T1'),
  pure('artillery', 1, 'Pelontar T1'),
  {
    key: 'mix1',
    label: 'Campuran rata T1',
    parts: [
      { unitType: 'infantry', tier: 1, share: 1 },
      { unitType: 'vehicle', tier: 1, share: 1 },
      { unitType: 'artillery', tier: 1, share: 1 },
    ],
  },
  {
    key: 'inf2veh1',
    label: 'Penjaga 2 : Rover 1 (T1)',
    parts: [
      { unitType: 'infantry', tier: 1, share: 2 },
      { unitType: 'vehicle', tier: 1, share: 1 },
    ],
  },
  pure('infantry', 2, 'Penjaga T2'),
  pure('vehicle', 2, 'Rover T2'),
  pure('artillery', 2, 'Pelontar T2'),
  {
    key: 'mix2',
    label: 'Campuran rata T2',
    parts: [
      { unitType: 'infantry', tier: 2, share: 1 },
      { unitType: 'vehicle', tier: 2, share: 1 },
      { unitType: 'artillery', tier: 2, share: 1 },
    ],
  },
];

const unitCost = (unitType: UnitType, tier: Tier) => {
  const c = trainingCostPerUnit(unitType, tier);
  return RESOURCE_KEYS.reduce((s, r) => s + c[r], 0);
};

/** Troops of a composition worth about `budget` resources (training cost). */
export function byBudget(c: Composition, budget: number): UnitStack[] {
  const shareTotal = c.parts.reduce((s, p) => s + p.share, 0);
  return c.parts.map((p) => ({ unitType: p.unitType, tier: p.tier, count: Math.floor((budget * (p.share / shareTotal)) / unitCost(p.unitType, p.tier)) }));
}

/** Troops of a composition with about `power` power. */
export function byPower(c: Composition, power: number): UnitStack[] {
  const unit = byBudget(c, 1_000_000);
  const scale = power / armyPower(unit);
  return unit.map((s) => ({ ...s, count: Math.round(s.count * scale) }));
}

export interface Duel {
  attacker: string;
  defender: string;
  winner: 'attacker' | 'defender';
  /** Share of starting units the winner still has. */
  winnerLeft: number;
}

/** Every composition attacks every other (equal size by `mode`). */
export function duelMatrix(mode: 'budget' | 'power', size: number): Duel[] {
  const out: Duel[] = [];
  const build = (c: Composition) => (mode === 'budget' ? byBudget(c, size) : byPower(c, size));
  for (const a of COMPOSITIONS) {
    for (const d of COMPOSITIONS) {
      if (a.key === d.key) continue;
      const r = resolveBattle(build(a), build(d));
      const side = r.winner === 'attacker' ? r.attacker : r.defender;
      const start = side.start.reduce((s, x) => s + x.count, 0);
      const left = side.remaining.reduce((s, x) => s + x.count, 0);
      out.push({ attacker: a.key, defender: d.key, winner: r.winner, winnerLeft: start > 0 ? left / start : 0 });
    }
  }
  return out;
}

/**
 * Compositions that win every duel they take part in, as attacker and as defender (dominant).
 * Attacker and defender are symmetric here (no modifiers), except that a draw goes to the defender.
 */
export function dominant(duels: readonly Duel[]): string[] {
  return COMPOSITIONS.map((c) => c.key).filter((key) =>
    duels.filter((d) => d.attacker === key || d.defender === key).every((d) => (d.attacker === key ? d.winner === 'attacker' : d.winner === 'defender')),
  );
}

/** Win counts per composition over both roles. */
export function wins(duels: readonly Duel[]): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(COMPOSITIONS.map((c) => [c.key, 0]));
  for (const d of duels) out[d.winner === 'attacker' ? d.attacker : d.defender] = (out[d.winner === 'attacker' ? d.attacker : d.defender] ?? 0) + 1;
  return out;
}
