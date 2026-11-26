import { marketViewSchema } from './market';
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
import { idempotencyKeySchema, itemStackSchema } from './items';
import { QUEUES } from '../config/queues';
import { AUTO_ASSIGN_PRIORITIES } from '../config/survivors';
import { SURVIVOR_BLOCK_REASONS } from '../formulas/survivors';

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
  /** Survivors working here (Phase 11C; buildings with work slots only). */
  workers: z.number().int().min(0).default(0),
});
export type BuildingInstance = z.infer<typeof buildingInstanceSchema>;

export const buildQueueSchema = z.object({
  /** Build slot (1 or 2, Phase 11B-2). */
  slot: z.number().int().min(1),
  buildingId: z.string(),
  plotId: z.string(),
  buildingKey: buildingKeySchema,
  toLevel: z.number().int(),
  /** ISO-8601 */
  startsAt: z.string(),
  /** ISO-8601 */
  endsAt: z.string(),
  /** Game ms of speedups used on this row (Phase 11B-2). */
  speedupMs: z.number().int().min(0).default(0),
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
  speedupMs: z.number().int().min(0).default(0),
});
export type TrainingQueueView = z.infer<typeof trainingQueueSchema>;

export const healingQueueSchema = z.object({
  items: z.array(z.object({ unitType: unitTypeSchema, tier: tierSchema, count: z.number().int() })),
  startsAt: z.string(),
  endsAt: z.string(),
  speedupMs: z.number().int().min(0).default(0),
});
export type HealingQueueView = z.infer<typeof healingQueueSchema>;

/**
 * Full city snapshot. Returned by GET /api/city, every city mutation, and the
 * `city:updated` socket event. The client predicts resources locally from it.
 */
/** Stamina (Phase 11B-1c): exact value at `at`; the client predicts with staminaAt. */
export const staminaViewSchema = z.object({ value: z.number(), at: z.string(), max: z.number(), regenPerHour: z.number() });
export type StaminaView = z.infer<typeof staminaViewSchema>;

/** Survivors of a city (Phase 11C): idle = total − workers. */
export const survivorsViewSchema = z.object({
  total: z.number().int(),
  idle: z.number().int(),
  capacity: z.number().int(),
  naturalCap: z.number().int(),
  /** ISO next natural arrival, or null at the natural limit. */
  nextArrivalAt: z.string().nullable(),
  /** Build speed bonus share of the idle builders (locked into a build when it starts). */
  idleBuildBonus: z.number(),
  /** Phase 11C-2: the "Atur otomatis" choice of this city and "Atur ulang otomatis". */
  auto: z.object({ priority: z.enum(AUTO_ASSIGN_PRIORITIES), reserveIdle: z.number().int(), reassign: z.boolean() }),
});
export type SurvivorsView = z.infer<typeof survivorsViewSchema>;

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
  /** Busy build slots, by slot number (Phase 11B-2, decision K5). */
  queues: z.array(buildQueueSchema),
  /** The second build slot is open for good (HQ reached level 4, or dev tools). */
  secondQueueUnlocked: z.boolean(),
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
  /** Survivors (Phase 11C). */
  survivors: survivorsViewSchema,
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
  /** Phase 11D: the Ember Market and today's quota. */
  market: marketViewSchema,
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

/** How a queue item finished early (Phase 11B-2); absent = its timer ran out. */
export type CompletedVia = 'speedup' | 'free_finish';

/** Something a queue finished. */
export type CompletedItem =
  | { kind: 'building'; buildingKey: BuildingKey; plotId: string; level: number; slot?: number; via?: CompletedVia }
  | { kind: 'training'; unitType: UnitType; tier: Tier; count: number; via?: CompletedVia }
  | { kind: 'healing'; items: UnitStack[]; via?: CompletedVia }
  /** Phase 11C: survivors rescued (camp) or found (gathering). Natural arrivals only update the HUD. */
  | { kind: 'survivors'; source: 'camp' | 'gather'; count: number; rejected: number }
  /** This player's city or gathering march was attacked (defender side). */
  | { kind: 'defended'; won: boolean; attacker: string; where: 'city' | 'gather' | 'fortress' }
  | { kind: 'march'; event: 'gathering' | 'scouted' | 'returned' | 'battle_won' | 'battle_lost' | 'attack_cancelled' | 'fortress_captured' | 'garrisoned'; marchKind: MarchKind; target: { x: number; y: number } };

/** Payload of the `city:updated` socket event. */
export interface CityUpdatedEvent {
  city: CityState;
  /** What finished (in completion order); empty for plain updates. */
  completed: CompletedItem[];
}

// ---- Speedups, free finish, build slots (Phase 11B-2) ----

/** POST /api/city/queue/:slot/cancel and /free-finish */
export const buildSlotParamsSchema = z.object({ slot: z.coerce.number().int('validation.queue.slot').min(1, 'validation.queue.slot').max(QUEUES.maxBuildSlots, 'validation.queue.slot') });

/** Which queue a speedup targets. */
export const speedupQueueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('build'), slot: z.number().int().min(1).max(QUEUES.maxBuildSlots) }),
  z.object({ kind: z.literal('train') }),
  z.object({ kind: z.literal('heal') }),
]);
export type SpeedupQueue = z.infer<typeof speedupQueueSchema>;

const speedupItemsSchema = z.array(itemStackSchema).min(1, 'validation.speedup.items').max(20, 'validation.speedup.items');

/** POST /api/city/speedup/preview: either chosen items or an automatic mode. Changes nothing. */
export const speedupPreviewRequestSchema = z.union([
  z.object({ queue: speedupQueueSchema, items: speedupItemsSchema }),
  z.object({ queue: speedupQueueSchema, mode: z.enum(['finish', 'no_waste']) }),
]);
export type SpeedupPreviewRequest = z.infer<typeof speedupPreviewRequestSchema>;

/** POST /api/city/speedup: use chosen items. */
export const speedupRequestSchema = z.object({ queue: speedupQueueSchema, items: speedupItemsSchema, idempotencyKey: idempotencyKeySchema });
export type SpeedupRequest = z.infer<typeof speedupRequestSchema>;

/**
 * POST /api/city/speedup/auto: the server picks the items. `expect` = the items of the preview the
 * player confirmed. The server's pick now is used when it equals `expect` or is a part of it (time
 * passed, fewer items are needed); an item not in `expect`, or more of one, is refused
 * (`plan_changed`) and nothing is used.
 */
export const speedupAutoRequestSchema = z.object({
  queue: speedupQueueSchema,
  mode: z.enum(['finish', 'no_waste']),
  expect: z.array(itemStackSchema).max(20),
  idempotencyKey: idempotencyKeySchema,
});
export type SpeedupAutoRequest = z.infer<typeof speedupAutoRequestSchema>;

/** POST /api/city/queue/:slot/free-finish */
export const freeFinishRequestSchema = z.object({ idempotencyKey: idempotencyKeySchema });

/** What a speedup would do / did. All durations are GAME ms (decision K3). */
export const speedupPreviewSchema = z.object({
  items: z.array(itemStackSchema),
  totalGameMs: z.number(),
  remainingGameMsBefore: z.number(),
  remainingGameMsAfter: z.number(),
  wasteGameMs: z.number(),
  finishes: z.boolean(),
  /** The picker should warn before using (waste above QUEUES.wasteWarnShare and wasteWarnSeconds). */
  wasteful: z.boolean(),
});
export type SpeedupPreview = z.infer<typeof speedupPreviewSchema>;

export const SPEEDUP_BLOCK_REASONS = [
  /** No such queue row (it may have finished during catch-up): nothing is used. */
  'queue_finished',
  /** An item does not fit this queue (e.g. a training speedup on a build). */
  'wrong_target',
  /** Not a speedup item. */
  'not_speedup',
  /** The player does not own enough of an item. */
  'not_owned',
  /** Automatic mode: the server's choice changed since the preview. */
  'plan_changed',
  /** Automatic mode found nothing to use (no_waste with only larger items, or no items). */
  'nothing_to_use',
  /** Free finish: more than QUEUES.freeFinishSeconds of game time left. */
  'free_finish_too_early',
] as const;
export type SpeedupBlockReason = (typeof SPEEDUP_BLOCK_REASONS)[number];
export const speedupBlockedSchema = z.object({ error: z.literal('speedup_blocked'), reason: z.enum(SPEEDUP_BLOCK_REASONS), preview: speedupPreviewSchema.optional() });

export const speedupResponseSchema = z.object({
  city: cityStateSchema,
  preview: speedupPreviewSchema,
  /** A repeated request with the same key: nothing was used again. */
  replayed: z.boolean(),
});
export type SpeedupResponse = z.infer<typeof speedupResponseSchema>;

// ---- Survivors (Phase 11C) ----

/** POST /api/city/survivors/assign */
export const assignWorkersRequestSchema = z.object({
  buildingId: z.string().min(1).max(40),
  workers: z.number({ error: 'validation.survivors.workers' }).int('validation.survivors.workers').min(0, 'validation.survivors.workers').max(10, 'validation.survivors.workers'),
  idempotencyKey: idempotencyKeySchema,
});
export type AssignWorkersRequest = z.infer<typeof assignWorkersRequestSchema>;

/** POST /api/city/survivors/auto */
export const autoAssignRequestSchema = z.object({
  priority: z.enum(AUTO_ASSIGN_PRIORITIES),
  reserveIdle: z.number({ error: 'validation.survivors.reserve' }).int('validation.survivors.reserve').min(0, 'validation.survivors.reserve').max(100, 'validation.survivors.reserve').default(0),
  idempotencyKey: idempotencyKeySchema,
});
export type AutoAssignRequest = z.infer<typeof autoAssignRequestSchema>;

/** Phase 11C-2: turn "Atur ulang otomatis" on/off (priority and reserve are remembered too; on = plan now). */
export const autoSettingsRequestSchema = autoAssignRequestSchema.extend({ reassign: z.boolean() });
export type AutoSettingsRequest = z.infer<typeof autoSettingsRequestSchema>;

export const survivorsBlockedSchema = z.object({ error: z.literal('survivors_blocked'), reason: z.enum(SURVIVOR_BLOCK_REASONS) });
