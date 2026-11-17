import { SURVIVORS } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { catchUpCity } from '../city/engine';
import { grantSurvivors } from './store';

export interface SurvivorSyncResult {
  /** Cities that received the Lodge and the update survivors now. */
  granted: number;
  /** Cities that already had them (or were created with the Lodge). */
  skipped: number;
}

/**
 * Phase 11C update for cities that existed before survivors (dony and bots included): the Lodge at
 * level 1 on its plot (never touching a Lodge that is already there) and 4 survivors, once.
 * Idempotent through the survivor ledger (key `update_v1_1_survivors`); cities created with the
 * Lodge (ledger key `new_city`) are skipped. No free Lodge levels. One transaction per city, the
 * city caught up first; safe to run on every server start (after syncCityLayout).
 */
export async function syncSurvivors(options: { prisma: PrismaClient; timeScale: number; now?: () => Date; log?: { info: (msg: string) => void } }): Promise<SurvivorSyncResult> {
  const { prisma, timeScale } = options;
  const now = options.now ?? (() => new Date());
  const cities = await prisma.city.findMany({ select: { id: true }, orderBy: { createdAt: 'asc' } });
  let granted = 0;
  let skipped = 0;
  for (const { id } of cities) {
    const done = await prisma.$transaction(async (tx) => {
      const keys = [SURVIVORS.newCity.grantKey, SURVIVORS.update.grantKey];
      if (await tx.survivorLedger.findFirst({ where: { cityId: id, idempotencyKey: { in: keys } }, select: { id: true } })) return false;
      const at = now();
      await catchUpCity(tx, id, at, timeScale);
      const lodge = await tx.building.findUnique({ where: { cityId_plotId: { cityId: id, plotId: 'survivor_lodge' } } });
      if (!lodge) await tx.building.create({ data: { cityId: id, plotId: 'survivor_lodge', key: 'survivor_lodge', level: SURVIVORS.update.lodgeLevel } });
      await grantSurvivors(tx, id, SURVIVORS.update.survivors, 'update', at, { idempotencyKey: SURVIVORS.update.grantKey });
      return true;
    });
    if (done) granted++;
    else skipped++;
  }
  if (granted > 0) options.log?.info(`Survivor Lodge and ${SURVIVORS.update.survivors} survivors given to ${granted} city(ies) (${skipped} already had them)`);
  return { granted, skipped };
}
