/** World zones (GDD §8). Display names come from i18n keys `zones.<key>`. */
export const ZONE_KEYS = [
  'lombok_west',
  'lombok_east',
  'alas_strait',
  'sumbawa_west',
  'tambora',
  'sumbawa_east',
] as const;
export type ZoneKey = (typeof ZONE_KEYS)[number];

/**
 * Zone used for the city row before it has a map position. Real placement (Phase 4) picks a random
 * valid tile in WORLD.cityPlacement.startingZones (both Lombok zones) and stores that tile's zone.
 */
export const STARTING_ZONE: ZoneKey = 'lombok_west';
