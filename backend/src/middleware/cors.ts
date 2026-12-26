import type { NextFunction, Request, Response } from 'express';

// Strictly anchored pattern so only genuine *.vercel.app HTTPS origins match
const VERCEL_PREVIEW_PATTERN = /^https:\/\/[a-z0-9-]+(?:-[a-z0-9-]+)*\.vercel\.app$/i;

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export interface CorsConfig {
  exactOrigins: Set<string>;
  allowVercelPreviews: boolean;
}

export function buildCorsConfig(): CorsConfig {
  const exactOrigins = new Set<string>();

  const envSources = [
    process.env.FRONTEND_URL,
    process.env.APP_URL,
    ...(process.env.ALLOWED_ORIGINS ?? '').split(','),
  ];

  for (const raw of envSources) {
    if (!raw) continue;
    const normalized = normalizeOrigin(raw);
    if (normalized) exactOrigins.add(normalized);
  }

  // Always allow local dev origins outside strict production opt-out
  if (process.env.NODE_ENV !== 'production') {
    for (const devOrigin of DEFAULT_DEV_ORIGINS) {
      exactOrigins.add(devOrigin);
    }
  }

  const allowVercelPreviews =
    (process.env.ALLOW_VERCEL_PREVIEWS ?? 'true').toLowerCase() === 'true';

  return { exactOrigins, allowVercelPreviews };
}

export function isOriginAllowed(
  origin: string,
  req: Request,
  config: CorsConfig,
): boolean {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;

  if (config.exactOrigins.has(normalized)) {
    return true;
  }

  if (config.allowVercelPreviews && VERCEL_PREVIEW_PATTERN.test(normalized)) {
    return true;
  }

  // Allow same-origin requests behind reverse proxies (Render, Cloud Run, AI Studio)
  const forwardedHost = req.headers['x-forwarded-host'];
  const hostHeader =
    (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0] : undefined) ??
    req.headers.host;
  if (hostHeader) {
    const reqHost = new URL(normalized).host.toLowerCase();
    if (reqHost === hostHeader.trim().toLowerCase()) {
      return true;
    }
  }

  return false;
}

export function createCorsMiddleware() {
  const config = buildCorsConfig();

  return (req: Request, res: Response, next: NextFunction): void => {
    const originHeader = req.headers.origin;
    res.setHeader('Vary', 'Origin');

    // Non-browser requests (health checks, curl, server-to-server) have no Origin header
    if (typeof originHeader !== 'string' || originHeader.length === 0) {
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
      return;
    }

    const allowed = isOriginAllowed(originHeader, req, config);

    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', originHeader);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With',
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }

    if (req.method === 'OPTIONS') {
      if (!allowed) {
        res.status(403).json({
          error: 'Origin not allowed by CORS policy',
        });
        return;
      }
      res.status(204).end();
      return;
    }

    next();
  };
}
