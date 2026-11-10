/**
 * Screen space covered by the HUD columns (CSS pixels), so scenes can centre their camera on
 * the part of the canvas that is actually visible. Published by `HudLayout`.
 */
export interface HudInsets {
  left: number;
  right: number;
}

type Listener = (insets: HudInsets) => void;

let current: HudInsets = { left: 0, right: 0 };
const listeners = new Set<Listener>();

export const hudInsets = {
  get(): HudInsets {
    return current;
  },
  set(next: HudInsets): void {
    if (next.left === current.left && next.right === current.right) return;
    current = next;
    for (const listener of listeners) listener(current);
  },
  on(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
