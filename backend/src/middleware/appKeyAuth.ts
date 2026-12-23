import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Optional personal access password middleware for cloud deployments.
 * - If `getExpectedKey()` returns null/empty (local dev default), all requests pass through.
 * - If set (e.g. `APP_ACCESS_KEY` on Oracle Cloud), every `/api/*` request except `/api/health`
 *   and `/api/auth/access-check` must provide matching `X-App-Key` (or `Authorization: Bearer ...`).
 */
export function createAppKeyMiddleware(getExpectedKey: () => string | null) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const expected = getExpectedKey();
    if (!expected) {
      next();
      return;
    }

    // Only protect /api/* endpoints; allow static frontend assets & SPA routes to load
    if (!req.path.startsWith('/api/') && req.path !== '/api') {
      next();
      return;
    }

    // Allow CORS preflight and public health / access-check probes
    if (
      req.method === 'OPTIONS' ||
      req.path === '/api/health' ||
      req.path === '/api/auth/access-check'
    ) {
      next();
      return;
    }

    const headerKey = req.header('x-app-key')?.trim();
    const authHeader = req.header('authorization')?.trim();
    const bearerKey =
      authHeader && authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const provided = headerKey || bearerKey || '';
    if (!provided || !safeEqual(provided, expected)) {
      res.status(401).json({
        error: '서버 접속 비밀번호(APP_ACCESS_KEY)가 필요합니다.',
        code: 'APP_KEY_REQUIRED',
      });
      return;
    }

    next();
  };
}
