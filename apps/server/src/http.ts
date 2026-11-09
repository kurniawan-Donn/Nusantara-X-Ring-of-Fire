import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import type { ApiErrorBody, ApiErrorCode, ApiIssue } from '@nusantarax/shared';

export function sendError(reply: FastifyReply, status: number, error: ApiErrorCode, issues?: ApiIssue[]) {
  const body: ApiErrorBody = issues ? { error, issues } : { error };
  return reply.code(status).send(body);
}

/**
 * Validates request input (body or params) with a shared zod schema.
 * On failure sends 400 `validation_failed` (messages are i18n keys) and returns null.
 */
export function parseInput<S extends z.ZodType>(schema: S, body: unknown, reply: FastifyReply): z.infer<S> | null {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const issues = result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
  void sendError(reply, 400, 'validation_failed', issues);
  return null;
}
