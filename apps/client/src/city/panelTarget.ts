import type { BuildingKey } from '@nusantarax/shared';

export type PanelTab = 'building' | 'train' | 'troops' | 'heal';

/** Which plot panel is open, on which tab (Phase 11A-1: panels are per plot). */
export interface PanelTarget {
  plotId: string;
  tab: PanelTab;
}

/** Tabs a building panel offers (extra tabs only once the building exists). */
export function tabsFor(key: BuildingKey | null, level: number): PanelTab[] {
  if (!key || level < 1) return ['building'];
  if (key === 'barracks') return ['building', 'train', 'troops'];
  if (key === 'field_hospital') return ['building', 'heal'];
  return ['building'];
}
