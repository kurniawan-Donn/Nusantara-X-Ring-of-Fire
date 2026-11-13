import { zoneAt, type AttackTargetInfo, type TilePoint, type World, type WorldResponse } from '@nusantarax/shared';

/** Cities are 1 tile but drawn 2×2: any of those 4 tiles is the city. */
export const coversCity = (city: TilePoint, tile: TilePoint) =>
  tile.x - city.x >= 0 && tile.x - city.x <= 1 && tile.y - city.y >= 0 && tile.y - city.y <= 1;

/**
 * What an attack on `tile` would hit, from the (fog-filtered) world data: an Ash Walker camp, a
 * city, or a march at an occupied resource point. Same shape the server passes to checkMarch.
 */
export function attackTargetAt(world: World, data: WorldResponse, tile: TilePoint): AttackTargetInfo | null {
  const fort = data.fortresses.find((f) => f.x === tile.x && f.y === tile.y);
  if (fort) {
    return { kind: 'fortress', ownedByMyAlliance: fort.owner?.isMine ?? false, ownedByAlliance: fort.owner !== null, garrisonUnits: fort.garrisonUnits ?? 0 };
  }
  const camp = data.camps.find((c) => c.x === tile.x && c.y === tile.y);
  if (camp) return { kind: 'camp', level: camp.level };
  const city = data.cities.find((c) => coversCity(c, tile));
  if (city) return { kind: 'city', mine: city.isMine, shielded: city.shielded, zone: city.zone, ally: city.isAlly };
  const node = data.resourceNodes.find((n) => n.x === tile.x && n.y === tile.y);
  if (node?.occupiedBy) return { kind: 'gather', mine: node.occupiedBy.isMine, zone: zoneAt(world, tile.x, tile.y), ally: node.occupiedBy.isAlly };
  return null;
}

/** Zone of my own city (attacks between players are refused from Lombok). */
export function myZone(world: World, data: WorldResponse) {
  return data.myCity ? zoneAt(world, data.myCity.x, data.myCity.y) : undefined;
}
