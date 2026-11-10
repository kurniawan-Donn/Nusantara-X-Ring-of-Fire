import { beforeAll } from 'vitest';
import { generateWorld } from '@nusantarax/shared';
import { createTestContext } from './context';

/**
 * Per test file (setup file): pay the one-time costs before the first test starts — loading the
 * module graph and the Prisma client, generating the world, building an app — so they count
 * against the hook timeout instead of the first test's 5-second budget.
 */
beforeAll(async () => {
  generateWorld();
  const ctx = await createTestContext({}, { seededWorld: true });
  await ctx.app.inject({ method: 'GET', url: '/health' });
  await ctx.close();
});
