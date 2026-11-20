import { plotsOfType, type BuildingKey } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';

/** Plot id of instance #`index` of a building type (Phase 11A-1). */
export function plotOf(key: BuildingKey, index = 1): string {
  const plot = plotsOfType(key)[index - 1];
  if (!plot) throw new Error(`no plot #${index} for ${key}`);
  return plot.id;
}

/** Test helper: puts instance #`index` of `key` at `level` (creates it when the plot is empty). */
export function setBuilding(prisma: PrismaClient, cityId: string, key: BuildingKey, level: number, index = 1) {
  const plotId = plotOf(key, index);
  return prisma.building.upsert({
    where: { cityId_plotId: { cityId, plotId } },
    create: { cityId, plotId, key, level },
    update: { level },
  });
}

/** Level of instance #1 of `key` in a city state's building list (0 when the plot is empty). */
export function levelIn(buildings: readonly { key: string; plotId: string; level: number }[], key: BuildingKey, index = 1): number {
  const plotId = plotOf(key, index);
  return buildings.find((b) => b.plotId === plotId)?.level ?? 0;
}

/**
 * Test helper (Phase 11C-2): a new city has "Atur ulang otomatis" on and its starting survivors at
 * work. Tests that measure production or durations of a bare city turn it off and clear the workers.
 */
export async function withoutSurvivorWorkers(prisma: PrismaClient, cityId?: string) {
  const where = cityId ? { id: cityId } : {};
  await prisma.city.updateMany({ where, data: { autoReassign: false } });
  await prisma.building.updateMany({ where: cityId ? { cityId } : {}, data: { workers: 0 } });
}
