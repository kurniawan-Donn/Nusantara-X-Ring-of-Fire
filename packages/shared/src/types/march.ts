import { z } from 'zod';
import { RESOURCE_KEYS } from '../config/resources';
import { TERRAIN_KEYS } from '../config/terrain';
import { ZONE_KEYS } from '../config/zones';
import { MARCH_BLOCK_REASONS, MARCH_KINDS, MARCH_STATUSES } from '../formulas/march';
import { factionSchema } from './auth';
import { tierSchema, unitStackSchema, unitTypeSchema } from './units';

const point = z.object({ x: z.number(), y: z.number() });
const tile = z.object({ x: z.number().int(), y: z.number().int() });
const amounts = z.object({ food: z.number(), obsidian: z.number(), sulfur: z.number(), geothermal: z.number() });
const stack = z.object({ unitType: unitTypeSchema, tier: tierSchema, count: z.number().int() });

export const marchKindSchema = z.enum(MARCH_KINDS, { error: 'validation.march.kind' });
export const marchStatusSchema = z.enum(MARCH_STATUSES);

/**
 * A march as the client sees it. Position is never sent: the client computes it from
 * `path` + `times` (ms offsets from `startsAt`) and the corrected server clock.
 */
export const marchViewSchema = z.object({
  id: z.string(),
  kind: marchKindSchema,
  status: marchStatusSchema,
  troops: z.array(stack),
  /** Current leg. Points may be fractional (a recall starts mid-step). */
  path: z.array(point),
  times: z.array(z.number()),
  /** ISO start of the current leg. */
  startsAt: z.string(),
  /** ISO time of the next event (arrival, end of gathering, or home). */
  endsAt: z.string(),
  target: tile,
  /** Gathering: resource type and level of the point (for the client's progress display). */
  gather: z
    .object({
      resource: z.enum(RESOURCE_KEYS),
      level: z.number().int(),
      /** Amount being gathered: null until arrival, then min(carry, amount left at arrival). */
      amount: z.number().int().nullable(),
      startedAt: z.string().nullable(),
    })
    .nullable(),
  cargo: amounts,
});
export type MarchView = z.infer<typeof marchViewSchema>;

/** Another player's march on the world map (only when its path touches tiles revealed for the viewer). */
export const worldMarchSchema = z.object({
  id: z.string(),
  isMine: z.boolean(),
  username: z.string(),
  faction: factionSchema,
  isBot: z.boolean(),
  kind: marchKindSchema,
  status: marchStatusSchema,
  path: z.array(point),
  times: z.array(z.number()),
  startsAt: z.string(),
  target: tile,
});
export type WorldMarch = z.infer<typeof worldMarchSchema>;

export const sendMarchRequestSchema = z.object({
  kind: marchKindSchema,
  target: z.object(
    { x: z.number({ error: 'validation.march.target' }).int('validation.march.target'), y: z.number({ error: 'validation.march.target' }).int('validation.march.target') },
    { error: 'validation.march.target' },
  ),
  troops: z.array(unitStackSchema, { error: 'validation.march.troops' }).min(1, 'validation.march.troops').max(12, 'validation.march.troops'),
});
export type SendMarchRequest = z.infer<typeof sendMarchRequestSchema>;

export const marchBlockedSchema = z.object({ error: z.literal('march_blocked'), reason: z.enum(MARCH_BLOCK_REASONS) });

// ---------- Reports ----------

export const gatherReportSchema = z.object({
  kind: z.literal('gather'),
  target: tile,
  zone: z.enum(ZONE_KEYS),
  resource: z.enum(RESOURCE_KEYS),
  level: z.number().int(),
  /** Delivered to the warehouse. */
  amount: z.number().int(),
  /** The point was gone when the march arrived. */
  pointGone: z.boolean(),
  troops: z.array(stack),
  /** Called home before finishing. */
  recalled: z.boolean(),
});

export const scoutReportSchema = z.object({
  kind: z.literal('scout'),
  target: tile,
  zone: z.enum(ZONE_KEYS),
  terrain: z.enum(TERRAIN_KEYS),
  /** All numbers are estimates (±10%). */
  city: z
    .object({
      username: z.string(),
      faction: factionSchema,
      isBot: z.boolean(),
      troops: z.array(stack),
      resources: amounts,
    })
    .nullable(),
  resourceNode: z.object({ resource: z.enum(RESOURCE_KEYS), level: z.number().int(), amount: z.number().int() }).nullable(),
  /** Garrison strength is unknown until battles exist (Phase 6). */
  fortress: z.object({ zone: z.enum(ZONE_KEYS) }).nullable(),
});

export const reportDataSchema = z.discriminatedUnion('kind', [gatherReportSchema, scoutReportSchema]);
export type ReportData = z.infer<typeof reportDataSchema>;

export const reportSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  read: z.boolean(),
  data: reportDataSchema,
});
export type Report = z.infer<typeof reportSchema>;

export const reportsResponseSchema = z.object({ reports: z.array(reportSchema), unread: z.number().int() });
export type ReportsResponse = z.infer<typeof reportsResponseSchema>;

/** Payload of the `world:fog` socket event: tiles newly revealed for the receiving player. */
export interface WorldFogEvent {
  tiles: [number, number][];
}

export { point as marchPointSchema };
