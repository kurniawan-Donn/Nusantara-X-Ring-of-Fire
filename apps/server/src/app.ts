import Fastify, { type FastifyInstance } from 'fastify';
import { generateWorld, type CityUpdatedEvent, type HealthResponse, type Rng, type World } from '@nusantarax/shared';
import type { PrismaClient } from './generated/prisma/client';
import { registerSession } from './auth/session';
import { createUpgradeScheduler, type UpgradeScheduler } from './city/scheduler';
import { pingDatabase } from './db';
import { sendError } from './http';
import { registerAuthRoutes } from './routes/auth';
import { registerCityRoutes } from './routes/city';
import { registerDevRoutes } from './routes/dev';
import { registerMeRoutes } from './routes/me';
import { registerWorldRoutes } from './routes/world';
import { playerRoom } from './socket';

export interface AppDeps {
  prisma: PrismaClient;
  timeScale: number;
  jwtSecret: string;
  /** Secure cookies (production behind HTTPS). */
  secureCookies?: boolean;
  /** Override the database health check (tests). Defaults to SELECT 1. */
  checkDb?: () => Promise<boolean>;
  /** Server clock; injectable so tests can move time. */
  now?: () => Date;
  /** Static world map (default: generated from the configured seed). */
  world?: World;
  /** Randomness for city placement (default Math.random); injectable for tests. */
  rng?: Rng;
  /** Registers /api/dev/* shortcuts. Only ever true when NODE_ENV=development. */
  devTools?: boolean;
  logger?: boolean;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Pushes a city update to every socket of a player (no-op until Socket.IO is attached). */
    notifyPlayer: (playerId: string, event: CityUpdatedEvent) => void;
    /** Upgrade completion job; started by index.ts, driven manually in tests. */
    scheduler: UpgradeScheduler;
  }
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: deps.logger ?? false });
  const checkDb = deps.checkDb ?? (() => pingDatabase(deps.prisma));
  const now = deps.now ?? (() => new Date());
  const world = deps.world ?? generateWorld();
  const rng = deps.rng ?? Math.random;

  await registerSession(app, { jwtSecret: deps.jwtSecret, secureCookies: deps.secureCookies ?? false });

  app.decorate('notifyPlayer', (playerId: string, event: CityUpdatedEvent) => {
    app.io?.to(playerRoom(playerId)).emit('city:updated', event);
  });
  app.decorate(
    'scheduler',
    createUpgradeScheduler({
      prisma: deps.prisma,
      timeScale: deps.timeScale,
      now,
      notify: (playerId, event) => app.notifyPlayer(playerId, event),
      log: app.log,
    }),
  );
  app.addHook('onClose', async () => app.scheduler.stop());

  app.setErrorHandler((error: { statusCode?: number }, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status === 400 || status === 415) return sendError(reply, 400, 'validation_failed');
    if (status < 500) return sendError(reply, status, 'validation_failed');
    request.log.error({ err: error }, 'unhandled error');
    return sendError(reply, 500, 'internal');
  });

  app.get('/health', async (_request, reply) => {
    const dbOk = await checkDb().catch((error: unknown) => {
      app.log.error({ err: error }, 'database health check failed');
      return false;
    });
    const body: HealthResponse = {
      status: dbOk ? 'ok' : 'degraded',
      db: dbOk ? 'ok' : 'error',
      timeScale: deps.timeScale,
      serverTime: new Date().toISOString(),
    };
    return reply.code(dbOk ? 200 : 503).send(body);
  });

  registerAuthRoutes(app, deps.prisma);
  registerMeRoutes(app, { prisma: deps.prisma, now, world, rng });
  registerWorldRoutes(app, { prisma: deps.prisma, world });
  registerCityRoutes(app, { prisma: deps.prisma, timeScale: deps.timeScale, now });
  if (deps.devTools) {
    registerDevRoutes(app, { prisma: deps.prisma, timeScale: deps.timeScale, now });
    app.log.warn('Developer endpoints enabled under /api/dev (NODE_ENV=development)');
  }

  return app;
}
