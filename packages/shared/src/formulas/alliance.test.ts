import { describe, expect, it } from 'vitest';
import { ALLIANCE, MIGRATION } from '../config/alliance';
import { createFog, isRevealed, mergeFog, revealTiles } from '../map/fog';
import {
  allianceNameKey,
  canSendChat,
  checkAccept,
  checkCreateAlliance,
  checkJoin,
  checkLeader,
  checkLeaderActionOn,
  checkLeave,
  checkMigration,
  normalizeTag,
} from './alliance';
import { checkMarch, maxMarches, type MarchCheckInput } from './march';

const rich = { food: 0, obsidian: 2000, sulfur: 0, geothermal: 0 };

describe('creating an alliance', () => {
  const base = { hqLevel: 5, resources: rich, isMember: false, nameTaken: false, tagTaken: false };
  it('needs HQ 5 and 2,000 Obsidian, unique name and tag, and no current alliance', () => {
    expect(ALLIANCE.create).toEqual({ hqLevel: 5, cost: { food: 0, obsidian: 2000, sulfur: 0, geothermal: 0 } });
    expect(checkCreateAlliance(base)).toEqual({ ok: true });
    expect(checkCreateAlliance({ ...base, isMember: true })).toEqual({ ok: false, reason: 'already_member' });
    expect(checkCreateAlliance({ ...base, hqLevel: 4 })).toEqual({ ok: false, reason: 'hq_level' });
    expect(checkCreateAlliance({ ...base, resources: { ...rich, obsidian: 1999.9 } })).toEqual({ ok: false, reason: 'insufficient_resources' });
    expect(checkCreateAlliance({ ...base, nameTaken: true })).toEqual({ ok: false, reason: 'name_taken' });
    expect(checkCreateAlliance({ ...base, tagTaken: true })).toEqual({ ok: false, reason: 'tag_taken' });
  });

  it('name key is case-insensitive, tag is upper-case', () => {
    expect(allianceNameKey('  Bara Hitam ')).toBe('bara hitam');
    expect(normalizeTag(' bh1 ')).toBe('BH1');
  });
});

describe('membership', () => {
  it('open alliances accept at once, others take a request; full alliances refuse', () => {
    const base = { isMember: false, memberCount: 3, joinMode: 'open' as const, alreadyRequested: false };
    expect(checkJoin(base)).toEqual({ ok: true, action: 'join' });
    expect(checkJoin({ ...base, joinMode: 'approval' })).toEqual({ ok: true, action: 'request' });
    expect(checkJoin({ ...base, joinMode: 'approval', alreadyRequested: true })).toEqual({ ok: false, reason: 'already_requested' });
    expect(checkJoin({ ...base, memberCount: ALLIANCE.maxMembers })).toEqual({ ok: false, reason: 'full' });
    expect(checkJoin({ ...base, isMember: true })).toEqual({ ok: false, reason: 'already_member' });
  });

  it('only the leader accepts, while there is room and the applicant is free', () => {
    expect(checkAccept({ actorRole: 'leader', memberCount: 19, applicantIsMember: false })).toEqual({ ok: true });
    expect(checkAccept({ actorRole: 'member', memberCount: 1, applicantIsMember: false })).toEqual({ ok: false, reason: 'not_leader' });
    expect(checkAccept({ actorRole: 'leader', memberCount: 20, applicantIsMember: false })).toEqual({ ok: false, reason: 'full' });
    expect(checkAccept({ actorRole: 'leader', memberCount: 5, applicantIsMember: true })).toEqual({ ok: false, reason: 'already_member' });
  });

  it('a leader must hand over before leaving, unless last (then the alliance disbands)', () => {
    expect(checkLeave({ role: 'member', memberCount: 5 })).toEqual({ ok: true, disband: false });
    expect(checkLeave({ role: 'leader', memberCount: 5 })).toEqual({ ok: false, reason: 'leader_must_transfer' });
    expect(checkLeave({ role: 'leader', memberCount: 1 })).toEqual({ ok: true, disband: true });
    expect(checkLeave({ role: null, memberCount: 1 })).toEqual({ ok: false, reason: 'not_member' });
  });

  it('leader actions: kick / hand over others only; settings and disband by the leader', () => {
    expect(checkLeaderActionOn({ actorRole: 'leader', targetIsMember: true, isSelf: false })).toEqual({ ok: true });
    expect(checkLeaderActionOn({ actorRole: 'member', targetIsMember: true, isSelf: false })).toEqual({ ok: false, reason: 'not_leader' });
    expect(checkLeaderActionOn({ actorRole: 'leader', targetIsMember: true, isSelf: true })).toEqual({ ok: false, reason: 'self' });
    expect(checkLeaderActionOn({ actorRole: 'leader', targetIsMember: false, isSelf: false })).toEqual({ ok: false, reason: 'target_not_member' });
    expect(checkLeader('leader')).toEqual({ ok: true });
    expect(checkLeader('member')).toEqual({ ok: false, reason: 'not_leader' });
    expect(checkLeader(null)).toEqual({ ok: false, reason: 'not_member' });
  });

  it('chat: one message per second per player', () => {
    const t = new Date('2026-01-01T00:00:00Z');
    expect(canSendChat(null, t)).toBe(true);
    expect(canSendChat(new Date(t.getTime() - 999), t)).toBe(false);
    expect(canSendChat(new Date(t.getTime() - 1000), t)).toBe(true);
  });
});

describe('migration', () => {
  const base = { hqLevel: 6, used: false, zone: 'lombok_east' as const, activeMarches: 0, incomingAttacks: 0 };
  it('HQ 6, once, from Lombok, no marches and no incoming attack', () => {
    expect(MIGRATION.hqLevel).toBe(6);
    expect(MIGRATION.zone).toBe('sumbawa_west');
    expect(checkMigration(base)).toEqual({ ok: true });
    expect(checkMigration({ ...base, hqLevel: 5 })).toEqual({ ok: false, reason: 'hq_level' });
    expect(checkMigration({ ...base, used: true })).toEqual({ ok: false, reason: 'already_used' });
    expect(checkMigration({ ...base, zone: 'sumbawa_east' })).toEqual({ ok: false, reason: 'already_in_war_zone' });
    expect(checkMigration({ ...base, activeMarches: 1 })).toEqual({ ok: false, reason: 'marches_active' });
    expect(checkMigration({ ...base, incomingAttacks: 1 })).toEqual({ ok: false, reason: 'incoming_attack' });
  });
});

describe('shared fog', () => {
  it('is the OR of the members bitsets and never changes the inputs', () => {
    const size = { width: 16, height: 8 };
    const a = createFog(size);
    const b = createFog(size);
    revealTiles(a, size, [{ x: 1, y: 1 }]);
    revealTiles(b, size, [{ x: 5, y: 6 }]);
    const merged = mergeFog([a, b], size);
    expect(isRevealed(merged, size, 1, 1)).toBe(true);
    expect(isRevealed(merged, size, 5, 6)).toBe(true);
    expect(isRevealed(merged, size, 2, 2)).toBe(false);
    expect(isRevealed(a, size, 5, 6)).toBe(false);
    expect(mergeFog([], size)).toEqual(createFog(size));
  });
});

describe('march limit by HQ level and same_alliance', () => {
  it('2 marches, 3 from HQ 6', () => {
    expect(maxMarches(1)).toBe(2);
    expect(maxMarches(5)).toBe(2);
    expect(maxMarches(6)).toBe(3);
    expect(maxMarches(10)).toBe(3);
  });

  const base = (o: Partial<MarchCheckInput> = {}): MarchCheckInput => ({
    kind: 'attack',
    available: [{ unitType: 'infantry', tier: 1, count: 50 }],
    troops: [{ unitType: 'infantry', tier: 1, count: 10 }],
    activeMarches: 0,
    targetValid: true,
    targetVisible: true,
    node: null,
    hasPath: true,
    bonuses: null,
    attackerZone: 'sumbawa_west',
    attackTarget: { kind: 'city', mine: false, shielded: false, zone: 'sumbawa_east' },
    ...o,
  });

  it('refuses attacks on allies (city or occupied point)', () => {
    expect(checkMarch(base())).toMatchObject({ ok: true });
    expect(checkMarch(base({ attackTarget: { kind: 'city', mine: false, shielded: false, zone: 'sumbawa_east', ally: true } }))).toEqual({
      ok: false,
      reason: 'same_alliance',
    });
    expect(checkMarch(base({ attackTarget: { kind: 'gather', mine: false, zone: 'tambora', ally: true } }))).toEqual({ ok: false, reason: 'same_alliance' });
  });

  it('uses the HQ level for the limit', () => {
    expect(checkMarch(base({ activeMarches: 2 }))).toEqual({ ok: false, reason: 'max_marches' });
    expect(checkMarch(base({ activeMarches: 2, hqLevel: 6 }))).toMatchObject({ ok: true });
    expect(checkMarch(base({ activeMarches: 3, hqLevel: 6 }))).toEqual({ ok: false, reason: 'max_marches' });
  });
});
