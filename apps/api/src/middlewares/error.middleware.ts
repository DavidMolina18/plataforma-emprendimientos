import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env, isDevelopment } from '../config/env';
import { ApiError } from '../utils/api-error';

/**
 * Global error middleware. All failures funnel here.
 *
 * Base shape is `{ success: false, error: string }`. In non-production
 * environments, 5xx responses additionally carry `stack` so the real cause
 * is never hidden behind a generic 500 while debugging.
 *
 * - ApiError  -> its own status code and message (5xx also logged here, so
 *                handlers never need ad-hoc console.error calls)
 * - ZodError  -> 400 with the issues folded into one message string
 * - other     -> 500 logging server-side details; client gets the real
 *                message in non-production, a generic one in production
 */
export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ApiError) {
    if (err.statusCode >= 500) {
      console.error(`[api] ${err.statusCode} ${err.message}`);
      if (isDevelopment) {
        console.error(err.stack ?? '(no stack)');
      }
    }

    const payload: Record<string, unknown> = { success: false, error: err.message };
    if (isDevelopment && err.statusCode >= 500) {
      payload.stack = err.stack;
    }
    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    const message =
      err.issues
        .map((issue) => `${issue.path.length > 0 ? issue.path.join('.') : 'input'}: ${issue.message}`)
        .join('; ') || 'Validation failed';
    res.status(400).json({ success: false, error: message });
    return;
  }

  console.error('[api] Unhandled error:', err);
  const message = isDevelopment && err instanceof Error ? err.message : 'Internal server error';
  const payload: Record<string, unknown> = { success: false, error: message };
  if (isDevelopment && err instanceof Error) {
    payload.stack = err.stack;
  }
  res.status(500).json(payload);
}
