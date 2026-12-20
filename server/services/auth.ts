import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { UserProfile } from '../../src/types/rahbar.ts';
import { getEnvConfig } from '../config/env.ts';
import { getDb } from './database.ts';

const COOKIE_NAME = 'rahbar_session';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

interface TokenPayload {
  userId: string;
  email: string;
  exp: number;
}

export function signSessionToken(user: UserProfile): string {
  const { sessionSecret } = getEnvConfig();
  const payload: TokenPayload = {
    userId: user.id,
    email: user.email,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const { sessionSecret } = getEnvConfig();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', sessionSecret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!decoded.userId || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function isHttpsRequest(req?: Request): boolean {
  if (!req) return process.env.NODE_ENV === 'production';
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || proto.includes('https') || process.env.NODE_ENV === 'production';
}

export function setSessionCookie(res: Response, token: string, req?: Request) {
  const secure = isHttpsRequest(req);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    maxAge: 1000 * 60 * 60 * 24 * 14,
    path: '/',
  });
}

export function clearSessionCookie(res: Response, req?: Request) {
  const secure = isHttpsRequest(req);
  res.clearCookie(COOKIE_NAME, {
    path: '/',
    sameSite: secure ? 'none' : 'lax',
    secure,
  });
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[COOKIE_NAME] || null;
}

export function extractTokenFromRawHeaders(
  cookieHeader?: string,
  authHeader?: string,
  queryToken?: string | null
): string | null {
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  if (queryToken && queryToken.trim()) {
    return queryToken.trim();
  }
  const cookies = parseCookies(cookieHeader);
  return cookies[COOKIE_NAME] || null;
}

export function resolveUserFromToken(token: string | null): UserProfile | null {
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const db = getDb();
  return db.profiles.find((p) => p.id === payload.userId) || null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  const db = getDb();
  const user = db.profiles.find((p) => p.id === payload.userId);
  if (!user) {
    return res.status(401).json({ error: 'User profile not found.' });
  }
  req.user = user;
  next();
}

// Simple in-memory sliding window rate limiter for API security
const rateMap = new Map<string, number[]>();

export function rateLimit(maxRequests = 120, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const history = (rateMap.get(key) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait before sending more requests.',
      });
    }
    history.push(now);
    rateMap.set(key, history);
    next();
  };
}
