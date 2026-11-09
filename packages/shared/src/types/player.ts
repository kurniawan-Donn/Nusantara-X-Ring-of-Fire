import { z } from 'zod';
import { ZONE_KEYS } from '../config/zones';
import { factionSchema, languageSchema } from './auth';

export const playerSchema = z.object({
  id: z.string(),
  username: z.string(),
  /** null until the player picks a faction right after registering. */
  faction: factionSchema.nullable(),
  language: languageSchema,
  isBot: z.boolean(),
  /** True while the one free faction change is still available. */
  canChangeFaction: z.boolean(),
});
export type PlayerView = z.infer<typeof playerSchema>;

/** City summary in /api/me. Buildings & resources live in CityState (GET /api/city). */
export const citySchema = z.object({
  id: z.string(),
  zone: z.enum(ZONE_KEYS),
  x: z.number().int().nullable(),
  y: z.number().int().nullable(),
});
export type CityView = z.infer<typeof citySchema>;

/** Response of GET /api/me and of every auth/player mutation. */
export const meResponseSchema = z.object({
  player: playerSchema,
  /** null until a faction has been chosen. */
  city: citySchema.nullable(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
