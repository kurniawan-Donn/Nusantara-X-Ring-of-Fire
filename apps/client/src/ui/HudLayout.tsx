import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { hudInsets } from '../game/hudInsets';

/**
 * Screen layout for everything drawn over the canvas (Phase 10A). Two columns that never overlap:
 * - left: navigation and player HUD (`left`), and at the bottom the map tools / dev toggle (`leftBottom`);
 * - right: alerts (`notices`), the city HUD (`right`) and the drawers (`drawers`: building, tile,
 *   march and dev panels), which share the remaining height and scroll on their own.
 * Components render into a slot with <HudSlot name="…">. Below 720 px the columns stack.
 */
export type HudSlotName = 'left' | 'leftBottom' | 'notices' | 'right' | 'drawers';

const SLOT_NAMES: readonly HudSlotName[] = ['left', 'leftBottom', 'notices', 'right', 'drawers'];

const SlotContext = createContext<Partial<Record<HudSlotName, HTMLElement>>>({});

/** Stacked layout below this width (CSS keeps the same breakpoint). */
const STACKED_BELOW_PX = 720;

export function HudLayout({ children }: { children: ReactNode }) {
  const [slots, setSlots] = useState<Partial<Record<HudSlotName, HTMLElement>>>({});
  // One callback ref for every slot; the slot name comes from data-slot.
  const bindSlot = useCallback((el: HTMLDivElement | null) => {
    const name = el?.dataset.slot as HudSlotName | undefined;
    if (!el || !name || !SLOT_NAMES.includes(name)) return;
    setSlots((s) => (s[name] === el ? s : { ...s, [name]: el }));
  }, []);
  const leftCol = useRef<HTMLDivElement>(null);
  const rightCol = useRef<HTMLDivElement>(null);

  // Publish how much of the canvas each column covers (cameras centre on the free part).
  useEffect(() => {
    const measure = () => {
      if (window.innerWidth < STACKED_BELOW_PX) return hudInsets.set({ left: 0, right: 0 });
      const width = (el: HTMLElement | null) => {
        if (!el || !el.querySelector('.hud, .panel')) return 0;
        return Math.round(el.getBoundingClientRect().width) + 12;
      };
      hudInsets.set({ left: width(leftCol.current), right: width(rightCol.current) });
    };
    const observer = new ResizeObserver(measure);
    for (const el of [leftCol.current, rightCol.current]) if (el) observer.observe(el);
    const mutations = new MutationObserver(measure);
    for (const el of [leftCol.current, rightCol.current]) if (el) mutations.observe(el, { childList: true, subtree: true });
    window.addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  return (
    <SlotContext.Provider value={slots}>
      {children}
      <div className="hud-layer">
        <div className="hud-col hud-col-left" ref={leftCol}>
          <div className="hud-slot hud-slot-left" data-slot="left" ref={bindSlot} />
          <div className="hud-spacer" />
          <div className="hud-slot hud-slot-leftBottom" data-slot="leftBottom" ref={bindSlot} />
        </div>
        <div className="hud-col hud-col-right" ref={rightCol}>
          <div className="hud-slot hud-slot-notices" data-slot="notices" ref={bindSlot} />
          <div className="hud-slot hud-slot-right" data-slot="right" ref={bindSlot} />
          <div className="hud-slot hud-slot-drawers" data-slot="drawers" ref={bindSlot} />
        </div>
      </div>
    </SlotContext.Provider>
  );
}

/** Renders its children into a layout slot (nothing until the slot exists). */
export function HudSlot({ name, children }: { name: HudSlotName; children: ReactNode }) {
  const el = useContext(SlotContext)[name];
  return el ? createPortal(children, el) : null;
}

/** Collapsed state of a HUD part, remembered per browser (a convenience only). */
export function useCollapsed(key: string, defaultCollapsed: boolean): [boolean, (value: boolean) => void] {
  const storageKey = `nx.collapsed.${key}`;
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved !== null) return saved === '1';
    } catch {
      // Storage unavailable: use the default.
    }
    return defaultCollapsed;
  });
  const set = (value: boolean) => {
    setCollapsed(value);
    try {
      window.localStorage.setItem(storageKey, value ? '1' : '0');
    } catch {
      // Ignore: the state still applies for this visit.
    }
  };
  return [collapsed, set];
}

/** Narrow windows start with collapsible HUD parts folded. */
export const isNarrowWindow = () => typeof window !== 'undefined' && window.innerWidth < 900;
