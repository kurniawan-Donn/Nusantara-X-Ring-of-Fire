import { BATTLE_PREVIEW_LABELS } from '../config/battlePreview';
import { z } from 'zod';
import { ITEM_SOURCES, itemStackSchema } from './items';
import { RESOURCE_KEYS } from '../config/resources';
import { TERRAIN_KEYS } from '../config/terrain';
import { ZONE_KEYS } from '../config/zones';
import { MARCH_BLOCK_REASONS, MARCH_KINDS, MARCH_STATUSES } from '../formulas/march';
import { factionSchema } from './auth';
import { tierSchema, unitStackSchema, unitTypeSchema } from './units';

const point = z.object({ x: z.number(), y: z.number() });
const tile = z.object({ x: z.number().int(), y: z.number().int() });
/** Phase 11C: survivors a battle or a gathering march brought (rejected = Lodge full, not kept). */
export const survivorGainSchema = z.object({ count: z.number().int(), rejected: z.number().int() });
export type SurvivorGain = z.infer<typeof survivorGainSchema>;

const amounts = z.object({ food: z.number(), obsidian: z.number(), sulfur: z.number(), geothermal: z.number() });
const stack = z.object({ unitType: unitTypeSchema, tier: tierSchema, count: z.number().int() });

export const marchKindSchema = z.enum(MARCH_KINDS, { error: 'validation.march.kind' });
export const marchStatusSchema = z.enum(MARCH_STATUSES);
export const ATTACK_TARGET_KINDS = ['camp', 'city', 'gather', 'fortress'] as const;
export const attackTargetKindSchema = z.enum(ATTACK_TARGET_KINDS);
export type AttackTargetKind = z.infer<typeof attackTargetKindSchema>;

/** Someone who took part in a battle. NPC camps have no username/faction. */
const participant = z.object({
  username: z.string().nullable(),
  faction: factionSchema.nullable(),
  isBot: z.boolean(),
  isNpc: z.boolean(),
});
export type BattleParticipant = z.infer<typeof participant>;

/** An enemy attack march heading for the player's city. */
export const incomingAttackSchema = z.object({
  id: z.string(),
  attacker: z.object({ username: z.string(), faction: factionSchema, isBot: z.boolean() }),
  from: tile,
  /** ISO arrival time. */
  arrivesAt: z.string(),
  /** My city, or a fortress my alliance holds (Phase 8). */
  target: z
    .discriminatedUnion('kind', [z.object({ kind: z.literal('city') }), z.object({ kind: z.literal('fortress'), zone: z.enum(ZONE_KEYS) })])
    .default({ kind: 'city' }),
});
export type IncomingAttack = z.infer<typeof incomingAttackSchema>;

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
      /** Territory gathering bonus fixed on arrival (1 = none). */
      multiplier: z.number().default(1),
      /** Eruption windows (ISO) during which this gathering is paused (point inside the area). */
      pauses: z.array(z.object({ from: z.string(), to: z.string() })).default([]),
    })
    .nullable(),
  cargo: amounts,
  /** Attack / garrison: what the march is heading for (null for other kinds). */
  attack: z.object({ targetKind: attackTargetKindSchema, campLevel: z.number().int().nullable() }).nullable(),
  /** Wounded carried home after a battle (they enter the hospital on arrival). */
  wounded: z.array(stack),
});
export type MarchView = z.infer<typeof marchViewSchema>;

/** Another player's march on the world map (only when its path touches tiles revealed for the viewer). */
export const worldMarchSchema = z.object({
  id: z.string(),
  isMine: z.boolean(),
  /** Owner is in my alliance (not me). */
  isAlly: z.boolean(),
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

/** Phase 11C-UI: win-chance preview of an attack (no change, no catch-up). */
export const battlePreviewRequestSchema = sendMarchRequestSchema.pick({ target: true, troops: true });
export type BattlePreviewRequest = z.infer<typeof battlePreviewRequestSchema>;

export const battlePreviewResponseSchema = z.object({
  /** false: no data about the defenders (never scouted, the city moved, or another player is there). */
  known: z.boolean(),
  /** config = public camp garrison; scout = the player's own latest scout report of this target. */
  basis: z.enum(['config', 'scout']).optional(),
  /** ISO time of the scout report used. */
  scoutedAt: z.string().optional(),
  /** Scout data older than BATTLE_PREVIEW.staleAfterGameMs (game time). */
  stale: z.boolean().optional(),
  label: z.enum(BATTLE_PREVIEW_LABELS).optional(),
  winShare: z.number().optional(),
  /** Attacker dead + wounded ÷ units sent (0–1): [smallest, largest] over the scenarios (v1.1.1). */
  lossShare: z.tuple([z.number(), z.number()]).optional(),
  dead: z.tuple([z.number(), z.number()]).optional(),
  wounded: z.tuple([z.number(), z.number()]).optional(),
});
export type BattlePreviewResponse = z.infer<typeof battlePreviewResponseSchema>;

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
  /** The Eruption Material point vanished while gathering (brought home what was gathered). */
  pointExpired: z.boolean().default(false),
  /** Items earned (Eruption Material, Phase 11B-1). */
  items: z.array(itemStackSchema).default([]),
  /** Survivors found on the way home (Phase 11C). */
  survivors: survivorGainSchema.nullable().default(null),
  /** Gathered at an Eruption Material point (Phase 11E; older reports: false). */
  material: z.boolean().default(false),
});

export const scoutReportSchema = z.object({
  kind: z.literal('scout'),
  target: tile,
  zone: z.enum(ZONE_KEYS),
  terrain: z.enum(TERRAIN_KEYS),
  /** Tiles this scout cleared of fog (v1.1.1; older reports lack it). */
  revealed: z.number().int().optional(),
  /** All numbers are estimates (±10%). */
  city: z
    .object({
      /** Phase 11C-UI: the scouted city (battle previews match the same city; older reports lack it). */
      cityId: z.string().optional(),
      username: z.string(),
      faction: factionSchema,
      isBot: z.boolean(),
      troops: z.array(stack),
      resources: amounts,
    })
    .nullable(),
  resourceNode: z.object({ resource: z.enum(RESOURCE_KEYS), level: z.number().int(), amount: z.number().int() }).nullable(),
  /** Ash Walker camp with its estimated garrison. */
  camp: z.object({ level: z.number().int(), garrison: z.array(stack) }).nullable().default(null),
  /** Fortress garrison (estimate): NPC or the owning alliance's garrison marches. */
  fortress: z
    .object({
      zone: z.enum(ZONE_KEYS),
      garrison: z.array(stack).default([]),
      /** Owning alliance, or null for the NPC garrison. */
      owner: z.object({ name: z.string(), tag: z.string() }).nullable().default(null),
    })
    .nullable(),
});

const army = z.object({
  /** Combat units at the start (scouts never fight). */
  start: z.array(stack),
  wounded: z.array(stack),
  dead: z.array(stack),
  remaining: z.array(stack),
  /** Wounded that found no free bed and died (known right away for a defending city only). */
  noBed: z.array(stack),
});

export const battleReportSchema = z.object({
  kind: z.literal('battle'),
  /** Which side the report's owner was on. */
  role: z.enum(['attacker', 'defender']),
  target: tile,
  zone: z.enum(ZONE_KEYS),
  targetKind: attackTargetKindSchema,
  campLevel: z.number().int().nullable(),
  attacker: participant,
  defender: participant,
  winner: z.enum(['attacker', 'defender']),
  rounds: z.array(z.object({ attackerLosses: z.array(stack), defenderLosses: z.array(stack) })),
  attackerArmy: army,
  defenderArmy: army,
  /** Plunder taken by the attacker (city resources or a gatherer's cargo). */
  loot: amounts,
  /** Camp reward (outside the carry limit), or null. */
  reward: amounts.nullable(),
  /** Fortress battles: zone, previous owner, and whether it changed hands. */
  fortress: z
    .object({ zone: z.enum(ZONE_KEYS), captured: z.boolean(), previousOwner: z.object({ name: z.string(), tag: z.string() }).nullable() })
    .nullable()
    .default(null),
  /** Fortress held by players: casualties of each garrison owner (defenderArmy is the sum). */
  owners: z.array(participant.extend({ army })).default([]),
  /** Items the report's owner earned (camp drop, Eruption Material taken; Phase 11B-1). */
  items: z.array(itemStackSchema).default([]),
  /** Survivors rescued from an Ash Walker camp (Phase 11C). */
  survivors: survivorGainSchema.nullable().default(null),
});

export const ATTACK_CANCEL_REASONS = [
  'target_gone',
  'target_shielded',
  'pvp_safe_zone',
  'same_alliance',
  'not_in_war_zone',
  'no_alliance',
  'not_own_fortress',
  'garrison_full',
] as const;
export const attackCancelledReportSchema = z.object({
  kind: z.literal('attack_cancelled'),
  target: tile,
  zone: z.enum(ZONE_KEYS),
  reason: z.enum(ATTACK_CANCEL_REASONS),
  troops: z.array(stack),
});

/** Wounded a returning attack brought home that found no free hospital bed and died. */
export const hospitalFullReportSchema = z.object({
  kind: z.literal('hospital_full'),
  /** Where the battle was. */
  target: tile,
  zone: z.enum(ZONE_KEYS),
  died: z.array(stack),
});

/** Units a march lost to an eruption (one report per march per eruption). */
export const eruptionLossReportSchema = z.object({
  kind: z.literal('eruption_loss'),
  marchKind: marchKindSchema,
  /** The march's destination. */
  target: tile,
  zone: z.enum(ZONE_KEYS),
  /** Units that became wounded. */
  lost: z.array(stack),
  /** Garrison: the wounded went straight to the hospital (`noBed` = no free bed, died). */
  garrison: z.boolean(),
  noBed: z.array(stack).default([]),
});

/** One-off resources for a city whose production fell after the v1.1 plot migration (Phase 11A-1). */
export const cityCompensationReportSchema = z.object({
  kind: z.literal('city_compensation'),
  /** Hourly production before / after the migration (faction bonus included). */
  before: amounts,
  after: amounts,
  shortfallPerHour: amounts,
  /** Game hours of shortfall paid. */
  hours: z.number(),
  compensation: amounts,
});

/** Items given outside play (Phase 11B-1): the v1.1 update gift, later event rewards. */
export const itemGrantReportSchema = z.object({
  kind: z.literal('item_grant'),
  source: z.enum(ITEM_SOURCES),
  items: z.array(itemStackSchema),
});

export const reportDataSchema = z.discriminatedUnion('kind', [
  gatherReportSchema,
  scoutReportSchema,
  battleReportSchema,
  attackCancelledReportSchema,
  hospitalFullReportSchema,
  eruptionLossReportSchema,
  cityCompensationReportSchema,
  itemGrantReportSchema,
]);
export type ReportData = z.infer<typeof reportDataSchema>;
/** What callers write (defaults such as `owners` may be left out). */
export type ReportDataInput = z.input<typeof reportDataSchema>;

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
export interface IncomingAttackEvent {
  attacks: IncomingAttack[];
}

export interface WorldFogEvent {
  tiles: [number, number][];
}

export { point as marchPointSchema };
