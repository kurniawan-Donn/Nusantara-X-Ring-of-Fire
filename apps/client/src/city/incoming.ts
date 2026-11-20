import type { CityState, IncomingAttack } from '@nusantarax/shared';

/** Incoming-attack banner (Phase 11C-UI), pure. */

/** Real ms before arrival below which an attack is shown as urgent. */
export const URGENT_MS = 60_000;

export const isUrgent = (attack: Pick<IncomingAttack, 'arrivesAt'>, serverNow: number) => Date.parse(attack.arrivesAt) - serverNow < URGENT_MS;

/** Own marches that "Tarik pasukan" calls home: still going out or gathering; fortress garrisons stay (decision K5). */
export function recallableMarches(city: Pick<CityState, 'marches'>) {
  return city.marches.filter((m) => m.status === 'outbound' || m.status === 'gathering');
}
