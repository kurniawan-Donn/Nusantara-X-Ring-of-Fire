import { GRANT_KEYS, STARTER_PACK } from '@nusantarax/shared';
import { grantItems } from '../items/store';
import type { FastifyInstance } from 'fastify';
import {
  chooseFactionRequestSchema,
  updateLanguageRequestSchema,
  STARTING_RESOURCES,
  STARTING_ZONE,
  type Rng,
  type World,
} from '@nusantarax/shared';
import { newCityLayout } from '../city/layout';
import { planNewCity } from '../survivors/store';
import { startQuestsForNewCity } from '../quests/engine';
import { Prisma, type PrismaClient } from '../generated/prisma/client';
import { requirePlayer } from '../auth/session';
import { parseInput, sendError } from '../http';
import { ME_INCLUDE, toMeResponse } from '../players/view';
import { placeCity } from '../world/cities';

/** Placement can collide with a concurrent one on the unique (x, y) index; then it is simply retried. */
const PLACEMENT_ATTEMPTS = 3;

type FactionOutcome = 'chosen' | 'changed' | 'faction_change_used' | 'faction_unchanged';

export interface MeRouteDeps {
  prisma: PrismaClient;
  now: () => Date;
  world: World;
  rng: Rng;
}

export function registerMeRoutes(app: FastifyInstance, deps: MeRouteDeps): void {
  const { prisma, now, world, rng } = deps;

  app.get('/api/me', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const full = await prisma.player.findUniqueOrThrow({ where: { id: player.id }, include: ME_INCLUDE });
    return reply.send(toMeResponse(full));
  });

  /**
   * First call: sets the faction, founds the city with starting resources and places it on the
   * world map (random valid tile in Lombok, fog cleared around it).
   * Later call: the single free faction change (city is kept).
   */
  app.post('/api/me/faction', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const body = parseInput(chooseFactionRequestSchema, request.body, reply);
    if (!body) return reply;

    const choose = () => prisma.$transaction(async (tx): Promise<FactionOutcome> => {
      // Re-read inside the transaction so concurrent requests cannot both "choose" or both "change".
      const current = await tx.player.findUniqueOrThrow({ where: { id: player.id } });

      if (current.faction === null) {
        await tx.player.update({ where: { id: current.id }, data: { faction: body.faction } });
        const city = await tx.city.create({
          data: {
            playerId: current.id,
            zone: STARTING_ZONE,
            resources: { create: { ...STARTING_RESOURCES, lastUpdatedAt: now() } },
            ...newCityLayout(now()),
          },
        });
        // Phase 11C-2: "Atur ulang otomatis" is on for new cities: the starting survivors start working now.
        await planNewCity(tx, city.id);
        // Phase 11E: Chapter 1 opens with the new city.
        await startQuestsForNewCity(tx, current.id, now());
        if (!(await placeCity(tx, city.id, world, rng))) {
          // Starting zones full: the city stays unplaced; the next world sync places it.
          app.log.warn({ cityId: city.id }, 'no free tile in the starting zones; city left unplaced');
        }
        // Starter pack (Phase 11B-1): once per account (idempotency key), with the new city.
        await grantItems(tx, current.id, STARTER_PACK, 'starter_pack', now(), { idempotencyKey: GRANT_KEYS.starterPack });
        return 'chosen';
      }
      if (current.factionChangeUsed) return 'faction_change_used';
      if (current.faction === body.faction) return 'faction_unchanged';

      await tx.player.update({
        where: { id: current.id },
        data: { faction: body.faction, factionChangeUsed: true },
      });
      return 'changed';
    });

    let outcome: FactionOutcome | undefined;
    for (let attempt = 1; outcome === undefined; attempt++) {
      try {
        outcome = await choose();
      } catch (error) {
        const collision = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!collision || attempt >= PLACEMENT_ATTEMPTS) throw error;
      }
    }

    if (outcome === 'faction_change_used' || outcome === 'faction_unchanged') {
      return sendError(reply, 409, outcome);
    }
    const full = await prisma.player.findUniqueOrThrow({ where: { id: player.id }, include: ME_INCLUDE });
    return reply.code(outcome === 'chosen' ? 201 : 200).send(toMeResponse(full));
  });

  app.patch('/api/me/language', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const body = parseInput(updateLanguageRequestSchema, request.body, reply);
    if (!body) return reply;

    const full = await prisma.player.update({
      where: { id: player.id },
      data: { language: body.language },
      include: ME_INCLUDE,
    });
    return reply.send(toMeResponse(full));
  });
}
