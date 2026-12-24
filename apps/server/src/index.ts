import 'dotenv/config';
import { buildApp } from './app';
import { loadConfig } from './config';
import { createPrisma, tuneSqlite } from './db';
import { attachSocket } from './socket';
import { syncCityLayout } from './city/layout';
import { syncUpdateGifts } from './items/sync';
import { syncSurvivors } from './survivors/sync';
import { syncGameClock } from './market/clock';
import { syncOpenChapters, syncQuests } from './quests/engine';
import { syncWorld } from './world/sync';
import { ensureEruptionSchedule } from './world/eruption';
import { generateWorld } from '@nusantarax/shared';

const config = loadConfig(process.env);
const prisma = createPrisma(config.databaseUrl);
await tuneSqlite(prisma);

const app = await buildApp({
  prisma,
  timeScale: config.timeScale,
  jwtSecret: config.jwtSecret,
  secureCookies: config.nodeEnv === 'production',
  devTools: config.nodeEnv === 'development',
  logger: true,
});
// v1.0 cities onto the plot layout (Phase 11A-1) before anything else catches a city up.
await syncCityLayout({ prisma, timeScale: config.timeScale, log: app.log });
// v1.1 update pack, once per existing account (Phase 11B-1; idempotent through the item ledger).
await syncUpdateGifts({ prisma, log: app.log });
// Survivor Lodge level 1 + 4 survivors, once per existing city (Phase 11C; idempotent through the survivor ledger).
await syncSurvivors({ prisma, timeScale: config.timeScale, log: app.log });
// Phase 11D: the continuous game clock (re-anchored when TIME_SCALE changed).
await syncGameClock(prisma, new Date(), config.timeScale);
// Phase 11E: cities from before quests get their chapter state (met state quests done, no rewards).
{
  const migrated = await prisma.$transaction((tx) => syncQuests(tx, new Date()), { timeout: 120_000 });
  if (migrated.length > 0) app.log.info({ players: migrated.length }, 'quests: old cities migrated (no rewards for what was already done)');
  // v1.1.1: quests added to a running chapter, and lowered targets, for players already in it.
  const synced = await prisma.$transaction((tx) => syncOpenChapters(tx, new Date()), { timeout: 120_000 });
  if (synced.added > 0 || synced.done.length > 0) app.log.info({ added: synced.added, done: synced.done.length }, 'quests: running chapters brought up to date');
}
// Keep dynamic world objects consistent with the static map (re-validates on a generator change).
await syncWorld({ prisma, world: generateWorld(), rng: Math.random, log: app.log });
// Ring of Fire: schedule the first eruption if the database has no cycle yet (later ones chain on).
await prisma.$transaction((tx) => ensureEruptionSchedule(tx, new Date(), config.timeScale));
const io = attachSocket(app, prisma);
// Phase 11F: everything that happened while the server was down is worked off BEFORE it accepts
// requests, so nobody sees a half caught-up world.
{
  const started = performance.now();
  const completed = await app.scheduler.runOnce();
  app.log.info({ completed, ms: Math.round(performance.now() - started) }, 'caught up with the time the server was down');
}
// Then keeps checking every second.
app.scheduler.start();

if (config.timeScaleWarning) app.log.warn(config.timeScaleWarning);

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info(`${signal} received, shutting down`);
  await io.close();
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ port: config.port, host: '127.0.0.1' });
app.log.info(`TIME_SCALE=${config.timeScale} NODE_ENV=${config.nodeEnv}`);
