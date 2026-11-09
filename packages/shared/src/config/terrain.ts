/** Map tile types (GDD §8). Display names are i18n keys `terrain.<key>`. Order = stored index. */
export const TERRAIN_KEYS = ['ash_plain', 'dead_forest', 'volcanic', 'lava_rock', 'lake', 'sea', 'port'] as const;
export type TerrainKey = (typeof TERRAIN_KEYS)[number];

export interface TerrainConfig {
  /** `port_only`: sea can only be entered from a port (Phase 5 pathfinding). */
  passable: 'yes' | 'no' | 'port_only';
  /** March speed multiplier (Phase 5); 0 when impassable. */
  speedMultiplier: number;
}

export const TERRAIN: Readonly<Record<TerrainKey, TerrainConfig>> = {
  ash_plain: { passable: 'yes', speedMultiplier: 1.0 },
  dead_forest: { passable: 'yes', speedMultiplier: 0.8 },
  // Ember Clan infantry ignores this penalty (factions.ts) — applied in Phase 5.
  volcanic: { passable: 'yes', speedMultiplier: 0.7 },
  lava_rock: { passable: 'no', speedMultiplier: 0 },
  lake: { passable: 'no', speedMultiplier: 0 },
  // Krakatau League ×1.2 at sea — applied in Phase 5.
  sea: { passable: 'port_only', speedMultiplier: 0.5 },
  port: { passable: 'yes', speedMultiplier: 1.0 },
};

export const TERRAIN_INDEX: Readonly<Record<TerrainKey, number>> = Object.fromEntries(
  TERRAIN_KEYS.map((key, index) => [key, index]),
) as Record<TerrainKey, number>;

/** Walkable on land (ports included, sea excluded). */
export function isLandPassable(terrain: TerrainKey): boolean {
  return TERRAIN[terrain].passable === 'yes';
}
