import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodType } from 'zod';
import { ApiError } from '../utils/api-error';

export type ValidateTarget = 'body' | 'query' | 'params';

function buildMessage(issues: { path: (string | number | symbol)[]; message: string }[]): string {
  return issues
    .map((issue) => `${issue.path.length > 0 ? issue.path.join('.') : 'input'}: ${issue.message}`)
    .join('; ');
}

/**
 * Validate a part of the request with a Zod schema.
 *
 * On failure it short-circuits with a 400 `ApiError` whose message lists
 * every issue as `path: message`, joined by `; `. On success the parsed
 * (defaults applied, transformed) value is written back onto the request so
 * downstream handlers see clean, typed input.
 */
export const validate =
  (schema: ZodType, target: ValidateTarget = 'body'): RequestHandler =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      next(ApiError.validation(`Validation failed: ${buildMessage(result.error.issues)}`));
      return;
    }

    const parsed = result.data as Record<string, unknown>;
    if (target === 'body') {
      req.body = parsed;
    } else {
      Object.assign(req[target] as object, parsed);
    }
    next();
  };
