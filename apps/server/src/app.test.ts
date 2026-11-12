import { readFileSync } from 'node:fs';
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

  it('reports the game version from the root package.json', async () => {
    ctx = await createTestContext({});
    const { version } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
    const response = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(healthResponseSchema.parse(response.json()).version).toBe(version);
    expect(version).toMatch(/^\d+\.\d+\.\d+/);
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
