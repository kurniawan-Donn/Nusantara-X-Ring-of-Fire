import type { ItemStack } from './items';

/**
 * Achievements (Phase 11E-3, plan docs/RENCANA_FASE_11E.txt §4). Tiered lifetime counters computed
 * from stored data (never from events): ActivityLog (upgrades), battle/gather reports, SurvivorLedger,
 * MarketTrade. "Lifetime" = every stored row; upgrades are only logged since 11E-1 (ActivityLog).
 * Each tier is claimed once with the fixed key `achv:{id}:{tier}`. Rewards are items only.
 * DESIGN-TODO (11E-3, approval point 2): tier rewards are chosen in the reward budget report.
 */

/** What an achievement counts. */
export const ACHIEVEMENT_METRICS = ['upgrades', 'camps', 'camp_level_max', 'survivors', 'gathered', 'trade_value'] as const;
export type AchievementMetric = (typeof ACHIEVEMENT_METRICS)[number];

export interface AchievementTier {
  target: number;
  reward: readonly ItemStack[];
}

export interface AchievementDef {
  id: string;
  metric: AchievementMetric;
  tiers: readonly AchievementTier[];
}

const tier = (target: number, ...stacks: [ItemStack['itemId'], number][]): AchievementTier => ({ target, reward: stacks.map(([itemId, count]) => ({ itemId, count })) });

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'builder',
    metric: 'upgrades',
    tiers: [tier(10, ['speed_build_15m', 2]), tier(50, ['speed_build_1h', 1]), tier(150, ['speed_build_1h', 2]), tier(400, ['speed_any_3h', 1])],
  },
  {
    id: 'ash_hunter',
    metric: 'camps',
    tiers: [tier(5, ['stamina_s', 1]), tier(25, ['speed_heal_1h', 1]), tier(100, ['stamina_m', 1]), tier(300, ['speed_any_3h', 1])],
  },
  {
    id: 'ash_hunter_high',
    metric: 'camp_level_max',
    tiers: [tier(3, ['speed_train_15m', 2]), tier(5, ['speed_train_1h', 1]), tier(7, ['speed_train_3h', 1]), tier(8, ['chest_ember', 1])],
  },
  {
    id: 'rescuer',
    metric: 'survivors',
    tiers: [tier(5, ['speed_any_15m', 2]), tier(15, ['speed_any_1h', 1]), tier(40, ['chest_ember', 1]), tier(100, ['speed_any_3h', 1])],
  },
  {
    id: 'gatherer',
    metric: 'gathered',
    tiers: [tier(50_000, ['res_food_s', 2]), tier(250_000, ['speed_any_1h', 1]), tier(1_000_000, ['chest_ember', 1]), tier(5_000_000, ['speed_any_3h', 1])],
  },
  {
    id: 'ember_trader',
    metric: 'trade_value',
    tiers: [tier(20_000, ['res_sulfur_s', 2]), tier(100_000, ['speed_any_1h', 1]), tier(500_000, ['chest_ember', 1])],
  },
];

export const achievementById = (id: string): AchievementDef | undefined => ACHIEVEMENTS.find((a) => a.id === id);
