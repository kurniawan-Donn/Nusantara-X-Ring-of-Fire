import type { FastifyInstance } from 'fastify';
import { addResources, devResourcesRequestSchema, devWoundedRequestSchema } from '@nusantarax/shared';
import { addWounded } from '../city/military';
import { parseInput } from '../http';
import { createCityHandler, type CityRouteDeps } from './cityMutation';

/**
 * Developer shortcuts. Registered ONLY when NODE_ENV=development (see buildApp `devTools`);
 * in any other mode these paths simply do not exist (404).
 */
export function registerDevRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);

  /** Adds wounded through the same hospital rules battles will use. Response: { city, died }. */
  app.post('/api/dev/wounded', async (request, reply) => {
    const body = parseInput(devWoundedRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId }) => {
      const { died } = await addWounded(tx, cityId, [body]);
      return { ok: true, extra: { died } };
    });
  });

  /** Adds resources; may exceed warehouse capacity. */
  app.post('/api/dev/resources', async (request, reply) => {
    const body = parseInput(devResourcesRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId, state }) => {
      await tx.resources.update({ where: { cityId }, data: addResources(state.resources, body) });
      return { ok: true };
    });
  });
}
