import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Window for the average and the worst second. */
const WINDOW_MS = 5000;

export interface FpsStats {
  /** Average frames per second over the last WINDOW_MS. */
  avg: number;
  /** Lowest frame count of any whole second in that window. */
  min: number;
  /** Longest single frame (ms) in that window. */
  worstFrameMs: number;
}

declare global {
  interface Window {
    /** Development only: latest FPS stats (read by profiling scripts). */
    __nxFps?: FpsStats;
  }
}

/** Counts animation frames while mounted (measures the whole page, canvas included). */
export function useFps(): FpsStats | null {
  const [stats, setStats] = useState<FpsStats | null>(null);
  useEffect(() => {
    const frames: number[] = [];
    let raf = 0;
    const tick = (t: number) => {
      frames.push(t);
      while (frames.length > 0 && (frames[0] as number) < t - WINDOW_MS) frames.shift();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const timer = setInterval(() => {
      if (frames.length < 2) return;
      const now = performance.now();
      const span = Math.min(WINDOW_MS, now - (frames[0] as number));
      const avg = (frames.length / span) * 1000;
      let min = Infinity;
      for (let end = now; end - 1000 >= now - span; end -= 1000) {
        min = Math.min(min, frames.filter((f) => f > end - 1000 && f <= end).length);
      }
      let worst = 0;
      for (let i = 1; i < frames.length; i++) worst = Math.max(worst, (frames[i] as number) - (frames[i - 1] as number));
      const next = { avg: Math.round(avg * 10) / 10, min: Number.isFinite(min) ? min : Math.round(avg), worstFrameMs: Math.round(worst) };
      window.__nxFps = next;
      setStats(next);
    }, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
    };
  }, []);
  return stats;
}

/** Dev panel line: FPS average and minimum of the last seconds. */
export function FpsMeter() {
  const { t } = useTranslation();
  const stats = useFps();
  return (
    <p className={`hud-muted small${stats && stats.min < 50 ? ' blocked-reason' : ''}`} data-testid="fps-meter">
      {stats ? t('dev.fps.line', { avg: stats.avg, min: stats.min, worst: stats.worstFrameMs }) : t('dev.fps.measuring')}
    </p>
  );
}
