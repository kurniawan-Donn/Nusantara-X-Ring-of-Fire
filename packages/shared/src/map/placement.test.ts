import { describe, expect, it } from 'vitest';
import { WORLD } from '../config/world';
import { CAMPS } from '../config/camps';
import { findCitySpot, findNearestCitySpot, isValidCampSpot, isValidCitySpot, isValidNodeSpot, nodeAmount, pickCampSpawn, planResourceNodes, refillNodeCandidates } from './placement';
import { createRng } from './random';
import { chebyshev, generateWorld, isPassableAt, terrainAt, zoneAt } from './world';

const world = generateWorld();
const plan = planResourceNodes(world);
const empty = { cities: [], nodes: [] };

describe('planResourceNodes', () => {
  it('is deterministic', () => {
    expect(planResourceNodes(world)).toEqual(plan);
  });

  it('places the configured count per zone with levels from the GDD ranges', () => {
    for (const zoneConfig of WORLD.resourceNodes.zones) {
      const inZone = plan.filter((n) => n.zone === zoneConfig.zone);
      expect(inZone, zoneConfig.zone).toHaveLength(zoneConfig.count);
      for (const node of inZone) {
        expect(zoneAt(world, node.x, node.y)).toBe(zoneConfig.zone);
        expect(node.level).toBeGreaterThanOrEqual(zoneConfig.minLevel);
        expect(node.level).toBeLessThanOrEqual(zoneConfig.maxLevel);
        expect(node.amount).toBe(nodeAmount(node.level));
      }
    }
  });

  it('only puts Geothermal in Sumbawa (incl. Tambora)', () => {
    const geothermal = plan.filter((n) => n.resource === 'geothermal');
    expect(geothermal.length).toBeGreaterThan(0);
    for (const node of geothermal) expect(['sumbawa_west', 'sumbawa_east', 'tambora']).toContain(node.zone);
  });

  it('keeps nodes on walkable ground, apart from each other, ports and fortresses', () => {
    const ports = world.ports.flatMap((p) => [p.lombok, p.sumbawa]);
    plan.forEach((node, i) => {
      expect(isPassableAt(world, node.x, node.y)).toBe(true);
      expect(terrainAt(world, node.x, node.y)).not.toBe('port');
      for (const port of ports) expect(chebyshev(node, port)).toBeGreaterThan(WORLD.resourceNodes.minDistanceToPort);
      for (const fort of world.fortresses) expect(chebyshev(node, fort)).toBeGreaterThan(WORLD.resourceNodes.minDistanceToFortress);
      for (const other of plan.slice(i + 1)) expect(chebyshev(node, other)).toBeGreaterThanOrEqual(WORLD.resourceNodes.minSpacing);
    });
  });

  it('isValidNodeSpot accepts every planned point and rejects bad spots', () => {
    for (const node of plan) expect(isValidNodeSpot(world, node, node.zone)).toBe(true);
    const first = plan[0]!;
    const otherZone = first.zone === 'lombok_west' ? 'lombok_east' : 'lombok_west';
    expect(isValidNodeSpot(world, first, otherZone)).toBe(false);
    expect(isValidNodeSpot(world, { x: 60, y: 30 }, 'alas_strait')).toBe(false); // sea
    const port = world.ports[0]!.lombok;
    expect(isValidNodeSpot(world, { x: port.x - 1, y: port.y }, zoneAt(world, port.x - 1, port.y))).toBe(false);
  });

  it('offers deterministic valid refill candidates per zone', () => {
    const extra = refillNodeCandidates(world, 'lombok_west');
    expect(extra.length).toBeGreaterThan(30);
    expect(refillNodeCandidates(world, 'lombok_west')).toEqual(extra);
    for (const node of extra) expect(isValidNodeSpot(world, node, 'lombok_west')).toBe(true);
    expect(refillNodeCandidates(world, 'alas_strait')).toEqual([]);
  });

  it('amount grows ×1.4 per level', () => {
    expect(nodeAmount(1)).toBe(5000);
    expect(nodeAmount(2)).toBe(7000);
    expect(nodeAmount(8)).toBe(Math.round(5000 * 1.4 ** 7));
  });
});

describe('city placement', () => {
  it('finds a valid spot in a Lombok zone', () => {
    const spot = findCitySpot(world, { cities: [], nodes: plan }, createRng(1));
    expect(spot).not.toBeNull();
    expect(['lombok_west', 'lombok_east']).toContain(zoneAt(world, spot!.x, spot!.y));
    expect(['ash_plain', 'dead_forest']).toContain(terrainAt(world, spot!.x, spot!.y));
    expect(isValidCitySpot(world, spot!, { cities: [], nodes: plan })).toBe(true);
  });

  it('keeps cities ≥ 3 tiles from each other, ports, fortresses and landmarks, and off resource points', () => {
    const rng = createRng(42);
    const cities: { x: number; y: number }[] = [];
    for (let i = 0; i < 40; i++) {
      const spot = findCitySpot(world, { cities, nodes: plan }, rng);
      expect(spot).not.toBeNull();
      cities.push(spot!);
    }
    const ports = world.ports.flatMap((p) => [p.lombok, p.sumbawa]);
    cities.forEach((city, i) => {
      for (const other of cities.slice(i + 1)) expect(chebyshev(city, other)).toBeGreaterThanOrEqual(3);
      for (const port of ports) expect(chebyshev(city, port)).toBeGreaterThanOrEqual(3);
      for (const node of plan) expect(chebyshev(city, node)).toBeGreaterThanOrEqual(2);
      for (const landmark of world.landmarks) expect(Math.hypot(city.x - landmark.x, city.y - landmark.y)).toBeGreaterThanOrEqual(landmark.radius + 3);
    });
  });

  it('rejects invalid spots', () => {
    const port = world.ports[0]!.lombok;
    expect(isValidCitySpot(world, port, empty)).toBe(false);
    expect(isValidCitySpot(world, { x: 60, y: 30 }, empty)).toBe(false); // strait
    expect(isValidCitySpot(world, { x: WORLD.volcanoes.rinjani.x, y: WORLD.volcanoes.rinjani.y }, empty)).toBe(false);
    const spot = findCitySpot(world, empty, createRng(7))!;
    expect(isValidCitySpot(world, { x: spot.x + 1, y: spot.y }, { cities: [spot], nodes: [] })).toBe(false);
    // Sumbawa is not a starting zone, but is valid when asked for explicitly.
    const sumbawaSpot = findCitySpot(world, empty, createRng(3), ['sumbawa_west']);
    expect(sumbawaSpot).not.toBeNull();
    expect(isValidCitySpot(world, sumbawaSpot!, empty)).toBe(false);
  });

  it('returns null when a zone is full', () => {
    const everyTile = [];
    for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) everyTile.push({ x, y });
    expect(findCitySpot(world, { cities: everyTile, nodes: [] }, createRng(1))).toBeNull();
  });

  it('finds the nearest valid spot in a zone', () => {
    const from = { x: WORLD.volcanoes.rinjani.x, y: WORLD.volcanoes.rinjani.y };
    const nearest = findNearestCitySpot(world, from, 'lombok_east', empty)!;
    expect(zoneAt(world, nearest.x, nearest.y)).toBe('lombok_east');
    expect(isValidCitySpot(world, nearest, empty)).toBe(true);
    const distance = Math.hypot(nearest.x - from.x, nearest.y - from.y);
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        if (zoneAt(world, x, y) !== 'lombok_east' || !isValidCitySpot(world, { x, y }, empty)) continue;
        expect(Math.hypot(x - from.x, y - from.y)).toBeGreaterThanOrEqual(distance);
      }
    }
  });
});

describe('pickCampSpawn', () => {
  it('rolls a level in the zone range on a valid, spaced tile', () => {
    const rng = createRng(11);
    const occupied = { cities: [] as { x: number; y: number }[], nodes: plan.map((n) => ({ x: n.x, y: n.y })) };
    for (const zoneConfig of CAMPS.zones) {
      const camp = pickCampSpawn(world, zoneConfig.zone, occupied, rng)!;
      expect(camp).not.toBeNull();
      expect(zoneAt(world, camp.x, camp.y)).toBe(zoneConfig.zone);
      expect(isValidCampSpot(world, camp, zoneConfig.zone)).toBe(true);
      expect(camp.level).toBeGreaterThanOrEqual(zoneConfig.minLevel);
      expect(camp.level).toBeLessThanOrEqual(zoneConfig.maxLevel);
      expect(occupied.nodes.every((n) => chebyshev(n, camp) >= CAMPS.minSpacing)).toBe(true);
      occupied.nodes.push(camp);
    }
  });

  it('returns null when the zone is full or has no camps', () => {
    const everyTile = [];
    for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) everyTile.push({ x, y });
    expect(pickCampSpawn(world, 'lombok_west', { cities: [], nodes: everyTile }, createRng(1))).toBeNull();
    expect(pickCampSpawn(world, 'alas_strait', empty, createRng(1))).toBeNull();
  });
});
