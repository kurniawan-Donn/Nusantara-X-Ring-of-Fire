import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  ALLIANCE,
  allianceNameKey,
  allianceSearchQuerySchema,
  armyPower,
  canSendChat,
  chatMessageRequestSchema,
  checkAccept,
  checkCreateAlliance,
  checkJoin,
  checkLeader,
  checkLeaderActionOn,
  checkLeave,
  createAllianceRequestSchema,
  FACTION_KEYS,
  normalizeTag,
  subtractResources,
  transferLeadershipRequestSchema,
  updateAllianceRequestSchema,
  ZONE_KEYS,
  type AllianceBlockReason,
  type AllianceChangedEvent,
  type AllianceMessage,
  type FactionKey,
  type JoinMode,
  type MyAllianceResponse,
  type UnitStack,
  unitCount,
  zoneBonuses,
  type ZoneKey,
  levelOf,
} from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { allianceRoom, membershipOf } from '../alliance/store';
import { memberIdsOf, ownedZonesOfAlliance, settleCities } from '../alliance/territory';
import { MarchOutbox, type MarchContext } from '../march/common';
import { buildNotices, sendNotices } from '../march/notify';
import { recallGarrisons, setFortressOwner, stationedGarrisons } from '../world/fortress';
import { requirePlayer } from '../auth/session';
import { toStack, type Db } from '../city/engine';
import { sendError, parseInput } from '../http';
import { parseStacks } from '../march/store';
import { playerRoom, setAllianceRoom } from '../socket';
import { catchUpWorld, createCityHandler, refused, type CityRouteDeps } from './cityMutation';

const idParams = z.object({ id: z.string().min(1).max(64) });
const playerParams = z.object({ playerId: z.string().min(1).max(64) });

const asFaction = (v: string | null): FactionKey | null => (v !== null && (FACTION_KEYS as readonly string[]).includes(v) ? (v as FactionKey) : null);
const asZone = (v: string | undefined): ZoneKey | null => (v !== undefined && (ZONE_KEYS as readonly string[]).includes(v) ? (v as ZoneKey) : null);
const asJoinMode = (v: string): JoinMode => (v === 'open' ? 'open' : 'approval');

/** Healthy combat power of several players (city troops + troops on marches). */
async function powerOf(db: Db | PrismaClient, playerIds: string[]): Promise<Map<string, number>> {
  const [cities, marches] = await Promise.all([
    db.city.findMany({ where: { playerId: { in: playerIds } }, select: { playerId: true, troops: true } }),
    db.march.findMany({ where: { playerId: { in: playerIds } }, select: { playerId: true, troops: true } }),
  ]);
  const stacks = new Map<string, UnitStack[]>(playerIds.map((id) => [id, []]));
  for (const c of cities) for (const t of c.troops) {
    const s = toStack(t);
    if (s) stacks.get(c.playerId)?.push(s);
  }
  for (const m of marches) stacks.get(m.playerId)?.push(...parseStacks(m.troops));
  return new Map([...stacks].map(([id, list]) => [id, armyPower(list)]));
}

const blocked = (reason: AllianceBlockReason) => ({ status: 409, body: { error: 'alliance_blocked' as const, reason } });

type Outcome<T> = { ok: true; value: T; after?: () => Promise<void> } | { ok: false; status: number; body: { error: string; reason?: string } };

/**
 * Alliances (GDD §11): found, search, join (open) or request (approval), leader actions,
 * leave/disband, and chat. Membership changes move the player's sockets between alliance rooms
 * (chat, `alliance:changed`) after the transaction commits.
 */
export function registerAllianceRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const { prisma } = deps;
  const handle = createCityHandler(app, deps);

  const changed = (allianceId: string, reason: AllianceChangedEvent['reason'], alsoPlayers: string[] = []) => {
    app.io?.to(allianceRoom(allianceId)).emit('alliance:changed', { reason });
    for (const id of alsoPlayers) app.io?.to(playerRoom(id)).emit('alliance:changed', { reason });
  };

  const marchContext: MarchContext = { world: deps.world, timeScale: deps.timeScale, rng: deps.rng };

  /**
   * Runs a membership mutation in a transaction — after the world-wide march catch-up, so battles
   * and garrisons are current — then pushes notices, runs the post-commit step, and replies.
   * `work` gets the instant of the change (bonus settling, garrison recalls use it).
   */
  async function run<T>(reply: FastifyReply, playerId: string, work: (tx: Db, at: Date, out: MarchOutbox) => Promise<Outcome<T>>) {
    const at = deps.now();
    const { outcome, notices } = await prisma.$transaction(async (tx) => {
      const out = await catchUpWorld(tx, at, marchContext, playerId);
      const result = await work(tx, at, out);
      return { outcome: result, notices: await buildNotices(tx, out, at, deps.timeScale) };
    });
    sendNotices(app, notices);
    app.questRefresh?.schedule(playerId);
    if (!outcome.ok) return reply.code(outcome.status).send(outcome.body);
    await outcome.after?.();
    return reply.send(outcome.value ?? { ok: true });
  }

  /**
   * A player leaves the alliance (left / kicked): their city is settled with the old bonuses,
   * and their garrisons head home. Must run before the membership row is deleted.
   */
  async function beforeLeaving(tx: Db, playerId: string, at: Date, out: MarchOutbox) {
    await settleCities(tx, [playerId], at, deps.timeScale);
    if ((await recallGarrisons(tx, { playerIds: [playerId] }, at)) > 0) out.incomingChanged.add(playerId);
  }

  // ---------- Founding ----------

  /** Found an alliance (HQ lv5, 2,000 Obsidian). Returns CityState with `alliance` extra. */
  app.post('/api/alliances', async (request, reply) => {
    const body = parseInput(createAllianceRequestSchema, request.body, reply);
    if (!body) return reply;
    const name = body.name.trim();
    const tag = normalizeTag(body.tag);
    return handle(request, reply, async ({ tx, playerId, cityId, state, afterCommit, at }) => {
      const [member, nameTaken, tagTaken] = await Promise.all([
        tx.allianceMember.findUnique({ where: { playerId } }),
        tx.alliance.findUnique({ where: { nameKey: allianceNameKey(name) } }),
        tx.alliance.findUnique({ where: { tag } }),
      ]);
      const check = checkCreateAlliance({
        hqLevel: levelOf(state.buildings, 'hq'),
        resources: state.resources,
        isMember: member !== null,
        nameTaken: nameTaken !== null,
        tagTaken: tagTaken !== null,
      });
      if (!check.ok) return refused(409, { error: 'alliance_blocked', reason: check.reason });
      await tx.resources.update({ where: { cityId }, data: subtractResources(state.resources, ALLIANCE.create.cost) });
      const alliance = await tx.alliance.create({ data: { name, nameKey: allianceNameKey(name), tag } });
      await tx.allianceMember.create({ data: { allianceId: alliance.id, playerId, role: 'leader', joinedAt: at, chatReadAt: at } });
      await tx.allianceJoinRequest.deleteMany({ where: { playerId } });
      afterCommit(() => setAllianceRoom(app, playerId, alliance.id));
      return { ok: true, extra: { alliance: { id: alliance.id, name, tag } } };
    });
  });

  // ---------- Reading ----------

  app.get('/api/alliances', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const query = parseInput(allianceSearchQuerySchema, request.query, reply);
    if (!query) return reply;
    const q = query.q ?? '';
    const rows = await prisma.alliance.findMany({
      where: q ? { OR: [{ nameKey: { contains: q.toLowerCase() } }, { tag: { contains: q.toUpperCase() } }] } : {},
      include: { _count: { select: { members: true } }, requests: { where: { playerId: player.id }, select: { id: true } } },
      orderBy: { createdAt: 'asc' },
      take: ALLIANCE.searchLimit,
    });
    return reply.send({
      alliances: rows.map((a) => ({
        id: a.id,
        name: a.name,
        tag: a.tag,
        joinMode: asJoinMode(a.joinMode),
        memberCount: a._count.members,
        requested: a.requests.length > 0,
      })),
    });
  });

  app.get('/api/alliance', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const membership = await membershipOf(prisma, player.id);
    if (!membership) {
      const requests = await prisma.allianceJoinRequest.findMany({
        where: { playerId: player.id },
        include: { alliance: { include: { _count: { select: { members: true } } } } },
      });
      const body: MyAllianceResponse = {
        alliance: null,
        myRequests: requests.map((r) => ({
          id: r.alliance.id,
          name: r.alliance.name,
          tag: r.alliance.tag,
          joinMode: asJoinMode(r.alliance.joinMode),
          memberCount: r.alliance._count.members,
        })),
      };
      return reply.send(body);
    }
    const alliance = await prisma.alliance.findUniqueOrThrow({
      where: { id: membership.allianceId },
      include: {
        members: { include: { player: { include: { city: { select: { zone: true } } } } }, orderBy: { joinedAt: 'asc' } },
        requests: { include: { player: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    const leader = membership.role === 'leader';
    const forts = await prisma.fortress.findMany({ where: { ownerAllianceId: membership.allianceId }, orderBy: { zone: 'asc' } });
    const territories = [];
    for (const fort of forts) {
      const zone = asZone(fort.zone);
      if (!zone) continue;
      const garrisons = await stationedGarrisons(prisma, fort.id);
      territories.push({ zone, fortressId: fort.id, garrisonUnits: garrisons.reduce((sum, g) => sum + unitCount(g.troops), 0) });
    }
    const bonuses = zoneBonuses(await ownedZonesOfAlliance(prisma, membership.allianceId));
    const power = await powerOf(prisma, [...alliance.members.map((m) => m.playerId), ...(leader ? alliance.requests.map((r) => r.playerId) : [])]);
    const body: MyAllianceResponse = {
      alliance: {
        id: alliance.id,
        name: alliance.name,
        tag: alliance.tag,
        joinMode: asJoinMode(alliance.joinMode),
        memberCount: alliance.members.length,
        myRole: membership.role,
        members: alliance.members.map((m) => ({
          playerId: m.playerId,
          username: m.player.username,
          faction: asFaction(m.player.faction),
          isBot: m.player.isBot,
          role: m.role === 'leader' ? 'leader' : 'member',
          power: power.get(m.playerId) ?? 0,
          zone: asZone(m.player.city?.zone),
          joinedAt: m.joinedAt.toISOString(),
        })),
        requests: leader
          ? alliance.requests.map((r) => ({
              id: r.id,
              playerId: r.playerId,
              username: r.player.username,
              faction: asFaction(r.player.faction),
              isBot: r.player.isBot,
              power: power.get(r.playerId) ?? 0,
              createdAt: r.createdAt.toISOString(),
            }))
          : [],
        territories,
        bonuses,
      },
      myRequests: [],
    };
    return reply.send(body);
  });

  // ---------- Joining ----------

  /** Joins an open alliance at once, or files a request for one that needs approval. */
  app.post('/api/alliances/:id/join', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const params = parseInput(idParams, request.params, reply);
    if (!params) return reply;
    return run<{ result: 'joined' | 'requested' }>(reply, player.id, async (tx, at) => {
      const alliance = await tx.alliance.findUnique({ where: { id: params.id }, include: { _count: { select: { members: true } } } });
      if (!alliance) return { ok: false, status: 404, body: { error: 'alliance_not_found' } };
      const [member, existing] = await Promise.all([
        tx.allianceMember.findUnique({ where: { playerId: player.id } }),
        tx.allianceJoinRequest.findUnique({ where: { allianceId_playerId: { allianceId: alliance.id, playerId: player.id } } }),
      ]);
      const check = checkJoin({ isMember: member !== null, memberCount: alliance._count.members, joinMode: asJoinMode(alliance.joinMode), alreadyRequested: existing !== null });
      if (!check.ok) return { ok: false, ...blocked(check.reason) };
      if (check.action === 'request') {
        await tx.allianceJoinRequest.create({ data: { allianceId: alliance.id, playerId: player.id } });
        return { ok: true, value: { result: 'requested' as const }, after: async () => changed(alliance.id, 'requests') };
      }
      await settleCities(tx, [player.id], at, deps.timeScale);
      await tx.allianceMember.create({ data: { allianceId: alliance.id, playerId: player.id, role: 'member', joinedAt: at, chatReadAt: at } });
      await tx.allianceJoinRequest.deleteMany({ where: { playerId: player.id } });
      return {
        ok: true,
        value: { result: 'joined' as const },
        after: async () => {
          await setAllianceRoom(app, player.id, alliance.id);
          changed(alliance.id, 'joined');
        },
      };
    });
  });

  /** Withdraws my request to an alliance. */
  app.delete('/api/alliances/:id/request', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const params = parseInput(idParams, request.params, reply);
    if (!params) return reply;
    const removed = await prisma.allianceJoinRequest.deleteMany({ where: { allianceId: params.id, playerId: player.id } });
    if (removed.count === 0) return sendError(reply, 404, 'request_not_found');
    changed(params.id, 'requests');
    return reply.code(204).send();
  });

  /** Leader: accept or reject a join request. */
  for (const decision of ['accept', 'reject'] as const) {
    app.post(`/api/alliance/requests/:id/${decision}`, async (request, reply) => {
      const player = await requirePlayer(prisma, request, reply);
      if (!player) return reply;
      const params = parseInput(idParams, request.params, reply);
      if (!params) return reply;
      return run(reply, player.id, async (tx, at) => {
        const membership = await membershipOf(tx, player.id);
        const req = await tx.allianceJoinRequest.findUnique({ where: { id: params.id } });
        if (!req || !membership || req.allianceId !== membership.allianceId) {
          if (membership && membership.role !== 'leader') return { ok: false, ...blocked('not_leader') };
          return { ok: false, status: 404, body: { error: 'request_not_found' } };
        }
        const leaderCheck = checkLeader(membership.role);
        if (!leaderCheck.ok) return { ok: false, ...blocked(leaderCheck.reason) };
        if (decision === 'reject') {
          await tx.allianceJoinRequest.delete({ where: { id: req.id } });
          return { ok: true, value: { ok: true }, after: async () => changed(req.allianceId, 'requests', [req.playerId]) };
        }
        const [count, applicantMember] = await Promise.all([
          tx.allianceMember.count({ where: { allianceId: req.allianceId } }),
          tx.allianceMember.findUnique({ where: { playerId: req.playerId } }),
        ]);
        const check = checkAccept({ actorRole: membership.role, memberCount: count, applicantIsMember: applicantMember !== null });
        if (!check.ok) {
          // A player who joined elsewhere in the meantime: the stale request goes away.
          if (check.reason === 'already_member') await tx.allianceJoinRequest.delete({ where: { id: req.id } });
          return { ok: false, ...blocked(check.reason) };
        }
        await settleCities(tx, [req.playerId], at, deps.timeScale);
        await tx.allianceMember.create({ data: { allianceId: req.allianceId, playerId: req.playerId, role: 'member', joinedAt: at, chatReadAt: at } });
        await tx.allianceJoinRequest.deleteMany({ where: { playerId: req.playerId } });
        return {
          ok: true,
          value: { ok: true },
          after: async () => {
            await setAllianceRoom(app, req.playerId, req.allianceId);
            changed(req.allianceId, 'joined');
          },
        };
      });
    });
  }

  // ---------- Leader actions ----------

  app.post('/api/alliance/members/:playerId/kick', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const params = parseInput(playerParams, request.params, reply);
    if (!params) return reply;
    return run(reply, player.id, async (tx, at, out) => {
      const membership = await membershipOf(tx, player.id);
      const target = await membershipOf(tx, params.playerId);
      const check = checkLeaderActionOn({
        actorRole: membership?.role ?? null,
        targetIsMember: !!membership && target?.allianceId === membership.allianceId,
        isSelf: params.playerId === player.id,
      });
      if (!check.ok || !membership) return { ok: false, ...blocked(check.ok ? 'not_member' : check.reason) };
      await beforeLeaving(tx, params.playerId, at, out);
      await tx.allianceMember.delete({ where: { playerId: params.playerId } });
      return {
        ok: true,
        value: { ok: true },
        after: async () => {
          await setAllianceRoom(app, params.playerId, null);
          changed(membership.allianceId, 'kicked', [params.playerId]);
        },
      };
    });
  });

  app.post('/api/alliance/transfer', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const body = parseInput(transferLeadershipRequestSchema, request.body, reply);
    if (!body) return reply;
    return run(reply, player.id, async (tx) => {
      const membership = await membershipOf(tx, player.id);
      const target = await membershipOf(tx, body.playerId);
      const check = checkLeaderActionOn({
        actorRole: membership?.role ?? null,
        targetIsMember: !!membership && target?.allianceId === membership.allianceId,
        isSelf: body.playerId === player.id,
      });
      if (!check.ok || !membership) return { ok: false, ...blocked(check.ok ? 'not_member' : check.reason) };
      await tx.allianceMember.update({ where: { playerId: player.id }, data: { role: 'member' } });
      await tx.allianceMember.update({ where: { playerId: body.playerId }, data: { role: 'leader' } });
      return { ok: true, value: { ok: true }, after: async () => changed(membership.allianceId, 'leader') };
    });
  });

  app.patch('/api/alliance', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const body = parseInput(updateAllianceRequestSchema, request.body, reply);
    if (!body) return reply;
    return run(reply, player.id, async (tx) => {
      const membership = await membershipOf(tx, player.id);
      const check = checkLeader(membership?.role ?? null);
      if (!check.ok || !membership) return { ok: false, ...blocked(check.ok ? 'not_member' : check.reason) };
      await tx.alliance.update({ where: { id: membership.allianceId }, data: { joinMode: body.joinMode } });
      return { ok: true, value: { ok: true }, after: async () => changed(membership.allianceId, 'settings') };
    });
  });

  /**
   * Disbands the alliance: its fortresses turn neutral (NPC garrison back after
   * FORTRESS.npcReturnMs), every garrison goes home, member cities are settled with the old
   * bonuses, and every member is removed (cascade).
   */
  async function disband(tx: Db, allianceId: string, at: Date): Promise<string[]> {
    const members = await memberIdsOf(tx, allianceId);
    for (const fort of await tx.fortress.findMany({ where: { ownerAllianceId: allianceId } })) {
      await setFortressOwner(tx, fort, null, at, marchContext, { npc: 'later' });
    }
    await settleCities(tx, members, at, deps.timeScale);
    await recallGarrisons(tx, { playerIds: members }, at);
    await tx.alliance.delete({ where: { id: allianceId } });
    return members;
  }

  const afterDisband = (allianceId: string, members: string[]) => async () => {
    changed(allianceId, 'disbanded', members);
    for (const id of members) await setAllianceRoom(app, id, null);
  };

  app.post('/api/alliance/leave', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    return run(reply, player.id, async (tx, at, out) => {
      const membership = await membershipOf(tx, player.id);
      const count = membership ? await tx.allianceMember.count({ where: { allianceId: membership.allianceId } }) : 0;
      const check = checkLeave({ role: membership?.role ?? null, memberCount: count });
      if (!check.ok || !membership) return { ok: false, ...blocked(check.ok ? 'not_member' : check.reason) };
      if (check.disband) {
        const members = await disband(tx, membership.allianceId, at);
        return { ok: true, value: { ok: true }, after: afterDisband(membership.allianceId, members) };
      }
      await beforeLeaving(tx, player.id, at, out);
      await tx.allianceMember.delete({ where: { playerId: player.id } });
      return {
        ok: true,
        value: { ok: true },
        after: async () => {
          await setAllianceRoom(app, player.id, null);
          changed(membership.allianceId, 'left', [player.id]);
        },
      };
    });
  });

  app.post('/api/alliance/disband', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    return run(reply, player.id, async (tx, at) => {
      const membership = await membershipOf(tx, player.id);
      const check = checkLeader(membership?.role ?? null);
      if (!check.ok || !membership) return { ok: false, ...blocked(check.ok ? 'not_member' : check.reason) };
      const members = await disband(tx, membership.allianceId, at);
      return { ok: true, value: { ok: true }, after: afterDisband(membership.allianceId, members) };
    });
  });

  // ---------- Chat ----------

  const toMessage = (m: { id: string; playerId: string; text: string; createdAt: Date; player: { username: string; isBot: boolean } }): AllianceMessage => ({
    id: m.id,
    playerId: m.playerId,
    username: m.player.username,
    isBot: m.player.isBot,
    text: m.text,
    createdAt: m.createdAt.toISOString(),
  });

  /** The last ALLIANCE.chat.history messages, oldest first. */
  app.get('/api/alliance/messages', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const membership = await membershipOf(prisma, player.id);
    if (!membership) return reply.code(409).send({ error: 'alliance_blocked', reason: 'not_member' });
    const rows = await prisma.allianceMessage.findMany({
      where: { allianceId: membership.allianceId },
      include: { player: { select: { username: true, isBot: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: ALLIANCE.chat.history,
    });
    return reply.send({ messages: rows.reverse().map(toMessage) });
  });

  /** Marks the alliance chat as read now (the tab badge restarts from here). */
  app.post('/api/alliance/read', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const updated = await prisma.allianceMember.updateMany({ where: { playerId: player.id }, data: { chatReadAt: deps.now() } });
    if (updated.count === 0) return reply.code(409).send({ error: 'alliance_blocked', reason: 'not_member' });
    return reply.code(204).send();
  });

  /** Posts a message (≤ 300 characters, at most one per second per player) and broadcasts it. */
  app.post('/api/alliance/messages', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const body = parseInput(chatMessageRequestSchema, request.body, reply);
    if (!body) return reply;
    const now = deps.now();
    const outcome = await prisma.$transaction(async (tx) => {
      const membership = await membershipOf(tx, player.id);
      if (!membership) return { error: 'not_member' as const };
      const last = await tx.allianceMessage.findFirst({ where: { playerId: player.id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
      if (!canSendChat(last?.createdAt ?? null, now)) return { error: 'rate' as const };
      const row = await tx.allianceMessage.create({
        data: { allianceId: membership.allianceId, playerId: player.id, text: body.text, createdAt: now },
        include: { player: { select: { username: true, isBot: true } } },
      });
      return { allianceId: membership.allianceId, message: toMessage(row) };
    });
    if ('error' in outcome) {
      if (outcome.error === 'rate') return sendError(reply, 429, 'chat_rate_limited');
      return reply.code(409).send({ error: 'alliance_blocked', reason: 'not_member' });
    }
    app.io?.to(allianceRoom(outcome.allianceId)).emit('alliance:message', outcome.message);
    return reply.code(201).send(outcome.message);
  });
}
