import type { BuildingKey } from '@nusantarax/shared';

export type PanelTab = 'building' | 'train' | 'troops' | 'heal';

/** Which building panel is open, on which tab. */
export interface PanelTarget {
  key: BuildingKey;
  tab: PanelTab;
}

/** Tabs a building panel offers (extra tabs only once the building exists). */
export function tabsFor(key: BuildingKey, level: number): PanelTab[] {
  if (level < 1) return ['building'];
  if (key === 'barracks') return ['building', 'train', 'troops'];
  if (key === 'field_hospital') return ['building', 'heal'];
  return ['building'];
}
