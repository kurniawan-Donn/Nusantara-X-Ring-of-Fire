import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cityStateSchema, meResponseSchema, STARTING_RESOURCES, wholeAmounts } from '@nusantarax/shared';
import { createTestContext, registerPlayer, sessionCookieFrom, type TestContext } from '../test/context';

let ctx: TestContext;
let cookie: string;

beforeEach(async () => {
  ctx = await createTestContext();
  ({ cookie } = await registerPlayer(ctx.app, 'Bara_01'));
});
afterEach(async () => {
  await ctx.close();
});

const chooseFaction = (faction: unknown, session: string | undefined = cookie) =>
  ctx.app.inject({
    method: 'POST',
    url: '/api/me/faction',
    headers: session ? { cookie: session } : {},
    payload: { faction },
  });

describe('POST /api/me/faction', () => {
  it('first choice founds the city in Lombok with the GDD starting resources', async () => {
    const response = await chooseFaction('ember_clan');
    expect(response.statusCode).toBe(201);
    const body = meResponseSchema.parse(response.json());
    expect(body.player).toMatchObject({ faction: 'ember_clan', canChangeFaction: true });
    // Placed on a random valid tile in one of the Lombok starting zones.
    expect(['lombok_west', 'lombok_east']).toContain(body.city?.zone);
    expect(body.city?.x).toEqual(expect.any(Number));
    expect(body.city?.y).toEqual(expect.any(Number));
    expect(await ctx.prisma.city.count()).toBe(1);

    const city = cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
    // Elapsed time is a few ms at most, so whole units are still the GDD starting values.
    expect(wholeAmounts(city.resources)).toEqual(STARTING_RESOURCES);
    expect(city.buildings.map((b) => [b.plotId, b.level])).toEqual([
      ['hq', 1],
      ['warehouse', 1],
      ['survivor_lodge', 1],
      ['obsidian_mine_1', 1],
      ['ash_farm_1', 1],
    ]);
    // Phase 11C: 2 survivors, at the level-1 natural limit (nothing scheduled). 11C-2: "Atur ulang
    // otomatis" is on for a new city and plans once at creation, so both work from the start.
    expect(city.survivors).toMatchObject({ total: 2, idle: 0, capacity: 4, naturalCap: 2, nextArrivalAt: null, auto: { reassign: true } });
    expect(city.buildings.reduce((n, b) => n + b.workers, 0)).toBe(2);
  });

  it('allows exactly one free change and keeps the city', async () => {
    const chosen = meResponseSchema.parse((await chooseFaction('ember_clan')).json());

    const same = await chooseFaction('ember_clan');
    expect(same.statusCode).toBe(409);
    expect(same.json()).toEqual({ error: 'faction_unchanged' });

    const changed = await chooseFaction('krakatau_league');
    expect(changed.statusCode).toBe(200);
    const body = meResponseSchema.parse(changed.json());
    expect(body.player).toMatchObject({ faction: 'krakatau_league', canChangeFaction: false });
    expect(body.city?.id).toBe(chosen.city?.id);
    expect(await ctx.prisma.city.count()).toBe(1);

    const again = await chooseFaction('obsidian_order');
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ error: 'faction_change_used' });
    expect((await ctx.prisma.player.findFirstOrThrow()).faction).toBe('krakatau_league');
  });

  it('rejects unknown factions and unauthenticated requests', async () => {
    const invalid = await chooseFaction('pirates');
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({
      error: 'validation_failed',
      issues: [{ path: 'faction', message: 'validation.faction.invalid' }],
    });
    expect((await chooseFaction('ember_clan', '')).statusCode).toBe(401);
  });
});

describe('PATCH /api/me/language', () => {
  it('persists the language so the next login uses it', async () => {
    const response = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/me/language',
      headers: { cookie },
      payload: { language: 'en' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().player.language).toBe('en');

    const login = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'Bara_01', password: 'rahasia123' },
    });
    expect(login.json().player.language).toBe('en');
    expect(sessionCookieFrom(login)).toMatch(/^nx_session=/);
  });

  it('rejects unsupported languages', async () => {
    const response = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/me/language',
      headers: { cookie },
      payload: { language: 'fr' },
    });
    expect(response.statusCode).toBe(400);
  });
});
