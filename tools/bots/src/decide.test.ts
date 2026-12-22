import { describe, expect, it } from 'vitest';
import { pickSuggestion, recommendUpgrades, campAttackStaminaCost, campGarrison, armyPower, createRng, eruptionAreaTiles, eruptionTimeline, generateWorld, isPassableAt, isValidMaterialSpot, zoneAt, plotsOfType, type BuildingKey, type CityState, type WorldResponse } from '@nusantarax/shared';
import {
  chooseChest,
  msUntilFreeFinish,
  chooseAutoSettings,
  chooseBuilderUpgrade,
  chooseLodgeUpgrade,
  chooseMarketUpgrade,
  chooseMissingProduction,
  chooseTrade,
  spendableAfterHqReserve,
  chooseFreeFinish,
  chooseHqSpeedup,
  choosePack,
  chooseCamp,
  staminaNow,
  chooseFortressTarget,
  chooseGather,
  chooseHealing,
  chooseMaterialRaid,
  choosePlayerTarget,
  chooseTraining,
  chooseUpgrade,
  nextChoiceNeedsWarehouse,
  eruptionStageNow,
  isEruptionDanger,
  precheckMarch,
  UPGRADE_PRIORITY,
  chooseClaim,
  questTrainingNeed,
} from './decide';

const world = generateWorld();
const rich = { food: 1e6, obsidian: 1e6, sulfur: 1e6, geothermal: 1e6 };
const poor = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };

/** One instance per type on plot #1 (Phase 11A-1). */
function buildings(levels: Partial<Record<BuildingKey, number>>): CityState['buildings'] {
  return (Object.entries(levels) as [BuildingKey, number][])
    .filter(([, level]) => level > 0)
    .map(([key, level]) => ({ id: `b-${key}`, plotId: plotsOfType(key)[0]?.id ?? key, key, level, workers: 0 }));
}

function city(over: Partial<CityState> = {}): CityState {
  return {
    cityId: 'c',
    faction: 'ember_clan',
    buildings: buildings({ hq: 3, ash_farm: 1, obsidian_mine: 1, warehouse: 1, barracks: 2, field_hospital: 1 }),
    resources: rich,
    resourcesAt: new Date().toISOString(),
    productionPerHour: poor,
    capacity: 1e7,
    protectedAmount: 0,
    queues: [],
    secondQueueUnlocked: false,
    troops: [],
    trainingQueue: null,
    healingQueue: null,
    hospital: { capacity: 200, used: 0 },
    marches: [],
    unreadReports: 0,
    shieldUntil: null,
    stamina: { value: 120, at: new Date().toISOString(), max: 120, regenPerHour: 12 },
    survivors: { total: 2, idle: 2, capacity: 4, naturalCap: 2, nextArrivalAt: null, idleBuildBonus: 0.02, auto: { priority: 'scarcest', reserveIdle: 0, reassign: false } },
    market: { level: 0, quotaValue: 0, usedValue: 0, gameDay: 0, resetsAt: new Date().toISOString(), recent: [] },
    incomingAttacks: [],
    zone: 'sumbawa_west',
    migrationUsed: true,
    territoryBonuses: { gather: {}, production: 1, marchSpeed: 1 },
    alliance: null,
    eruption: { stage: 'idle', stageEndsAt: null, nextWarningAt: null, cycles: [], center: { x: 113, y: 12 }, radius: 12, cityInArea: false },
    timeScale: 10,
    serverTime: new Date().toISOString(),
    ...over,
  };
}

function data(over: Partial<WorldResponse> = {}): WorldResponse {
  return {
    seed: world.seed,
    generatorVersion: world.generatorVersion,
    width: world.width,
    height: world.height,
    fog: '',
    myCity: { x: 80, y: 40 },
    cities: [],
    resourceNodes: [],
    fortresses: [],
    camps: [],
    territories: [],
    marches: [],
    ...over,
  };
}

describe('bot decisions use the shared rules', () => {
  it('upgrades by priority, skipping what checkUpgrade/checkBuild refuse (busy queue, money, HQ cap)', () => {
    expect(chooseUpgrade(city(), rich, UPGRADE_PRIORITY.builder)).toEqual({ kind: 'upgrade', key: 'hq', buildingId: 'b-hq' });
    const queue = { slot: 1, buildingId: 'b-hq', plotId: 'hq', buildingKey: 'hq' as const, toLevel: 4, startsAt: '', endsAt: '', speedupMs: 0 };
    expect(chooseUpgrade(city({ queues: [queue] }), rich, UPGRADE_PRIORITY.builder)).toBeNull();
    // Phase 11B-2: with the second slot open, the next pick goes there (never the HQ again).
    expect(chooseUpgrade(city({ queues: [queue], secondQueueUnlocked: true }), rich, UPGRADE_PRIORITY.builder)).toMatchObject({ key: 'ash_farm' });
    expect(chooseUpgrade(city(), poor, UPGRADE_PRIORITY.builder)).toBeNull();
  });

  it('raises the Warehouse when the next choice costs more than it can hold (Phase 11B-1b)', () => {
    // HQ 9 → 10 costs 92,790 Food: Warehouse lv3 (22,500) is too small, lv7 is needed.
    const small = city({ buildings: buildings({ hq: 9, ash_farm: 9, warehouse: 3 }) });
    const some = { food: 30_000, obsidian: 30_000, sulfur: 30_000, geothermal: 30_000 };
    expect(nextChoiceNeedsWarehouse(small, some, ['hq'])).toBe(true);
    expect(chooseUpgrade(small, some, ['hq', 'ash_farm'])).toEqual({ kind: 'upgrade', key: 'warehouse', buildingId: 'b-warehouse' });
    // Big enough Warehouse: plain saving for the HQ, so the usual fallback applies.
    const big = city({ buildings: buildings({ hq: 9, ash_farm: 9, warehouse: 7 }) });
    expect(nextChoiceNeedsWarehouse(big, some, ['hq'])).toBe(false);
    expect(chooseUpgrade(big, some, ['hq', 'warehouse'])).toEqual({ kind: 'upgrade', key: 'warehouse', buildingId: 'b-warehouse' });
    expect(chooseUpgrade(big, some, ['hq'], ['hq'])).toBeNull();
    // Affordable next choice: never detoured.
    expect(chooseUpgrade(small, rich, ['hq'])).toEqual({ kind: 'upgrade', key: 'hq', buildingId: 'b-hq' });
  });

  it('builds a new farm plot before raising the existing farm (Food first, Phase 11A-1)', () => {
    const max = city({ buildings: buildings({ hq: 10, ash_farm: 1, obsidian_mine: 1, warehouse: 1, barracks: 2 }) });
    expect(chooseUpgrade(max, rich, ['ash_farm'])).toEqual({ kind: 'build', key: 'ash_farm', plotId: 'ash_farm_2' });
    // Every open farm plot built: the lowest instance is raised.
    const full = city({ buildings: [...buildings({ hq: 3, obsidian_mine: 1, warehouse: 1 }), ...[3, 1, 2].map((level, i) => ({ id: `f${i + 1}`, plotId: `ash_farm_${i + 1}`, key: 'ash_farm' as const, level, workers: 0 }))] });
    expect(chooseUpgrade(full, rich, ['ash_farm'])).toEqual({ kind: 'upgrade', key: 'ash_farm', buildingId: 'f2' });
    // Builder picks the farm right after the HQ; with the HQ capped it builds farm #2.
    expect(chooseUpgrade(city(), rich, UPGRADE_PRIORITY.builder.filter((k) => k !== 'hq'))).toEqual({ kind: 'build', key: 'ash_farm', plotId: 'ash_farm_2' });
    // Production only (gatherer list): warehouse when no farm action is possible.
    expect(chooseUpgrade(city({ buildings: buildings({ hq: 1, ash_farm: 1, warehouse: 1 }) }), rich, UPGRADE_PRIORITY.gatherer, ['warehouse'])).toBeNull();
  });

  it('trains the largest affordable batch at the best unlocked tier; nothing without barracks', () => {
    expect(chooseTraining(city(), rich, 'infantry')).toEqual({ unitType: 'infantry', tier: 1, count: 100 });
    expect(chooseTraining(city({ buildings: buildings({ hq: 4, barracks: 4 }) }), rich, 'vehicle')).toMatchObject({ tier: 2, count: 200 });
    expect(chooseTraining(city({ buildings: buildings({ hq: 4 }) }), rich, 'infantry')).toBeNull();
    expect(chooseTraining(city(), { food: 300, obsidian: 200, sulfur: 0, geothermal: 0 }, 'infantry')).toEqual({ unitType: 'infantry', tier: 1, count: 6 });
    expect(chooseTraining(city(), poor, 'infantry')).toBeNull();
  });

  it('heals all wounded when affordable, else a share', () => {
    const wounded = city({ troops: [{ unitType: 'infantry', tier: 1, count: 0, wounded: 80 }] });
    expect(chooseHealing(wounded, rich)).toEqual([{ unitType: 'infantry', tier: 1, count: 80 }]);
    expect(chooseHealing(wounded, { food: 700, obsidian: 500, sulfur: 0, geothermal: 0 })).toEqual([{ unitType: 'infantry', tier: 1, count: 40 }]);
    expect(chooseHealing(city(), rich)).toBeNull();
  });

  it('gathers at the nearest free point with enough carry', () => {
    const node = (x: number, occupied = false) => ({
      id: `n${x}`,
      x,
      y: 40,
      resource: 'food' as const,
      level: 3,
      amount: 500,
      maxAmount: 500,
      occupiedBy: occupied ? { username: 'a', isBot: true, isMine: false, isAlly: false, gathering: true } : null,
      material: null,
    });
    const c = city({ troops: [{ unitType: 'infantry', tier: 1, count: 200, wounded: 0 }] });
    const plan = chooseGather(data({ resourceNodes: [node(90), node(82, true), node(85)] }), c, null)!;
    expect(plan.node.x).toBe(85);
    expect(plan.troops).toEqual([{ unitType: 'infantry', tier: 1, count: 200 }]);
    expect(chooseGather(data({ resourceNodes: [node(82, true)] }), c, null)).toBeNull();
  });

  it('never picks a camp whose stamina cost it does not have (Phase 11B-1c)', () => {
    const camps = [1, 3].map((level) => ({ id: `c${level}`, x: 80 + level, y: 40, zone: 'sumbawa_west' as const, level }));
    const send = [{ unitType: 'infantry' as const, tier: 1 as const, count: 300 }];
    // Enough for level 1 only → level 1; enough for neither → none.
    expect(chooseCamp(data({ camps }), send, 0.6, campAttackStaminaCost(3) - 1)?.level).toBe(1);
    expect(chooseCamp(data({ camps }), send, 0.6, campAttackStaminaCost(1) - 1)).toBeNull();
    expect(chooseCamp(data({ camps }), send, 0.6, campAttackStaminaCost(3))?.level).toBe(3);
    // Predicted stamina refills from the city state.
    const c = city({ stamina: { value: 0, at: new Date(0).toISOString(), max: 120, regenPerHour: 12 }, timeScale: 1 });
    expect(staminaNow(c, 3_600_000)).toBeCloseTo(12, 9);
  });

  it('attacks the strongest camp it beats comfortably', () => {
    const camps = [1, 3, 6].map((level) => ({ id: `c${level}`, x: 80 + level, y: 40, zone: 'sumbawa_west' as const, level }));
    const send = [{ unitType: 'infantry' as const, tier: 1 as const, count: 300 }];
    const pick = chooseCamp(data({ camps }), send)!;
    expect(armyPower(campGarrison(pick.level))).toBeLessThanOrEqual(armyPower(send) * 0.6);
    expect(pick.level).toBe(3);
    expect(chooseCamp(data({ camps }), [{ unitType: 'infantry', tier: 1, count: 5 }])).toBeNull();
  });

  it('raids weaker non-allied cities in the war zone, scouting unknown ones; --peaceful spares humans', () => {
    const c = (name: string, isBot: boolean, over: object = {}) => ({ id: name, x: 84, y: 40, zone: 'sumbawa_west' as const, username: name, faction: 'ember_clan' as const, isBot, isMine: false, shielded: false, allianceTag: null, isAlly: false, ...over });
    const send = [{ unitType: 'infantry' as const, tier: 1 as const, count: 300 }];
    const opts = { peaceful: false, nowMs: 1_000_000, freshMs: 60_000, rng: createRng(1) };
    expect(choosePlayerTarget(world, data({ cities: [c('manusia', false)] }), send, new Map(), opts)).toMatchObject({ action: 'scout', username: 'manusia' });
    const known = new Map([['84,40', { power: 100, atMs: 990_000 }]]);
    expect(choosePlayerTarget(world, data({ cities: [c('manusia', false)] }), send, known, opts)).toMatchObject({ action: 'attack' });
    expect(choosePlayerTarget(world, data({ cities: [c('manusia', false)] }), send, known, { ...opts, peaceful: true })).toBeNull();
    expect(choosePlayerTarget(world, data({ cities: [c('kawan', true, { isAlly: true }), c('perisai', true, { shielded: true })] }), send, known, opts)).toBeNull();
    // Too strong: skip.
    expect(choosePlayerTarget(world, data({ cities: [c('kuat', true)] }), send, new Map([['84,40', { power: 1e6, atMs: 990_000 }]]), opts)).toBeNull();
    // Home in Lombok: no player attacks at all.
    expect(choosePlayerTarget(world, data({ myCity: { x: 20, y: 30 }, cities: [c('manusia', false)] }), send, known, opts)).toBeNull();
  });

  it('fortress target: weakest zone first, skipping our own', () => {
    const f = (zone: 'sumbawa_west' | 'sumbawa_east' | 'tambora', mine: boolean) => ({
      id: zone,
      x: 1,
      y: 1,
      zone,
      ownerAllianceId: mine ? 'a' : null,
      owner: mine ? { name: 'A', tag: 'AA1', isMine: true } : null,
      npcPresent: !mine,
      garrison: null,
      garrisonUnits: null,
      capacity: 3000,
    });
    expect(chooseFortressTarget(data({ fortresses: [f('tambora', false), f('sumbawa_west', false)] }))?.zone).toBe('sumbawa_west');
    expect(chooseFortressTarget(data({ fortresses: [f('sumbawa_east', false), f('sumbawa_west', true)] }))?.zone).toBe('sumbawa_east');
    expect(chooseFortressTarget(data({ fortresses: [f('sumbawa_west', true)] }))).toBeNull();
  });
});

describe('Ring of Fire (Phase 9)', () => {
  const T = Date.UTC(2026, 10, 10, 12);
  const cycle = eruptionTimeline(T, 10);
  const iso = (ms: number) => new Date(ms).toISOString();
  const withCycle = (over: Partial<CityState> = {}) =>
    city({
      eruption: {
        stage: 'idle',
        stageEndsAt: null,
        nextWarningAt: null,
        cycles: [{ warningAt: iso(cycle.warningAt), startsAt: iso(cycle.startsAt), endsAt: iso(cycle.endsAt), materialEndsAt: iso(cycle.materialEndsAt) }],
        center: { x: 113, y: 12 },
        radius: 12,
        cityInArea: false,
      },
      troops: [{ unitType: 'infantry', tier: 1, count: 200, wounded: 0 }],
      ...over,
    });
  const inside = eruptionAreaTiles(world).find((p) => isValidMaterialSpot(world, p))!;
  const node = (p: { x: number; y: number }, over: Partial<WorldResponse['resourceNodes'][number]> = {}) => ({
    id: `n${p.x}_${p.y}`,
    x: p.x,
    y: p.y,
    resource: 'obsidian' as const,
    level: 5,
    amount: 500,
    maxAmount: 500,
    occupiedBy: null,
    material: null,
    ...over,
  });

  it('reads the stage from the city snapshot: danger only during warning and eruption', () => {
    const c = withCycle();
    expect(eruptionStageNow(c, cycle.warningAt - 1)).toBe('idle');
    expect(isEruptionDanger(eruptionStageNow(c, cycle.warningAt))).toBe(true);
    expect(isEruptionDanger(eruptionStageNow(c, cycle.startsAt + 1))).toBe(true);
    expect(eruptionStageNow(c, cycle.endsAt)).toBe('aftermath');
    expect(isEruptionDanger('aftermath')).toBe(false);
  });

  it('gatherers skip points inside the area during warning/eruption, and prefer Eruption Material afterwards', () => {
    const outside = { x: 84, y: 40 };
    const d = data({ myCity: { x: 80, y: 40 }, resourceNodes: [node(outside), node(inside)] });
    // The area point is farther, but with danger it must never be picked; without danger the nearer one wins.
    expect(chooseGather(d, withCycle(), null, 300, { world, avoid: true })?.node).toMatchObject(outside);
    expect(chooseGather(data({ resourceNodes: [node(inside)] }), withCycle(), null, 300, { world, avoid: true })).toBeNull();
    // Afterwards: free Material first, even when farther away.
    const material = node(inside, { material: { expiresAt: iso(cycle.materialEndsAt) }, amount: 60_000, maxAmount: 60_000 });
    expect(chooseGather(data({ resourceNodes: [node(outside), material] }), withCycle(), null, 300, { world, avoid: false })?.node.id).toBe(material.id);
  });

  it('raiders go for enemy gatherers on Eruption Material (not allies, not mine)', () => {
    const occupant = (over: object) => ({ username: 'x', isBot: true, isMine: false, isAlly: false, gathering: true, ...over });
    const m = (p: { x: number; y: number }, occ: object | null) => node(p, { material: { expiresAt: iso(cycle.materialEndsAt) }, occupiedBy: occ as never });
    const enemy = m(inside, occupant({}));
    expect(chooseMaterialRaid(data({ resourceNodes: [enemy] }))?.id).toBe(enemy.id);
    expect(chooseMaterialRaid(data({ resourceNodes: [m(inside, occupant({ isAlly: true })), m({ x: inside.x + 3, y: inside.y }, occupant({ isMine: true }))] }))).toBeNull();
    expect(chooseMaterialRaid(data({ resourceNodes: [node(inside, { occupiedBy: occupant({}) })] }))).toBeNull(); // ordinary point
  });

  it('precheck refuses a march whose route or target enters the area during danger', () => {
    // A home in Tambora just outside the radius (the route to the area point must enter it).
    const home = findHome();
    const fog = new Uint8Array(Math.ceil((world.width * world.height) / 8)).fill(0xff);
    const d = data({ myCity: home, resourceNodes: [node(inside)] });
    const c = withCycle({ zone: 'tambora' });
    expect(precheckMarch(world, d, fog, c, null, 'gather', inside, [{ unitType: 'infantry', tier: 1, count: 50 }])).toEqual({ ok: true });
    expect(precheckMarch(world, d, fog, c, null, 'gather', inside, [{ unitType: 'infantry', tier: 1, count: 50 }], true)).toEqual({ ok: false, reason: 'eruption_area' });
  });
});

/** A passable tile of the Tambora zone just outside the eruption radius. */
function findHome(): { x: number; y: number } {
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const d = Math.hypot(x - 113, y - 12);
      if (d > 13 && d < 18 && zoneAt(world, x, y) === 'tambora' && isPassableAt(world, x, y)) return { x, y };
    }
  }
  throw new Error('no home');
}

describe('Phase 11B-2: free finish, HQ speedups, packs and chests', () => {
  const NOW = Date.parse('2026-11-17T10:00:00.000Z');
  const iso = (ms: number) => new Date(NOW + ms).toISOString();
  const row = (slot: number, key: BuildingKey, endsInMs: number) => ({ slot, buildingId: `b-${key}`, plotId: plotsOfType(key)[0]!.id, buildingKey: key, toLevel: 5, startsAt: iso(-1), endsAt: iso(endsInMs), speedupMs: 0 });

  it('free finish: the lowest slot at ≤ 5 game minutes (TIME_SCALE 10: 30 s)', () => {
    expect(chooseFreeFinish(city({ queues: [row(1, 'hq', 60_000), row(2, 'ash_farm', 30_000)] }), NOW)).toBe(2);
    expect(chooseFreeFinish(city({ queues: [row(1, 'hq', 31_000)] }), NOW)).toBeNull();
  });

  it('HQ speedup: no_waste only above one game hour left', () => {
    const inv = [{ itemId: 'speed_any_1h' as const, quantity: 2 }, { itemId: 'speed_any_15m' as const, quantity: 3 }];
    // TIME_SCALE 10: 9 real min = 90 game min → 1 h + 15 m + 15 m.
    expect(chooseHqSpeedup(city({ queues: [row(1, 'hq', 9 * 60_000)] }), inv, NOW)).toMatchObject({ slot: 1, plan: { totalSeconds: 5400, wasteSeconds: 0 } });
    expect(chooseHqSpeedup(city({ queues: [row(1, 'hq', 6 * 60_000)] }), inv, NOW)).toBeNull();
    expect(chooseHqSpeedup(city({ queues: [row(1, 'ash_farm', 60 * 60_000)] }), inv, NOW)).toBeNull();
  });

  it('packs and chests only when needed', () => {
    const waiting = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
    const inv = [{ itemId: 'res_food_s' as const, quantity: 1 }];
    expect(choosePack(city(), waiting, inv, ['hq'])).toBe('res_food_s');
    expect(choosePack(city(), rich, inv, ['hq'])).toBeNull();
    expect(chooseChest('gatherer', [{ itemId: 'chest_ash', quantity: 1 }], true)).toBeNull();
    expect(chooseChest('gatherer', [{ itemId: 'chest_ember', quantity: 1 }], true)).toBe('chest_ember');
    expect(chooseChest('gatherer', [{ itemId: 'chest_ember', quantity: 1 }], false)).toBeNull();
    expect(chooseChest('builder', [{ itemId: 'chest_ash', quantity: 1 }], false)).toBe('chest_ash');
    expect(chooseChest('builder', [{ itemId: 'chest_ash', quantity: 1 }, { itemId: 'speed_any_1h', quantity: 1 }], false)).toBeNull();
  });
});

describe('Phase 11B-2 bot run fixes', () => {
  it('keeps the next HQ upgrade when choosing what to train', () => {
    const c = city({ buildings: buildings({ hq: 4, ash_farm: 4, warehouse: 4 }) });
    // HQ 4 → 5 costs 1,970 Food / 1,970 Obsidian / 200 Geothermal.
    expect(spendableAfterHqReserve(c, { food: 2_500, obsidian: 1_000, sulfur: 300, geothermal: 500 })).toEqual({ food: 530, obsidian: 0, sulfur: 300, geothermal: 300 });
  });

  it('wakes the builder for the free finish window (TIME_SCALE 60: 5 real s)', () => {
    const NOW = Date.parse('2026-11-17T10:00:00.000Z');
    const q = (slot: number, endsInMs: number) => ({ slot, buildingId: `b${slot}`, plotId: 'hq', buildingKey: 'hq' as const, toLevel: 5, startsAt: new Date(NOW).toISOString(), endsAt: new Date(NOW + endsInMs).toISOString(), speedupMs: 0 });
    expect(msUntilFreeFinish(city({ timeScale: 60, queues: [q(1, 12_000), q(2, 30_000)] }), NOW)).toBe(7_000);
    expect(msUntilFreeFinish(city({ timeScale: 60, queues: [q(1, 3_000)] }), NOW)).toBe(0);
    expect(msUntilFreeFinish(city({ timeScale: 60, queues: [] }), NOW)).toBeNull();
  });
});

describe('builder follows the HUD suggestions (Phase 11C-UI fix)', () => {
  it('acts on the card pickSuggestion chooses; waiting or no free slot = no action', () => {
    const c = city({ buildings: buildings({ hq: 4, ash_farm: 3, warehouse: 4, obsidian_mine: 4, sulfur_refinery: 4, geothermal_well: 4, barracks: 4, field_hospital: 4 }) });
    const input = { buildings: c.buildings, busyBuildingIds: [], amounts: rich, perHour: c.productionPerHour, survivors: { ...c.survivors, reserveIdle: 0 }, limit: Infinity };
    const suggestions = recommendUpgrades(input);
    const chosen = pickSuggestion(suggestions, false, c.productionPerHour)!;
    const card = suggestions[chosen.index]!;
    expect(chooseBuilderUpgrade(c, rich)).toMatchObject({ key: card.key, ...(card.action === 'build' ? { plotId: card.plotId } : { buildingId: card.buildingId }) });
    // The fixture sits at the natural survivor limit: the Lodge comes first (the diligent order), then new plots, then the HQ.
    expect(card.reason).toBe('lodge_room');
    expect(suggestions.findIndex((r) => r.reason === 'new_plot')).toBeLessThan(suggestions.findIndex((r) => r.key === 'hq'));
    // Nothing affordable and the top card is short for hours: wait (no action).
    expect(chooseBuilderUpgrade(c, { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 })).toBeNull();
    const busy = { ...c, queues: [{ slot: 1, buildingId: 'b-hq', plotId: 'hq', buildingKey: 'hq' as const, toLevel: 5, startsAt: '', endsAt: new Date(Date.now() + 3_600_000).toISOString(), speedupMs: 0 }], secondQueueUnlocked: false };
    expect(chooseBuilderUpgrade(busy, rich)).toBeNull();
  });
});

describe('survivors (Phase 11C-2)', () => {
  it('every bot asks for the default priority with "Atur ulang otomatis" on, once', () => {
    const c = city();
    expect(chooseAutoSettings(c)).toEqual({ priority: 'scarcest', reserveIdle: 0, reassign: true });
    expect(chooseAutoSettings(city({ survivors: { ...c.survivors, auto: { priority: 'scarcest', reserveIdle: 0, reassign: true } } }))).toBeNull();
  });

  it('Lodge rule: raised once natural arrivals stop, at most HQ − 1', () => {
    const lodgeCity = (hq: number, lodge: number, total: number) => {
      const c = city({ buildings: buildings({ hq, survivor_lodge: lodge, warehouse: hq, ash_farm: 1 }) });
      return { ...c, survivors: { ...c.survivors, total, naturalCap: 2 } };
    };
    expect(chooseLodgeUpgrade(lodgeCity(4, 1, 2), rich)).toMatchObject({ key: 'survivor_lodge' });
    expect(chooseLodgeUpgrade(lodgeCity(4, 1, 1), rich)).toBeNull(); // natural arrivals still coming
    expect(chooseLodgeUpgrade(lodgeCity(4, 3, 2), rich)).toBeNull(); // already HQ − 1
  });
});

describe('Ember Market (Phase 11D)', () => {
  it('no trade without a Market; gatherers and raiders keep it at HQ − 2', () => {
    expect(chooseTrade(city(), rich)).toBeNull();
    const at = (hq: number, market: number) => city({ buildings: buildings({ hq, warehouse: hq, ember_market: market, ash_farm: 1 }) });
    expect(chooseMarketUpgrade(at(6, 3), rich)).toMatchObject({ key: 'ember_market' });
    expect(chooseMarketUpgrade(at(6, 4), rich)).toBeNull();
  });
});

describe('missing production (Phase 11F)', () => {
  it('builds the first instance of every open production type, then leaves it to the priorities', () => {
    const all = { hq: 6, ash_farm: 6, obsidian_mine: 6, warehouse: 6, barracks: 6 } as const;
    expect(chooseMissingProduction(city({ buildings: buildings(all) }), rich)).toMatchObject({ kind: 'build', key: 'sulfur_refinery' });
    expect(chooseMissingProduction(city({ buildings: buildings({ ...all, sulfur_refinery: 1 }) }), rich)).toMatchObject({ kind: 'build', key: 'geothermal_well' });
    expect(chooseMissingProduction(city({ buildings: buildings({ ...all, sulfur_refinery: 1, geothermal_well: 1 }) }), rich)).toBeNull();
    expect(chooseMissingProduction(city({ buildings: buildings(all) }), poor)).toBeNull();
  });
});

describe('chooseClaim (11E)', () => {
  const view = {
    chapters: [{ id: 'c1', status: 'complete' as const, openedAt: null }],
    quests: [
      { id: 'c1_hq_3', chapterId: 'c1', status: 'claimed' as const, value: 3, target: 3, activatedAt: '' },
      { id: 'c1_lodge_2', chapterId: 'c1', status: 'done' as const, value: 2, target: 2, activatedAt: '' },
    ],
    claimable: 2,
    daily: null,
    achievements: [],
  };
  it('claims done quests first, then the complete chapter, skipping refused ones', () => {
    expect(chooseClaim(view)).toEqual({ kind: 'quest', id: 'c1_lodge_2' });
    expect(chooseClaim(view, new Set(['quest:c1_lodge_2']))).toEqual({ kind: 'chapter', id: 'c1' });
    expect(chooseClaim(view, new Set(['quest:c1_lodge_2', 'chapter:c1']))).toBeNull();
    expect(chooseClaim(null)).toBeNull();
  });
  it('claims a reached daily milestone (11E-2) before quests', () => {
    const daily = {
      day: 7,
      resetsAt: '',
      points: 45,
      missions: [],
      milestones: [
        { points: 20, reached: true, claimed: true },
        { points: 40, reached: true, claimed: false },
        { points: 60, reached: false, claimed: false },
      ],
    };
    expect(chooseClaim({ ...view, daily })).toEqual({ kind: 'daily', id: '1' });
    expect(chooseClaim({ ...view, daily }, new Set(['daily:7:1']))).toEqual({ kind: 'quest', id: 'c1_lodge_2' });
  });
  it('claims achievement tiers in order, after quests and chapters (11E-3)', () => {
    const achievements = [{ id: 'ash_hunter', value: 30, tiers: [{ target: 5, reached: true, claimed: true }, { target: 25, reached: true, claimed: false }, { target: 100, reached: false, claimed: false }] }];
    const done = new Set(['quest:c1_lodge_2', 'chapter:c1']);
    expect(chooseClaim({ ...view, achievements }, done)).toEqual({ kind: 'achievement', id: 'ash_hunter:1' });
    expect(chooseClaim({ ...view, achievements }, new Set([...done, 'achievement:ash_hunter:1']))).toBeNull();
  });
});

describe('questTrainingNeed (11E)', () => {
  it('is what a required training quest still needs, 0 otherwise', () => {
    const view = (status: 'active' | 'done', value: number) => ({ chapters: [], quests: [{ id: 'c2_train_100', chapterId: 'c2', status, value, target: 100, activatedAt: '' }], claimable: 0, daily: null, achievements: [] });
    expect(questTrainingNeed(view('active', 30))).toBe(70);
    expect(questTrainingNeed(view('done', 100))).toBe(0);
    expect(questTrainingNeed(null)).toBe(0);
  });
});
