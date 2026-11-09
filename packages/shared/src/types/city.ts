import { z } from 'zod';
import { BUILDING_KEYS } from '../config/buildings';
import { UPGRADE_BLOCK_REASONS } from '../formulas/upgrade';
import { factionSchema } from './auth';

const amountsSchema = z.object({
  food: z.number(),
  obsidian: z.number(),
  sulfur: z.number(),
  geothermal: z.number(),
});

export const buildingKeySchema = z.enum(BUILDING_KEYS, { error: 'validation.building.invalid' });

export const buildQueueSchema = z.object({
  buildingKey: buildingKeySchema,
  toLevel: z.number().int(),
  /** ISO-8601 */
  startsAt: z.string(),
  /** ISO-8601 */
  endsAt: z.string(),
});
export type BuildQueueView = z.infer<typeof buildQueueSchema>;

/**
 * Full city snapshot. Returned by GET /api/city, every city mutation, and the
 * `city:updated` socket event. The client predicts resources locally from it.
 */
export const cityStateSchema = z.object({
  cityId: z.string(),
  faction: factionSchema,
  buildings: z.record(buildingKeySchema, z.number().int().min(0)),
  /** Exact (fractional) amounts at `resourcesAt`; show Math.floor(). */
  resources: amountsSchema,
  /** ISO-8601 time the amounts refer to. */
  resourcesAt: z.string(),
  productionPerHour: amountsSchema,
  /** Cap per resource (production stops there). */
  capacity: z.number(),
  protectedAmount: z.number(),
  queue: buildQueueSchema.nullable(),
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

/** Payload of the `city:updated` socket event. */
export interface CityUpdatedEvent {
  city: CityState;
  /** Set when the update was caused by a finished upgrade. */
  completed?: { buildingKey: (typeof BUILDING_KEYS)[number]; level: number };
}
