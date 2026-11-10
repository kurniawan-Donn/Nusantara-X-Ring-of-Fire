/** Shape and analysis of the bot run (section h). Pure, so it is tested without a server. */

export interface OwnerSample {
  /** Real ms since the run started. */
  atMs: number;
  /** Fortress zone → owning alliance tag (null = neutral). */
  owners: Record<string, string | null>;
}

export interface Holding {
  zone: string;
  tag: string;
  /** Game ms held (real × TIME_SCALE); open holdings end at the end of the run. */
  heldGameMs: number;
  /** Still held when the run ended. */
  open: boolean;
}

export interface OwnershipSummary {
  /** Times any fortress changed owner (neutral → alliance counts; alliance → neutral too). */
  changes: number;
  byZone: Record<string, number>;
  holdings: Holding[];
  /** Average game ms an alliance held a fortress (closed and open holdings). */
  averageHeldGameMs: number;
  /** Owners at the end. */
  finalOwners: Record<string, string | null>;
}

export interface BotRunData {
  ranAt: string;
  command: string;
  timeScale: number;
  realDurationMs: number;
  exitCode: number;
  ownership: OwnershipSummary;
  hq: { bots: number; average: number; levels: number[] };
  /** Final summary lines printed by the bots. */
  botSummary: string[];
  /**
   * Eruption Material during the run (Phase 10B-2): battles where an attack hit a gathering march
   * inside the eruption radius, and gather reports from Material points (point level = Material level).
   */
  material?: { battles: number; attackerWins: number; gathers: number; expired: number };
  /** Attacks on each fortress during the run (attacker battle reports) and how many captured it (Phase 10B-2). */
  fortressAttacks?: Record<string, { attacks: number; captures: number }>;
  /** Free text about the run setup (--note), shown in section h. */
  note?: string;
}

export function summarizeOwnership(samples: readonly OwnerSample[], endMs: number, timeScale: number): OwnershipSummary {
  const byZone: Record<string, number> = {};
  const holdings: Holding[] = [];
  let changes = 0;
  const zones = new Set(samples.flatMap((s) => Object.keys(s.owners)));
  for (const zone of zones) {
    byZone[zone] = 0;
    let owner: string | null = samples[0]?.owners[zone] ?? null;
    let since = samples[0]?.atMs ?? 0;
    for (const s of samples.slice(1)) {
      const next = s.owners[zone] ?? null;
      if (next === owner) continue;
      changes++;
      byZone[zone] = (byZone[zone] ?? 0) + 1;
      if (owner !== null) holdings.push({ zone, tag: owner, heldGameMs: (s.atMs - since) * timeScale, open: false });
      owner = next;
      since = s.atMs;
    }
    if (owner !== null) holdings.push({ zone, tag: owner, heldGameMs: (endMs - since) * timeScale, open: true });
  }
  const averageHeldGameMs = holdings.length ? holdings.reduce((s, h) => s + h.heldGameMs, 0) / holdings.length : 0;
  return { changes, byZone, holdings, averageHeldGameMs, finalOwners: { ...(samples[samples.length - 1]?.owners ?? {}) } };
}
