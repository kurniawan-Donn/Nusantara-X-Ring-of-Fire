import { z } from 'zod';
import {
  attackTargetKindSchema,
  isTierAllowed,
  marchKindSchema,
  marchStatusSchema,
  RESOURCE_KEYS,
  UNIT_TYPES,
  type AttackTargetKind,
  type MarchKind,
  type MarchStatus,
  type MarchView,
  type ResourceAmounts,
  type ResourceKey,
  type TimeWindow,
  type Tier,
  type UnitStack,
} from '@nusantarax/shared';
import type { March } from '../generated/prisma/client';

const stacksSchema = z.array(
  z.object({ unitType: z.enum(UNIT_TYPES), tier: z.union([z.literal(1), z.literal(2), z.literal(3)]), count: z.number().int() }),
);
const pathSchema = z.array(z.object({ x: z.number(), y: z.number() }));
const timesSchema = z.array(z.number());

/** A March row with its JSON columns parsed. */
export interface MarchRecord extends Omit<March, 'troops' | 'path' | 'times' | 'kind' | 'status' | 'wounded' | 'targetKind'> {
  kind: MarchKind;
  status: MarchStatus;
  troops: UnitStack[];
  /** Wounded carried home after a battle. */
  wounded: UnitStack[];
  targetKind: AttackTargetKind | null;
  path: { x: number; y: number }[];
  times: number[];
}

/** Parses a JSON UnitStack[] column, dropping unknown/invalid stacks. */
export function parseStacks(json: string): UnitStack[] {
  return stacksSchema.parse(JSON.parse(json)).filter((s) => s.count > 0 && isTierAllowed(s.unitType, s.tier as Tier)) as UnitStack[];
}

export function parseMarch(row: March): MarchRecord {
  return {
    ...row,
    kind: marchKindSchema.parse(row.kind),
    status: marchStatusSchema.parse(row.status),
    troops: parseStacks(row.troops),
    wounded: parseStacks(row.wounded),
    targetKind: row.targetKind === null ? null : attackTargetKindSchema.parse(row.targetKind),
    path: pathSchema.parse(JSON.parse(row.path)),
    times: timesSchema.parse(JSON.parse(row.times)),
  };
}

export function cargoOf(march: Pick<March, 'cargoFood' | 'cargoObsidian' | 'cargoSulfur' | 'cargoGeothermal'>): ResourceAmounts {
  return { food: march.cargoFood, obsidian: march.cargoObsidian, sulfur: march.cargoSulfur, geothermal: march.cargoGeothermal };
}

/** Cargo columns for a full set of amounts. */
export function cargoFrom(amounts: ResourceAmounts) {
  return { cargoFood: amounts.food, cargoObsidian: amounts.obsidian, cargoSulfur: amounts.sulfur, cargoGeothermal: amounts.geothermal };
}

/** Cargo columns holding `amount` of one resource. */
export function cargoColumns(resource: ResourceKey | null, amount: number) {
  const cargo = { cargoFood: 0, cargoObsidian: 0, cargoSulfur: 0, cargoGeothermal: 0 };
  if (!resource || amount <= 0) return cargo;
  const column = { food: 'cargoFood', obsidian: 'cargoObsidian', sulfur: 'cargoSulfur', geothermal: 'cargoGeothermal' } as const;
  cargo[column[resource]] = amount;
  return cargo;
}

export function isResourceKey(value: string | null): value is ResourceKey {
  return value !== null && (RESOURCE_KEYS as readonly string[]).includes(value);
}

/** Public view of the player's own march. */
export function toMarchView(m: MarchRecord, pauses: readonly TimeWindow[] = []): MarchView {
  return {
    id: m.id,
    kind: m.kind,
    status: m.status,
    troops: m.troops,
    path: m.path,
    times: m.times,
    startsAt: m.startsAt.toISOString(),
    endsAt: m.endsAt.toISOString(),
    target: { x: m.targetX, y: m.targetY },
    gather:
      m.kind === 'gather' && isResourceKey(m.gatherResource) && m.gatherLevel !== null
        ? { resource: m.gatherResource, level: m.gatherLevel, amount: m.gatherAmount, startedAt: m.gatherStartedAt?.toISOString() ?? null, multiplier: m.gatherMultiplier, pauses: pauses.map((w) => ({ from: new Date(w.from).toISOString(), to: new Date(w.to).toISOString() })) }
        : null,
    cargo: cargoOf(m),
    attack: (m.kind === 'attack' || m.kind === 'garrison') && m.targetKind ? { targetKind: m.targetKind, campLevel: m.targetKind === 'camp' ? m.gatherLevel : null } : null,
    wounded: m.wounded,
  };
}
