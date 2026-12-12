import Fastify, { type FastifyInstance } from 'fastify';
import { generateWorld, type CityUpdatedEvent, type EruptionChangedEvent, type HealthResponse, type IncomingAttack, type InventoryChangedEvent, type Rng, type TilePoint, type World } from '@nusantarax/shared';
import { GAME_VERSION } from './version';
import type { PrismaClient } from './generated/prisma/client';
import { registerSession } from './auth/session';
import { createPasswordHasher, type PasswordHashOptions } from './auth/password';
import { createUpgradeScheduler, type UpgradeScheduler } from './city/scheduler';
import { pingDatabase } from './db';
import { serverMetrics } from './metrics';
import { sendError } from './http';
import { registerAllianceRoutes } from './routes/alliance';
import { registerAuthRoutes } from './routes/auth';
import { registerCityRoutes } from './routes/city';
import { registerSpeedupRoutes } from './routes/speedup';
import { registerDevSurvivorRoutes, registerSurvivorRoutes } from './survivors/routes';
import { registerDevMarketRoutes, registerMarketRoutes } from './market/routes';
import { gameClockOf, gameClockView } from './market/clock';
import { eventsFromCompleted, GameEventBus } from './events/gameEvents';
import { registerDevRoutes } from './routes/dev';
import { registerMeRoutes } from './routes/me';
import { registerMarchRoutes } from './routes/marches';
import { registerMigrationRoutes } from './routes/migration';
import { registerItemRoutes } from './items/routes';
import { registerWorldRoutes } from './routes/world';
import { playerRoom } from './socket';
import { createQuestRefresher, type QuestRefresher } from './quests/refresh';
import { registerDevQuestRoutes, registerQuestRoutes } from './quests/routes';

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
  /**
   * argon2id cost parameters. Tests only (cheap hashes); omitted everywhere else so the
   * library defaults apply.
   */
  passwordHashOptions?: PasswordHashOptions;
  /** Registers /api/dev/* shortcuts. Only ever true when NODE_ENV=development. */
  devTools?: boolean;
  logger?: boolean;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Pushes a city update to every socket of a player (no-op until Socket.IO is attached). */
    notifyPlayer: (playerId: string, event: CityUpdatedEvent) => void;
    /** Pushes newly revealed fog tiles to every socket of a player. */
    notifyFog: (playerId: string, tiles: TilePoint[]) => void;
    /** Pushes the current list of enemy attacks heading for a player's city. */
    notifyIncoming: (playerId: string, attacks: IncomingAttack[]) => void;
    /** Broadcasts a Ring of Fire stage change to every connected socket. */
    notifyEruption: (event: EruptionChangedEvent) => void;
    /** Pushes an inventory change (items added or used) to every socket of a player (Phase 11B-1). */
    notifyInventory: (playerId: string, event: InventoryChangedEvent) => void;
    /** Upgrade completion job; started by index.ts, driven manually in tests. */
    scheduler: UpgradeScheduler;
    /** Phase 11C: in-process game events for 11E (emitted after commit, not stored). */
    gameEvents: GameEventBus;
    /** Phase 11E: debounced quest re-evaluation per player (triggers only; progress comes from stored data). */
    questRefresh: QuestRefresher;
  }
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: deps.logger ?? false });
  const checkDb = deps.checkDb ?? (() => pingDatabase(deps.prisma));
  const now = deps.now ?? (() => new Date());
  const world = deps.world ?? generateWorld();
  const rng = deps.rng ?? Math.random;

  await registerSession(app, { jwtSecret: deps.jwtSecret, secureCookies: deps.secureCookies ?? false });

  app.decorate('gameEvents', new GameEventBus());
  app.decorate(
    'questRefresh',
    createQuestRefresher({ prisma: deps.prisma, now, timeScale: deps.timeScale, emit: (playerId, event) => app.io?.to(playerRoom(playerId)).emit('quests:changed', event), log: app.log }),
  );
  // Every game event (and every city push below) only schedules a quest check for that player.
  app.gameEvents.on((event) => app.questRefresh.schedule(event.playerId));
  app.addHook('onClose', async () => app.questRefresh.stop());
  app.decorate('notifyPlayer', (playerId: string, event: CityUpdatedEvent) => {
    app.io?.to(playerRoom(playerId)).emit('city:updated', event);
    app.questRefresh.schedule(playerId);
    // Every city:updated push passes here (requests and scheduler), after the commit.
    for (const e of eventsFromCompleted(playerId, event.completed)) app.gameEvents.emit(e);
  });
  app.decorate('notifyFog', (playerId: string, tiles: TilePoint[]) => {
    app.io?.to(playerRoom(playerId)).emit('world:fog', { tiles: tiles.map((t) => [t.x, t.y] as [number, number]) });
  });
  app.decorate('notifyIncoming', (playerId: string, attacks: IncomingAttack[]) => {
    app.io?.to(playerRoom(playerId)).emit('attack:incoming', { attacks });
  });
  app.decorate('notifyEruption', (event: EruptionChangedEvent) => {
    app.io?.emit('eruption:changed', event);
  });
  app.decorate('notifyInventory', (playerId: string, event: InventoryChangedEvent) => {
    app.io?.to(playerRoom(playerId)).emit('inventory:changed', event);
  });
  app.decorate(
    'scheduler',
    createUpgradeScheduler({
      prisma: deps.prisma,
      timeScale: deps.timeScale,
      now,
      world,
      rng,
      notify: (playerId, event) => app.notifyPlayer(playerId, event),
      notifyFog: (playerId, tiles) => app.notifyFog(playerId, tiles),
      notifyIncoming: (playerId, attacks) => app.notifyIncoming(playerId, attacks),
      notifyEruption: (event) => app.notifyEruption(event),
      notifyInventory: (playerId, event) => app.notifyInventory(playerId, event),
      log: app.log,
    }),
  );
  app.addHook('onClose', async () => app.scheduler.stop());

  app.addHook('onRequest', async (request) => {
    if (request.url.startsWith('/api/')) serverMetrics.recordRequest();
  });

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
    const clock = dbOk ? await gameClockOf(deps.prisma, now(), deps.timeScale).catch(() => null) : null;
    const body: HealthResponse = {
      status: dbOk ? 'ok' : 'degraded',
      db: dbOk ? 'ok' : 'error',
      timeScale: deps.timeScale,
      serverTime: new Date().toISOString(),
      version: GAME_VERSION,
      ...(clock ? { gameClock: gameClockView(clock) } : {}),
    };
    return reply.code(dbOk ? 200 : 503).send(body);
  });

  const passwords = createPasswordHasher(deps.passwordHashOptions);
  registerAuthRoutes(app, deps.prisma, passwords);
  registerMeRoutes(app, { prisma: deps.prisma, now, world, rng });
  registerWorldRoutes(app, { prisma: deps.prisma, world, timeScale: deps.timeScale, now, rng });
  const cityDeps = { prisma: deps.prisma, timeScale: deps.timeScale, now, world, rng };
  registerCityRoutes(app, cityDeps);
  registerSpeedupRoutes(app, cityDeps);
  registerMarchRoutes(app, cityDeps);
  registerAllianceRoutes(app, cityDeps);
  registerMigrationRoutes(app, cityDeps);
  registerItemRoutes(app, cityDeps);
  registerSurvivorRoutes(app, cityDeps);
  registerMarketRoutes(app, cityDeps);
  registerQuestRoutes(app, cityDeps);
  if (deps.devTools) {
    registerDevRoutes(app, { ...cityDeps, passwords });
    registerDevSurvivorRoutes(app, cityDeps);
    registerDevMarketRoutes(app, cityDeps);
    registerDevQuestRoutes(app, cityDeps);
    app.log.warn('Developer endpoints enabled under /api/dev (NODE_ENV=development)');
  }

  return app;
}
