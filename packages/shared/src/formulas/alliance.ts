import { ALLIANCE, MIGRATION, type AllianceRole, type JoinMode } from '../config/alliance';
import { COMBAT } from '../config/combat';
import { RESOURCE_KEYS, type ResourceAmounts } from '../config/resources';
import type { ZoneKey } from '../config/zones';

/** Case-insensitive key for unique alliance names. */
export function allianceNameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** Tags are stored upper-case. */
export function normalizeTag(tag: string): string {
  return tag.trim().toUpperCase();
}

export const ALLIANCE_BLOCK_REASONS = [
  'hq_level',
  'insufficient_resources',
  'already_member',
  'name_taken',
  'tag_taken',
  'not_member',
  'not_leader',
  'full',
  'already_requested',
  'leader_must_transfer',
  'target_not_member',
  'self',
  'closed',
] as const;
export type AllianceBlockReason = (typeof ALLIANCE_BLOCK_REASONS)[number];

type Check<T = object> = ({ ok: true } & T) | { ok: false; reason: AllianceBlockReason };

const canPay = (have: ResourceAmounts, cost: ResourceAmounts) => RESOURCE_KEYS.every((k) => Math.floor(have[k]) >= cost[k]);

/** Founding an alliance: HQ level, cost, not already a member, unique name and tag. */
export function checkCreateAlliance(input: {
  hqLevel: number;
  resources: ResourceAmounts;
  isMember: boolean;
  nameTaken: boolean;
  tagTaken: boolean;
}): Check {
  if (input.isMember) return { ok: false, reason: 'already_member' };
  if (input.hqLevel < ALLIANCE.create.hqLevel) return { ok: false, reason: 'hq_level' };
  if (!canPay(input.resources, ALLIANCE.create.cost)) return { ok: false, reason: 'insufficient_resources' };
  if (input.nameTaken) return { ok: false, reason: 'name_taken' };
  if (input.tagTaken) return { ok: false, reason: 'tag_taken' };
  return { ok: true };
}

/** Joining: open alliances take the player at once, others get a request (the leader decides). */
export function checkJoin(input: { isMember: boolean; memberCount: number; joinMode: JoinMode; alreadyRequested: boolean }): Check<{
  action: 'join' | 'request';
}> {
  if (input.isMember) return { ok: false, reason: 'already_member' };
  if (input.memberCount >= ALLIANCE.maxMembers) return { ok: false, reason: 'full' };
  if (input.joinMode === 'open') return { ok: true, action: 'join' };
  if (input.alreadyRequested) return { ok: false, reason: 'already_requested' };
  return { ok: true, action: 'request' };
}

/** Accepting a request: only the leader, only while there is room and the player is still free. */
export function checkAccept(input: { actorRole: AllianceRole | null; memberCount: number; applicantIsMember: boolean }): Check {
  if (input.actorRole !== 'leader') return { ok: false, reason: 'not_leader' };
  if (input.applicantIsMember) return { ok: false, reason: 'already_member' };
  if (input.memberCount >= ALLIANCE.maxMembers) return { ok: false, reason: 'full' };
  return { ok: true };
}

/**
 * Leaving: a leader must hand over first — unless they are the last member, in which case the
 * alliance is disbanded.
 */
export function checkLeave(input: { role: AllianceRole | null; memberCount: number }): Check<{ disband: boolean }> {
  if (input.role === null) return { ok: false, reason: 'not_member' };
  if (input.role === 'leader') {
    if (input.memberCount <= 1) return { ok: true, disband: true };
    return { ok: false, reason: 'leader_must_transfer' };
  }
  return { ok: true, disband: false };
}

/** Leader-only action on another member (kick, hand over leadership). */
export function checkLeaderActionOn(input: { actorRole: AllianceRole | null; targetIsMember: boolean; isSelf: boolean }): Check {
  if (input.actorRole !== 'leader') return { ok: false, reason: 'not_leader' };
  if (input.isSelf) return { ok: false, reason: 'self' };
  if (!input.targetIsMember) return { ok: false, reason: 'target_not_member' };
  return { ok: true };
}

/** Leader-only action on the alliance itself (join mode, disband, requests). */
export function checkLeader(role: AllianceRole | null): Check {
  if (role === null) return { ok: false, reason: 'not_member' };
  if (role !== 'leader') return { ok: false, reason: 'not_leader' };
  return { ok: true };
}

/** Chat: at most one message per player every ALLIANCE.chat.minIntervalMs. */
export function canSendChat(lastSentAt: Date | null, now: Date): boolean {
  return lastSentAt === null || now.getTime() - lastSentAt.getTime() >= ALLIANCE.chat.minIntervalMs;
}

// ---------- Migration ----------

export const MIGRATION_BLOCK_REASONS = ['hq_level', 'already_used', 'already_in_war_zone', 'marches_active', 'incoming_attack'] as const;
export type MigrationBlockReason = (typeof MIGRATION_BLOCK_REASONS)[number];

/**
 * Migration to Sumbawa (GDD §10): HQ level, once only, from Lombok only, no march out and no
 * attack heading for the city. Building/training/healing queues keep running.
 */
export function checkMigration(input: {
  hqLevel: number;
  used: boolean;
  zone: ZoneKey;
  activeMarches: number;
  incomingAttacks: number;
}): { ok: true } | { ok: false; reason: MigrationBlockReason } {
  if (input.used) return { ok: false, reason: 'already_used' };
  if (!COMBAT.pvpSafeZones.includes(input.zone)) return { ok: false, reason: 'already_in_war_zone' };
  if (input.hqLevel < MIGRATION.hqLevel) return { ok: false, reason: 'hq_level' };
  if (input.activeMarches > 0) return { ok: false, reason: 'marches_active' };
  if (input.incomingAttacks > 0) return { ok: false, reason: 'incoming_attack' };
  return { ok: true };
}
