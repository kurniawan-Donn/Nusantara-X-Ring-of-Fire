import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyJwt from '@fastify/jwt';
import type { Player, PrismaClient } from '../generated/prisma/client';
import { sendError } from '../http';

export const SESSION_COOKIE = 'nx_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

/** JWT payload. `tv` must equal Player.tokenVersion, so bumping the version revokes the token. */
export interface SessionPayload {
  sub: string;
  tv: number;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: SessionPayload;
    user: SessionPayload;
  }
}

export interface SessionOptions {
  jwtSecret: string;
  /** Mark the cookie Secure (production, served over HTTPS). */
  secureCookies: boolean;
}

export async function registerSession(app: FastifyInstance, options: SessionOptions): Promise<void> {
  await app.register(fastifyCookie);
  await app.register(fastifyJwt, {
    secret: options.jwtSecret,
    cookie: { cookieName: SESSION_COOKIE, signed: false },
    sign: { expiresIn: SESSION_TTL_SECONDS },
  });
  app.decorate('sessionCookieSecure', options.secureCookies);
}

declare module 'fastify' {
  interface FastifyInstance {
    sessionCookieSecure: boolean;
  }
}

export function setSessionCookie(app: FastifyInstance, reply: FastifyReply, player: Pick<Player, 'id' | 'tokenVersion'>) {
  const token = app.jwt.sign({ sub: player.id, tv: player.tokenVersion });
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: app.sessionCookieSecure,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(app: FastifyInstance, reply: FastifyReply) {
  reply.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure: app.sessionCookieSecure, path: '/' });
}

/** Returns the player only if the payload's token version is still current. */
async function playerForPayload(prisma: PrismaClient, payload: SessionPayload): Promise<Player | null> {
  if (typeof payload.sub !== 'string' || typeof payload.tv !== 'number') return null;
  const player = await prisma.player.findUnique({ where: { id: payload.sub } });
  return player && player.tokenVersion === payload.tv ? player : null;
}

/** Resolves the session player from the request cookie, or null (no cookie, bad/expired token, revoked). */
export async function getSessionPlayer(prisma: PrismaClient, request: FastifyRequest): Promise<Player | null> {
  try {
    const payload = await request.jwtVerify<SessionPayload>({ onlyCookie: true });
    return await playerForPayload(prisma, payload);
  } catch {
    return null;
  }
}

/** Like getSessionPlayer, but replies 401 `unauthorized` when there is no valid session. */
export async function requirePlayer(
  prisma: PrismaClient,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<Player | null> {
  const player = await getSessionPlayer(prisma, request);
  if (!player) {
    void sendError(reply, 401, 'unauthorized');
    return null;
  }
  return player;
}

/** Verifies a raw Cookie header (Socket.IO handshake). Returns the player id or null. */
export async function verifyCookieHeader(
  app: FastifyInstance,
  prisma: PrismaClient,
  cookieHeader: string | undefined,
): Promise<string | null> {
  if (!cookieHeader) return null;
  const token = app.parseCookie(cookieHeader)[SESSION_COOKIE];
  if (!token) return null;
  try {
    const payload = app.jwt.verify<SessionPayload>(token);
    const player = await playerForPayload(prisma, payload);
    return player?.id ?? null;
  } catch {
    return null;
  }
}
