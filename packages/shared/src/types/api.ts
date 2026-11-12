import { z } from 'zod';

/** Response body of GET /health. */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  db: z.enum(['ok', 'error']),
  /** Current world time scale, exposed so the client can display it without reading env. */
  timeScale: z.number().positive(),
  /** Server clock as ISO-8601 string. */
  serverTime: z.string(),
  /** Game version (root package.json), e.g. "1.0.0". */
  version: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
