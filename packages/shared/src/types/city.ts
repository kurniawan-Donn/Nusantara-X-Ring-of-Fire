import { z } from 'zod';
import { BUILDING_KEYS, type BuildingKey } from '../config/buildings';
import type { Tier, UnitType } from '../config/units';
import { tierSchema, unitStackSchema, unitTypeSchema } from './units';
import { UPGRADE_BLOCK_REASONS } from '../formulas/upgrade';
import type { UnitStack } from '../formulas/units';
import type { MarchKind } from '../formulas/march';
import { incomingAttackSchema, marchViewSchema } from './march';
import { factionSchema } from './auth';
import { ALLIANCE_ROLES } from '../config/alliance';
import { ZONE_KEYS } from '../config/zones';
import { eruptionViewSchema } from './eruption';

const amountsSchema = z.object({
  food: z.number(),
  obsidian: z.number(),
  sulfur: z.number(),
  geothermal: z.number(),
});

export const buildingKeySchema = z.enum(BUILDING_KEYS, { error: 'validation.building.invalid' });
// Unit schemas live in ./units (shared with ./march without a circular import).
export { tierSchema, unitStackSchema, unitTypeSchema };

/** One building instance on a plot (Phase 11A-1). Level 0 = being constructed. */
export const buildingInstanceSchema = z.object({
  id: z.string(),
  plotId: z.string(),
  key: buildingKeySchema,
  level: z.number().int().min(0),
});
export type BuildingInstance = z.infer<typeof buildingInstanceSchema>;

export const buildQueueSchema = z.object({
  buildingId: z.string(),
  plotId: z.string(),
  buildingKey: buildingKeySchema,
  toLevel: z.number().int(),
  /** ISO-8601 */
  startsAt: z.string(),
  /** ISO-8601 */
  endsAt: z.string(),
});
export type BuildQueueView = z.infer<typeof buildQueueSchema>;

export const troopsSchema = z.object({
  unitType: unitTypeSchema,
  tier: tierSchema,
  /** Healthy units. */
  count: z.number().int().min(0),
  /** Wounded units waiting in the hospital (not counting those being healed). */
  wounded: z.number().int().min(0),
});
export type TroopsView = z.infer<typeof troopsSchema>;

export const trainingQueueSchema = z.object({
  unitType: unitTypeSchema,
  tier: tierSchema,
  count: z.number().int(),
  startsAt: z.string(),
  endsAt: z.string(),
});
export type TrainingQueueView = z.infer<typeof trainingQueueSchema>;

export const healingQueueSchema = z.object({
  items: z.array(z.object({ unitType: unitTypeSchema, tier: tierSchema, count: z.number().int() })),
  startsAt: z.string(),
  endsAt: z.string(),
});
export type HealingQueueView = z.infer<typeof healingQueueSchema>;

/**
 * Full city snapshot. Returned by GET /api/city, every city mutation, and the
 * `city:updated` socket event. The client predicts resources locally from it.
 */
/** Stamina (Phase 11B-1c): exact value at `at`; the client predicts with staminaAt. */
export const staminaViewSchema = z.object({ value: z.number(), at: z.string(), max: z.number(), regenPerHour: z.number() });
export type StaminaView = z.infer<typeof staminaViewSchema>;

export const cityStateSchema = z.object({
  cityId: z.string(),
  faction: factionSchema,
  /** Every building instance (one per built plot, plus one at level 0 per plot under construction). */
  buildings: z.array(buildingInstanceSchema),
  /** Exact (fractional) amounts at `resourcesAt`; show Math.floor(). */
  resources: amountsSchema,
  /** ISO-8601 time the amounts refer to. */
  resourcesAt: z.string(),
  productionPerHour: amountsSchema,
  /** Cap per resource (production stops there). */
  capacity: z.number(),
  protectedAmount: z.number(),
  /** Building upgrade queue (one slot). */
  queue: buildQueueSchema.nullable(),
  /** Every unit stack the city has (healthy and/or wounded). */
  troops: z.array(troopsSchema),
  /** Training queue (one slot, independent of the building queue). */
  trainingQueue: trainingQueueSchema.nullable(),
  /** Healing queue (one slot). */
  healingQueue: healingQueueSchema.nullable(),
  /** Beds: `used` counts waiting wounded plus units being healed. */
  hospital: z.object({ capacity: z.number().int(), used: z.number().int() }),
  /** The player's marches (troops in them are not in `troops`). */
  marches: z.array(marchViewSchema),
  unreadReports: z.number().int(),
  /** ISO end of the city's shield, or null (expired shields are reported as null). */
  shieldUntil: z.string().nullable(),
  /** Stamina for camp attacks (Phase 11B-1c). */
  stamina: staminaViewSchema,
  /** Enemy attack marches on their way to this city. */
  incomingAttacks: z.array(incomingAttackSchema),
  /** Zone of the city (changes on migration). */
  zone: z.enum(ZONE_KEYS),
  /** The free migration to Sumbawa has been used. */
  migrationUsed: z.boolean(),
  /** Territory bonuses of my alliance (all 1 / empty when it owns no fortress). */
  territoryBonuses: z.object({
    gather: z.partialRecord(z.enum(ZONE_KEYS), z.number()),
    production: z.number(),
    marchSpeed: z.number(),
  }),
  /** My alliance (null when in none). */
  alliance: z
    .object({
      id: z.string(),
      name: z.string(),
      tag: z.string(),
      role: z.enum(ALLIANCE_ROLES),
      /** Tab badge (Phase 10A): unread chat messages of others, plus pending join requests for the leader. */
      unread: z.number().int().default(0),
    })
    .nullable(),
  /** Ring of Fire's Wrath (Phase 9). `cityInArea`: production −50% during eruptions. */
  eruption: eruptionViewSchema.extend({ cityInArea: z.boolean() }),
  /** World speed; game time = real time × timeScale. */
  timeScale: z.number().positive(),
  /** ISO-8601 server clock when the snapshot was made (client uses it to correct its clock). */
  serverTime: z.string(),
});
export type CityState = z.infer<typeof cityStateSchema>;

export const upgradeBlockedSchema = z.object({
  error: z.literal('upgrade_blocked'),
  reason: z.enum(UPGRADE_BLOCK_REASONS),
});

// ---- Requests ----

/** POST /api/city/plots/:plotId/build */
export const plotParamsSchema = z.object({ plotId: z.string().min(1).max(40) });
/** POST /api/city/buildings/:buildingId/upgrade */
export const buildingParamsSchema = z.object({ buildingId: z.string().min(1).max(40) });

export const trainRequestSchema = unitStackSchema;
export type TrainRequest = z.infer<typeof trainRequestSchema>;

export const healRequestSchema = z.object({
  items: z.array(unitStackSchema).min(1, 'validation.heal.empty').max(20, 'validation.heal.empty'),
});
export type HealRequest = z.infer<typeof healRequestSchema>;

/** Development only: add wounded (goes through the same hospital capacity rules as battles). */
export const devWoundedRequestSchema = unitStackSchema;

const devAmount = z.number({ error: 'validation.count.invalid' }).int('validation.count.invalid').min(0).max(10_000_000).default(0);
/** Development only: add resources (may exceed warehouse capacity). */
export const devResourcesRequestSchema = z.object({
  food: devAmount,
  obsidian: devAmount,
  sulfur: devAmount,
  geothermal: devAmount,
});
export type DevResourcesRequest = z.input<typeof devResourcesRequestSchema>;

export const devWoundedResponseSchema = z.object({
  city: cityStateSchema,
  /** Units that found no free bed. */
  died: z.array(z.object({ unitType: unitTypeSchema, tier: tierSchema, count: z.number().int() })),
});

// ---- Events ----

/** Something a queue finished. */
export type CompletedItem =
  | { kind: 'building'; buildingKey: BuildingKey; plotId: string; level: number }
  | { kind: 'training'; unitType: UnitType; tier: Tier; count: number }
  | { kind: 'healing'; items: UnitStack[] }
  /** This player's city or gathering march was attacked (defender side). */
  | { kind: 'defended'; won: boolean; attacker: string; where: 'city' | 'gather' | 'fortress' }
  | { kind: 'march'; event: 'gathering' | 'scouted' | 'returned' | 'battle_won' | 'battle_lost' | 'attack_cancelled' | 'fortress_captured' | 'garrisoned'; marchKind: MarchKind; target: { x: number; y: number } };

/** Payload of the `city:updated` socket event. */
export interface CityUpdatedEvent {
  city: CityState;
  /** What finished (in completion order); empty for plain updates. */
  completed: CompletedItem[];
}
