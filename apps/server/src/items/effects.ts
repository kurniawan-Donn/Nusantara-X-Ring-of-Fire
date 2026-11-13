import { changeStamina } from '../players/stamina';
import { rollLootTimes, type ItemEffect, type ItemEffectKind, type ItemUseResult, type Rng } from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { readCityState } from '../city/engine';
import { grantItems } from './store';

/**
 * Item effect handlers (Phase 11B-1), one per `effect.kind`. A new kind of item (hero, event)
 * adds a handler here and entries in config/items.ts; nothing else changes. Handlers run inside
 * the use transaction after the item was taken, so a throw rolls everything back.
 */

export interface EffectContext {
  tx: Db;
  playerId: string;
  cityId: string;
  at: Date;
  timeScale: number;
  rng: Rng;
  /** How many of the item are used at once. */
  count: number;
  /** The use operation (chest contents reference it). */
  operationId: string;
}

/** `null` = the item is not used from the inventory (speedups go on a queue, Phase 11B-2). */
export type EffectHandler<K extends ItemEffectKind> = ((effect: Extract<ItemEffect, { kind: K }>, ctx: EffectContext) => Promise<ItemUseResult>) | null;
export type EffectHandlers = { [K in ItemEffectKind]: EffectHandler<K> };

export const ITEM_EFFECTS: EffectHandlers = {
  /**
   * Resource pack: added on top of what the city has (the city was caught up first). May exceed
   * the warehouse (decided 2026-11-13): the surplus is not protected and production of that
   * resource stops until the amount falls below capacity (accrueResources).
   */
  resource: async (effect, ctx) => {
    const amount = effect.amount * ctx.count;
    const row = await ctx.tx.resources.findUniqueOrThrow({ where: { cityId: ctx.cityId } });
    const total = row[effect.resource] + amount;
    await ctx.tx.resources.update({ where: { cityId: ctx.cityId }, data: { [effect.resource]: total } });
    const state = await readCityState(ctx.tx, ctx.cityId, ctx.at, ctx.timeScale);
    return { kind: 'resource', resource: effect.resource, amount, overCapacity: total > state.capacity };
  },
  /** Chest: draws its loot table once per chest and grants the contents. */
  chest: async (effect, ctx) => {
    const items = rollLootTimes(effect.lootTableId, ctx.count, ctx.rng);
    await grantItems(ctx.tx, ctx.playerId, items, 'chest_open', ctx.at, { reference: ctx.operationId });
    return { kind: 'chest', items };
  },
  speedup: null,
  /** Stamina potion (Phase 11B-1c): may go above the maximum (refill waits until it is below again). */
  stamina: async (effect, ctx) => {
    const amount = effect.amount * ctx.count;
    const value = await changeStamina(ctx.tx, ctx.playerId, amount, ctx.at, ctx.timeScale);
    return { kind: 'stamina', amount, value };
  },
};

/** Runs the handler of an effect (null when the item cannot be used from the inventory). */
export function effectHandler(effect: ItemEffect, handlers: EffectHandlers = ITEM_EFFECTS): ((ctx: EffectContext) => Promise<ItemUseResult>) | null {
  const handler = handlers[effect.kind] as EffectHandler<typeof effect.kind>;
  if (!handler) return null;
  return (ctx) => (handler as (e: ItemEffect, c: EffectContext) => Promise<ItemUseResult>)(effect, ctx);
}
