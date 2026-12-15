import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { AppError } from '../utils/AppError.js';

type Schemas = { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny };

export interface Validated<B = unknown, Q = unknown, P = unknown> {
  body: B;
  query: Q;
  params: P;
}

declare module 'express-serve-static-core' {
  interface Request {
    validated?: Validated;
  }
}

/**
 * Validates and coerces request parts with zod. Unknown keys are stripped,
 * which also blocks NoSQL operator injection through the body.
 * Parsed values are stored on `req.validated` (Express 5 makes `req.query` read-only).
 */
export function validate(schemas: Schemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const out: Validated = { body: undefined, query: undefined, params: undefined };
    const issues: { location: string; path: string; code: string }[] = [];
    for (const key of ['body', 'query', 'params'] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {}, { reportInput: true });
      if (result.success) {
        out[key] = result.data;
      } else {
        for (const issue of result.error.issues) {
          issues.push({ location: key, path: issue.path.join('.'), code: issueCode(issue) });
        }
      }
    }
    if (issues.length) return next(AppError.badRequest('VALIDATION_ERROR', issues));
    req.validated = out;
    next();
  };
}

const CODE_RE = /^[A-Z][A-Z0-9_]*$/;

/**
 * Our schemas give their own codes as messages (e.g. INVALID_EMAIL). Zod's
 * built-in messages are English sentences, so those become stable codes the
 * client can translate.
 */
function issueCode(issue: z.core.$ZodIssue): string {
  if (CODE_RE.test(issue.message)) return issue.message;
  if (issue.code === 'invalid_type' && issue.input === undefined) return 'REQUIRED';
  return 'INVALID';
}

export function getValidated<S extends Schemas>(req: Request) {
  return req.validated as Validated<
    S['body'] extends ZodTypeAny ? z.infer<S['body']> : undefined,
    S['query'] extends ZodTypeAny ? z.infer<S['query']> : undefined,
    S['params'] extends ZodTypeAny ? z.infer<S['params']> : undefined
  >;
}
