/**
 * In-process server metrics (Phase 8). Collected always (cheap), exposed only in development via
 * GET /api/dev/metrics. One instance per process; tests may reset it.
 */
const WINDOW_MS = 60_000;

/** Ticks slower than this are logged as warnings. */
export const SLOW_TICK_MS = 200;

interface Sample {
  at: number;
  ms: number;
}

class DurationStats {
  private recent: Sample[] = [];
  count = 0;
  sum = 0;
  max = 0;
  last = 0;

  record(ms: number, now = Date.now()): void {
    this.recent.push({ at: now, ms });
    this.count++;
    this.sum += ms;
    this.max = Math.max(this.max, ms);
    this.last = ms;
    this.prune(now);
  }

  private prune(now: number): void {
    while (this.recent.length > 0 && (this.recent[0] as Sample).at < now - WINDOW_MS) this.recent.shift();
  }

  lastMinute(now = Date.now()) {
    this.prune(now);
    const n = this.recent.length;
    const sum = this.recent.reduce((s, x) => s + x.ms, 0);
    return { count: n, avgMs: n ? round(sum / n) : 0, maxMs: round(this.recent.reduce((m, x) => Math.max(m, x.ms), 0)) };
  }

  total() {
    return { count: this.count, avgMs: this.count ? round(this.sum / this.count) : 0, maxMs: round(this.max) };
  }
}

const round = (ms: number) => Math.round(ms * 10) / 10;

export class ServerMetrics {
  readonly startedAt = Date.now();
  private requests: number[] = [];
  catchUp = new DurationStats();
  tick = new DurationStats();
  /** Parts of a scheduler tick: march events + fog, respawns, city queues. */
  phases = { marches: new DurationStats(), respawns: new DurationStats(), cities: new DurationStats() };
  slowTicks = 0;
  /** Phase 11E: quest evaluations (debounced per player). */
  questEval = new DurationStats();

  recordRequest(now = Date.now()): void {
    this.requests.push(now);
    while (this.requests.length > 0 && (this.requests[0] as number) < now - WINDOW_MS) this.requests.shift();
  }

  requestsPerMinute(now = Date.now()): number {
    while (this.requests.length > 0 && (this.requests[0] as number) < now - WINDOW_MS) this.requests.shift();
    return this.requests.length;
  }

  reset(): void {
    this.requests = [];
    this.catchUp = new DurationStats();
    this.tick = new DurationStats();
    this.phases = { marches: new DurationStats(), respawns: new DurationStats(), cities: new DurationStats() };
    this.slowTicks = 0;
    this.questEval = new DurationStats();
  }
}

export const serverMetrics = new ServerMetrics();
