import { staminaAt, staminaFullInMs, staminaReadyInMs, type StaminaView } from '@nusantarax/shared';

/**
 * Client prediction of stamina (Phase 11B-1c): the same pure formula the server uses, from the
 * last city state. `serverNow` = Date.now() + clock offset.
 */
export interface StaminaNow {
  value: number;
  max: number;
  /** Whole points shown to the player. */
  shown: number;
  /** Real ms until full (0 when full or above). */
  fullInMs: number;
  /** Server time (ms) at which it is full, or null when it already is. */
  fullAt: number | null;
}

export function staminaNow(view: StaminaView, serverNow: number, timeScale: number): StaminaNow {
  const value = staminaAt(view.value, Date.parse(view.at), serverNow, timeScale, view.max);
  const fullInMs = staminaFullInMs(value, timeScale, view.max);
  return { value, max: view.max, shown: Math.floor(value + 1e-9), fullInMs, fullAt: fullInMs > 0 ? serverNow + fullInMs : null };
}

/** Real ms until a camp attack of `cost` is affordable (0 = now). */
export const staminaWaitMs = (value: number, cost: number, timeScale: number): number => staminaReadyInMs(value, cost, timeScale);
