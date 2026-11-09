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

// DESIGN-TODO: GDD only says every faction starts in Lombok. New cities go to Lombok Barat
// with no map position until world placement exists (Phase 4).
export const STARTING_ZONE: ZoneKey = 'lombok_west';
