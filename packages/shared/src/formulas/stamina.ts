import { STAMINA } from '../config/stamina';

const HOUR = 3_600_000;

/**
 * Stamina now (Phase 11B-1c), lazy like resources: `stored` at `updatedAtMs`, refilled by
 * regenPerHour per GAME hour (real ms × timeScale) up to `max`. A value already at or above max
 * (potions, refunds) is kept as it is and does not refill.
 */
export function staminaAt(stored: number, updatedAtMs: number, nowMs: number, timeScale: number, max: number = STAMINA.max): number {
  if (stored >= max) return stored;
  const gameHours = (Math.max(0, nowMs - updatedAtMs) * timeScale) / HOUR;
  return Math.min(max, stored + STAMINA.regenPerHour * gameHours);
}

/** Real ms until stamina is full again (0 when full). */
export function staminaFullInMs(value: number, timeScale: number, max: number = STAMINA.max): number {
  if (value >= max) return 0;
  return Math.ceil((((max - value) / STAMINA.regenPerHour) * HOUR) / timeScale);
}

/** Real ms until `value` reaches `needed` (0 when it already has it). */
export function staminaReadyInMs(value: number, needed: number, timeScale: number): number {
  if (value >= needed) return 0;
  return Math.ceil((((needed - value) / STAMINA.regenPerHour) * HOUR) / timeScale);
}

/** Stamina cost of attacking a camp of `level` (clamped to the configured levels). */
export function campAttackStaminaCost(level: number): number {
  const costs = STAMINA.campAttackCost;
  return costs[Math.min(costs.length, Math.max(1, Math.round(level))) - 1] ?? 0;
}
