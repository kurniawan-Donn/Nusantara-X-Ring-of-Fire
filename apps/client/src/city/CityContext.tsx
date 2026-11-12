import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  cityStateSchema,
  devWoundedResponseSchema,
  type CityState,
  type CityUpdatedEvent,
  type CompletedItem,
  type DevResourcesRequest,
  type EruptionChangedEvent,
  type EruptionStage,
  type SendMarchRequest,
  type TrainRequest,
  type UnitStack,
} from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { socket } from '../net/socket';

export interface CompletedNotice {
  items: CompletedItem[];
  /** Unique per notice so repeated completions re-trigger the toast. */
  id: number;
}

/** A Ring of Fire stage change pushed by the server (for the toast). */
export interface EruptionNotice {
  stage: EruptionStage;
  id: number;
}

export interface CityApi {
  city: CityState | null;
  /** serverClock − Date.now(), measured when the last snapshot arrived. */
  clockOffsetMs: number;
  loadError: string | null;
  lastCompleted: CompletedNotice | null;
  lastEruption: EruptionNotice | null;
  // Every action sends an intent; it throws ApiError (use .messageKey) when the server refuses.
  /** Raise one building instance (Phase 11A-1). */
  upgrade: (buildingId: string) => Promise<void>;
  /** Construct the building of an empty plot. */
  build: (plotId: string) => Promise<void>;
  cancelUpgrade: () => Promise<void>;
  /** Re-reads the city from the server. */
  refresh: () => Promise<void>;
  train: (request: TrainRequest) => Promise<void>;
  cancelTraining: () => Promise<void>;
  heal: (items: UnitStack[]) => Promise<void>;
  cancelHealing: () => Promise<void>;
  /** Sends a march (gather/scout); the server picks path and timings. */
  sendMarch: (request: SendMarchRequest) => Promise<void>;
  recallMarch: (id: string) => Promise<void>;
  /** Development only. */
  devAddResources: (amounts: DevResourcesRequest) => Promise<void>;
  /** Development only. Resolves to the units that died for lack of beds. */
  devAddWounded: (stack: UnitStack) => Promise<UnitStack[]>;
}

const CityContext = createContext<CityApi | null>(null);

/** Fallback refetch delay after a queue item should have finished (if no socket event came). */
const COMPLETION_FALLBACK_MS = 1500;

export function CityProvider({ children }: { children: ReactNode }) {
  const [city, setCity] = useState<CityState | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastCompleted, setLastCompleted] = useState<CompletedNotice | null>(null);
  const [lastEruption, setLastEruption] = useState<EruptionNotice | null>(null);

  /** Every server snapshot replaces local state (server is authoritative). */
  const accept = useCallback((state: CityState) => {
    setClockOffsetMs(Date.parse(state.serverTime) - Date.now());
    setCity(state);
    setLoadError(null);
  }, []);

  const refetch = useCallback(async () => {
    try {
      accept(await api('GET', '/api/city', cityStateSchema));
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.messageKey : 'errors.internal');
    }
  }, [accept]);

  // Initial load + push updates + resync after reconnecting.
  useEffect(() => {
    let active = true;
    api('GET', '/api/city', cityStateSchema).then(
      (state) => {
        if (active) accept(state);
      },
      (error: unknown) => {
        if (active) setLoadError(error instanceof ApiError ? error.messageKey : 'errors.internal');
      },
    );

    const onUpdated = (event: CityUpdatedEvent) => {
      const parsed = cityStateSchema.safeParse(event.city);
      if (!parsed.success) return;
      accept(parsed.data);
      if (event.completed.length > 0) setLastCompleted({ items: event.completed, id: Date.now() });
    };
    const onReconnect = () => void refetch();
    // World-wide event state: replace the cycles, keep whether my city is in the area.
    const onEruption = (event: EruptionChangedEvent) => {
      setCity((prev) => (prev ? { ...prev, eruption: { ...event.eruption, cityInArea: prev.eruption.cityInArea } } : prev));
      setLastEruption({ stage: event.stage, id: Date.now() });
    };
    socket.on('city:updated', onUpdated);
    socket.on('connect', onReconnect);
    socket.on('eruption:changed', onEruption);
    return () => {
      active = false;
      socket.off('city:updated', onUpdated);
      socket.off('connect', onReconnect);
      socket.off('eruption:changed', onEruption);
    };
  }, [accept, refetch]);

  // Safety net: if a completion event is missed, ask the server shortly after the next endsAt.
  const nextEndsAt = useMemo(() => {
    const ends = [city?.queue?.endsAt, city?.trainingQueue?.endsAt, city?.healingQueue?.endsAt, ...(city?.marches ?? []).map((m) => m.endsAt)]
      .filter((value): value is string => Boolean(value))
      .map((value) => Date.parse(value));
    return ends.length > 0 ? Math.min(...ends) : null;
  }, [city]);
  useEffect(() => {
    if (nextEndsAt === null) return;
    const delay = nextEndsAt - (Date.now() + clockOffsetMs) + COMPLETION_FALLBACK_MS;
    const timer = setTimeout(() => void refetch(), Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [nextEndsAt, clockOffsetMs, refetch]);

  const value = useMemo<CityApi>(() => {
    const post = async (url: string, body?: unknown) => accept(await api('POST', url, cityStateSchema, body));
    return {
      city,
      clockOffsetMs,
      loadError,
      lastCompleted,
      lastEruption,
      refresh: refetch,
      upgrade: (buildingId) => post(`/api/city/buildings/${encodeURIComponent(buildingId)}/upgrade`),
      build: (plotId) => post(`/api/city/plots/${encodeURIComponent(plotId)}/build`),
      cancelUpgrade: () => post('/api/city/queue/cancel'),
      train: (request) => post('/api/city/training', request),
      cancelTraining: () => post('/api/city/training/cancel'),
      heal: (items) => post('/api/city/healing', { items }),
      cancelHealing: () => post('/api/city/healing/cancel'),
      sendMarch: (request) => post('/api/marches', request),
      recallMarch: (id) => post(`/api/marches/${encodeURIComponent(id)}/recall`),
      devAddResources: (amounts) => post('/api/dev/resources', amounts),
      devAddWounded: async (stack) => {
        const response = await api('POST', '/api/dev/wounded', devWoundedResponseSchema, stack);
        accept(response.city);
        return response.died;
      },
    };
  }, [city, clockOffsetMs, loadError, lastCompleted, lastEruption, accept, refetch]);

  return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}

export function useCity(): CityApi {
  const context = useContext(CityContext);
  if (!context) throw new Error('useCity must be used inside <CityProvider>');
  return context;
}
