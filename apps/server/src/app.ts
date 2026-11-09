import Fastify, { type FastifyInstance } from 'fastify';
import type { HealthResponse } from '@nusantarax/shared';

export interface AppDeps {
  timeScale: number;
  /** Resolves true when the database is reachable. */
  checkDb: () => Promise<boolean>;
  logger?: boolean;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const app = Fastify({ logger: deps.logger ?? false });

  app.get('/health', async (_request, reply) => {
    const dbOk = await deps.checkDb().catch((error: unknown) => {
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

  return app;
}
