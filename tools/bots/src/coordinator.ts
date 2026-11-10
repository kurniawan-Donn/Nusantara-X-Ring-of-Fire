import type { ZoneKey } from '@nusantarax/shared';

export interface FortressTarget {
  id: string;
  zone: ZoneKey;
  x: number;
  y: number;
}

/**
 * Shared plan of one bot alliance, kept inside the bot process (like a group of players talking
 * on voice chat — the server sees only their normal requests).
 * - The leader (first bot of the alliance) founds it; the others join.
 * - Raiders in the war zone attack the target fortress; after the capture a third of the members
 *   send garrisons.
 */
export class AllianceCoordinator {
  allianceId: string | null = null;
  target: FortressTarget | null = null;
  /** Bot indices of the members that answer the fortress plan with garrisons (every 3rd). */
  readonly members: number[] = [];
  private announced = new Set<string>();

  constructor(
    readonly name: string,
    readonly tag: string,
    public leaderIndex: number,
  ) {}

  isGarrisonDuty(botIndex: number): boolean {
    return this.members.indexOf(botIndex) % 3 === 0;
  }

  /** True the first time a key is seen (one chat line per event). */
  once(key: string): boolean {
    if (this.announced.has(key)) return false;
    this.announced.add(key);
    return true;
  }
}
