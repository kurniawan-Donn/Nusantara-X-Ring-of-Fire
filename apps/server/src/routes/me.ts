import type { FastifyInstance } from 'fastify';
import {
  BUILDING_KEYS,
  BUILDINGS,
  chooseFactionRequestSchema,
  updateLanguageRequestSchema,
  STARTING_RESOURCES,
  STARTING_ZONE,
} from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { requirePlayer } from '../auth/session';
import { parseInput, sendError } from '../http';
import { ME_INCLUDE, toMeResponse } from '../players/view';

type FactionOutcome = 'chosen' | 'changed' | 'faction_change_used' | 'faction_unchanged';

export function registerMeRoutes(app: FastifyInstance, prisma: PrismaClient, now: () => Date): void {
  app.get('/api/me', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const full = await prisma.player.findUniqueOrThrow({ where: { id: player.id }, include: ME_INCLUDE });
    return reply.send(toMeResponse(full));
  });

  /**
   * First call: sets the faction and founds the city with starting resources.
   * Later call: the single free faction change (city is kept).
   */
  app.post('/api/me/faction', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const body = parseInput(chooseFactionRequestSchema, request.body, reply);
    if (!body) return reply;

    const outcome = await prisma.$transaction(async (tx): Promise<FactionOutcome> => {
      // Re-read inside the transaction so concurrent requests cannot both "choose" or both "change".
      const current = await tx.player.findUniqueOrThrow({ where: { id: player.id } });

      if (current.faction === null) {
        await tx.player.update({ where: { id: current.id }, data: { faction: body.faction } });
        await tx.city.create({
          data: {
            playerId: current.id,
            zone: STARTING_ZONE,
            resources: { create: { ...STARTING_RESOURCES, lastUpdatedAt: now() } },
            buildings: {
              create: BUILDING_KEYS.map((key) => ({ key, level: BUILDINGS[key].startingLevel })),
            },
          },
        });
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
