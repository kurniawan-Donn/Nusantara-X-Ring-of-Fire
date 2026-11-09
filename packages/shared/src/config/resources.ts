/** Resource types (GDD §4). Display names come from i18n keys `resources.<key>`. */
export const RESOURCE_KEYS = ['food', 'obsidian', 'sulfur', 'geothermal'] as const;
export type ResourceKey = (typeof RESOURCE_KEYS)[number];
export type ResourceAmounts = Record<ResourceKey, number>;

/** Amounts a brand-new city starts with (GDD §4). */
export const STARTING_RESOURCES: Readonly<ResourceAmounts> = {
  food: 2000,
  obsidian: 2000,
  sulfur: 500,
  geothermal: 0,
};
