import type { ResourceAmounts } from './resources';
import type { ZoneKey } from './zones';

/** Alliances (GDD §11). Starting values; change here, never in logic. */
export const ALLIANCE = {
  create: {
    /** HQ level needed to found an alliance. */
    hqLevel: 5,
    cost: { food: 0, obsidian: 2000, sulfur: 0, geothermal: 0 } as Readonly<ResourceAmounts>,
  },
  name: { min: 3, max: 20 },
  /** Letters and digits only; stored upper-case. */
  tag: { min: 3, max: 4 },
  maxMembers: 20,
  chat: {
    maxLength: 300,
    /** At most one message per player per this many ms (real time). */
    minIntervalMs: 1000,
    /** Messages loaded when the chat opens. */
    history: 100,
  },
  /** Search results per page. */
  searchLimit: 20,
} as const;

export const JOIN_MODES = ['open', 'approval'] as const;
export type JoinMode = (typeof JOIN_MODES)[number];

export const ALLIANCE_ROLES = ['leader', 'member'] as const;
export type AllianceRole = (typeof ALLIANCE_ROLES)[number];

/** Moving a city from Lombok to Sumbawa (GDD §10). */
export const MIGRATION = {
  hqLevel: 6,
  /** Destination zone (random valid tile, normal placement rules). */
  zone: 'sumbawa_west' as ZoneKey,
  /** Fog revealed around the new position. */
  revealRadius: 10,
} as const;
