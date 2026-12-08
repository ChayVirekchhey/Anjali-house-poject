import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';

let cachedSecret: string | null = null;

function getJwtSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  if (cachedSecret) return cachedSecret;
  try {
    const dataDir = path.resolve(process.cwd(), 'data');
    const secretFile = path.join(dataDir, '.jwt_secret');
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) {
        cachedSecret = existing;
        return cachedSecret;
      }
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    cachedSecret = generated;
    return cachedSecret;
  } catch {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    return cachedSecret;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export type UserRole = 'ADMIN' | 'STAFF' | 'STUDENT';

export interface AuthTokenPayload {
  sub: number;
  username: string;
  email: string;
  role: UserRole;
  fullName: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4;
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + (pad ? '='.repeat(4 - pad) : '');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function signJwt(payload: Omit<AuthTokenPayload, 'iat' | 'exp'>, ttlSeconds = 60 * 60 * 24 * 30): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: AuthTokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const headerEncoded = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadEncoded = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${headerEncoded}.${payloadEncoded}`;
  const sig = crypto.createHmac('sha256', getJwtSecret()).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifyJwt(token: string): AuthTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const data = `${headerB64}.${payloadB64}`;
    const expectedSig = base64UrlEncode(crypto.createHmac('sha256', getJwtSecret()).update(data).digest());
    const sigBuf = Buffer.from(sigB64);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(payloadB64)) as AuthTokenPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }
  const payload = verifyJwt(token);
  if (!payload) {
    res.status(401).json({ success: false, error: 'Invalid or expired session token' });
    return;
  }
  req.user = payload;
  next();
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifyJwt(token);
    if (payload) req.user = payload;
  }
  next();
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ success: false, error: 'Authentication required' });
        return;
      }
      const payload = verifyJwt(token);
      if (!payload) {
        res.status(401).json({ success: false, error: 'Invalid or expired session token' });
        return;
      }
      req.user = payload;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ success: false, error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}

// Simple in-memory sliding-window rate limiter for auth endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();

export function rateLimitAuth(maxAttempts = 30, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const existing = rateBucket.get(key);
    if (!existing || existing.resetAt < now) {
      rateBucket.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (existing.count >= maxAttempts) {
      res.status(429).json({ success: false, error: 'Too many authentication attempts. Please wait a moment.' });
      return;
    }
    existing.count += 1;
    next();
  };
}

// Track consecutive failed login attempts per (ip + identifier) to enforce temporary lockout
const loginFailureBuckets = new Map<string, { failures: number; lockedUntil: number }>();

export function checkLoginLockout(key: string): { locked: boolean; retryAfterSec: number } {
  const entry = loginFailureBuckets.get(key);
  if (!entry) return { locked: false, retryAfterSec: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return { locked: true, retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    loginFailureBuckets.delete(key);
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordLoginFailure(key: string, maxFailures = 5, lockDurationMs = 15 * 60_000): { locked: boolean } {
  const now = Date.now();
  const prev = loginFailureBuckets.get(key);
  const failures = (prev && prev.lockedUntil <= now ? prev.failures : 0) + 1;
  const locked = failures >= maxFailures;
  loginFailureBuckets.set(key, {
    failures,
    lockedUntil: locked ? now + lockDurationMs : 0,
  });
  return { locked };
}

export function clearLoginFailures(key: string): void {
  loginFailureBuckets.delete(key);
}

