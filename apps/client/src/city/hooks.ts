import { useEffect, useState } from 'react';
import {
  accrueResources,
  productionSegments,
  worldEruptionStage,
  type CityState,
  type EruptionTimes,
  type EruptionView,
  type ResourceAmounts,
  type TimeWindow,
} from '@nusantarax/shared';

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
  // A city inside the eruption area produces less during eruptions (same segments as the server).
  const windows: TimeWindow[] = city.eruption.cityInArea ? eruptionCycles(city.eruption).map((c) => ({ from: c.startsAt, to: c.endsAt })) : [];
  let amounts = city.resources;
  for (const segment of productionSegments(Date.parse(city.resourcesAt), serverNow, windows)) {
    const perHour = { ...city.productionPerHour };
    for (const key of Object.keys(perHour) as (keyof ResourceAmounts)[]) perHour[key] *= segment.multiplier;
    amounts = accrueResources(amounts, perHour, city.capacity, segment.to - segment.from, city.timeScale);
  }
  return amounts;
}

/** The event's cycles as epoch-ms timelines. */
export function eruptionCycles(view: EruptionView): EruptionTimes[] {
  return view.cycles.map((c) => ({
    warningAt: Date.parse(c.warningAt),
    startsAt: Date.parse(c.startsAt),
    endsAt: Date.parse(c.endsAt),
    materialEndsAt: Date.parse(c.materialEndsAt),
  }));
}

/** Current world stage of the Ring of Fire event, derived locally (ticks with the clock). */
export function eruptionNow(view: EruptionView, serverNow: number) {
  return worldEruptionStage(eruptionCycles(view), serverNow);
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
