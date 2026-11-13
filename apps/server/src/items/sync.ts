import { GRANT_KEYS, UPDATE_V1_1_PACK } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { createReport } from '../march/common';
import { findOperation, grantItems } from './store';

export interface UpdateGiftResult {
  /** Accounts that received the v1.1 update pack now. */
  granted: number;
  /** Accounts that already had it (or the starter pack): nothing given. */
  skipped: number;
}

/**
 * "Paket Pembaruan v1.1" (Phase 11B-1): once to every account with a city that existed before
 * items (dony and bots included). Idempotent through the ledger: the grant key "update_v1_1"
 * can be used only once per player, and accounts created after the update (with the starter
 * pack) are skipped. Each grant writes an `item_grant` report, which the client shows as a toast
 * when the player comes in. One transaction per player; safe to run on every server start.
 */
export async function syncUpdateGifts(options: { prisma: PrismaClient; now?: () => Date; log?: { info: (msg: string) => void } }): Promise<UpdateGiftResult> {
  const { prisma } = options;
  const now = options.now ?? (() => new Date());
  const players = await prisma.player.findMany({ where: { city: { isNot: null } }, select: { id: true }, orderBy: { createdAt: 'asc' } });
  let granted = 0;
  let skipped = 0;
  for (const { id } of players) {
    const given = await prisma.$transaction(async (tx) => {
      if (await findOperation(tx, id, GRANT_KEYS.starterPack)) return false;
      const at = now();
      const result = await grantItems(tx, id, UPDATE_V1_1_PACK, 'update_v1_1', at, { idempotencyKey: GRANT_KEYS.updateV1_1 });
      if (result.replayed) return false;
      await createReport(tx, id, { kind: 'item_grant', source: 'update_v1_1', items: result.items });
      return true;
    });
    if (given) granted++;
    else skipped++;
  }
  if (granted > 0) options.log?.info(`v1.1 update pack given to ${granted} account(s) (${skipped} already had items)`);
  return { granted, skipped };
}
