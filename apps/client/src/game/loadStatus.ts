/**
 * Loading state of the Phaser textures (Phase 11F): BootScene reports, React draws the loading screen.
 * No other scene may start before `ready` — a scene drawn without its textures shows green boxes.
 */
export interface LoadStatus {
  state: 'loading' | 'ready' | 'failed';
  /** 0–1. */
  progress: number;
}

class LoadStatusStore {
  private current: LoadStatus = { state: 'loading', progress: 0 };
  private readonly listeners = new Set<() => void>();
  private retryHandler: (() => void) | null = null;

  /** Stable between changes (useSyncExternalStore). */
  readonly get = (): LoadStatus => this.current;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  set(next: LoadStatus): void {
    if (next.state === this.current.state && next.progress === this.current.progress) return;
    this.current = next;
    for (const listener of this.listeners) listener();
  }
  onRetry(handler: (() => void) | null): void {
    this.retryHandler = handler;
  }
  retry(): void {
    this.retryHandler?.();
  }
}

export const loadStatus = new LoadStatusStore();
