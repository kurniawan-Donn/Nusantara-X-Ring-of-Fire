import { z } from 'zod';
import {
  isTierAllowed,
  marchKindSchema,
  marchStatusSchema,
  RESOURCE_KEYS,
  UNIT_TYPES,
  type MarchKind,
  type MarchStatus,
  type MarchView,
  type ResourceAmounts,
  type ResourceKey,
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
export interface MarchRecord extends Omit<March, 'troops' | 'path' | 'times' | 'kind' | 'status'> {
  kind: MarchKind;
  status: MarchStatus;
  troops: UnitStack[];
  path: { x: number; y: number }[];
  times: number[];
}

export function parseMarch(row: March): MarchRecord {
  return {
    ...row,
    kind: marchKindSchema.parse(row.kind),
    status: marchStatusSchema.parse(row.status),
    troops: stacksSchema.parse(JSON.parse(row.troops)).filter((s) => isTierAllowed(s.unitType, s.tier as Tier)) as UnitStack[],
    path: pathSchema.parse(JSON.parse(row.path)),
    times: timesSchema.parse(JSON.parse(row.times)),
  };
}

export function cargoOf(march: Pick<March, 'cargoFood' | 'cargoObsidian' | 'cargoSulfur' | 'cargoGeothermal'>): ResourceAmounts {
  return { food: march.cargoFood, obsidian: march.cargoObsidian, sulfur: march.cargoSulfur, geothermal: march.cargoGeothermal };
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
export function toMarchView(m: MarchRecord): MarchView {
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
        ? { resource: m.gatherResource, level: m.gatherLevel, amount: m.gatherAmount, startedAt: m.gatherStartedAt?.toISOString() ?? null }
        : null,
    cargo: cargoOf(m),
  };
}
