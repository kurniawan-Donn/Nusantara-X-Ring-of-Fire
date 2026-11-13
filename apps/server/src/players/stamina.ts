import { STAMINA, staminaAt, type StaminaView } from '@nusantarax/shared';
import type { Db } from '../city/engine';

/**
 * Stamina of a player (Phase 11B-1c), lazy like resources. `staminaUpdatedAt = null` means full
 * (new players and players from before the migration). Every change goes through settleStamina
 * first, inside the caller's transaction.
 */

type StaminaRow = { stamina: number; staminaUpdatedAt: Date | null };

/** Stamina of a row at `at` (pure read, nothing written). */
export function staminaOf(row: StaminaRow, at: Date, timeScale: number): number {
  if (row.staminaUpdatedAt === null) return STAMINA.max;
  return staminaAt(row.stamina, row.staminaUpdatedAt.getTime(), at.getTime(), timeScale);
}

/** Writes the lazy value at `at` and returns it. */
export async function settleStamina(db: Db, playerId: string, at: Date, timeScale: number): Promise<number> {
  const row = await db.player.findUniqueOrThrow({ where: { id: playerId }, select: { stamina: true, staminaUpdatedAt: true } });
  const value = staminaOf(row, at, timeScale);
  await db.player.update({ where: { id: playerId }, data: { stamina: value, staminaUpdatedAt: at } });
  return value;
}

/** Adds (refund, potion) or takes (attack) stamina at `at`; the caller checked a take is affordable. */
export async function changeStamina(db: Db, playerId: string, delta: number, at: Date, timeScale: number): Promise<number> {
  const value = Math.max(0, (await settleStamina(db, playerId, at, timeScale)) + delta);
  await db.player.update({ where: { id: playerId }, data: { stamina: value } });
  return value;
}

/** Gives back the stamina a march paid (once; only when no battle happened). */
export async function refundMarchStamina(db: Db, march: { id: string; playerId: string; staminaCost: number }, at: Date, timeScale: number): Promise<void> {
  if (march.staminaCost <= 0) return;
  await changeStamina(db, march.playerId, march.staminaCost, at, timeScale);
  await db.march.update({ where: { id: march.id }, data: { staminaCost: 0 } });
  march.staminaCost = 0;
}

export function staminaView(row: StaminaRow, at: Date, timeScale: number): StaminaView {
  return { value: staminaOf(row, at, timeScale), at: at.toISOString(), max: STAMINA.max, regenPerHour: STAMINA.regenPerHour };
}
