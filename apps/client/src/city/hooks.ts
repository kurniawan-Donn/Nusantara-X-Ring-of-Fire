import { useEffect, useState } from 'react';
import { accrueResources, type CityState, type ResourceAmounts } from '@nusantarax/shared';

/** Server-clock "now", refreshed every `intervalMs`. */
export function useServerNow(clockOffsetMs: number, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + clockOffsetMs), intervalMs);
    return () => clearInterval(timer);
  }, [clockOffsetMs, intervalMs]);
  return now;
}

/**
 * Local prediction of the city's resources at `serverNow`, using the same pure formula as the
 * server. Display only — every server snapshot replaces the basis.
 */
export function predictResources(city: CityState, serverNow: number): ResourceAmounts {
  return accrueResources(
    city.resources,
    city.productionPerHour,
    city.capacity,
    serverNow - Date.parse(city.resourcesAt),
    city.timeScale,
  );
}

/** "08:41" or "1:02:03" (language-neutral). */
export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
