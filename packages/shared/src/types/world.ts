import { z } from 'zod';
import { RESOURCE_KEYS } from '../config/resources';
import { ZONE_KEYS } from '../config/zones';
import { factionSchema } from './auth';
import { worldMarchSchema } from './march';

const pointSchema = z.object({ x: z.number().int(), y: z.number().int() });

export const worldCitySchema = pointSchema.extend({
  id: z.string(),
  zone: z.enum(ZONE_KEYS),
  username: z.string(),
  faction: factionSchema,
  isBot: z.boolean(),
  /** The requesting player's own city. */
  isMine: z.boolean(),
  /** Shield active right now (cannot be attacked). */
  shielded: z.boolean(),
  /** Tag of the owner's alliance, or null. */
  allianceTag: z.string().nullable(),
  /** Owner is in my alliance (not me). */
  isAlly: z.boolean(),
});
export type WorldCity = z.infer<typeof worldCitySchema>;

export const worldResourceNodeSchema = pointSchema.extend({
  id: z.string(),
  resource: z.enum(RESOURCE_KEYS),
  level: z.number().int(),
  amount: z.number().int(),
  maxAmount: z.number().int(),
  /** The march gathering (or heading to gather) here, if any. */
  occupiedBy: z.object({ username: z.string(), isBot: z.boolean(), isMine: z.boolean(), isAlly: z.boolean(), gathering: z.boolean() }).nullable(),
  /** Eruption Material (Phase 9): vanishes at `expiresAt` (ISO). */
  material: z.object({ expiresAt: z.string() }).nullable().default(null),
});
export type WorldResourceNode = z.infer<typeof worldResourceNodeSchema>;

export const worldFortressSchema = pointSchema.extend({
  id: z.string(),
  zone: z.enum(ZONE_KEYS),
  /** null = neutral (NPC garrison, or empty while the NPC garrison is away). */
  ownerAllianceId: z.string().nullable(),
  owner: z.object({ name: z.string(), tag: z.string(), isMine: z.boolean() }).nullable(),
  /** Neutral and the NPC garrison is present right now. */
  npcPresent: z.boolean(),
  /** Garrison marches (only sent to members of the owning alliance; null otherwise). */
  garrison: z
    .array(z.object({ marchId: z.string(), playerId: z.string(), username: z.string(), isMine: z.boolean(), units: z.number().int(), status: z.string() }))
    .nullable(),
  /** Units in (or heading to) the garrison — only for the owning alliance, else null. */
  garrisonUnits: z.number().int().nullable(),
  capacity: z.number().int(),
});
export type WorldFortress = z.infer<typeof worldFortressSchema>;

/** Ash Walker camp [NPC]. */
export const worldCampSchema = pointSchema.extend({
  id: z.string(),
  zone: z.enum(ZONE_KEYS),
  level: z.number().int(),
});
export type WorldCamp = z.infer<typeof worldCampSchema>;

/**
 * GET /api/world. Terrain is NOT sent: the client regenerates it from `seed` with the shared
 * generator (and refuses to render if `generatorVersion` differs from its own). Dynamic objects are
 * filtered by the server: only those on tiles this player has revealed are included.
 */
export const worldResponseSchema = z.object({
  seed: z.string(),
  generatorVersion: z.number().int(),
  width: z.number().int(),
  height: z.number().int(),
  /** Base64 fog bitset (bit y * width + x set = revealed). */
  fog: z.string(),
  myCity: pointSchema.nullable(),
  cities: z.array(worldCitySchema),
  resourceNodes: z.array(worldResourceNodeSchema),
  fortresses: z.array(worldFortressSchema),
  camps: z.array(worldCampSchema),
  /** Zones whose fortress an alliance holds (tinted on the map). */
  territories: z.array(
    z.object({
      zone: z.enum(ZONE_KEYS),
      allianceTag: z.string(),
      isMine: z.boolean(),
      /** Phase 11C-UI: ISO time the alliance captured the fortress (ownership is public, so is this). */
      since: z.string().optional(),
    }),
  ),
  /** Marches whose path touches a tile revealed for this player (own marches always). */
  marches: z.array(worldMarchSchema),
});
export type WorldResponse = z.infer<typeof worldResponseSchema>;
