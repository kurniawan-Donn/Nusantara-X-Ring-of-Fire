import { z } from 'zod';
import { ALLIANCE, ALLIANCE_ROLES, JOIN_MODES } from '../config/alliance';
import { ZONE_KEYS } from '../config/zones';
import { ALLIANCE_BLOCK_REASONS, MIGRATION_BLOCK_REASONS } from '../formulas/alliance';
import { factionSchema } from './auth';

export const joinModeSchema = z.enum(JOIN_MODES, { error: 'validation.alliance.joinMode' });
export const allianceRoleSchema = z.enum(ALLIANCE_ROLES);

export const allianceNameSchema = z
  .string({ error: 'validation.alliance.name' })
  .trim()
  .min(ALLIANCE.name.min, 'validation.alliance.name')
  .max(ALLIANCE.name.max, 'validation.alliance.name');

export const allianceTagSchema = z
  .string({ error: 'validation.alliance.tag' })
  .trim()
  .min(ALLIANCE.tag.min, 'validation.alliance.tag')
  .max(ALLIANCE.tag.max, 'validation.alliance.tag')
  .regex(/^[A-Za-z0-9]+$/, 'validation.alliance.tag');

export const createAllianceRequestSchema = z.object({ name: allianceNameSchema, tag: allianceTagSchema });
export type CreateAllianceRequest = z.infer<typeof createAllianceRequestSchema>;

export const updateAllianceRequestSchema = z.object({ joinMode: joinModeSchema });
export const transferLeadershipRequestSchema = z.object({ playerId: z.string().min(1).max(64) });

export const chatMessageRequestSchema = z.object({
  text: z.string({ error: 'validation.chat.text' }).trim().min(1, 'validation.chat.text').max(ALLIANCE.chat.maxLength, 'validation.chat.text'),
});
export type ChatMessageRequest = z.infer<typeof chatMessageRequestSchema>;

export const allianceSearchQuerySchema = z.object({ q: z.string().trim().max(20).optional() });

/** Short alliance info (search results, my alliance in CityState). */
export const allianceSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  tag: z.string(),
  joinMode: joinModeSchema,
  memberCount: z.number().int(),
});
export type AllianceSummary = z.infer<typeof allianceSummarySchema>;

export const allianceSearchResponseSchema = z.object({
  alliances: z.array(allianceSummarySchema.extend({ requested: z.boolean() })),
});
export type AllianceSearchResponse = z.infer<typeof allianceSearchResponseSchema>;

export const allianceMemberSchema = z.object({
  playerId: z.string(),
  username: z.string(),
  faction: factionSchema.nullable(),
  isBot: z.boolean(),
  role: allianceRoleSchema,
  /** Healthy combat power (city + marches). */
  power: z.number(),
  zone: z.enum(ZONE_KEYS).nullable(),
  joinedAt: z.string(),
});
export type AllianceMember = z.infer<typeof allianceMemberSchema>;

export const joinRequestSchema = z.object({
  id: z.string(),
  playerId: z.string(),
  username: z.string(),
  faction: factionSchema.nullable(),
  isBot: z.boolean(),
  power: z.number(),
  createdAt: z.string(),
});
export type JoinRequestView = z.infer<typeof joinRequestSchema>;

/** GET /api/alliance: my alliance (or null) and my pending requests. */
export const myAllianceResponseSchema = z.object({
  alliance: allianceSummarySchema
    .extend({
      myRole: allianceRoleSchema,
      members: z.array(allianceMemberSchema),
      /** Only filled for the leader. */
      requests: z.array(joinRequestSchema),
      /** Fortresses held and the combined bonuses for every member. */
      territories: z.array(z.object({ zone: z.enum(ZONE_KEYS), fortressId: z.string(), garrisonUnits: z.number().int() })),
      bonuses: z.object({ gather: z.partialRecord(z.enum(ZONE_KEYS), z.number()), production: z.number(), marchSpeed: z.number() }),
    })
    .nullable(),
  /** Alliances I asked to join (when I am in none). */
  myRequests: z.array(allianceSummarySchema),
});
export type MyAllianceResponse = z.infer<typeof myAllianceResponseSchema>;

export const allianceMessageSchema = z.object({
  id: z.string(),
  playerId: z.string(),
  username: z.string(),
  isBot: z.boolean(),
  text: z.string(),
  createdAt: z.string(),
});
export type AllianceMessage = z.infer<typeof allianceMessageSchema>;

export const allianceMessagesResponseSchema = z.object({ messages: z.array(allianceMessageSchema) });

/** Result of POST /api/alliances/:id/join. */
export const joinAllianceResponseSchema = z.object({ result: z.enum(['joined', 'requested']) });

export const allianceBlockedSchema = z.object({ error: z.literal('alliance_blocked'), reason: z.enum(ALLIANCE_BLOCK_REASONS) });
export const migrationBlockedSchema = z.object({ error: z.literal('migration_blocked'), reason: z.enum(MIGRATION_BLOCK_REASONS) });

/** `alliance:changed` socket event: refetch alliance data (and the map: allies / shared fog). */
export interface AllianceChangedEvent {
  reason: 'joined' | 'left' | 'kicked' | 'requests' | 'leader' | 'settings' | 'disbanded' | 'created';
}
