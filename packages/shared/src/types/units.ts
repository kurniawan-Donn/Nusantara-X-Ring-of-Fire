import { z } from 'zod';
import { UNIT_TYPES } from '../config/units';

export const unitTypeSchema = z.enum(UNIT_TYPES, { error: 'validation.unit.invalid' });
export const tierSchema = z.union([z.literal(1), z.literal(2), z.literal(3)], { error: 'validation.tier.invalid' });

const countSchema = z
  .number({ error: 'validation.count.invalid' })
  .int('validation.count.invalid')
  .min(1, 'validation.count.invalid')
  .max(100_000, 'validation.count.invalid');

/** A positive number of units of one type and tier (request input). */
export const unitStackSchema = z.object({ unitType: unitTypeSchema, tier: tierSchema, count: countSchema });
