import Fastify, { type FastifyInstance } from 'fastify';
import type { HealthResponse } from '@nusantarax/shared';
import type { PrismaClient } from './generated/prisma/client';
import { registerSession } from './auth/session';
import { pingDatabase } from './db';
import { sendError } from './http';
import { registerAuthRoutes } from './routes/auth';
import { registerMeRoutes } from './routes/me';

export interface AppDeps {
  prisma: PrismaClient;
  timeScale: number;
  jwtSecret: string;
  /** Secure cookies (production behind HTTPS). */
  secureCookies?: boolean;
  /** Override the database health check (tests). Defaults to SELECT 1. */
  checkDb?: () => Promise<boolean>;
  logger?: boolean;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: deps.logger ?? false });
  const checkDb = deps.checkDb ?? (() => pingDatabase(deps.prisma));

  await registerSession(app, { jwtSecret: deps.jwtSecret, secureCookies: deps.secureCookies ?? false });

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
  registerMeRoutes(app, deps.prisma);

  return app;
}
