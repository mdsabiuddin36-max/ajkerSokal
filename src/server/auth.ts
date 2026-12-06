import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from './db.ts';
import type { PermissionCode, RoleName, UserSessionInfo } from '../types/news.ts';

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
export const SESSION_COOKIE_NAME = 'fulbaria_session';

export interface AuthPayload {
  userId: string;
  sessionId: string;
}

export interface AuthedRequest extends Request {
  user?: UserSessionInfo;
  sessionId?: string;
}

export function isNonUserRole(user: Pick<UserSessionInfo, 'roles'> | null | undefined): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  return user.roles.some((r) => r !== 'User');
}

export function getUserWithPermissions(userId: string): UserSessionInfo | null {
  const user = db
    .prepare(
      `SELECT id, name, email, phone, show_phone, whatsapp_number, show_whatsapp,
              facebook_url, show_facebook, address, avatar_url, bio,
              is_banned, two_factor_enabled, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        name: string;
        email: string;
        phone: string | null;
        show_phone: number;
        whatsapp_number: string | null;
        show_whatsapp: number;
        facebook_url: string | null;
        show_facebook: number;
        address: string | null;
        avatar_url: string | null;
        bio: string | null;
        is_banned: number;
        two_factor_enabled: number;
        created_at: string;
      }
    | undefined;

  if (!user) return null;

  const roleRows = db
    .prepare(
      `SELECT r.name FROM roles r
       JOIN user_roles ur ON ur.role_id = r.id
       WHERE ur.user_id = ?`
    )
    .all(userId) as { name: RoleName }[];

  const permRows = db
    .prepare(
      `SELECT DISTINCT p.code FROM permissions p
       JOIN role_permissions rp ON rp.permission_id = p.id
       JOIN user_roles ur ON ur.role_id = rp.role_id
       WHERE ur.user_id = ?`
    )
    .all(userId) as { code: PermissionCode }[];

  return {
    ...user,
    roles: roleRows.map((r) => r.name),
    permissions: permRows.map((p) => p.code),
  };
}

export function createSessionToken(userId: string, req: Request): string {
  const sessionId = crypto.randomUUID();
  const ua = req.headers['user-agent'] || 'Unknown';
  const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
  db.prepare('INSERT INTO user_sessions (id, user_id, user_agent, ip_address) VALUES (?, ?, ?, ?)').run(
    sessionId,
    userId,
    ua,
    ip
  );
  return jwt.sign({ userId, sessionId } satisfies AuthPayload, JWT_SECRET, { expiresIn: '7d' });
}

export function attachOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  try {
    const cookieHeader = req.headers.cookie || '';
    const cookies: Record<string, string> = {};
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx > -1) {
        const k = part.slice(0, idx).trim();
        const v = decodeURIComponent(part.slice(idx + 1).trim());
        cookies[k] = v;
      }
    }
    const bearerToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '';
    const token = bearerToken || cookies[SESSION_COOKIE_NAME];
    if (!token) return next();

    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    const sess = db
      .prepare('SELECT id, is_revoked FROM user_sessions WHERE id = ? AND user_id = ?')
      .get(decoded.sessionId, decoded.userId) as { id: string; is_revoked: number } | undefined;

    if (!sess || sess.is_revoked) return next();
    const user = getUserWithPermissions(decoded.userId);
    if (!user || user.is_banned) return next();

    db.prepare("UPDATE user_sessions SET last_seen_at = datetime('now') WHERE id = ?").run(sess.id);
    req.user = user;
    req.sessionId = sess.id;
  } catch {
    // Ignore invalid/expired tokens on optional auth
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'এই কাজের জন্য লগইন করা প্রয়োজন।' });
    return;
  }
  next();
}

export function requirePermission(permission: PermissionCode) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'অনুমোদিত নয়: অনুগ্রহ করে লগইন করুন।' });
      return;
    }
    if (!req.user.permissions.includes(permission) && !req.user.roles.includes('Super Admin')) {
      res.status(403).json({ error: 'এই কাজের জন্য আপনার পর্যাপ্ত অনুমতি নেই।' });
      return;
    }
    next();
  };
}

export function recordAudit(
  req: AuthedRequest,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: string
) {
  db.prepare(
    'INSERT INTO audit_logs (id, user_id, user_name, action, entity_type, entity_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    req.user?.id ?? null,
    req.user?.name ?? 'System',
    action,
    entityType,
    entityId,
    details ?? null,
    req.ip || '127.0.0.1'
  );
}

// Simple sliding-window in-memory rate limiter for public mutations
const rateBuckets = new Map<string, number[]>();
export function rateLimit(maxHits: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'ip'}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxHits) {
      res.status(429).json({ error: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}
