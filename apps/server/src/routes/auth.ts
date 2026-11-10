import type { FastifyInstance } from 'fastify';
import { loginRequestSchema, registerRequestSchema, usernameKey, DEFAULT_LANGUAGE } from '@nusantarax/shared';
import { Prisma, type PrismaClient } from '../generated/prisma/client';
import type { PasswordHasher } from '../auth/password';
import { clearSessionCookie, getSessionPlayer, setSessionCookie } from '../auth/session';
import { parseInput, sendError } from '../http';
import { ME_INCLUDE, toMeResponse } from '../players/view';
import { playerRoom } from '../socket';

export function registerAuthRoutes(app: FastifyInstance, prisma: PrismaClient, passwords: PasswordHasher): void {
  app.post('/api/auth/register', async (request, reply) => {
    const body = parseInput(registerRequestSchema, request.body, reply);
    if (!body) return reply;

    const key = usernameKey(body.username);
    if (await prisma.player.findUnique({ where: { usernameKey: key }, select: { id: true } })) {
      return sendError(reply, 409, 'username_taken');
    }

    try {
      const player = await prisma.player.create({
        data: {
          username: body.username,
          usernameKey: key,
          passwordHash: await passwords.hash(body.password),
          language: body.language ?? DEFAULT_LANGUAGE,
        },
        include: ME_INCLUDE,
      });
      setSessionCookie(app, reply, player);
      return reply.code(201).send(toMeResponse(player));
    } catch (error) {
      // Lost a race with a concurrent registration of the same name.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return sendError(reply, 409, 'username_taken');
      }
      throw error;
    }
  });

  app.post('/api/auth/login', async (request, reply) => {
    const body = parseInput(loginRequestSchema, request.body, reply);
    if (!body) return reply;

    const player = await prisma.player.findUnique({
      where: { usernameKey: usernameKey(body.username) },
      include: ME_INCLUDE,
    });
    const valid = player
      ? await passwords.verify(player.passwordHash, body.password)
      : await passwords.verifyAgainstDummy(body.password);
    if (!player || !valid) return sendError(reply, 401, 'invalid_credentials');

    setSessionCookie(app, reply, player);
    return reply.send(toMeResponse(player));
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const player = await getSessionPlayer(prisma, request);
    if (player) {
      // Revokes every token issued so far for this player (all devices).
      await prisma.player.update({ where: { id: player.id }, data: { tokenVersion: { increment: 1 } } });
      app.io?.in(playerRoom(player.id)).disconnectSockets(true);
    }
    clearSessionCookie(app, reply);
    return reply.code(204).send();
  });
}
