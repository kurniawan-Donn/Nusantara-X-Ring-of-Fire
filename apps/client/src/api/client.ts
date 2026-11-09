import type { z } from 'zod';
import type { ApiErrorBody, ApiErrorCode, ApiIssue } from '@nusantarax/shared';

/** Error from the API; `code` maps to the i18n key `errors.<code>`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | 'network',
    readonly issues: ApiIssue[] = [],
  ) {
    super(code);
  }
}

type Method = 'GET' | 'POST' | 'PATCH';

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
    throw new ApiError(response.status, error.error ?? 'internal', error.issues ?? []);
  }
  return schema ? schema.parse(data) : undefined;
}
