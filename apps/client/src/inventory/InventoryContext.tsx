import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  inventoryResponseSchema,
  reportsResponseSchema,
  useItemResponseSchema,
  type InventoryChangedEvent,
  type InventoryEntry,
  type InventoryResponse,
  type ItemId,
  type UseItemResponse,
} from '@nusantarax/shared';
import { api } from '../api/client';
import { useCity } from '../city/CityContext';
import { socket } from '../net/socket';

/** A notice about received items (toast). */
export interface ItemNotice {
  id: number;
  source: InventoryChangedEvent['source'];
  items: InventoryChangedEvent['added'];
}

interface InventoryApi {
  items: InventoryEntry[];
  /** Received since the inventory was last opened (badge). */
  unseen: number;
  loaded: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Uses items; the same `requestKey` is safe to send again (server idempotency). */
  applyItem: (itemId: ItemId, count: number, requestKey: string) => Promise<UseItemResponse>;
  notice: ItemNotice | null;
  reload: () => Promise<void>;
}

const InventoryContext = createContext<InventoryApi | null>(null);

/** A fresh idempotency key for one use intent (kept while that intent is retried). */
export const newRequestKey = () => (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);

/**
 * Inventory state (Phase 11B-1): items and badge from the server, refreshed on `inventory:changed`
 * and on reconnect. Opening the drawer marks the items seen. Shows a toast for new items and, once
 * per session, for the v1.1 update pack (its `item_grant` report stays unread until opened).
 */
export function InventoryProvider({ children }: { children: ReactNode }) {
  const { refresh: refreshCity } = useCity();
  const [items, setItems] = useState<InventoryEntry[]>([]);
  const [unseen, setUnseen] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpenState] = useState(false);
  const [notice, setNotice] = useState<ItemNotice | null>(null);
  const openRef = useRef(false);

  /** Takes a fresh inventory from the server (an open drawer keeps the badge at 0). */
  const accept = useCallback((inv: InventoryResponse) => {
    setItems(inv.items);
    setUnseen(openRef.current ? 0 : inv.unseen);
    setLoaded(true);
    if (openRef.current && inv.unseen > 0) void api('POST', '/api/inventory/seen', inventoryResponseSchema).catch(() => undefined);
  }, []);
  const reload = useCallback(() => api('GET', '/api/inventory', inventoryResponseSchema).then(accept), [accept]);

  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next);
      openRef.current = next;
      if (next) {
        setUnseen(0);
        void api('POST', '/api/inventory/seen', inventoryResponseSchema)
          .then((inv) => setItems(inv.items))
          .catch(() => undefined);
      }
    },
    [],
  );

  useEffect(() => {
    api('GET', '/api/inventory', inventoryResponseSchema).then(accept, () => undefined);
    // The v1.1 update pack arrives as a report: one toast per session while it is unread.
    void api('GET', '/api/reports', reportsResponseSchema)
      .then((r) => {
        const gift = r.reports.find((x) => !x.read && x.data.kind === 'item_grant');
        if (!gift || gift.data.kind !== 'item_grant') return;
        try {
          if (sessionStorage.getItem(`nx.giftToast.${gift.id}`)) return;
          sessionStorage.setItem(`nx.giftToast.${gift.id}`, '1');
        } catch {
          // Storage unavailable: show it anyway.
        }
        setNotice({ id: Date.now(), source: gift.data.source, items: gift.data.items });
      })
      .catch(() => undefined);
    const onChanged = (event: InventoryChangedEvent) => {
      if (event.added.length > 0 && event.source !== 'chest_open') setNotice({ id: Date.now(), source: event.source, items: event.added });
      void reload().catch(() => undefined);
    };
    const onConnect = () => void reload().catch(() => undefined);
    socket.on('inventory:changed', onChanged);
    socket.on('connect', onConnect);
    return () => {
      socket.off('inventory:changed', onChanged);
      socket.off('connect', onConnect);
    };
  }, [accept, reload]);

  const applyItem = useCallback(
    async (itemId: ItemId, count: number, requestKey: string) => {
      const response = await api('POST', '/api/inventory/use', useItemResponseSchema, { itemId, count, idempotencyKey: requestKey });
      setItems(response.inventory.items);
      void refreshCity();
      return response;
    },
    [refreshCity],
  );

  const value = useMemo<InventoryApi>(() => ({ items, unseen, loaded, open, setOpen, applyItem, notice, reload }), [items, unseen, loaded, open, setOpen, applyItem, notice, reload]);
  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
}

export function useInventory(): InventoryApi {
  const value = useContext(InventoryContext);
  if (!value) throw new Error('useInventory must be used inside <InventoryProvider>');
  return value;
}
