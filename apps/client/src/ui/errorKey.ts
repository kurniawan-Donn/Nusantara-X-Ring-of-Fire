/** Group of each reason prefix → generic API error. */
const GROUP_FALLBACK: Record<string, string> = {
  upgradeBlocked: 'errors.upgrade_blocked',
  trainingBlocked: 'errors.training_blocked',
  healingBlocked: 'errors.healing_blocked',
  marchBlocked: 'errors.march_blocked',
  allianceBlocked: 'errors.alliance_blocked',
  migrationBlocked: 'errors.migration_blocked',
  itemBlocked: 'errors.item_blocked',
  speedupBlocked: 'errors.speedup_blocked',
  survivorsBlocked: 'errors.survivors_blocked',
  marketBlocked: 'errors.market_blocked',
  questBlocked: 'errors.quest_blocked',
  validation: 'errors.validation_failed',
};

/** The key to show for an error: itself when translated, else its group's generic message, else internal. */
export function resolveErrorKey(key: string, exists: (key: string) => boolean): string {
  if (exists(key)) return key;
  const group = GROUP_FALLBACK[key.split('.')[0] ?? ''];
  if (group && exists(group)) return group;
  return 'errors.internal';
}
