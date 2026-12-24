import { BATTLE_PREVIEW, type BattlePreviewLabel } from '../config/battlePreview';
import { MARCH } from '../config/march';
import { combatStacks, resolveBattle, splitCasualties, type BattleModifiers } from './combat';
import type { UnitStack } from './units';

/**
 * Win-chance indicator (Phase 11C-UI, plan 2), pure. Battles are deterministic (no rng), so the
 * "several runs" are SCENARIOS inside the uncertainty of the enemy data: a scout estimate is the true
 * count × [1 − s, 1 + s], so the true count lies in [estimate ÷ (1 + s), estimate ÷ (1 − s)].
 */

/** True-count range of one scouted estimate. */
export function scoutRange(estimate: number, spread = MARCH.scoutEstimateSpread): [number, number] {
  return [Math.max(0, Math.round(estimate / (1 + spread))), Math.round(estimate / (1 - spread))];
}

/**
 * Five enemy compositions from scouted stacks: every stack low, as scouted (middle), high, and two
 * mixes (stacks alternating low/high, and the opposite). Exact data (camps) gives one scenario.
 */
export function previewScenarios(stacks: readonly UnitStack[], exact: boolean): UnitStack[][] {
  if (exact) return [stacks.map((s) => ({ ...s }))];
  const at = (pick: (i: number) => 'low' | 'mid' | 'high') =>
    stacks.map((s, i) => {
      const [low, high] = scoutRange(s.count);
      const p = pick(i);
      return { ...s, count: p === 'low' ? low : p === 'high' ? high : s.count };
    });
  return [at(() => 'low'), at(() => 'mid'), at(() => 'high'), at((i) => (i % 2 === 0 ? 'low' : 'high')), at((i) => (i % 2 === 0 ? 'high' : 'low'))];
}

export interface BattlePreviewOutcome {
  /** Share of scenarios won (0–1). */
  winShare: number;
  /** Dead + wounded ÷ units sent over the scenarios: [smallest, largest]. */
  lossShare: [number, number];
  /** Attacker dead and wounded over the scenarios: [smallest, largest]. */
  dead: [number, number];
  wounded: [number, number];
  label: BattlePreviewLabel;
}

const count = (stacks: readonly UnitStack[]) => stacks.reduce((n, s) => n + s.count, 0);

/** Label (decision K3): impossible = no win; hard = some wins, or losses > 50%; medium 20–50%; easy < 20%. */
export function previewLabel(winShare: number, worstLossShare: number): BattlePreviewLabel {
  if (winShare <= 0) return 'impossible';
  if (winShare < 1 || worstLossShare > BATTLE_PREVIEW.hardMinLossShare) return 'hard';
  if (worstLossShare >= BATTLE_PREVIEW.easyMaxLossShare) return 'medium';
  return 'easy';
}

/**
 * Runs every scenario with the real battle rules (resolveBattle, then splitCasualties with the
 * attacker's wounded share of that fight: PvE for camps and NPC fortresses, PvP otherwise).
 */
export function previewBattle(
  troops: readonly UnitStack[],
  scenarios: readonly (readonly UnitStack[])[],
  attackerMods: BattleModifiers,
  defenderMods: BattleModifiers,
  woundedShare: number,
): BattlePreviewOutcome {
  const sent = count(combatStacks(troops));
  let wins = 0;
  const loss: [number, number] = [Infinity, 0];
  const dead: [number, number] = [Infinity, 0];
  const wounded: [number, number] = [Infinity, 0];
  for (const enemy of scenarios) {
    const result = resolveBattle(troops, enemy, attackerMods, defenderMods);
    if (result.winner === 'attacker') wins++;
    const split = splitCasualties(result.attacker.losses, woundedShare);
    const d = count(split.dead);
    const w = count(split.wounded);
    dead[0] = Math.min(dead[0], d);
    dead[1] = Math.max(dead[1], d);
    wounded[0] = Math.min(wounded[0], w);
    wounded[1] = Math.max(wounded[1], w);
    const share = sent > 0 ? (d + w) / sent : 1;
    loss[0] = Math.min(loss[0], share);
    loss[1] = Math.max(loss[1], share);
  }
  const n = Math.max(1, scenarios.length);
  if (scenarios.length === 0) {
    dead[0] = 0;
    wounded[0] = 0;
    loss[0] = 0;
  }
  const winShare = wins / n;
  return { winShare, lossShare: loss, dead, wounded, label: previewLabel(winShare, loss[1]) };
}
