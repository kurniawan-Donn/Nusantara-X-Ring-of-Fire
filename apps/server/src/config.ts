import { z } from 'zod';
import { DEFAULT_TIME_SCALE } from '@nusantarax/shared';

export interface ServerConfig {
  databaseUrl: string;
  port: number;
  nodeEnv: 'development' | 'test' | 'production';
  timeScale: number;
  jwtSecret: string;
  /** Set when TIME_SCALE was provided but invalid and the default was used instead. */
  timeScaleWarning?: string;
}

export const JWT_SECRET_MIN_LENGTH = 32;

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SERVER_PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  TIME_SCALE: z.string().optional(),
  JWT_SECRET: z.string().min(JWT_SECRET_MIN_LENGTH, `JWT_SECRET must be at least ${JWT_SECRET_MIN_LENGTH} characters`),
});

/**
 * Parses the TIME_SCALE env value. Missing/empty -> default.
 * Returns null for invalid values (non-numeric, <= 0, infinite).
 */
export function parseTimeScale(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return DEFAULT_TIME_SCALE;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

/** Reads and validates server configuration. TIME_SCALE is only ever read here. */
export function loadConfig(env: NodeJS.ProcessEnv): ServerConfig {
  const parsed = envSchema.parse(env);
  const timeScale = parseTimeScale(parsed.TIME_SCALE);
  const config: ServerConfig = {
    databaseUrl: parsed.DATABASE_URL,
    port: parsed.SERVER_PORT,
    nodeEnv: parsed.NODE_ENV,
    timeScale: timeScale ?? DEFAULT_TIME_SCALE,
    jwtSecret: parsed.JWT_SECRET,
  };
  if (timeScale === null) {
    config.timeScaleWarning = `Invalid TIME_SCALE "${parsed.TIME_SCALE}", falling back to ${DEFAULT_TIME_SCALE}`;
  }
  return config;
}
