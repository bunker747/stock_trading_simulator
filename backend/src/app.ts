import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { credentialsStore, PROJECT_ROOT } from './config.js';
import { createAppKeyMiddleware } from './middleware/appKeyAuth.js';
import { accountRouter } from './routes/account.js';
import { authRouter } from './routes/auth.js';
import { marketRouter } from './routes/market.js';
import { simulateRouter } from './routes/simulate.js';
import { TossAPIError } from './tossClient.js';

export interface CreateAppOptions {
  /** Override APP_ACCESS_KEY (primarily for unit tests). */
  appAccessKeyOverride?: string | null;
}

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'capacitor://localhost',
  'http://localhost',
  'https://localhost',
  'tauri://localhost',
];

export function createApp(options?: CreateAppOptions) {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = new Set([
    ...DEFAULT_ALLOWED_ORIGINS,
    ...credentialsStore.corsOrigins,
  ]);

  const getExpectedKey = () =>
    options && 'appAccessKeyOverride' in options
      ? (options.appAccessKeyOverride ?? null)
      : credentialsStore.appAccessKey;

  app.use(
    cors((req, callback) => {
      const origin = req.header('origin');
      if (!origin || allowedOrigins.has(origin) || allowedOrigins.has('*')) {
        callback(null, {
          origin: true,
          credentials: true,
          allowedHeaders: ['Content-Type', 'Authorization', 'X-App-Key'],
        });
        return;
      }

      // Always allow same-origin requests (e.g. <script type="module" crossorigin> behind Caddy)
      const host = req.header('x-forwarded-host') || req.header('host');
      if (host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost === host) {
            callback(null, {
              origin: true,
              credentials: true,
              allowedHeaders: ['Content-Type', 'Authorization', 'X-App-Key'],
            });
            return;
          }
        } catch {
          // Invalid Origin header
        }
      }

      // Cleanly disallow unknown cross-origins without throwing HTTP 500
      callback(null, { origin: false });
    }),
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      runtime: 'typescript-express',
      auth_protected: Boolean(getExpectedKey()),
    });
  });

  app.get('/api/auth/access-check', (req, res) => {
    const expected = getExpectedKey();
    if (!expected) {
      res.json({ required: false, valid: true });
      return;
    }
    const provided = req.header('x-app-key')?.trim() || '';
    const bufA = Buffer.from(provided, 'utf-8');
    const bufB = Buffer.from(expected, 'utf-8');
    const valid = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
    res.json({ required: true, valid });
  });

  app.use(createAppKeyMiddleware(getExpectedKey));

  app.use('/api/auth', authRouter);
  app.use('/api/market', marketRouter);
  app.use('/api/account', accountRouter);
  app.use('/api/simulate', simulateRouter);

  // Serve built React frontend (frontend/dist) when available (e.g. Docker / single-VM cloud deployment)
  const frontendDistDir = path.join(PROJECT_ROOT, 'frontend', 'dist');
  const frontendIndexHtml = path.join(frontendDistDir, 'index.html');
  if (fs.existsSync(frontendIndexHtml)) {
    app.use(express.static(frontendDistDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(frontendIndexHtml);
    });
  }

  // Central error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof TossAPIError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.errorCode,
        detail: err.detail,
      });
      return;
    }

    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      res.status(400).json({
        error: firstIssue
          ? `요청 값이 올바르지 않습니다 (${firstIssue.path.join('.')}: ${firstIssue.message})`
          : '요청 값이 올바르지 않습니다.',
        code: 'VALIDATION_ERROR',
        detail: err.issues,
      });
      return;
    }

    const message = err instanceof Error ? err.message : '알 수 없는 서버 오류가 발생했습니다.';
    res.status(500).json({ error: message, code: 'INTERNAL_SERVER_ERROR' });
  });

  return app;
}
