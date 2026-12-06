import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Response } from 'express';
import multer from 'multer';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { db } from './db.ts';
import {
  attachOptionalUser,
  createSessionToken,
  getUserWithPermissions,
  isNonUserRole,
  rateLimit,
  recordAudit,
  requireAuth,
  requirePermission,
  SESSION_COOKIE_NAME,
  type AuthedRequest,
} from './auth.ts';
import { queryUserNotifications } from './routes-public.ts';
import { calculateReadingTimeSec, extractArticleReadableText, slugifyText, toEnglishDigits } from '../utils/bangla.ts';

export const cmsRouter = Router();
cmsRouter.use(attachOptionalUser);

function getOrCreateInternalVaultSecret(): string {
  const envKey = process.env.CREDENTIAL_VAULT_KEY || process.env.JWT_SECRET;
  if (envKey) return envKey;
  const existing = db.prepare("SELECT value FROM settings WHERE key = '_internal_vault_secret'").get() as
    | { value: string }
    | undefined;
  if (existing?.value) return existing.value;
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('_internal_vault_secret', ?) ON CONFLICT(key) DO NOTHING"
  ).run(generated);
  const row = db.prepare("SELECT value FROM settings WHERE key = '_internal_vault_secret'").get() as
    | { value: string }
    | undefined;
  return row?.value || generated;
}

function getVaultKey(): Buffer {
  return crypto.createHash('sha256').update(getOrCreateInternalVaultSecret()).digest();
}

function encryptVaultPassword(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptVaultPassword(payload: string): string | null {
  try {
    const parts = payload.split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, encHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function parseSafeSocialUrl(raw: string | null | undefined): { valid: boolean; value: string | null | undefined } {
  if (raw === undefined) return { valid: true, value: undefined };
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { valid: true, value: null };
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return { valid: false, value: null };
  }
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !parsed.hostname.includes('.')) {
      return { valid: false, value: null };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return { valid: false, value: null };
  }
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'অনুগ্রহ করে লগইন করুন।' });
    return;
  }
  if (!req.user.roles.includes('Super Admin')) {
    res.status(403).json({ error: 'এই কার্যক্রম শুধুমাত্র সুপার অ্যাডমিনের জন্য সংরক্ষিত।' });
    return;
  }
  next();
}

function createNotification(input: {
  userId?: string | null;
  title: string;
  message: string;
  linkUrl?: string | null;
  notifType?: 'breaking' | 'comment_reply' | 'category' | 'system';
}) {
  db.prepare(
    'INSERT INTO notifications (id, user_id, title, message, link_url, notif_type, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
  ).run(
    crypto.randomUUID(),
    input.userId ?? null,
    input.title,
    input.message,
    input.linkUrl ?? null,
    input.notifType ?? 'system',
    new Date().toISOString()
  );
}

function notifyArticlePublished(articleId: string, headline: string, summary: string | null, isBreaking: boolean) {
  const row = db
    .prepare(
      'SELECT a.slug, c.slug as category_slug FROM articles a JOIN categories c ON c.id = a.category_id WHERE a.id = ?'
    )
    .get(articleId) as { slug: string; category_slug: string } | undefined;
  const linkUrl = row ? `/${row.category_slug}/${row.slug}` : null;
  if (linkUrl) {
    const existing = db.prepare('SELECT id FROM notifications WHERE link_url = ? LIMIT 1').get(linkUrl);
    if (existing) return;
  }
  createNotification({
    userId: null,
    title: isBreaking ? `ব্রেকিং: ${headline}` : 'নতুন সংবাদ প্রকাশিত',
    message: summary || headline,
    linkUrl,
    notifType: isBreaking ? 'breaking' : 'category',
  });
}

const uploadDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype) || !ALLOWED_IMAGE_EXTS.has(ext)) {
      cb(new Error('কেবলমাত্র JPG, JPEG, PNG, WEBP বা AVIF ছবি আপলোড করা যাবে। ভিডিও অনুমোদিত নয়।'));
      return;
    }
    cb(null, true);
  },
});

function getSessionCookieOptions(req: { secure?: boolean; headers: Record<string, string | string[] | undefined> }, maxAge?: number) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const isHttps = Boolean(req.secure || forwardedProto === 'https');
  return {
    httpOnly: true,
    sameSite: isHttps ? ('none' as const) : ('lax' as const),
    secure: isHttps,
    ...(maxAge !== undefined ? { maxAge } : {}),
    path: '/',
  };
}

function setSessionCookie(
  req: { secure?: boolean; headers: Record<string, string | string[] | undefined> },
  res: { cookie: (name: string, val: string, opts: Record<string, unknown>) => void },
  token: string
) {
  res.cookie(SESSION_COOKIE_NAME, token, getSessionCookieOptions(req, 7 * 24 * 60 * 60 * 1000));
}

// ==========================================
// 1. AUTHENTICATION & USER SESSION ROUTES
// ==========================================

cmsRouter.post('/auth/register', rateLimit(10, 60000), (req, res) => {
  const regFlag = db.prepare("SELECT value FROM settings WHERE key = 'enable_registration'").get() as
    | { value: string }
    | undefined;
  if (regFlag && regFlag.value === 'false') {
    res.status(403).json({ error: 'নতুন নিবন্ধন সাময়িকভাবে বন্ধ রয়েছে।' });
    return;
  }

  const schema = z.object({
    name: z.string().trim().min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।'),
    email: z.string().trim().email('সঠিক ইমেইল দিন।'),
    phone: z.string().trim().optional(),
    password: z.string().min(6, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'তথ্য সঠিক নয়।' });
    return;
  }

  const emailLower = parsed.data.email.toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(emailLower);
  if (exists) {
    res.status(409).json({ error: 'এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট খোলা হয়েছে।' });
    return;
  }

  const userId = crypto.randomUUID();
  const hash = bcrypt.hashSync(parsed.data.password, 10);
  db.prepare('INSERT INTO users (id, name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)').run(
    userId,
    parsed.data.name,
    emailLower,
    parsed.data.phone || null,
    hash
  );

  const userRole = db.prepare("SELECT id FROM roles WHERE name = 'User'").get() as { id: string } | undefined;
  if (userRole) {
    db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)').run(userId, userRole.id);
  }

  const token = createSessionToken(userId, req);
  setSessionCookie(req, res, token);
  const user = getUserWithPermissions(userId);
  res.status(201).json({ user, token });
});

cmsRouter.post('/account-requests', rateLimit(6, 60000), (req, res) => {
  const schema = z.object({
    applicant_name: z.string().trim().min(2, 'এনআইডি অনুযায়ী পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।').max(120),
    father_name: z.string().trim().min(2, 'পিতার নাম কমপক্ষে ২ অক্ষরের হতে হবে।').max(120),
    mother_name: z.string().trim().min(2, 'মাতার নাম কমপক্ষে ২ অক্ষরের হতে হবে।').max(120),
    date_of_birth: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'সঠিক জন্ম তারিখ নির্বাচন করুন।'),
    nid_number: z.string().trim().min(10, 'সঠিক বাংলাদেশী এনআইডি নম্বর দিন।').max(30),
    permanent_address: z.string().trim().min(4, 'স্থায়ী ঠিকানা কমপক্ষে ৪ অক্ষরের হতে হবে।').max(400),
    present_address: z.string().trim().max(400).optional(),
    requested_role: z.enum(['Reporter', 'Editor']).default('Reporter'),
    email: z.string().trim().email('সঠিক ইমেইল ঠিকানা দিন।').max(150),
    phone: z.string().trim().min(11, 'সঠিক বাংলাদেশী মোবাইল নম্বর দিন।').max(25),
    reason: z.string().trim().max(600).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'আবেদনের তথ্য সঠিক নয়।' });
    return;
  }

  const normalizedNid = toEnglishDigits(parsed.data.nid_number).replace(/[\s-]/g, '');
  if (!/^(\d{10}|\d{13}|\d{17})$/.test(normalizedNid)) {
    res.status(400).json({ error: 'বাংলাদেশী এনআইডি নম্বর অবশ্যই ১০, ১৩ অথবা ১৭ সংখ্যার হতে হবে।' });
    return;
  }

  const normalizedPhone = toEnglishDigits(parsed.data.phone).replace(/[\s-]/g, '');
  if (!/^(\+?88)?01[3-9]\d{8}$/.test(normalizedPhone)) {
    res.status(400).json({ error: 'সঠিক বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
    return;
  }

  const dobDate = new Date(`${parsed.data.date_of_birth}T00:00:00Z`);
  const dobYear = dobDate.getUTCFullYear();
  const currentYear = new Date().getUTCFullYear();
  if (Number.isNaN(dobDate.getTime()) || dobYear < 1920 || dobYear > currentYear - 10) {
    res.status(400).json({ error: 'জন্ম তারিখ সঠিক নয় (ন্যূনতম বয়স ১০ বছর হতে হবে)।' });
    return;
  }

  const emailLower = parsed.data.email.toLowerCase();
  const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(emailLower);
  if (existingUser) {
    res.status(409).json({ error: 'এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট চালু রয়েছে।' });
    return;
  }

  const existingPending = db
    .prepare(
      "SELECT id FROM account_requests WHERE status = 'pending' AND (email = ? OR nid_number = ?) LIMIT 1"
    )
    .get(emailLower, normalizedNid);
  if (existingPending) {
    res.status(409).json({
      error: 'এই ইমেইল বা এনআইডি নম্বর দিয়ে ইতিমধ্যে একটি আবেদন সুপার অ্যাডমিনের পর্যালোচনায় রয়েছে।',
    });
    return;
  }

  const reqId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO account_requests
      (id, applicant_name, father_name, mother_name, date_of_birth, nid_number, permanent_address, present_address, requested_role, email, phone, reason, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    reqId,
    parsed.data.applicant_name,
    parsed.data.father_name,
    parsed.data.mother_name,
    parsed.data.date_of_birth,
    normalizedNid,
    parsed.data.permanent_address,
    parsed.data.present_address || null,
    parsed.data.requested_role,
    emailLower,
    normalizedPhone,
    parsed.data.reason || null,
    nowIso
  );

  const superAdmins = db
    .prepare(
      "SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE r.name = 'Super Admin'"
    )
    .all() as { id: string }[];
  for (const sa of superAdmins) {
    createNotification({
      userId: sa.id,
      title: 'নতুন অ্যাকাউন্টের আবেদন এসেছে',
      message: `${parsed.data.applicant_name} (${parsed.data.requested_role}) এনআইডি তথ্যসহ অ্যাকাউন্টের জন্য আবেদন করেছেন।`,
      linkUrl: '/admin?tab=users',
      notifType: 'system',
    });
  }

  res.status(201).json({
    ok: true,
    id: reqId,
    message: 'আপনার আবেদন সুপার অ্যাডমিনের কাছে সফলভাবে পাঠানো হয়েছে।',
  });
});

cmsRouter.post('/auth/login', rateLimit(15, 60000), (req, res) => {
  const schema = z.object({
    email: z.string().trim().email('সঠিক ইমেইল দিন।'),
    password: z.string().min(1, 'পাসওয়ার্ড লিখুন।'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'লগইন তথ্য সঠিক নয়।' });
    return;
  }

  const row = db
    .prepare('SELECT id, password_hash, is_banned FROM users WHERE email = ?')
    .get(parsed.data.email.toLowerCase()) as
    | { id: string; password_hash: string; is_banned: number }
    | undefined;

  if (!row || !bcrypt.compareSync(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।' });
    return;
  }
  if (row.is_banned) {
    res.status(403).json({ error: 'আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।' });
    return;
  }

  const token = createSessionToken(row.id, req);
  setSessionCookie(req, res, token);
  const user = getUserWithPermissions(row.id);
  res.json({ user, token });
});

cmsRouter.post('/auth/logout', (req: AuthedRequest, res) => {
  if (req.sessionId) {
    db.prepare('UPDATE user_sessions SET is_revoked = 1 WHERE id = ?').run(req.sessionId);
  }
  res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
  res.json({ ok: true });
});

cmsRouter.post('/auth/logout-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ?').run(req.user!.id);
  res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
  res.json({ ok: true });
});

cmsRouter.get('/auth/me', (req: AuthedRequest, res) => {
  res.json({ user: req.user ?? null });
});

function isValidAvatarUrl(url: string | null): boolean {
  if (url === null || url === '') return true;
  return (
    url.startsWith('/uploads/') ||
    url.startsWith('/src/assets/') ||
    url.startsWith('https://') ||
    url.startsWith('http://')
  );
}

cmsRouter.post('/auth/avatar', requireAuth, (req: AuthedRequest, res) => {
  if (!isNonUserRole(req.user)) {
    res.status(403).json({
      error: 'সাধারণ পাঠক (User) অ্যাকাউন্টের জন্য প্রোফাইল ফটো সেট করা অনুমোদিত নয়।',
    });
    return;
  }

  upload.single('image')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'প্রোফাইল ফটো আপলোড ব্যর্থ হয়েছে।' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'অনুগ্রহ করে একটি ছবির ফাইল নির্বাচন করুন।' });
      return;
    }

    const uid = req.user!.id;
    const prev = db.prepare('SELECT avatar_url FROM users WHERE id = ?').get(uid) as
      | { avatar_url: string | null }
      | undefined;

    const newUrl = `/uploads/${req.file.filename}`;
    db.prepare("UPDATE users SET avatar_url = ?, updated_at = datetime('now') WHERE id = ?").run(newUrl, uid);
    db.prepare(
      'UPDATE authors SET avatar_url = ?, user_id = COALESCE(user_id, ?) WHERE user_id = ? OR (user_id IS NULL AND email = ?)'
    ).run(newUrl, uid, uid, req.user!.email);

    if (prev?.avatar_url && prev.avatar_url.startsWith('/uploads/') && prev.avatar_url !== newUrl) {
      const inMedia = db.prepare('SELECT 1 FROM media WHERE url = ? LIMIT 1').get(prev.avatar_url);
      if (!inMedia) {
        const oldPath = path.join(uploadDir, path.basename(prev.avatar_url));
        if (fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore cleanup errors
          }
        }
      }
    }

    recordAudit(req, 'update_profile_avatar', 'user', uid, newUrl);
    res.json({ avatar_url: newUrl, user: getUserWithPermissions(uid) });
  });
});

cmsRouter.put('/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।').max(120).optional(),
    phone: z.string().trim().max(40).nullable().optional(),
    show_phone: z.boolean().optional(),
    whatsapp_number: z.string().trim().max(40).nullable().optional(),
    show_whatsapp: z.boolean().optional(),
    facebook_url: z.string().trim().max(400).nullable().optional(),
    show_facebook: z.boolean().optional(),
    address: z.string().trim().max(200).nullable().optional(),
    bio: z.string().trim().max(600).nullable().optional(),
    avatar_url: z.string().trim().max(500).nullable().optional(),
    two_factor_enabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'প্রোফাইলের তথ্য সঠিক নয়।' });
    return;
  }

  const uid = req.user!.id;
  const hasAvatarField = parsed.data.avatar_url !== undefined;
  const normalizedAvatar = hasAvatarField ? (parsed.data.avatar_url || null) : undefined;

  if (hasAvatarField) {
    if (!isNonUserRole(req.user)) {
      res.status(403).json({
        error: 'সাধারণ পাঠক (User) অ্যাকাউন্ট থেকে প্রোফাইল ফটো পরিবর্তন করা যায় না।',
      });
      return;
    }
    if (!isValidAvatarUrl(normalizedAvatar ?? null)) {
      res.status(400).json({ error: 'প্রোফাইল ছবির লিংকটি বৈধ নয়।' });
      return;
    }
  }

  const fbResult = parseSafeSocialUrl(parsed.data.facebook_url);
  if (!fbResult.valid) {
    res.status(400).json({ error: 'ফেসবুক প্রোফাইল লিংকটি সঠিক নয় (http/https লিংক দিন)।' });
    return;
  }

  const currentRow = db
    .prepare(
      'SELECT name, phone, show_phone, whatsapp_number, show_whatsapp, facebook_url, show_facebook, address, bio, avatar_url, two_factor_enabled FROM users WHERE id = ?'
    )
    .get(uid) as
    | {
        name: string;
        phone: string | null;
        show_phone: number;
        whatsapp_number: string | null;
        show_whatsapp: number;
        facebook_url: string | null;
        show_facebook: number;
        address: string | null;
        bio: string | null;
        avatar_url: string | null;
        two_factor_enabled: number;
      }
    | undefined;

  if (!currentRow) {
    res.status(404).json({ error: 'ব্যবহারকারী পাওয়া যায়নি।' });
    return;
  }

  const nextName = parsed.data.name ?? currentRow.name;
  const nextPhone = parsed.data.phone === undefined ? currentRow.phone : parsed.data.phone || null;
  const nextShowPhone = parsed.data.show_phone === undefined ? currentRow.show_phone : parsed.data.show_phone ? 1 : 0;
  const nextWhatsapp =
    parsed.data.whatsapp_number === undefined ? currentRow.whatsapp_number : parsed.data.whatsapp_number || null;
  const nextShowWhatsapp =
    parsed.data.show_whatsapp === undefined ? currentRow.show_whatsapp : parsed.data.show_whatsapp ? 1 : 0;
  const nextFacebook = fbResult.value === undefined ? currentRow.facebook_url : fbResult.value;
  const nextShowFacebook =
    parsed.data.show_facebook === undefined ? currentRow.show_facebook : parsed.data.show_facebook ? 1 : 0;
  const nextAddress = parsed.data.address === undefined ? currentRow.address : parsed.data.address || null;
  const nextBio = parsed.data.bio === undefined ? currentRow.bio : parsed.data.bio || null;
  const nextAvatar = hasAvatarField ? (normalizedAvatar ?? null) : currentRow.avatar_url;
  const nextTwoFa =
    parsed.data.two_factor_enabled === undefined ? currentRow.two_factor_enabled : parsed.data.two_factor_enabled ? 1 : 0;

  db.prepare(
    `UPDATE users SET
      name = ?, phone = ?, show_phone = ?, whatsapp_number = ?, show_whatsapp = ?,
      facebook_url = ?, show_facebook = ?, address = ?, bio = ?, avatar_url = ?,
      two_factor_enabled = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    nextName,
    nextPhone,
    nextShowPhone,
    nextWhatsapp,
    nextShowWhatsapp,
    nextFacebook,
    nextShowFacebook,
    nextAddress,
    nextBio,
    nextAvatar,
    nextTwoFa,
    uid
  );

  db.prepare(
    "UPDATE authors SET name = ?, location = COALESCE(NULLIF(TRIM(?), ''), location), bio = COALESCE(?, bio), avatar_url = ?, user_id = COALESCE(user_id, ?) WHERE user_id = ? OR (user_id IS NULL AND email = ?)"
  ).run(nextName, nextAddress ?? '', nextBio, nextAvatar, uid, uid, req.user!.email);

  res.json({ user: getUserWithPermissions(uid) });
});

// ==========================================
// 2. USER DASHBOARD & SUBSCRIPTIONS
// ==========================================

cmsRouter.get('/user/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.user!.id;
  const bookmarks = db
    .prepare(
      `SELECT a.id, a.headline, a.slug, a.featured_image, a.published_at, c.name_bn as category_name_bn, c.slug as category_slug, bm.created_at as saved_at
       FROM bookmarks bm
       JOIN articles a ON a.id = bm.article_id
       JOIN categories c ON c.id = a.category_id
       WHERE bm.user_id = ? ORDER BY bm.created_at DESC`
    )
    .all(uid);

  const history = db
    .prepare(
      `SELECT a.id, a.headline, a.slug, a.featured_image, c.name_bn as category_name_bn, c.slug as category_slug, rh.read_at
       FROM reading_history rh
       JOIN articles a ON a.id = rh.article_id
       JOIN categories c ON c.id = a.category_id
       WHERE rh.user_id = ? ORDER BY rh.read_at DESC LIMIT 20`
    )
    .all(uid);

  const comments = db
    .prepare(
      `SELECT cm.*, a.headline as article_headline, a.slug as article_slug, c.slug as category_slug
       FROM comments cm
       JOIN articles a ON a.id = cm.article_id
       JOIN categories c ON c.id = a.category_id
       WHERE cm.user_id = ? ORDER BY cm.created_at DESC`
    )
    .all(uid);

  const follows = db
    .prepare('SELECT * FROM user_follows WHERE user_id = ? ORDER BY created_at DESC')
    .all(uid);

  const sessions = db
    .prepare(
      'SELECT id, user_agent, ip_address, is_revoked, created_at, last_seen_at FROM user_sessions WHERE user_id = ? ORDER BY last_seen_at DESC LIMIT 10'
    )
    .all(uid);

  const notifications = queryUserNotifications(uid);

  const canTrackFollowers = isNonUserRole(req.user);
  let follower_count: number | null = null;
  let followers: { id: string; name: string; avatar_url: string | null; followed_at: string }[] = [];
  if (canTrackFollowers) {
    const countRow = db
      .prepare(
        `SELECT COUNT(DISTINCT uf.user_id) as c
         FROM user_follows uf
         WHERE (uf.target_type = 'user' AND uf.target_id = ?)
            OR (uf.target_type = 'author' AND uf.target_id IN (SELECT id FROM authors WHERE user_id = ?))`
      )
      .get(uid, uid) as { c: number };
    follower_count = countRow.c;

    followers = db
      .prepare(
        `SELECT u.id, u.name, u.avatar_url, MAX(uf.created_at) as followed_at
         FROM user_follows uf
         JOIN users u ON u.id = uf.user_id
         WHERE (uf.target_type = 'user' AND uf.target_id = ?)
            OR (uf.target_type = 'author' AND uf.target_id IN (SELECT id FROM authors WHERE user_id = ?))
         GROUP BY u.id
         ORDER BY followed_at DESC
         LIMIT 20`
      )
      .all(uid, uid) as { id: string; name: string; avatar_url: string | null; followed_at: string }[];
  }

  res.json({
    bookmarks,
    history,
    comments,
    follows,
    sessions,
    notifications,
    follower_count,
    followers,
    can_set_avatar: canTrackFollowers,
  });
});

cmsRouter.post('/user/follow', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    target_type: z.enum(['category', 'author', 'user']),
    target_id: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ অনুরোধ।' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM user_follows WHERE user_id = ? AND target_type = ? AND target_id = ?')
    .get(req.user!.id, parsed.data.target_type, parsed.data.target_id) as { id: string } | undefined;

  if (existing) {
    db.prepare('DELETE FROM user_follows WHERE id = ?').run(existing.id);
    res.json({ following: false });
  } else {
    db.prepare('INSERT INTO user_follows (id, user_id, target_type, target_id) VALUES (?, ?, ?, ?)').run(
      crypto.randomUUID(),
      req.user!.id,
      parsed.data.target_type,
      parsed.data.target_id
    );

    let targetUserId: string | null = null;
    if (parsed.data.target_type === 'author') {
      const authorRow = db.prepare('SELECT user_id FROM authors WHERE id = ?').get(parsed.data.target_id) as
        | { user_id: string | null }
        | undefined;
      targetUserId = authorRow?.user_id ?? null;
    } else if (parsed.data.target_type === 'user') {
      targetUserId = parsed.data.target_id;
    }

    if (targetUserId && targetUserId !== req.user!.id) {
      createNotification({
        userId: targetUserId,
        title: 'নতুন অনুসারী যুক্ত হয়েছেন',
        message: `${req.user!.name} আপনার প্রোফাইল অনুসরণ করছেন।`,
        linkUrl: '/dashboard?tab=profile',
        notifType: 'system',
      });
    }

    res.json({ following: true });
  }
});

cmsRouter.post('/user/notifications/read', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.user!.id;
  const schema = z.object({ notification_id: z.string().min(1).optional() });
  const parsed = schema.safeParse(req.body || {});
  const targetId = parsed.success ? parsed.data.notification_id : undefined;
  const nowIso = new Date().toISOString();

  if (targetId) {
    const notif = db
      .prepare('SELECT id, user_id FROM notifications WHERE id = ? AND (user_id IS NULL OR user_id = ?)')
      .get(targetId, uid) as { id: string; user_id: string | null } | undefined;
    if (notif) {
      db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at) VALUES (?, ?, ?)').run(
        notif.id,
        uid,
        nowIso
      );
      if (notif.user_id === uid) {
        db.prepare('UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, ?) WHERE id = ? AND user_id = ?').run(
          nowIso,
          notif.id,
          uid
        );
      }
    }
  } else {
    db.prepare('UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, ?) WHERE user_id = ?').run(nowIso, uid);
    db.prepare(
      `INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at)
       SELECT id, ?, ? FROM notifications WHERE user_id IS NULL OR user_id = ?`
    ).run(uid, nowIso, uid);
  }
  res.json({ ok: true, read_at: nowIso });
});

// ==========================================
// 3. CMS ARTICLES (REPORTER / EDITOR / ADMIN)
// ==========================================

cmsRouter.get('/cms/articles', requirePermission('create_article'), (req: AuthedRequest, res) => {
  const status = String(req.query.status || '').trim();
  const mineOnly = req.query.mine === '1';
  const where: string[] = [];
  const params: string[] = [];

  if (status && status !== 'all') {
    where.push('a.status = ?');
    params.push(status);
  }
  if (mineOnly) {
    const author = db.prepare('SELECT id FROM authors WHERE user_id = ?').get(req.user!.id) as
      | { id: string }
      | undefined;
    if (author) {
      where.push('a.author_id = ?');
      params.push(author.id);
    }
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const items = db
    .prepare(
      `SELECT a.*, c.name_bn as category_name_bn, c.slug as category_slug, COALESCE(u_au.name, au.name) as author_name
       FROM articles a
       JOIN categories c ON c.id = a.category_id
       JOIN authors au ON au.id = a.author_id
       LEFT JOIN users u_au ON u_au.id = au.user_id
       ${whereSql}
       ORDER BY a.updated_at DESC LIMIT 100`
    )
    .all(...params);

  res.json({ items });
});

const articleInputSchema = z.object({
  headline: z.string().trim().min(5, 'শিরোনাম কমপক্ষে ৫ অক্ষরের হতে হবে।'),
  subheadline: z.string().trim().nullable().optional(),
  slug: z.string().trim().optional(),
  summary: z.string().trim().nullable().optional(),
  blocks: z.array(z.any()).default([]),
  featured_image: z.string().trim().nullable().optional(),
  image_alt: z.string().trim().nullable().optional(),
  image_caption: z.string().trim().nullable().optional(),
  image_credit: z.string().trim().nullable().optional(),
  category_id: z.string().min(1),
  subcategory: z.string().trim().nullable().optional(),
  location_tag: z.string().trim().nullable().optional(),
  author_id: z.string().optional(),
  status: z
    .enum(['draft', 'pending_review', 'changes_requested', 'scheduled', 'published', 'trash'])
    .default('draft'),
  is_featured: z.boolean().optional(),
  is_editors_choice: z.boolean().optional(),
  is_breaking: z.boolean().optional(),
  seo_title: z.string().trim().nullable().optional(),
  meta_description: z.string().trim().nullable().optional(),
  focus_keyword: z.string().trim().nullable().optional(),
  canonical_url: z.string().trim().nullable().optional(),
  scheduled_at: z.string().trim().nullable().optional(),
  tags: z.array(z.string()).optional(),
  version_note: z.string().optional(),
});

function resolveAuthorId(req: AuthedRequest, requestedAuthorId?: string): string {
  if (requestedAuthorId) return requestedAuthorId;
  const existing = db.prepare('SELECT id FROM authors WHERE user_id = ?').get(req.user!.id) as
    | { id: string }
    | undefined;
  if (existing) {
    db.prepare('UPDATE authors SET name = ? WHERE id = ?').run(req.user!.name, existing.id);
    return existing.id;
  }
  const newId = crypto.randomUUID();
  db.prepare('INSERT INTO authors (id, user_id, name, designation, email) VALUES (?, ?, ?, ?, ?)').run(
    newId,
    req.user!.id,
    req.user!.name,
    req.user!.roles[0] || 'প্রতিবেদক',
    req.user!.email
  );
  return newId;
}

function syncArticleTags(articleId: string, tagNames: string[] = []) {
  db.prepare('DELETE FROM article_tags WHERE article_id = ?').run(articleId);
  for (const raw of tagNames) {
    const clean = raw.trim();
    if (!clean) continue;
    const slug = slugifyText(clean);
    let tag = db.prepare('SELECT id FROM tags WHERE slug = ? OR name = ?').get(slug, clean) as
      | { id: string }
      | undefined;
    if (!tag) {
      const tid = crypto.randomUUID();
      db.prepare('INSERT INTO tags (id, name, slug) VALUES (?, ?, ?)').run(tid, clean, slug);
      tag = { id: tid };
    }
    db.prepare('INSERT OR IGNORE INTO article_tags (article_id, tag_id) VALUES (?, ?)').run(articleId, tag.id);
  }
}

cmsRouter.post('/cms/articles', requirePermission('create_article'), (req: AuthedRequest, res) => {
  const parsed = articleInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'সংবাদের তথ্য সঠিক নয়।' });
    return;
  }

  const d = parsed.data;
  const canPublish =
    req.user!.permissions.includes('publish_article') || req.user!.roles.includes('Super Admin');
  const finalStatus =
    (d.status === 'published' || d.status === 'scheduled') && !canPublish ? 'pending_review' : d.status;

  const baseSlug = slugifyText(d.slug || d.headline);
  const existsSlug = db.prepare('SELECT id FROM articles WHERE slug = ?').get(baseSlug);
  const finalSlug = existsSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

  const bodyText = extractArticleReadableText({
    blocks: d.blocks,
    body_text: d.summary || '',
  });
  const readingTime = calculateReadingTimeSec({
    headline: d.headline,
    subheadline: d.subheadline,
    summary: d.summary,
    body_text: bodyText,
    blocks: d.blocks,
  });
  const authorId = resolveAuthorId(req, d.author_id);
  const articleId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const publishedAt = finalStatus === 'published' ? nowIso : null;

  db.prepare(
    `INSERT INTO articles (
      id, headline, subheadline, slug, summary, blocks_json, body_text,
      featured_image, image_alt, image_caption, image_credit,
      category_id, subcategory, location_tag, author_id,
      status, is_featured, is_editors_choice, is_breaking,
      seo_title, meta_description, focus_keyword, canonical_url,
      reading_time_sec, published_at, scheduled_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    articleId,
    d.headline,
    d.subheadline ?? null,
    finalSlug,
    d.summary ?? null,
    JSON.stringify(d.blocks),
    bodyText,
    d.featured_image ?? null,
    d.image_alt ?? null,
    d.image_caption ?? null,
    d.image_credit ?? null,
    d.category_id,
    d.subcategory ?? null,
    d.location_tag ?? null,
    authorId,
    finalStatus,
    d.is_featured ? 1 : 0,
    d.is_editors_choice ? 1 : 0,
    d.is_breaking ? 1 : 0,
    d.seo_title ?? d.headline,
    d.meta_description ?? d.summary ?? null,
    d.focus_keyword ?? null,
    d.canonical_url ?? null,
    readingTime,
    publishedAt,
    d.scheduled_at ?? null,
    nowIso,
    nowIso
  );

  syncArticleTags(articleId, d.tags);

  db.prepare(
    'INSERT INTO article_versions (id, article_id, version_number, headline, subheadline, blocks_json, body_text, edited_by, note, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    articleId,
    d.headline,
    d.subheadline ?? null,
    JSON.stringify(d.blocks),
    bodyText,
    req.user!.id,
    d.version_note || 'প্রাথমিক সংস্করণ',
    nowIso
  );

  if (finalStatus === 'published') {
    const cat = db.prepare('SELECT slug FROM categories WHERE id = ?').get(d.category_id) as
      | { slug: string }
      | undefined;
    if (d.is_breaking) {
      db.prepare(
        'INSERT INTO breaking_news (id, title, link_slug, priority, is_active, created_at) VALUES (?, ?, ?, 1, 1, ?)'
      ).run(crypto.randomUUID(), d.headline, `${cat?.slug || 'national'}/${finalSlug}`, nowIso);
    }
    notifyArticlePublished(articleId, d.headline, d.summary ?? null, Boolean(d.is_breaking));
  }

  recordAudit(req, 'create_article', 'article', articleId, `Created "${d.headline}" (${finalStatus})`);
  res.status(201).json({ id: articleId, slug: finalSlug, status: finalStatus });
});

cmsRouter.get('/cms/articles/:id', requirePermission('create_article'), (req, res) => {
  const row = db.prepare('SELECT * FROM articles WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'সংবাদ পাওয়া যায়নি।' });
    return;
  }
  const tags = db
    .prepare('SELECT t.name FROM tags t JOIN article_tags at ON at.tag_id = t.id WHERE at.article_id = ?')
    .all(req.params.id) as { name: string }[];
  const versions = db
    .prepare(
      `SELECT av.*, u.name as editor_name
       FROM article_versions av LEFT JOIN users u ON u.id = av.edited_by
       WHERE av.article_id = ? ORDER BY av.version_number DESC`
    )
    .all(req.params.id);
  const corrections = db
    .prepare('SELECT * FROM corrections WHERE article_id = ? ORDER BY created_at DESC')
    .all(req.params.id);

  res.json({
    article: {
      ...row,
      blocks: JSON.parse(String(row.blocks_json || '[]')),
      tags: tags.map((t) => t.name),
    },
    versions,
    corrections,
  });
});

cmsRouter.put('/cms/articles/:id', requirePermission('edit_article'), (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT * FROM articles WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'সংবাদ পাওয়া যায়নি।' });
    return;
  }

  const parsed = articleInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'তথ্য সঠিক নয়।' });
    return;
  }

  const d = parsed.data;
  const canPublish =
    req.user!.permissions.includes('publish_article') || req.user!.roles.includes('Super Admin');
  const finalStatus =
    (d.status === 'published' || d.status === 'scheduled') && !canPublish ? 'pending_review' : d.status;

  const bodyText = extractArticleReadableText({
    blocks: d.blocks,
    body_text: d.summary || '',
  });
  const readingTime = calculateReadingTimeSec({
    headline: d.headline,
    subheadline: d.subheadline,
    summary: d.summary,
    body_text: bodyText,
    blocks: d.blocks,
  });
  const existingPub = existing.published_at ? String(existing.published_at) : null;
  const nowIso = new Date().toISOString();
  const publishedAt: string | null =
    finalStatus === 'published' ? existingPub || nowIso : existingPub;

  db.prepare(
    `UPDATE articles SET
      headline = ?, subheadline = ?, summary = ?, blocks_json = ?, body_text = ?,
      featured_image = ?, image_alt = ?, image_caption = ?, image_credit = ?,
      category_id = ?, subcategory = ?, location_tag = ?,
      status = ?, is_featured = ?, is_editors_choice = ?, is_breaking = ?,
      seo_title = ?, meta_description = ?, focus_keyword = ?, canonical_url = ?,
      reading_time_sec = ?, published_at = ?, scheduled_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    d.headline,
    d.subheadline ?? null,
    d.summary ?? null,
    JSON.stringify(d.blocks),
    bodyText,
    d.featured_image ?? null,
    d.image_alt ?? null,
    d.image_caption ?? null,
    d.image_credit ?? null,
    d.category_id,
    d.subcategory ?? null,
    d.location_tag ?? null,
    finalStatus,
    d.is_featured ? 1 : 0,
    d.is_editors_choice ? 1 : 0,
    d.is_breaking ? 1 : 0,
    d.seo_title ?? d.headline,
    d.meta_description ?? d.summary ?? null,
    d.focus_keyword ?? null,
    d.canonical_url ?? null,
    readingTime,
    publishedAt,
    d.scheduled_at ?? null,
    nowIso,
    String(req.params.id)
  );

  syncArticleTags(String(req.params.id), d.tags);

  const vCount = db
    .prepare('SELECT COALESCE(MAX(version_number), 0) as maxv FROM article_versions WHERE article_id = ?')
    .get(req.params.id) as { maxv: number };
  db.prepare(
    'INSERT INTO article_versions (id, article_id, version_number, headline, subheadline, blocks_json, body_text, edited_by, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    req.params.id,
    vCount.maxv + 1,
    d.headline,
    d.subheadline ?? null,
    JSON.stringify(d.blocks),
    bodyText,
    req.user!.id,
    d.version_note || 'সম্পাদিত সংস্করণ',
    nowIso
  );

  if (existing.status !== 'published' && finalStatus === 'published') {
    notifyArticlePublished(String(req.params.id), d.headline, d.summary ?? null, Boolean(d.is_breaking));
  }

  recordAudit(req, 'edit_article', 'article', String(req.params.id), `Updated "${d.headline}" (${finalStatus})`);
  res.json({ ok: true, status: finalStatus });
});

cmsRouter.patch('/cms/articles/:id/status', requirePermission('publish_article'), (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['draft', 'pending_review', 'changes_requested', 'scheduled', 'published', 'trash']),
    scheduled_at: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ স্ট্যাটাস।' });
    return;
  }

  const existing = db
    .prepare('SELECT id, headline, summary, status, is_breaking, published_at FROM articles WHERE id = ?')
    .get(req.params.id) as
    | { id: string; headline: string; summary: string | null; status: string; is_breaking: number; published_at: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'সংবাদ পাওয়া যায়নি।' });
    return;
  }

  const nowIso = new Date().toISOString();
  const deletedAt = parsed.data.status === 'trash' ? nowIso : null;
  const publishedAt =
    parsed.data.status === 'published' ? existing.published_at || nowIso : existing.published_at;

  db.prepare(
    `UPDATE articles
     SET status = ?,
         published_at = ?,
         scheduled_at = COALESCE(?, scheduled_at),
         deleted_at = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(parsed.data.status, publishedAt, parsed.data.scheduled_at ?? null, deletedAt, nowIso, req.params.id);

  if (existing.status !== 'published' && parsed.data.status === 'published') {
    notifyArticlePublished(existing.id, existing.headline, existing.summary, existing.is_breaking === 1);
  }

  recordAudit(req, 'change_article_status', 'article', String(req.params.id), `Status -> ${parsed.data.status}`);
  res.json({ ok: true });
});

cmsRouter.post('/cms/articles/:id/restore', requirePermission('edit_article'), (req: AuthedRequest, res) => {
  const schema = z.object({ version_id: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'সংস্করণ আইডি প্রয়োজন।' });
    return;
  }

  const ver = db
    .prepare('SELECT * FROM article_versions WHERE id = ? AND article_id = ?')
    .get(parsed.data.version_id, req.params.id) as
    | { headline: string; subheadline: string | null; blocks_json: string; body_text: string }
    | undefined;
  if (!ver) {
    res.status(404).json({ error: 'সংস্করণ খুঁজে পাওয়া যায়নি।' });
    return;
  }

  db.prepare(
    "UPDATE articles SET headline = ?, subheadline = ?, blocks_json = ?, body_text = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(ver.headline, ver.subheadline, ver.blocks_json, ver.body_text, req.params.id);

  recordAudit(req, 'restore_version', 'article', String(req.params.id), `Restored version ${parsed.data.version_id}`);
  res.json({ ok: true });
});

cmsRouter.post('/cms/articles/:id/corrections', requirePermission('publish_article'), (req: AuthedRequest, res) => {
  const schema = z.object({ note: z.string().trim().min(5) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'সংশোধনী নোট লিখুন।' });
    return;
  }
  db.prepare('INSERT INTO corrections (id, article_id, note, corrected_by) VALUES (?, ?, ?, ?)').run(
    crypto.randomUUID(),
    req.params.id,
    parsed.data.note,
    req.user!.name
  );
  recordAudit(req, 'add_correction', 'article', String(req.params.id), parsed.data.note);
  res.status(201).json({ ok: true });
});

cmsRouter.delete('/cms/articles/:id', requirePermission('delete_article'), (req: AuthedRequest, res) => {
  const hard = req.query.hard === '1';
  if (hard) {
    db.prepare('DELETE FROM articles WHERE id = ?').run(req.params.id);
  } else {
    db.prepare("UPDATE articles SET status = 'trash', deleted_at = datetime('now') WHERE id = ?").run(req.params.id);
  }
  recordAudit(req, hard ? 'hard_delete_article' : 'trash_article', 'article', String(req.params.id));
  res.json({ ok: true });
});

// ==========================================
// 4. MEDIA LIBRARY & PHOTO GALLERY
// ==========================================

cmsRouter.get('/cms/media', requirePermission('manage_media'), (req, res) => {
  const q = String(req.query.q || '').trim();
  const folder = String(req.query.folder || '').trim();
  const where: string[] = [];
  const params: string[] = [];
  if (q) {
    where.push('(m.filename LIKE ? OR m.alt_text LIKE ? OR m.caption LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (folder && folder !== 'all') {
    where.push('m.folder = ?');
    params.push(folder);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const items = db
    .prepare(
      `SELECT m.*,
        (SELECT COUNT(*) FROM articles a WHERE a.featured_image = m.url OR a.blocks_json LIKE '%' || m.url || '%') as usage_count
       FROM media m ${whereSql} ORDER BY m.created_at DESC`
    )
    .all(...params);
  const stats = db
    .prepare('SELECT COUNT(*) as total_count, COALESCE(SUM(size_bytes), 0) as total_bytes FROM media')
    .get();
  res.json({ items, stats });
});

cmsRouter.post('/cms/media/upload', requirePermission('manage_media'), (req: AuthedRequest, res) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'ছবি আপলোড ব্যর্থ হয়েছে।' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'কোনো ছবির ফাইল পাওয়া যায়নি।' });
      return;
    }
    const id = crypto.randomUUID();
    const url = `/uploads/${req.file.filename}`;
    const folder = String(req.body.folder || 'general');
    const alt = String(req.body.alt_text || req.file.originalname);
    const caption = String(req.body.caption || '');
    const credit = String(req.body.credit || req.user!.name);

    db.prepare(
      'INSERT INTO media (id, filename, url, folder, mime_type, size_bytes, alt_text, caption, credit, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, req.file.originalname, url, folder, req.file.mimetype, req.file.size, alt, caption, credit, req.user!.id);

    recordAudit(req, 'upload_media', 'media', id, req.file.originalname);
    res.status(201).json({
      media: { id, filename: req.file.originalname, url, folder, mime_type: req.file.mimetype, size_bytes: req.file.size, alt_text: alt, caption, credit },
    });
  });
});

cmsRouter.put('/cms/media/:id', requirePermission('manage_media'), (req, res) => {
  const schema = z.object({
    filename: z.string().min(1),
    alt_text: z.string().nullable().optional(),
    caption: z.string().nullable().optional(),
    credit: z.string().nullable().optional(),
    folder: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'তথ্য সঠিক নয়।' });
    return;
  }
  db.prepare('UPDATE media SET filename = ?, alt_text = ?, caption = ?, credit = ?, folder = COALESCE(?, folder) WHERE id = ?').run(
    parsed.data.filename,
    parsed.data.alt_text ?? null,
    parsed.data.caption ?? null,
    parsed.data.credit ?? null,
    parsed.data.folder ?? null,
    req.params.id
  );
  res.json({ ok: true });
});

cmsRouter.delete('/cms/media/:id', requirePermission('manage_media'), (req: AuthedRequest, res) => {
  const m = db.prepare('SELECT url FROM media WHERE id = ?').get(req.params.id) as { url: string } | undefined;
  if (m && m.url.startsWith('/uploads/')) {
    const filePath = path.join(uploadDir, path.basename(m.url));
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  db.prepare('DELETE FROM media WHERE id = ?').run(req.params.id);
  recordAudit(req, 'delete_media', 'media', String(req.params.id));
  res.json({ ok: true });
});

cmsRouter.post('/cms/photos', requirePermission('manage_media'), (req: AuthedRequest, res) => {
  const schema = z.object({
    title: z.string().min(3),
    description: z.string().optional(),
    photographer: z.string().optional(),
    images: z.array(
      z.object({
        image_url: z.string().min(1),
        caption: z.string().optional(),
        credit: z.string().optional(),
      })
    ).min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অ্যালবামের তথ্য ও কমপক্ষে ১টি ছবি দিন।' });
    return;
  }
  const albumId = crypto.randomUUID();
  const slug = `${slugifyText(parsed.data.title)}-${Date.now().toString().slice(-4)}`;
  db.prepare(
    'INSERT INTO photo_albums (id, title, slug, description, cover_image, photographer) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    albumId,
    parsed.data.title,
    slug,
    parsed.data.description ?? null,
    parsed.data.images[0].image_url,
    parsed.data.photographer ?? req.user!.name
  );
  const insImg = db.prepare(
    'INSERT INTO photo_album_images (id, album_id, image_url, caption, credit, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
  );
  parsed.data.images.forEach((img, idx) => {
    insImg.run(crypto.randomUUID(), albumId, img.image_url, img.caption ?? null, img.credit ?? null, idx + 1);
  });
  res.status(201).json({ id: albumId, slug });
});

// ==========================================
// 5. ADMIN MODULES (CATEGORIES, BREAKING, COMMENTS, USERS, ADS, POLLS, JOBS, NOTICES, HOMEPAGE, SETTINGS, ANALYTICS)
// ==========================================

cmsRouter.get('/cms/categories', requirePermission('create_article'), (_req, res) => {
  const items = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all();
  res.json({ items });
});

cmsRouter.post('/cms/categories', requirePermission('manage_categories'), (req: AuthedRequest, res) => {
  const schema = z.object({
    name_bn: z.string().min(2),
    name_en: z.string().min(2),
    slug: z.string().min(2),
    is_in_nav: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'ক্যাটাগরির নাম ও স্লাগ দিন।' });
    return;
  }
  const id = crypto.randomUUID();
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM categories').get() as { m: number };
  db.prepare(
    'INSERT INTO categories (id, name_bn, name_en, slug, sort_order, is_in_nav, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)'
  ).run(id, parsed.data.name_bn, parsed.data.name_en, slugifyText(parsed.data.slug), maxOrder.m + 1, parsed.data.is_in_nav ? 1 : 0);
  recordAudit(req, 'create_category', 'category', id, parsed.data.name_bn);
  res.status(201).json({ id });
});

cmsRouter.put('/cms/categories/:id', requirePermission('manage_categories'), (req, res) => {
  const schema = z.object({
    name_bn: z.string().min(1).optional(),
    sort_order: z.number().int().optional(),
    is_in_nav: z.boolean().optional(),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'তথ্য সঠিক নয়।' });
    return;
  }
  db.prepare(
    `UPDATE categories SET
       name_bn = COALESCE(?, name_bn),
       sort_order = COALESCE(?, sort_order),
       is_in_nav = COALESCE(?, is_in_nav),
       is_active = COALESCE(?, is_active)
     WHERE id = ?`
  ).run(
    parsed.data.name_bn ?? null,
    parsed.data.sort_order ?? null,
    parsed.data.is_in_nav === undefined ? null : parsed.data.is_in_nav ? 1 : 0,
    parsed.data.is_active === undefined ? null : parsed.data.is_active ? 1 : 0,
    req.params.id
  );
  res.json({ ok: true });
});

cmsRouter.delete('/cms/categories/:id', requirePermission('manage_categories'), (req, res) => {
  const hasArticles = db.prepare('SELECT COUNT(*) as c FROM articles WHERE category_id = ?').get(req.params.id) as { c: number };
  if (hasArticles.c > 0) {
    res.status(409).json({ error: 'এই ক্যাটাগরিতে সংবাদ রয়েছে, তাই মুছে ফেলা যাবে না।' });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Breaking news CRUD
cmsRouter.get('/cms/breaking', requirePermission('publish_article'), (_req, res) => {
  const items = db.prepare('SELECT * FROM breaking_news ORDER BY priority ASC, created_at DESC').all();
  res.json({ items });
});

cmsRouter.post('/cms/breaking', requirePermission('publish_article'), (req: AuthedRequest, res) => {
  const schema = z.object({
    title: z.string().min(5),
    link_slug: z.string().nullable().optional(),
    priority: z.number().int().default(1),
    is_active: z.boolean().default(true),
    expires_at: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'ব্রেকিং নিউজের শিরোনাম লিখুন।' });
    return;
  }
  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  db.prepare(
    'INSERT INTO breaking_news (id, title, link_slug, priority, is_active, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    parsed.data.title,
    parsed.data.link_slug ?? null,
    parsed.data.priority,
    parsed.data.is_active ? 1 : 0,
    parsed.data.expires_at ?? null,
    nowIso
  );
  if (parsed.data.is_active) {
    createNotification({
      userId: null,
      title: 'ব্রেকিং নিউজ',
      message: parsed.data.title,
      linkUrl: parsed.data.link_slug ? `/${parsed.data.link_slug.replace(/^\/+/, '')}` : '/',
      notifType: 'breaking',
    });
  }
  recordAudit(req, 'create_breaking', 'breaking_news', id, parsed.data.title);
  res.status(201).json({ id });
});

cmsRouter.patch('/cms/breaking/:id', requirePermission('publish_article'), (req, res) => {
  const { is_active, priority, title } = req.body as { is_active?: boolean; priority?: number; title?: string };
  db.prepare(
    'UPDATE breaking_news SET is_active = COALESCE(?, is_active), priority = COALESCE(?, priority), title = COALESCE(?, title) WHERE id = ?'
  ).run(is_active === undefined ? null : is_active ? 1 : 0, priority ?? null, title ?? null, req.params.id);
  res.json({ ok: true });
});

cmsRouter.delete('/cms/breaking/:id', requirePermission('publish_article'), (req, res) => {
  db.prepare('DELETE FROM breaking_news WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Comments moderation
cmsRouter.get('/cms/comments', requirePermission('manage_comments'), (_req, res) => {
  const items = db
    .prepare(
      `SELECT cm.*, u.name as user_name, u.email as user_email, a.headline as article_headline, a.slug as article_slug, c.slug as category_slug
       FROM comments cm
       JOIN users u ON u.id = cm.user_id
       JOIN articles a ON a.id = cm.article_id
       JOIN categories c ON c.id = a.category_id
       ORDER BY cm.created_at DESC LIMIT 100`
    )
    .all();
  res.json({ items });
});

cmsRouter.patch('/cms/comments/:id', requirePermission('manage_comments'), (req: AuthedRequest, res) => {
  const schema = z.object({ status: z.enum(['approved', 'hidden', 'spam']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ স্ট্যাটাস।' });
    return;
  }
  db.prepare('UPDATE comments SET status = ? WHERE id = ?').run(parsed.data.status, req.params.id);
  recordAudit(req, 'moderate_comment', 'comment', String(req.params.id), parsed.data.status);
  res.json({ ok: true });
});

cmsRouter.delete('/cms/comments/:id', requirePermission('manage_comments'), (req: AuthedRequest, res) => {
  const commentId = String(req.params.id);
  const existing = db.prepare('SELECT id FROM comments WHERE id = ?').get(commentId);
  if (!existing) {
    res.status(404).json({ error: 'মন্তব্যটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('DELETE FROM comments WHERE id = ? OR parent_id = ?').run(commentId, commentId);
  recordAudit(req, 'delete_comment', 'comment', commentId);
  res.json({ ok: true });
});

// Users & RBAC
cmsRouter.get('/cms/account-requests', requireSuperAdmin, (_req: AuthedRequest, res) => {
  const items = db
    .prepare(
      `SELECT * FROM account_requests
       ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, created_at DESC`
    )
    .all();
  res.json({ items });
});

cmsRouter.patch('/cms/account-requests/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const reqId = String(req.params.id);
  const schema = z.object({
    status: z.enum(['rejected', 'pending']),
    admin_note: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ অনুরোধ।' });
    return;
  }
  const existing = db.prepare('SELECT id, status FROM account_requests WHERE id = ?').get(reqId) as
    | { id: string; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'আবেদনটি পাওয়া যায়নি।' });
    return;
  }
  if (existing.status === 'approved') {
    res.status(409).json({ error: 'এই আবেদন থেকে ইতিমধ্যে অ্যাকাউন্ট তৈরি করা হয়েছে।' });
    return;
  }
  db.prepare(
    "UPDATE account_requests SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?"
  ).run(parsed.data.status, parsed.data.admin_note || null, req.user!.id, reqId);
  recordAudit(req, 'review_account_request', 'account_request', reqId, parsed.data.status);
  res.json({ ok: true });
});

cmsRouter.delete('/cms/account-requests/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const reqId = String(req.params.id);
  const existing = db.prepare('SELECT id, applicant_name FROM account_requests WHERE id = ?').get(reqId) as
    | { id: string; applicant_name: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'আবেদনটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('DELETE FROM account_requests WHERE id = ?').run(reqId);
  recordAudit(req, 'delete_account_request', 'account_request', reqId, existing.applicant_name);
  res.json({ ok: true });
});

cmsRouter.get('/cms/users', requirePermission('manage_users'), (req: AuthedRequest, res) => {
  const viewerIsSuperAdmin = req.user!.roles.includes('Super Admin');
  const users = db
    .prepare(
      'SELECT id, name, email, phone, is_banned, created_at, created_by, created_password_enc, account_request_id FROM users ORDER BY created_at DESC'
    )
    .all() as {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    is_banned: number;
    created_at: string;
    created_by: string | null;
    created_password_enc: string | null;
    account_request_id: string | null;
  }[];
  const roles = db.prepare('SELECT * FROM roles').all();
  const getUR = db.prepare(
    'SELECT r.name FROM roles r JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?'
  );

  const reqById = new Map<string, Record<string, unknown>>();
  const reqByUserId = new Map<string, Record<string, unknown>>();
  if (viewerIsSuperAdmin) {
    const reqRows = db.prepare('SELECT * FROM account_requests').all() as Record<string, unknown>[];
    for (const r of reqRows) {
      reqById.set(String(r.id), r);
      if (r.created_user_id) reqByUserId.set(String(r.created_user_id), r);
    }
  }

  const items = users.map((u) => {
    const userRoles = (getUR.all(u.id) as { name: string }[]).map((r) => r.name);
    const { created_password_enc, account_request_id, ...safeUser } = u;
    const matchedReq = viewerIsSuperAdmin
      ? (account_request_id ? reqById.get(account_request_id) : undefined) || reqByUserId.get(u.id) || null
      : null;
    return {
      ...safeUser,
      roles: userRoles,
      ...(viewerIsSuperAdmin
        ? {
            created_password: created_password_enc ? decryptVaultPassword(created_password_enc) : null,
            application: matchedReq,
          }
        : {}),
    };
  });
  res.json({ items, roles });
});

cmsRouter.post('/cms/users', requireAuth, (req: AuthedRequest, res) => {
  if (!req.user!.roles.includes('Super Admin')) {
    res.status(403).json({ error: 'শুধুমাত্র সুপার অ্যাডমিন নতুন Reporter বা Editor তৈরি করতে পারবেন।' });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।'),
    email: z.string().trim().email('সঠিক ইমেইল দিন।'),
    phone: z.string().trim().optional(),
    password: z.string().min(6, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'),
    role_name: z.enum(['Reporter', 'Editor'], {
      message: 'সুপার অ্যাডমিন কেবলমাত্র Reporter অথবা Editor ভূমিকার ব্যবহারকারী তৈরি করতে পারবেন।',
    }),
    request_id: z.string().trim().min(1).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'তথ্য সঠিক নয়।' });
    return;
  }

  let linkedRequest: Record<string, unknown> | undefined;
  if (parsed.data.request_id) {
    linkedRequest = db
      .prepare('SELECT * FROM account_requests WHERE id = ?')
      .get(parsed.data.request_id) as Record<string, unknown> | undefined;
    if (!linkedRequest) {
      res.status(404).json({ error: 'নির্বাচিত অ্যাকাউন্ট আবেদনটি পাওয়া যায়নি।' });
      return;
    }
    if (linkedRequest.status === 'approved') {
      res.status(409).json({ error: 'এই আবেদন থেকে ইতিমধ্যে অ্যাকাউন্ট তৈরি করা হয়েছে।' });
      return;
    }
  }

  const emailLower = parsed.data.email.toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(emailLower);
  if (exists) {
    res.status(409).json({ error: 'এই ইমেইল দিয়ে ইতিমধ্যে ব্যবহারকারী রয়েছে।' });
    return;
  }

  const roleRow = db.prepare('SELECT id FROM roles WHERE name = ?').get(parsed.data.role_name) as
    | { id: string }
    | undefined;
  if (!roleRow) {
    res.status(400).json({ error: 'নির্বাচিত ভূমিকা পাওয়া যায়নি।' });
    return;
  }

  const userId = crypto.randomUUID();
  const hash = bcrypt.hashSync(parsed.data.password, 10);
  const encPass = encryptVaultPassword(parsed.data.password);
  const phoneVal = parsed.data.phone || (linkedRequest?.phone ? String(linkedRequest.phone) : null);
  const addressVal = linkedRequest
    ? String(linkedRequest.present_address || linkedRequest.permanent_address || '') || null
    : null;

  db.prepare(
    'INSERT INTO users (id, name, email, phone, address, password_hash, created_by, created_password_enc, account_request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    userId,
    parsed.data.name,
    emailLower,
    phoneVal,
    addressVal,
    hash,
    req.user!.id,
    encPass,
    linkedRequest ? String(linkedRequest.id) : null
  );
  db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)').run(userId, roleRow.id);

  const designation = parsed.data.role_name === 'Editor' ? 'সম্পাদক' : 'প্রতিবেদক';
  db.prepare('INSERT INTO authors (id, user_id, name, designation, location, email) VALUES (?, ?, ?, ?, ?, ?)').run(
    crypto.randomUUID(),
    userId,
    parsed.data.name,
    designation,
    addressVal,
    emailLower
  );

  let updatedRequest: Record<string, unknown> | null = null;
  if (linkedRequest) {
    db.prepare(
      "UPDATE account_requests SET status = 'approved', created_user_id = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?"
    ).run(userId, req.user!.id, String(linkedRequest.id));
    updatedRequest =
      (db.prepare('SELECT * FROM account_requests WHERE id = ?').get(String(linkedRequest.id)) as
        | Record<string, unknown>
        | undefined) ?? null;
  }

  recordAudit(
    req,
    'create_staff_user',
    'user',
    userId,
    `${parsed.data.name} (${parsed.data.role_name})${linkedRequest ? ' [from NID request]' : ''}`
  );
  res.status(201).json({
    user: {
      id: userId,
      name: parsed.data.name,
      email: emailLower,
      phone: phoneVal,
      is_banned: 0,
      created_by: req.user!.id,
      created_password: parsed.data.password,
      created_at: new Date().toISOString(),
      roles: [parsed.data.role_name],
      application: updatedRequest,
    },
    request_updated: Boolean(updatedRequest),
  });
});

cmsRouter.patch('/cms/users/:id', requirePermission('manage_users'), (req: AuthedRequest, res) => {
  const targetId = String(req.params.id);
  const schema = z.object({
    role_name: z.string().trim().min(1).optional(),
    is_banned: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ অনুরোধ।' });
    return;
  }

  if (targetId === req.user!.id) {
    res.status(403).json({ error: 'নিজের অ্যাকাউন্টের ভূমিকা বা অবস্থা পরিবর্তন করা যাবে না।' });
    return;
  }

  const targetUser = db.prepare('SELECT id FROM users WHERE id = ?').get(targetId);
  if (!targetUser) {
    res.status(404).json({ error: 'ব্যবহারকারী পাওয়া যায়নি।' });
    return;
  }

  const targetRoles = (
    db
      .prepare('SELECT r.name FROM roles r JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?')
      .all(targetId) as { name: string }[]
  ).map((r) => r.name);

  if (targetRoles.includes('Super Admin')) {
    res.status(403).json({ error: 'সুপার অ্যাডমিন অ্যাকাউন্ট পরিবর্তন বা ব্যান করা যাবে না।' });
    return;
  }

  const { role_name, is_banned } = parsed.data;
  if (role_name && !req.user!.roles.includes('Super Admin') && (role_name === 'Super Admin' || role_name === 'Admin')) {
    res.status(403).json({ error: 'এই ভূমিকা নির্ধারণের অনুমতি নেই।' });
    return;
  }

  if (typeof is_banned === 'boolean') {
    db.prepare('UPDATE users SET is_banned = ? WHERE id = ?').run(is_banned ? 1 : 0, targetId);
    if (is_banned) {
      db.prepare('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ?').run(targetId);
    }
  }
  if (role_name) {
    const role = db.prepare('SELECT id FROM roles WHERE name = ?').get(role_name) as { id: string } | undefined;
    if (role) {
      db.prepare('DELETE FROM user_roles WHERE user_id = ?').run(targetId);
      db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)').run(targetId, role.id);
    }
  }
  recordAudit(req, 'update_user_rbac', 'user', targetId, JSON.stringify(parsed.data));
  res.json({ ok: true });
});

cmsRouter.delete('/cms/users/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const targetId = String(req.params.id);
  if (targetId === req.user!.id) {
    res.status(403).json({ error: 'নিজের অ্যাকাউন্ট মুছে ফেলা যাবে না।' });
    return;
  }

  const targetUser = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(targetId) as
    | { id: string; name: string; email: string }
    | undefined;
  if (!targetUser) {
    res.status(404).json({ error: 'ব্যবহারকারী পাওয়া যায়নি।' });
    return;
  }

  const targetRoles = (
    db
      .prepare('SELECT r.name FROM roles r JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?')
      .all(targetId) as { name: string }[]
  ).map((r) => r.name);

  if (targetRoles.includes('Super Admin')) {
    res.status(403).json({ error: 'সুপার অ্যাডমিন অ্যাকাউন্ট মুছে ফেলা যাবে না।' });
    return;
  }

  const authorRows = db.prepare('SELECT id FROM authors WHERE user_id = ?').all(targetId) as { id: string }[];
  for (const au of authorRows) {
    const artCount = db.prepare('SELECT COUNT(*) as c FROM articles WHERE author_id = ?').get(au.id) as { c: number };
    if (artCount.c === 0) {
      db.prepare('DELETE FROM authors WHERE id = ?').run(au.id);
    } else {
      db.prepare('UPDATE authors SET user_id = NULL WHERE id = ?').run(au.id);
    }
  }

  db.prepare('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ?').run(targetId);
  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  recordAudit(req, 'delete_user', 'user', targetId, `${targetUser.name} (${targetUser.email})`);
  res.json({ ok: true });
});

// Article Reports Moderation (Super Admin Only)
cmsRouter.get('/cms/article-reports', requireSuperAdmin, (_req, res) => {
  const items = db
    .prepare(
      `SELECT r.id, r.article_id, r.user_id, r.reason, r.details, r.status, r.created_at,
              a.headline as article_headline, a.slug as article_slug, a.status as article_status,
              c.slug as category_slug, c.name_bn as category_name_bn,
              u.name as reporter_name, u.email as reporter_email
       FROM article_reports r
       JOIN articles a ON a.id = r.article_id
       JOIN categories c ON c.id = a.category_id
       LEFT JOIN users u ON u.id = r.user_id
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT 200`
    )
    .all();
  res.json({ items });
});

cmsRouter.patch('/cms/article-reports/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({ status: z.enum(['pending', 'reviewed', 'resolved', 'dismissed']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'রিপোর্টের স্ট্যাটাস সঠিক নয়।' });
    return;
  }
  const reportId = String(req.params.id);
  const existing = db.prepare('SELECT id FROM article_reports WHERE id = ?').get(reportId);
  if (!existing) {
    res.status(404).json({ error: 'রিপোর্টটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('UPDATE article_reports SET status = ?, reviewed_by = ? WHERE id = ?').run(
    parsed.data.status,
    req.user!.id,
    reportId
  );
  recordAudit(req, 'moderate_article_report', 'article_report', reportId, parsed.data.status);
  res.json({ ok: true });
});

cmsRouter.delete('/cms/article-reports/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const reportId = String(req.params.id);
  const existing = db.prepare('SELECT id FROM article_reports WHERE id = ?').get(reportId);
  if (!existing) {
    res.status(404).json({ error: 'রিপোর্টটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('DELETE FROM article_reports WHERE id = ?').run(reportId);
  recordAudit(req, 'delete_article_report', 'article_report', reportId);
  res.json({ ok: true });
});

// Comment Reports Moderation (Super Admin Only)
cmsRouter.get('/cms/comment-reports', requireSuperAdmin, (_req, res) => {
  const items = db
    .prepare(
      `SELECT r.id, r.comment_id, r.article_id, r.user_id, r.reason, r.details, r.status, r.created_at,
              cm.content as comment_content, cm.status as comment_status,
              cu.name as commenter_name, cu.email as commenter_email,
              a.headline as article_headline, a.slug as article_slug,
              c.slug as category_slug,
              ru.name as reporter_name, ru.email as reporter_email
       FROM comment_reports r
       JOIN comments cm ON cm.id = r.comment_id
       JOIN users cu ON cu.id = cm.user_id
       JOIN articles a ON a.id = r.article_id
       JOIN categories c ON c.id = a.category_id
       LEFT JOIN users ru ON ru.id = r.user_id
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT 200`
    )
    .all();
  res.json({ items });
});

cmsRouter.patch('/cms/comment-reports/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['pending', 'reviewed', 'resolved', 'dismissed']),
    comment_status: z.enum(['approved', 'hidden', 'spam']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'রিপোর্টের স্ট্যাটাস সঠিক নয়।' });
    return;
  }
  const reportId = String(req.params.id);
  const existing = db.prepare('SELECT id, comment_id FROM comment_reports WHERE id = ?').get(reportId) as
    | { id: string; comment_id: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'মন্তব্য রিপোর্টটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('UPDATE comment_reports SET status = ?, reviewed_by = ? WHERE id = ?').run(
    parsed.data.status,
    req.user!.id,
    reportId
  );
  if (parsed.data.comment_status) {
    db.prepare('UPDATE comments SET status = ? WHERE id = ?').run(parsed.data.comment_status, existing.comment_id);
  }
  recordAudit(
    req,
    'moderate_comment_report',
    'comment_report',
    reportId,
    parsed.data.comment_status ? `${parsed.data.status} (comment=${parsed.data.comment_status})` : parsed.data.status
  );
  res.json({ ok: true });
});

cmsRouter.delete('/cms/comment-reports/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const reportId = String(req.params.id);
  const existing = db.prepare('SELECT id FROM comment_reports WHERE id = ?').get(reportId);
  if (!existing) {
    res.status(404).json({ error: 'মন্তব্য রিপোর্টটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('DELETE FROM comment_reports WHERE id = ?').run(reportId);
  recordAudit(req, 'delete_comment_report', 'comment_report', reportId);
  res.json({ ok: true });
});

// Homepage Sections Builder
cmsRouter.put('/cms/homepage-sections', requirePermission('manage_settings'), (req: AuthedRequest, res) => {
  const schema = z.object({
    sections: z.array(
      z.object({
        id: z.string(),
        title_bn: z.string(),
        sort_order: z.number().int(),
        is_visible: z.number().int(),
        item_limit: z.number().int().min(1).max(12),
      })
    ),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'সেকশন তালিকা সঠিক নয়।' });
    return;
  }
  const upd = db.prepare(
    'UPDATE homepage_sections SET title_bn = ?, sort_order = ?, is_visible = ?, item_limit = ? WHERE id = ?'
  );
  for (const s of parsed.data.sections) {
    upd.run(s.title_bn, s.sort_order, s.is_visible, s.item_limit, s.id);
  }
  recordAudit(req, 'update_homepage_layout', 'homepage_sections', null);
  res.json({ ok: true });
});

// Ads CRUD
cmsRouter.get('/cms/ads', requirePermission('manage_ads'), (_req, res) => {
  const items = db.prepare('SELECT * FROM advertisements ORDER BY created_at DESC').all();
  res.json({ items });
});

cmsRouter.post('/cms/ads', requirePermission('manage_ads'), (req: AuthedRequest, res) => {
  const schema = z.object({
    advertiser: z.string().min(2),
    title: z.string().min(2),
    image_url: z.string().min(1),
    target_url: z.string().min(1),
    placement: z.enum(['header', 'homepage', 'sidebar', 'article', 'in_content', 'mobile', 'sticky', 'native']),
    priority: z.number().int().default(1),
    device: z.enum(['all', 'desktop', 'mobile']).default('all'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'বিজ্ঞাপনের তথ্য সম্পূর্ণ দিন।' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO advertisements (id, advertiser, title, image_url, target_url, placement, priority, device, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    parsed.data.advertiser,
    parsed.data.title,
    parsed.data.image_url,
    parsed.data.target_url,
    parsed.data.placement,
    parsed.data.priority,
    parsed.data.device,
    'active'
  );
  recordAudit(req, 'create_ad', 'advertisement', id, parsed.data.advertiser);
  res.status(201).json({ id });
});

cmsRouter.patch('/cms/ads/:id', requirePermission('manage_ads'), (req, res) => {
  const { status } = req.body as { status: 'active' | 'paused' };
  db.prepare('UPDATE advertisements SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

cmsRouter.delete('/cms/ads/:id', requirePermission('manage_ads'), (req, res) => {
  db.prepare('DELETE FROM advertisements WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Polls, Jobs, Notices CRUD (Super Admin Only)
cmsRouter.get('/cms/polls', requireSuperAdmin, (_req, res) => {
  const polls = db.prepare('SELECT * FROM polls ORDER BY created_at DESC').all() as {
    id: string;
    question: string;
    starts_at: string;
    ends_at: string;
    is_active: number;
    created_at: string;
  }[];
  const getOpts = db.prepare('SELECT * FROM poll_options WHERE poll_id = ?');
  const items = polls.map((p) => {
    const options = getOpts.all(p.id) as { id: string; label: string; votes_count: number }[];
    const total_votes = options.reduce((acc, o) => acc + o.votes_count, 0);
    return { ...p, total_votes, user_voted_option_id: null, options };
  });
  res.json({ items });
});

cmsRouter.post('/cms/polls', requireSuperAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    question: z.string().trim().min(5, 'জরিপের প্রশ্ন কমপক্ষে ৫ অক্ষরের হতে হবে।'),
    options: z.array(z.string().trim().min(1)).min(2, 'কমপক্ষে ২টি অপশন দিন।'),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'প্রশ্ন ও কমপক্ষে ২টি অপশন দিন।' });
    return;
  }
  const pid = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const ends = new Date(Date.now() + 14 * 86400000).toISOString();
  const active = parsed.data.is_active === false ? 0 : 1;
  db.prepare('INSERT INTO polls (id, question, starts_at, ends_at, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    pid,
    parsed.data.question,
    nowIso,
    ends,
    active,
    nowIso
  );
  const insOpt = db.prepare('INSERT INTO poll_options (id, poll_id, label, votes_count) VALUES (?, ?, ?, 0)');
  for (const label of parsed.data.options) insOpt.run(crypto.randomUUID(), pid, label);

  if (active === 1) {
    createNotification({
      userId: null,
      title: 'নতুন জনমত জরিপ',
      message: parsed.data.question,
      linkUrl: '/polls',
      notifType: 'system',
    });
  }
  recordAudit(req, 'create_poll', 'poll', pid, parsed.data.question);
  res.status(201).json({ id: pid });
});

cmsRouter.put('/cms/polls/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    question: z.string().trim().min(5, 'জরিপের প্রশ্ন কমপক্ষে ৫ অক্ষরের হতে হবে।'),
    options: z.array(z.string().trim().min(1)).min(2, 'কমপক্ষে ২টি অপশন দিন।').optional(),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'জরিপের তথ্য সঠিক নয়।' });
    return;
  }
  const pollId = String(req.params.id);
  const existing = db.prepare('SELECT id FROM polls WHERE id = ?').get(pollId);
  if (!existing) {
    res.status(404).json({ error: 'জরিপটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('UPDATE polls SET question = ?, is_active = COALESCE(?, is_active) WHERE id = ?').run(
    parsed.data.question,
    parsed.data.is_active === undefined ? null : parsed.data.is_active ? 1 : 0,
    pollId
  );

  if (parsed.data.options) {
    const existingOpts = db
      .prepare('SELECT id, label, votes_count FROM poll_options WHERE poll_id = ?')
      .all(pollId) as { id: string; label: string; votes_count: number }[];
    const voteByLabel = new Map<string, number>();
    for (const o of existingOpts) voteByLabel.set(o.label, o.votes_count);
    db.prepare('DELETE FROM poll_options WHERE poll_id = ?').run(pollId);
    const insOpt = db.prepare('INSERT INTO poll_options (id, poll_id, label, votes_count) VALUES (?, ?, ?, ?)');
    for (const label of parsed.data.options) {
      insOpt.run(crypto.randomUUID(), pollId, label, voteByLabel.get(label) ?? 0);
    }
  }
  recordAudit(req, 'update_poll', 'poll', pollId, parsed.data.question);
  res.json({ ok: true });
});

cmsRouter.delete('/cms/polls/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const pollId = String(req.params.id);
  const existing = db.prepare('SELECT id, question FROM polls WHERE id = ?').get(pollId) as
    | { id: string; question: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'জরিপটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('DELETE FROM polls WHERE id = ?').run(pollId);
  recordAudit(req, 'delete_poll', 'poll', pollId, existing.question);
  res.json({ ok: true });
});

cmsRouter.get('/cms/jobs', requireSuperAdmin, (_req, res) => {
  const items = db.prepare('SELECT * FROM jobs ORDER BY created_at DESC').all();
  res.json({ items });
});

cmsRouter.post('/cms/jobs', requireSuperAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    company: z.string().trim().min(2, 'প্রতিষ্ঠানের নাম লিখুন।'),
    position: z.string().trim().min(2, 'পদের নাম লিখুন।'),
    location: z.string().trim().min(2, 'কর্মস্থল লিখুন।'),
    salary: z.string().trim().nullable().optional(),
    deadline: z.string().trim().min(4, 'শেষ তারিখ লিখুন।'),
    requirements: z.string().trim().min(4, 'শিক্ষাগত যোগ্যতা লিখুন।'),
    application_url: z.string().trim().nullable().optional(),
    description: z.string().trim().min(5, 'বিস্তারিত বিবরণ লিখুন।'),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'চাকরির তথ্য সঠিক নয়।' });
    return;
  }
  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const active = parsed.data.is_active === false ? 0 : 1;
  db.prepare(
    'INSERT INTO jobs (id, company, position, location, salary, deadline, requirements, application_url, description, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    parsed.data.company,
    parsed.data.position,
    parsed.data.location,
    parsed.data.salary || null,
    parsed.data.deadline,
    parsed.data.requirements,
    parsed.data.application_url || '/contact',
    parsed.data.description,
    active,
    nowIso
  );
  if (active === 1) {
    createNotification({
      userId: null,
      title: `নতুন নিয়োগ: ${parsed.data.position}`,
      message: `${parsed.data.company} · ${parsed.data.location}`,
      linkUrl: '/jobs',
      notifType: 'system',
    });
  }
  recordAudit(req, 'create_job', 'job', id, `${parsed.data.position} - ${parsed.data.company}`);
  res.status(201).json({ id });
});

cmsRouter.put('/cms/jobs/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    company: z.string().trim().min(2, 'প্রতিষ্ঠানের নাম লিখুন।'),
    position: z.string().trim().min(2, 'পদের নাম লিখুন।'),
    location: z.string().trim().min(2, 'কর্মস্থল লিখুন।'),
    salary: z.string().trim().nullable().optional(),
    deadline: z.string().trim().min(4, 'শেষ তারিখ লিখুন।'),
    requirements: z.string().trim().min(4, 'শিক্ষাগত যোগ্যতা লিখুন।'),
    application_url: z.string().trim().nullable().optional(),
    description: z.string().trim().min(5, 'বিস্তারিত বিবরণ লিখুন।'),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'চাকরির তথ্য সঠিক নয়।' });
    return;
  }
  const jobId = String(req.params.id);
  const existing = db.prepare('SELECT id FROM jobs WHERE id = ?').get(jobId);
  if (!existing) {
    res.status(404).json({ error: 'চাকরি বিজ্ঞপ্তিটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare(
    `UPDATE jobs SET
      company = ?, position = ?, location = ?, salary = ?, deadline = ?,
      requirements = ?, application_url = ?, description = ?, is_active = COALESCE(?, is_active)
     WHERE id = ?`
  ).run(
    parsed.data.company,
    parsed.data.position,
    parsed.data.location,
    parsed.data.salary || null,
    parsed.data.deadline,
    parsed.data.requirements,
    parsed.data.application_url || '/contact',
    parsed.data.description,
    parsed.data.is_active === undefined ? null : parsed.data.is_active ? 1 : 0,
    jobId
  );
  recordAudit(req, 'update_job', 'job', jobId, `${parsed.data.position} - ${parsed.data.company}`);
  res.json({ ok: true });
});

cmsRouter.delete('/cms/jobs/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const jobId = String(req.params.id);
  const existing = db.prepare('SELECT id, position FROM jobs WHERE id = ?').get(jobId) as
    | { id: string; position: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'চাকরি বিজ্ঞপ্তিটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('DELETE FROM jobs WHERE id = ?').run(jobId);
  recordAudit(req, 'delete_job', 'job', jobId, existing.position);
  res.json({ ok: true });
});

cmsRouter.get('/cms/notices', requireSuperAdmin, (_req, res) => {
  const items = db.prepare('SELECT * FROM notices ORDER BY published_at DESC').all();
  res.json({ items });
});

cmsRouter.post('/cms/notices', requireSuperAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    title: z.string().trim().min(3, 'নোটিশের শিরোনাম লিখুন।'),
    notice_type: z.enum(['public', 'education', 'job', 'emergency', 'announcement']),
    body: z.string().trim().min(5, 'নোটিশের বিস্তারিত লিখুন।'),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'নোটিশের তথ্য সঠিক নয়।' });
    return;
  }
  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const active = parsed.data.is_active === false ? 0 : 1;
  db.prepare('INSERT INTO notices (id, title, notice_type, body, published_at, is_active) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    parsed.data.title,
    parsed.data.notice_type,
    parsed.data.body,
    nowIso,
    active
  );
  if (active === 1) {
    createNotification({
      userId: null,
      title: `নতুন নোটিশ: ${parsed.data.title}`,
      message: parsed.data.body.slice(0, 140),
      linkUrl: '/notices',
      notifType: 'system',
    });
  }
  recordAudit(req, 'create_notice', 'notice', id, parsed.data.title);
  res.status(201).json({ id });
});

cmsRouter.put('/cms/notices/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    title: z.string().trim().min(3, 'নোটিশের শিরোনাম লিখুন।'),
    notice_type: z.enum(['public', 'education', 'job', 'emergency', 'announcement']),
    body: z.string().trim().min(5, 'নোটিশের বিস্তারিত লিখুন।'),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'নোটিশের তথ্য সঠিক নয়।' });
    return;
  }
  const existing = db.prepare('SELECT id FROM notices WHERE id = ?').get(String(req.params.id));
  if (!existing) {
    res.status(404).json({ error: 'নোটিশটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare(
    'UPDATE notices SET title = ?, notice_type = ?, body = ?, is_active = COALESCE(?, is_active) WHERE id = ?'
  ).run(
    parsed.data.title,
    parsed.data.notice_type,
    parsed.data.body,
    parsed.data.is_active === undefined ? null : parsed.data.is_active ? 1 : 0,
    String(req.params.id)
  );
  recordAudit(req, 'update_notice', 'notice', String(req.params.id), parsed.data.title);
  res.json({ ok: true });
});

cmsRouter.delete('/cms/notices/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT id, title FROM notices WHERE id = ?').get(String(req.params.id)) as
    | { id: string; title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'নোটিশটি পাওয়া যায়নি।' });
    return;
  }
  db.prepare('DELETE FROM notices WHERE id = ?').run(String(req.params.id));
  recordAudit(req, 'delete_notice', 'notice', String(req.params.id), existing.title);
  res.json({ ok: true });
});

// Newsletter & Settings & Audit Logs & Analytics
cmsRouter.get('/cms/newsletter', requirePermission('manage_settings'), (_req, res) => {
  const items = db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all();
  res.json({ items });
});

cmsRouter.put('/cms/settings', requirePermission('manage_settings'), (req: AuthedRequest, res) => {
  const entries = Object.entries(req.body as Record<string, unknown>).filter(
    ([k]) => !k.startsWith('_internal_')
  );

  const isSuperAdmin = req.user!.roles.includes('Super Admin');
  const touchesGuideline = entries.some(
    ([k]) => k === 'staff_guideline' || k === 'staff_guideline_title'
  );
  if (touchesGuideline && !isSuperAdmin) {
    res.status(403).json({ error: 'কর্মী গাইডলাইন কেবল সুপার অ্যাডমিন পরিবর্তন করতে পারবেন।' });
    return;
  }

  for (const [k, v] of entries) {
    if (k === 'site_logo') {
      const logoStr = String(v ?? '').trim();
      if (logoStr && !isValidAvatarUrl(logoStr)) {
        res.status(400).json({ error: 'লোগোর ছবির লিংকটি বৈধ নয়।' });
        return;
      }
    }
  }

  const upd = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  for (const [k, v] of entries) {
    upd.run(k, String(v ?? ''));
  }
  recordAudit(req, 'update_settings', 'settings', null, `Updated ${entries.length} keys`);
  res.json({ ok: true });
});

cmsRouter.get('/cms/analytics', requirePermission('view_analytics'), (req, res) => {
  const days = Math.min(90, Math.max(1, Number(req.query.days || 7)));
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();

  const summary = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM articles WHERE deleted_at IS NULL) as total_articles,
        (SELECT COUNT(*) FROM articles WHERE status = 'published' AND deleted_at IS NULL) as published_articles,
        (SELECT COUNT(*) FROM articles WHERE status = 'draft' AND deleted_at IS NULL) as drafts,
        (SELECT COUNT(*) FROM articles WHERE status = 'pending_review' AND deleted_at IS NULL) as pending_review,
        (SELECT COUNT(*) FROM users) as total_users,
        (SELECT COALESCE(SUM(views), 0) FROM articles WHERE deleted_at IS NULL) as total_views,
        (SELECT COUNT(*) FROM comments) as total_comments,
        (SELECT COUNT(*) FROM bookmarks) as total_bookmarks`
    )
    .get();

  const dailyViews = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day, COUNT(*) as views
       FROM analytics_events
       WHERE event_type = 'article_view' AND created_at >= ?
       GROUP BY day ORDER BY day ASC`
    )
    .all(cutoff);

  const topArticles = db
    .prepare(
      `SELECT a.id, a.headline, a.slug, a.views, a.shares, c.name_bn as category_name_bn, c.slug as category_slug
       FROM articles a JOIN categories c ON c.id = a.category_id
       WHERE a.status = 'published' AND a.deleted_at IS NULL
       ORDER BY a.views DESC LIMIT 6`
    )
    .all();

  const topCategories = db
    .prepare(
      `SELECT c.name_bn, c.slug, COUNT(a.id) as article_count, COALESCE(SUM(a.views), 0) as total_views
       FROM categories c LEFT JOIN articles a ON a.category_id = c.id AND a.status = 'published' AND a.deleted_at IS NULL
       GROUP BY c.id ORDER BY total_views DESC LIMIT 8`
    )
    .all();

  const topAuthors = db
    .prepare(
      `SELECT COALESCE(u_au.name, au.name) as name, au.designation, COUNT(a.id) as article_count, COALESCE(SUM(a.views), 0) as total_views
       FROM authors au
       LEFT JOIN users u_au ON u_au.id = au.user_id
       LEFT JOIN articles a ON a.author_id = au.id AND a.status = 'published' AND a.deleted_at IS NULL
       GROUP BY au.id ORDER BY total_views DESC LIMIT 6`
    )
    .all();

  const devices = db
    .prepare(
      `SELECT COALESCE(device_type, 'desktop') as device, COUNT(*) as count
       FROM analytics_events WHERE event_type = 'article_view'
       GROUP BY device`
    )
    .all();

  const auditLogs = db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 30')
    .all();

  res.json({
    summary,
    dailyViews,
    topArticles,
    topCategories,
    topAuthors,
    devices,
    auditLogs,
  });
});

// ==========================================
// 6. SERVER-SIDE GEMINI EDITORIAL AI ASSISTANT
// ==========================================

cmsRouter.post('/ai/assist', requirePermission('create_article'), rateLimit(20, 60000), async (req, res) => {
  const aiFlag = db.prepare("SELECT value FROM settings WHERE key = 'enable_ai'").get() as
    | { value: string }
    | undefined;
  if (aiFlag && aiFlag.value === 'false') {
    res.status(403).json({ error: 'অ্যাডমিন প্যানেল থেকে এআই সহায়তা বন্ধ রাখা হয়েছে।' });
    return;
  }

  const schema = z.object({
    task: z.enum([
      'generate_headline',
      'improve_headline',
      'summary',
      'rewrite',
      'proofread',
      'seo_meta',
      'tags',
      'social_caption',
      'push_copy',
      'alt_text',
      'duplicate_check',
    ]),
    headline: z.string().optional(),
    body: z.string().min(10, 'এআই বিশ্লেষণের জন্য অনুগ্রহ করে সংবাদের বিষয়বস্তু লিখুন।'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'অনুরোধের তথ্য অসম্পূর্ণ।' });
    return;
  }

  // Local duplicate check against existing headlines before/alongside AI
  if (parsed.data.task === 'duplicate_check') {
    const recent = db
      .prepare("SELECT id, headline, slug, published_at FROM articles WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 30")
      .all() as { id: string; headline: string; slug: string; published_at: string | null }[];
    const keywords = (parsed.data.headline || parsed.data.body)
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 8);
    const matches = recent.filter((r) => keywords.some((k) => r.headline.includes(k)));
    res.json({
      suggestion:
        matches.length > 0
          ? `সতর্কতা: নিচের প্রকাশিত বা খসড়া সংবাদগুলোর সাথে শিরোনামের মিল পাওয়া গেছে:\n` +
            matches.map((m) => `• ${m.headline}`).join('\n')
          : 'কোনো অনুরুপ বা ডুপ্লিকেট সংবাদ পাওয়া যায়নি। এটি মৌলিক প্রতিবেদন।',
      requiresHumanApproval: true,
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY কনফিগার করা নেই। Settings > Secrets থেকে API কী যুক্ত করুন।',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const siteRow = db.prepare("SELECT value FROM settings WHERE key = 'site_title'").get() as
      | { value: string }
      | undefined;
    const dynamicSiteTitle = siteRow?.value || 'দৈনিক ফুলবাড়ীয়া সংবাদ';
    const systemInstruction = `আপনি "${dynamicSiteTitle}"-এর একজন জ্যেষ্ঠ বাংলা বার্তা সম্পাদক ও এসইও বিশেষজ্ঞ। সর্বদা প্রমিত, নির্ভুল ও সংবাদপত্র-উপযোগী বাংলায় সংক্ষিপ্ত ও পেশাদার পরামর্শ দেবেন। কোনো তথ্য বানিয়ে লিখবেন না।`;

    const prompts: Record<string, string> = {
      generate_headline: `নিচের সংবাদটির জন্য ৩টি আকর্ষণীয়, সত্যনিষ্ঠ বাংলা সংবাদ শিরোনাম প্রস্তাব করুন:\n\n${parsed.data.body}`,
      improve_headline: `বর্তমান শিরোনাম: "${parsed.data.headline || ''}"\nসংবাদ: ${parsed.data.body}\nএই শিরোনামটি আরও স্পষ্ট ও পাঠকবান্ধব করে ৩টি বিকল্প দিন।`,
      summary: `নিচের সংবাদটির ২-৩ বাক্যের একটি নির্ভুল বাংলা সারসংক্ষেপ (Subheadline/Summary) লিখুন:\n\n${parsed.data.body}`,
      rewrite: `নিচের খসড়া সংবাদটি পেশাদার বাংলা সংবাদপত্রের ভাষায় পরিমার্জন ও পুনর্লিখন করুন (তথ্য অপরিবর্তিত রেখে):\n\n${parsed.data.body}`,
      proofread: `নিচের বাংলা লেখাটির বানান, ব্যাকরণ ও যতিচিহ্নের ভুল চিহ্নিত করে সংশোধিত সংস্করণ দিন:\n\n${parsed.data.body}`,
      social_caption: `এই সংবাদটি ফেসবুক ও এক্স-এ শেয়ার করার জন্য একটি আকর্ষণীয় বাংলা ক্যাপশন ও ৩টি হ্যাশট্যাগ লিখুন:\nশিরোনাম: ${parsed.data.headline || ''}\nবিবরণ: ${parsed.data.body}`,
      push_copy: `এই সংবাদের জন্য সর্বোচ্চ ১২০ অক্ষরের একটি জরুরি ব্রাউজার পুশ নোটিফিকেশন বার্তা লিখুন:\nশিরোনাম: ${parsed.data.headline || ''}\n${parsed.data.body}`,
      alt_text: `এই সংবাদের মূল ছবির জন্য সংক্ষিপ্ত, বর্ণনামূলক ও এসইও-বান্ধব বাংলা Alt Text লিখুন:\nশিরোনাম: ${parsed.data.headline || ''}\n${parsed.data.body}`,
    };

    if (parsed.data.task === 'seo_meta' || parsed.data.task === 'tags') {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `শিরোনাম: ${parsed.data.headline || ''}\nবিবরণ: ${parsed.data.body}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              seo_title: { type: Type.STRING, description: 'SEO optimized Bengali title under 60 chars' },
              meta_description: { type: Type.STRING, description: 'SEO meta description in Bengali 120-155 chars' },
              focus_keyword: { type: Type.STRING, description: 'Primary focus keyword in Bengali' },
              tags: { type: Type.ARRAY, items: { type: Type.STRING }, description: '4-6 relevant Bengali tags' },
            },
          },
        },
      });
      const jsonData = JSON.parse((response.text ?? '{}').trim());
      res.json({
        structured: jsonData,
        suggestion: `SEO শিরোনাম: ${jsonData.seo_title || ''}\nমেটা বিবরণ: ${jsonData.meta_description || ''}\nফোকাস কীওয়ার্ড: ${jsonData.focus_keyword || ''}\nট্যাগসমূহ: ${(jsonData.tags || []).join(', ')}`,
        requiresHumanApproval: true,
      });
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompts[parsed.data.task] || parsed.data.body,
      config: { systemInstruction },
    });

    res.json({
      suggestion: response.text ?? '',
      requiresHumanApproval: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'এআই সেবায় ত্রুটি হয়েছে।';
    res.status(502).json({ error: `Gemini AI ত্রুটি: ${message}` });
  }
});
