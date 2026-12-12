import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { questClaimResponseSchema, questsResponseSchema, type QuestsChangedEvent, type QuestsResponse } from '@nusantarax/shared';
import { api } from '../api/client';
import { useCity } from '../city/CityContext';
import { newRequestKey } from '../inventory/InventoryContext';
import { socket } from '../net/socket';

const getSchema = z.object({ quests: questsResponseSchema });

export interface QuestNotice {
  id: number;
  newlyDone: QuestsChangedEvent['newlyDone'];
}

interface QuestApi {
  view: QuestsResponse | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Claims a quest or chapter reward (one request key per click). */
  claim: (kind: 'quest' | 'chapter' | 'daily' | 'achievement' | 'achievement', id: string) => Promise<void>;
  notice: QuestNotice | null;
  reload: () => Promise<void>;
}

const QuestContext = createContext<QuestApi | null>(null);

/**
 * Quest state (Phase 11E-1) from GET /api/quests (the server re-evaluates from stored data on each
 * read). Refreshed on `quests:changed` (toast for what became done), on reconnect, and — throttled —
 * on city pushes so progress numbers stay current.
 */
export function QuestProvider({ children }: { children: ReactNode }) {
  const { city, refresh: refreshCity } = useCity();
  const [view, setView] = useState<QuestsResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<QuestNotice | null>(null);
  const lastLoad = useRef(0);

  const reload = useCallback(async () => {
    lastLoad.current = Date.now();
    const response = await api('GET', '/api/quests', getSchema);
    setView(response.quests);
  }, []);

  useEffect(() => {
    lastLoad.current = Date.now();
    api('GET', '/api/quests', getSchema).then((r) => setView(r.quests), () => undefined);
    const onChanged = (event: QuestsChangedEvent) => {
      if (event.newlyDone.length > 0) setNotice({ id: Date.now(), newlyDone: event.newlyDone });
      void reload().catch(() => undefined);
    };
    const onConnect = () => void reload().catch(() => undefined);
    socket.on('quests:changed', onChanged);
    socket.on('connect', onConnect);
    return () => {
      socket.off('quests:changed', onChanged);
      socket.off('connect', onConnect);
    };
  }, [reload]);

  // Progress numbers (e.g. 1/2 camps) follow city changes, at most every 3 s.
  const cityStamp = city ? `${city.buildings.map((b) => b.level).join('.')}|${city.unreadReports}|${city.survivors.total}` : '';
  useEffect(() => {
    if (!cityStamp || Date.now() - lastLoad.current < 3000) return;
    void reload().catch(() => undefined);
  }, [cityStamp, reload]);

  const claim = useCallback(
    async (kind: 'quest' | 'chapter' | 'daily' | 'achievement' | 'achievement', id: string) => {
      const response = await api('POST', '/api/quests/claim', questClaimResponseSchema, { kind, id, idempotencyKey: newRequestKey() });
      setView(response.quests);
      void refreshCity();
    },
    [refreshCity],
  );

  const value = useMemo<QuestApi>(() => ({ view, open, setOpen, claim, notice, reload }), [view, open, claim, notice, reload]);
  return <QuestContext.Provider value={value}>{children}</QuestContext.Provider>;
}

export function useQuests(): QuestApi {
  const value = useContext(QuestContext);
  if (!value) throw new Error('useQuests must be used inside <QuestProvider>');
  return value;
}
