import type { z } from 'zod';
import type { ApiErrorBody, ApiErrorCode, ApiIssue } from '@nusantarax/shared';

/** Error from the API; `code` maps to the i18n key `errors.<code>`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | 'network',
    readonly issues: ApiIssue[] = [],
    /** Extra detail, e.g. the UpgradeBlockReason of `upgrade_blocked`. */
    readonly reason?: string,
    /** `speedup_blocked`: what the speedup would do now (Phase 11B-2). */
    readonly preview?: unknown,
  ) {
    super(code);
  }

  /** i18n key that best describes this error. */
  get messageKey(): string {
    if (this.code === 'upgrade_blocked' && this.reason) return `upgradeBlocked.${this.reason}`;
    if (this.code === 'training_blocked' && this.reason) return `trainingBlocked.${this.reason}`;
    if (this.code === 'healing_blocked' && this.reason) return `healingBlocked.${this.reason}`;
    if (this.code === 'march_blocked' && this.reason) return `marchBlocked.${this.reason}`;
    if (this.code === 'alliance_blocked' && this.reason) return `allianceBlocked.${this.reason}`;
    if (this.code === 'migration_blocked' && this.reason) return `migrationBlocked.${this.reason}`;
    if (this.code === 'item_blocked' && this.reason) return `itemBlocked.${this.reason}`;
    if (this.code === 'speedup_blocked' && this.reason) return `speedupBlocked.${this.reason}`;
    if (this.code === 'survivors_blocked' && this.reason) return `survivorsBlocked.${this.reason}`;
    if (this.code === 'market_blocked' && this.reason) return `marketBlocked.${this.reason}`;
    if (this.code === 'quest_blocked' && this.reason) return `questBlocked.${this.reason}`;
    return `errors.${this.code}`;
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * Same-origin JSON request (the session lives in an httpOnly cookie the browser sends automatically).
 * Successful bodies are validated with the given shared schema.
 */
export async function api<S extends z.ZodType>(method: Method, path: string, schema: S, body?: unknown): Promise<z.infer<S>>;
export async function api(method: Method, path: string, schema: null, body?: unknown): Promise<void>;
export async function api(method: Method, path: string, schema: z.ZodType | null, body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network');
  }

  if (response.status === 204) return undefined;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(response.status, error.error ?? 'internal', error.issues ?? [], error.reason, error.preview);
  }
  return schema ? schema.parse(data) : undefined;
}
