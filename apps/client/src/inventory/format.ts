import type { TFunction } from 'i18next';

/**
 * Game-time duration of an item or threshold (Phase 11B-1): "8 jam", "1 jam 30 menit", "5 menit".
 * Item durations are always GAME time (TIME_SCALE does not change what they are worth).
 */
export function formatGameDuration(t: TFunction, seconds: number): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return t('time.hoursMinutes', { hours, minutes });
  if (hours > 0) return t('time.hours', { n: hours });
  return t('time.minutes', { n: minutes });
}
