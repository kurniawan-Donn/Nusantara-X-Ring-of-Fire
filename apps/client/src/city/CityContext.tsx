import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { cityStateSchema, type BuildingKey, type CityState, type CityUpdatedEvent } from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { socket } from '../net/socket';

export interface CompletedNotice {
  buildingKey: BuildingKey;
  level: number;
  /** Unique per notice so repeated completions re-trigger the toast. */
  id: number;
}

export interface CityApi {
  city: CityState | null;
  /** serverClock − Date.now(), measured when the last snapshot arrived. */
  clockOffsetMs: number;
  loadError: string | null;
  lastCompleted: CompletedNotice | null;
  /** Sends the intent; throws ApiError (use .messageKey) when the server refuses. */
  upgrade: (key: BuildingKey) => Promise<void>;
  cancelUpgrade: () => Promise<void>;
}

const CityContext = createContext<CityApi | null>(null);

/** Fallback refetch delay after a queued upgrade should have finished (if no socket event came). */
const COMPLETION_FALLBACK_MS = 1500;

export function CityProvider({ children }: { children: ReactNode }) {
  const [city, setCity] = useState<CityState | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastCompleted, setLastCompleted] = useState<CompletedNotice | null>(null);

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
      if (event.completed) setLastCompleted({ ...event.completed, id: Date.now() });
    };
    const onReconnect = () => void refetch();
    socket.on('city:updated', onUpdated);
    socket.on('connect', onReconnect);
    return () => {
      active = false;
      socket.off('city:updated', onUpdated);
      socket.off('connect', onReconnect);
    };
  }, [accept, refetch]);

  // Safety net: if the completion event is missed, ask the server shortly after endsAt.
  const queueEndsAt = city?.queue?.endsAt;
  useEffect(() => {
    if (!queueEndsAt) return;
    const delay = Date.parse(queueEndsAt) - (Date.now() + clockOffsetMs) + COMPLETION_FALLBACK_MS;
    const timer = setTimeout(() => void refetch(), Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [queueEndsAt, clockOffsetMs, refetch]);

  const value = useMemo<CityApi>(
    () => ({
      city,
      clockOffsetMs,
      loadError,
      lastCompleted,
      upgrade: async (key) => {
        accept(await api('POST', `/api/city/buildings/${key}/upgrade`, cityStateSchema));
      },
      cancelUpgrade: async () => {
        accept(await api('POST', '/api/city/queue/cancel', cityStateSchema));
      },
    }),
    [city, clockOffsetMs, loadError, lastCompleted, accept],
  );

  return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}

export function useCity(): CityApi {
  const context = useContext(CityContext);
  if (!context) throw new Error('useCity must be used inside <CityProvider>');
  return context;
}
