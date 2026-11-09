import { afterEach, describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@nusantarax/shared';
import { createTestContext, type TestContext } from './test/context';

let ctx: TestContext | undefined;
afterEach(async () => {
  await ctx?.close();
  ctx = undefined;
});

describe('GET /health', () => {
  it('reports ok and the time scale when the database is reachable', async () => {
    ctx = await createTestContext({ timeScale: 60 });
    const response = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    expect(healthResponseSchema.parse(response.json())).toMatchObject({ status: 'ok', db: 'ok', timeScale: 60 });
  });

  it('reports degraded with 503 when the database check fails', async () => {
    ctx = await createTestContext({
      checkDb: async () => {
        throw new Error('db down');
      },
    });
    const response = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ status: 'degraded', db: 'error' });
  });
});
