import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedAuthUser;
  isDemoRequest?: boolean;
}

export class RequestValidationError extends Error {
  public readonly status = 400;
  public readonly code = 'VALIDATION_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'RequestValidationError';
  }
}

let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  if (process.env.FIREBASE_PROJECT_ID) {
    cachedProjectId = process.env.FIREBASE_PROJECT_ID.trim();
    return cachedProjectId;
  }
  try {
    const configPath = path.resolve(__dirname, '../firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    cachedProjectId = (parsed.projectId || '').trim();
    return cachedProjectId;
  } catch {
    return '';
  }
}

// Cache Google public X.509 certificates for verifying Firebase ID tokens
let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(FIREBASE_CERTS_URL, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Failed to load Firebase signing certificates (${res.status})`);
    }
    const certs = (await res.json()) as Record<string, string>;
    const cc = res.headers.get('cache-control') || '';
    const maxAgeMatch = cc.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 3600) : 1800;
    certCache = {
      certs,
      expiresAt: now + Math.max(60, maxAgeSec) * 1000,
    };
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedAuthUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    throw new Error('Unable to parse authentication token.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }

  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is unavailable on the server.');
  }

  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Token signing key not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isSigValid = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!isSigValid) {
    throw new Error('Invalid token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Authentication token expired.');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at timestamp.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
  };
}

// Lightweight in-memory sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();

// Periodically prune stale rate-limit buckets to bound memory usage
setInterval(() => {
  const cutoff = Date.now() - 60_000;
  for (const [key, timestamps] of rateBuckets.entries()) {
    const active = timestamps.filter((t) => t > cutoff);
    if (active.length === 0) rateBuckets.delete(key);
    else rateBuckets.set(key, active);
  }
}, 120_000).unref();

function checkRateLimit(bucketKey: string, maxPerMinute: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - 60_000;
  const existing = (rateBuckets.get(bucketKey) || []).filter((t) => t > windowStart);

  if (existing.length >= maxPerMinute) {
    const oldest = existing[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000));
    rateBuckets.set(bucketKey, existing);
    return { allowed: false, retryAfterSec };
  }

  existing.push(now);
  rateBuckets.set(bucketKey, existing);
  return { allowed: true, retryAfterSec: 0 };
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

export async function requireAuthAndRateLimit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const isDemoHeader = req.headers['x-fieldwise-demo'] === '1';
  const allowDemoApi = process.env.REQUIRE_AUTH_API !== 'true';
  const ip = getClientIp(req);

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Empty Bearer token.', code: 'AUTH_INVALID' });
      return;
    }
    try {
      const user = await verifyFirebaseIdToken(token);
      req.authUser = user;
      req.isDemoRequest = false;
      const rl = checkRateLimit(`uid:${user.uid}`, 60);
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        res.status(429).json({
          error: `Rate limit exceeded. Please retry in ${rl.retryAfterSec}s.`,
          code: 'RATE_LIMITED',
        });
        return;
      }
      next();
      return;
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid authentication token.',
        code: 'AUTH_INVALID',
      });
      return;
    }
  }

  if (authHeader) {
    res.status(401).json({ error: 'Unsupported Authorization scheme. Use Bearer token.', code: 'AUTH_INVALID' });
    return;
  }

  if (isDemoHeader && allowDemoApi) {
    req.isDemoRequest = true;
    const rl = checkRateLimit(`demo-ip:${ip}`, 25);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({
        error: `Demo rate limit exceeded. Please retry in ${rl.retryAfterSec}s.`,
        code: 'RATE_LIMITED',
      });
      return;
    }
    next();
    return;
  }

  res.status(401).json({
    error: 'Authentication required. Sign in with Google or use Demo Mode.',
    code: 'AUTH_REQUIRED',
  });
}

/**
 * Checks leading file magic bytes against declared MIME type for images and PDFs.
 */
export function verifyMediaMagicBytes(base64Data: string, mimeType: string): boolean {
  const sample = Buffer.from(base64Data.slice(0, 64), 'base64');
  if (sample.length < 4) return false;

  switch (mimeType) {
    case 'application/pdf':
      return sample.subarray(0, 4).toString('ascii') === '%PDF';
    case 'image/jpeg':
      return sample[0] === 0xff && sample[1] === 0xd8 && sample[2] === 0xff;
    case 'image/png':
      return sample[0] === 0x89 && sample[1] === 0x50 && sample[2] === 0x4e && sample[3] === 0x47;
    case 'image/gif':
      return sample.subarray(0, 3).toString('ascii') === 'GIF';
    case 'image/webp':
      return (
        sample.length >= 12 &&
        sample.subarray(0, 4).toString('ascii') === 'RIFF' &&
        sample.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    default:
      return false;
  }
}
