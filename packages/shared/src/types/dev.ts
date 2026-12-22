import { z } from 'zod';
import { ZONE_KEYS } from '../config/zones';
import { factionSchema, usernameSchema } from './auth';
import { unitStackSchema } from './units';
import { speedupQueueSchema } from './city';

/** Development-only endpoints (registered only when NODE_ENV=development). */

const coord = z.number({ error: 'validation.dev.coords' }).int('validation.dev.coords');
const zoneSchema = z.enum(ZONE_KEYS, { error: 'validation.dev.zone' });
const amount = z.number({ error: 'validation.count.invalid' }).int('validation.count.invalid').min(0).max(10_000_000).default(0);

/** Move my city to a tile, or to a random valid tile of a zone. */
export const devMoveCityRequestSchema = z.union([z.object({ x: coord, y: coord }), z.object({ zone: zoneSchema })], {
  error: 'validation.dev.moveTarget',
});
export type DevMoveCityRequest = z.infer<typeof devMoveCityRequestSchema>;

/** Create a test opponent (isBot = true) with a city in a zone, given troops and resources, no shield. */
export const devCreateOpponentRequestSchema = z.object({
  zone: zoneSchema,
  username: usernameSchema.optional(),
  faction: factionSchema.optional(),
  troops: z.array(unitStackSchema).max(12, 'validation.march.troops').default([]),
  resources: z.object({ food: amount, obsidian: amount, sulfur: amount, geothermal: amount }).default({ food: 0, obsidian: 0, sulfur: 0, geothermal: 0 }),
  /** Also reveal the fog around the new city for me. */
  reveal: z.boolean().default(true),
});
export type DevCreateOpponentRequest = z.input<typeof devCreateOpponentRequestSchema>;

/** Set (minutes of game time from now) or clear (null) a city's shield. Default city: mine. */
export const devShieldRequestSchema = z.object({
  username: z.string().min(1).max(40).optional(),
  minutes: z.number({ error: 'validation.dev.minutes' }).positive('validation.dev.minutes').max(100_000).nullable(),
});
export type DevShieldRequest = z.infer<typeof devShieldRequestSchema>;

/** Set my stamina (Phase 11B-1c; may exceed the maximum). */
export const devStaminaRequestSchema = z.object({ value: z.number({ error: 'validation.dev.stamina' }).min(0, 'validation.dev.stamina').max(10_000, 'validation.dev.stamina') });
export type DevStaminaRequest = z.infer<typeof devStaminaRequestSchema>;

/** Log in as a bot account (isBot = true only). */
export const devImpersonateRequestSchema = z.object({ username: z.string().min(1).max(40) });
export type DevImpersonateRequest = z.infer<typeof devImpersonateRequestSchema>;

export const devOpponentSchema = z.object({
  username: z.string(),
  faction: factionSchema.nullable(),
  x: z.number().int().nullable(),
  y: z.number().int().nullable(),
  zone: zoneSchema,
  shieldUntil: z.string().nullable(),
});
export type DevOpponent = z.infer<typeof devOpponentSchema>;

export const devOpponentsResponseSchema = z.object({ opponents: z.array(devOpponentSchema) });
export type DevOpponentsResponse = z.infer<typeof devOpponentsResponseSchema>;

/** Set my city's HQ level (to test HQ-level requirements quickly). */
export const devHqLevelRequestSchema = z.object({
  level: z.number({ error: 'validation.dev.level' }).int('validation.dev.level').min(1, 'validation.dev.level').max(10, 'validation.dev.level'),
});
export type DevHqLevelRequest = z.infer<typeof devHqLevelRequestSchema>;

/** Bot alliance with N test opponents; optionally holding a fortress with a garrison. */
export const devCreateAllianceRequestSchema = z.object({
  name: z.string().trim().min(3).max(20).optional(),
  tag: z.string().trim().min(3).max(4).regex(/^[A-Za-z0-9]+$/).optional(),
  members: z.number().int().min(1).max(20).default(3),
  zone: zoneSchema,
  troops: z.array(unitStackSchema).max(12).default([]),
  resources: z.object({ food: amount, obsidian: amount, sulfur: amount, geothermal: amount }).default({ food: 0, obsidian: 0, sulfur: 0, geothermal: 0 }),
  fortressZone: zoneSchema.optional(),
  /** Garrison of the first member at that fortress. */
  garrison: z.array(unitStackSchema).max(12).default([]),
});
export type DevCreateAllianceRequest = z.input<typeof devCreateAllianceRequestSchema>;

export const devCreateAllianceResponseSchema = z.object({
  alliance: z.object({ id: z.string(), name: z.string(), tag: z.string() }),
  members: z.array(devOpponentSchema),
});

/** Set a fortress owner (alliance tag) or make it neutral again (null, full NPC garrison). */
export const devFortressRequestSchema = z.object({ zone: zoneSchema, allianceTag: z.string().trim().min(3).max(4).nullable() });
export type DevFortressRequest = z.infer<typeof devFortressRequestSchema>;

/** Spawn an Ash Walker camp on a tile (same tile and spacing rules as seeded camps). */
export const devSpawnCampRequestSchema = z.object({
  x: coord,
  y: coord,
  level: z.number({ error: 'validation.dev.level' }).int('validation.dev.level').min(1, 'validation.dev.level').max(8, 'validation.dev.level'),
});
export type DevSpawnCampRequest = z.infer<typeof devSpawnCampRequestSchema>;

const window = z.object({ count: z.number().int(), avgMs: z.number(), maxMs: z.number() });

/** GET /api/dev/metrics (development only). */
export const devMetricsSchema = z.object({
  uptimeSec: z.number(),
  requestsPerMinute: z.number().int(),
  /** World-wide march catch-up runs that actually processed due events. */
  catchUp: z.object({ lastMinute: window, total: window }),
  /** Scheduler ticks. */
  tick: z.object({ lastMinute: window, total: window, lastMs: z.number(), slowTicks: z.number().int() }),
  /** Tick phases over the last minute. */
  tickPhases: z.object({ marches: window, respawns: window, cities: window }),
  /** Phase 11F: finer parts of a tick (last minute and since start). */
  tickParts: z.record(z.string(), z.object({ lastMinute: window, total: window })).optional(),
  /** Phase 11E: quest evaluations (last minute and since start). */
  questEval: z.object({ lastMinute: window, total: window }).optional(),
  marches: z.record(z.string(), z.number().int()),
  activeMarches: z.number().int(),
  bots: z.number().int(),
  players: z.number().int(),
});
export type DevMetrics = z.infer<typeof devMetricsSchema>;

/** Start an eruption now: warning stage first, or straight to the eruption with `skipWarning`. */
export const devEruptionRequestSchema = z.object({ skipWarning: z.boolean().default(false) });
export type DevEruptionRequest = z.input<typeof devEruptionRequestSchema>;

/**
 * POST /api/dev/city/building (Phase 11A-1): set the level of the instance on a plot of my city.
 * Level 0 removes the instance (empty plot). A running upgrade of that instance is dropped.
 */
export const devPlotLevelRequestSchema = z.object({
  plotId: z.string().min(1).max(40),
  level: z.number().int().min(0).max(10),
});

/** Development only (Phase 11B-2): set the GAME time left on one of my queues. */
export const devQueueRemainingRequestSchema = z.object({
  queue: speedupQueueSchema,
  remainingGameSeconds: z.number({ error: 'validation.dev.remaining' }).int('validation.dev.remaining').min(0, 'validation.dev.remaining').max(30 * 24 * 3600, 'validation.dev.remaining'),
});
export type DevQueueRemainingRequest = z.infer<typeof devQueueRemainingRequestSchema>;

/** Development only (Phase 11B-2): open or close my second build slot. */
export const devSecondQueueRequestSchema = z.object({ unlocked: z.boolean() });
export type DevSecondQueueRequest = z.infer<typeof devSecondQueueRequestSchema>;

/** Development only (Phase 11C): add (or remove, never below the workers) survivors of my city. */
export const devSurvivorsRequestSchema = z.object({ delta: z.number({ error: 'validation.dev.survivors' }).int('validation.dev.survivors').min(-100, 'validation.dev.survivors').max(100, 'validation.dev.survivors') });
/** Development only: next natural arrival in this many GAME seconds (null = none scheduled). */
export const devSurvivorNextRequestSchema = z.object({ inGameSeconds: z.number({ error: 'validation.dev.remaining' }).int('validation.dev.remaining').min(0, 'validation.dev.remaining').max(30 * 24 * 3600, 'validation.dev.remaining').nullable() });
/** Development only: set workers of one instance (slot and survivor rules not checked, dev tool). */
export const devWorkersRequestSchema = z.object({ buildingId: z.string().min(1).max(40), workers: z.number().int().min(0).max(10) });

export const SURVIVOR_LEDGER_SOURCES = ['natural', 'camp', 'gather', 'quest', 'update', 'dev'] as const;
export const survivorLedgerEntrySchema = z.object({
  at: z.string(),
  delta: z.number().int(),
  total: z.number().int(),
  source: z.enum(SURVIVOR_LEDGER_SOURCES),
  reference: z.string().nullable(),
});
export type SurvivorLedgerEntry = z.infer<typeof survivorLedgerEntrySchema>;
export const devSurvivorLedgerResponseSchema = z.object({ entries: z.array(survivorLedgerEntrySchema) });
