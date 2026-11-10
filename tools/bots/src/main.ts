import { generateWorld, healthResponseSchema } from '@nusantarax/shared';
import { Bot } from './bot';
import { allianceTag, CliError, parseArgs, strategyList, USAGE, type BotOptions } from './cli';
import { GameClient } from './client';
import { AllianceCoordinator } from './coordinator';
import { resolve } from 'node:path';
import { CREDENTIALS_FILE, loadCredentials, saveCredentials } from './credentials';
import { Stats } from './stats';

const LOG_EVERY_MS = 60_000;

const stamp = () => new Date().toLocaleTimeString('id-ID', { hour12: false });
const log = (...parts: unknown[]) => console.log(`[bots ${stamp()}]`, ...parts);

function describe(options: BotOptions): string {
  return [
    `${options.count} bot (builder ${options.mix.builder}, gatherer ${options.mix.gatherer}, raider ${options.mix.raider})`,
    options.alliances.length > 0 ? `aliansi: ${options.alliances.map((n, i) => `${n} [${allianceTag(n, i)}]`).join(', ')}` : 'tanpa aliansi',
    options.durationMs ? `durasi ${Math.round(options.durationMs / 60_000)} mnt` : 'sampai Ctrl+C',
    options.peaceful ? 'peaceful' : 'boleh menyerang manusia',
    options.boost ? 'boost' : '',
    options.boostRefill ? 'boost-refill' : '',
    `seed "${options.seed}"`,
  ]
    .filter(Boolean)
    .join(' · ');
}

async function main(): Promise<void> {
  let options: BotOptions;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    if (err instanceof CliError) {
      console.error(err.message);
      console.error(USAGE);
      process.exit(2);
    }
    throw err;
  }

  const probe = new GameClient(options.server);
  const health = await probe.call('GET', '/health', healthResponseSchema).catch(() => null);
  if (!health) {
    console.error(`Server tidak bisa dihubungi di ${options.server}. Jalankan "npm run dev" dulu.`);
    process.exit(1);
  }
  log(describe(options));
  log(`server ${options.server} · TIME_SCALE ${health.timeScale}`);

  const world = generateWorld();
  const stats = new Stats();
  const coordinators = options.alliances.map((name, i) => new AllianceCoordinator(name, allianceTag(name, i), -1));
  const strategies = strategyList(options.mix);
  const counters: Record<string, number> = {};
  const bots = strategies.map((strategy, index) => {
    counters[strategy] = (counters[strategy] ?? 0) + 1;
    const co = coordinators.length > 0 ? (coordinators[index % coordinators.length] ?? null) : null;
    if (co) {
      co.members.push(index);
      if (co.leaderIndex < 0) co.leaderIndex = index;
    }
    return new Bot(index, strategy, `bot_${strategy}_${counters[strategy]}`, options, world, stats, co);
  });

  // Accounts: reuse saved credentials, register the rest (one at a time: password hashing is slow).
  // --credentials: paths are relative to where npm was started (the repo root for "npm run bots").
  const credentialsFile = options.credentials ? resolve(process.env.INIT_CWD ?? process.cwd(), options.credentials) : CREDENTIALS_FILE;
  const saved = loadCredentials(credentialsFile);
  const started: Bot[] = [];
  for (const bot of bots) {
    try {
      await bot.start(saved[bot.slot], (c) => {
        saved[bot.slot] = c;
        saveCredentials(saved, credentialsFile);
      });
      started.push(bot);
    } catch (err) {
      log(`gagal memulai ${bot.slot}:`, err instanceof Error ? err.message : err);
    }
  }
  log(`${started.length}/${bots.length} bot aktif · kredensial di ${credentialsFile}`);

  const controller = new AbortController();
  let stopping = false;
  const stop = (why: string) => {
    if (stopping) return;
    stopping = true;
    log(`berhenti (${why})…`);
    controller.abort();
  };
  process.on('SIGINT', () => stop('Ctrl+C'));
  process.on('SIGTERM', () => stop('SIGTERM'));
  if (options.durationMs) setTimeout(() => stop('durasi habis'), options.durationMs).unref();

  const minuteLog = setInterval(() => {
    const war = started.filter((b) => b.inWarZone).length;
    const power = Math.round(started.reduce((s, b) => s + b.power, 0));
    const alliances = coordinators.map((c) => `${c.tag}:${c.members.filter((i) => bots[i]?.city?.alliance).length}`).join(' ');
    for (const line of stats.minuteReport(`zona perang ${war}/${started.length} · power total ${power}${alliances ? ` · aliansi ${alliances}` : ''}`)) log(line);
  }, LOG_EVERY_MS);

  await Promise.all(started.map((bot) => bot.run(controller.signal)));
  clearInterval(minuteLog);
  for (const bot of started) bot.client.close();
  log('ringkasan akhir:');
  for (const line of stats.totalReport()) log(line);
  log(`benteng direbut: ${stats.count('event:fortress_captured')} · pertempuran menang ${stats.count('event:battle_won')}, kalah ${stats.count('event:battle_lost')}`);
  process.exit(0);
}

void main();
