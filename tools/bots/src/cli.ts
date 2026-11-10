/** Command-line options of the test bots (Phase 8). Pure: parsed from an argv array. */

export const STRATEGIES = ['builder', 'gatherer', 'raider'] as const;
export type Strategy = (typeof STRATEGIES)[number];

export interface BotOptions {
  count: number;
  /** How many bots of each strategy (sums to `count`). */
  mix: Record<Strategy, number>;
  /** Bot alliance names (empty = no alliances). */
  alliances: string[];
  /** Stop after this long (real ms); null = until Ctrl+C. */
  durationMs: number | null;
  /** Never attack human players (only NPCs and other bots). */
  peaceful: boolean;
  /** Grant starting resources once through the dev endpoint. */
  boost: boolean;
  /** Top up resources every 5 minutes when low (implies the dev endpoint too). */
  boostRefill: boolean;
  seed: string;
  server: string;
  /** Credentials file (null = tools/bots/.bots.local.json). A new file means brand-new bot accounts. */
  credentials: string | null;
}

export const DEFAULT_ALLIANCE_NAMES = ['Bara Hitam', 'Lidah Api', 'Abu Merah', 'Kawah Sunyi', 'Lahar Biru', 'Tanah Retak'];

const DEFAULTS: BotOptions = {
  count: 10,
  mix: { builder: 4, gatherer: 3, raider: 3 },
  alliances: [],
  durationMs: null,
  peaceful: false,
  boost: false,
  boostRefill: false,
  seed: 'nusantara-bots',
  credentials: null,
  server: 'http://127.0.0.1:3000',
};

export class CliError extends Error {}

/** "30m", "90s", "1h", "45" (minutes) → ms. */
export function parseDuration(value: string): number {
  const match = /^(\d+(?:\.\d+)?)(ms|s|m|h)?$/.exec(value.trim());
  if (!match) throw new CliError(`invalid duration: ${value}`);
  const n = Number(match[1]);
  const unit = match[2] ?? 'm';
  const factor = unit === 'ms' ? 1 : unit === 's' ? 1000 : unit === 'm' ? 60_000 : 3_600_000;
  return Math.round(n * factor);
}

/** "builder:5,gatherer:10,raider:5" → counts per strategy. */
export function parseMix(value: string): Record<Strategy, number> {
  const mix: Record<Strategy, number> = { builder: 0, gatherer: 0, raider: 0 };
  for (const part of value.split(',').map((p) => p.trim()).filter(Boolean)) {
    const [name, num] = part.split(':');
    if (!name || !(STRATEGIES as readonly string[]).includes(name)) throw new CliError(`unknown strategy: ${name}`);
    const n = Number(num);
    if (!Number.isInteger(n) || n < 0) throw new CliError(`invalid count for ${name}: ${num}`);
    mix[name as Strategy] += n;
  }
  return mix;
}

/** Spreads `count` bots over the strategies in the default proportions. */
function defaultMix(count: number): Record<Strategy, number> {
  const builder = Math.round(count * 0.4);
  const raider = Math.round(count * 0.3);
  return { builder, gatherer: Math.max(0, count - builder - raider), raider };
}

/** "2" → the first two default names; "Bara Hitam,Lidah Api" → those names. */
export function parseAlliances(value: string): string[] {
  if (/^\d+$/.test(value.trim())) {
    const n = Number(value);
    if (n > DEFAULT_ALLIANCE_NAMES.length) throw new CliError(`at most ${DEFAULT_ALLIANCE_NAMES.length} default alliances; give names instead`);
    return DEFAULT_ALLIANCE_NAMES.slice(0, n);
  }
  const names = value.split(',').map((n) => n.trim()).filter(Boolean);
  for (const name of names) if (name.length < 3 || name.length > 20) throw new CliError(`alliance name must be 3–20 characters: ${name}`);
  return names;
}

export function parseArgs(argv: readonly string[]): BotOptions {
  const options: BotOptions = { ...DEFAULTS, mix: { ...DEFAULTS.mix } };
  let countGiven = false;
  let mixGiven = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    const [flag, inline] = arg.startsWith('--') && arg.includes('=') ? (arg.split(/=(.*)/s) as [string, string]) : [arg, undefined];
    const value = () => {
      const v = inline ?? argv[++i];
      if (v === undefined) throw new CliError(`${flag} needs a value`);
      return v;
    };
    switch (flag) {
      case '--count':
        options.count = Number(value());
        if (!Number.isInteger(options.count) || options.count < 1 || options.count > 200) throw new CliError('--count must be 1–200');
        countGiven = true;
        break;
      case '--mix':
        options.mix = parseMix(value());
        mixGiven = true;
        break;
      case '--alliances':
        options.alliances = parseAlliances(value());
        break;
      case '--duration':
        options.durationMs = parseDuration(value());
        break;
      case '--peaceful':
        options.peaceful = true;
        break;
      case '--boost':
        options.boost = true;
        break;
      case '--boost-refill':
        options.boostRefill = true;
        break;
      case '--seed':
        options.seed = value();
        break;
      case '--credentials':
        options.credentials = value();
        break;
      case '--server':
        options.server = value().replace(/\/$/, '');
        break;
      default:
        throw new CliError(`unknown option: ${arg}`);
    }
  }
  const mixTotal = options.mix.builder + options.mix.gatherer + options.mix.raider;
  if (mixGiven && countGiven && mixTotal !== options.count) throw new CliError(`--mix adds up to ${mixTotal}, but --count is ${options.count}`);
  if (mixGiven) options.count = mixTotal;
  else options.mix = defaultMix(options.count);
  if (options.count < 1) throw new CliError('at least one bot');
  return options;
}

/** Strategy of each bot, in order (builders, gatherers, raiders). */
export function strategyList(mix: Record<Strategy, number>): Strategy[] {
  return STRATEGIES.flatMap((s) => Array.from({ length: mix[s] }, () => s));
}

/** Tag for an alliance name: initials (up to 2) + 1-based index, e.g. "Bara Hitam", 1 → "BH1". */
export function allianceTag(name: string, index: number): string {
  const initials = name
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, '')[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 2)
    .padEnd(2, 'X');
  return `${initials}${index + 1}`.slice(0, 4);
}

export const USAGE = `Usage: npm run bots -- [options]
  --count N            number of bots (default 10; must match --mix when both are given)
  --mix a:N,b:N        builder / gatherer / raider counts, e.g. builder:6,gatherer:8,raider:6
  --alliances N|names  bot alliances: a number (default names) or "Name One,Name Two"
  --duration 30m       stop after a while (s, m, h); default: until Ctrl+C
  --peaceful           never attack human players (NPCs and bots only)
  --boost              grant starting resources once (dev endpoint)
  --boost-refill       also top up resources every 5 minutes when low
  --seed TEXT          seed for the bots' random choices
  --server URL         default http://127.0.0.1:3000
  --credentials FILE   saved accounts file (default tools/bots/.bots.local.json); a new file = new bots`;
