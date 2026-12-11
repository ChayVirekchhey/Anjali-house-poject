import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SqliteDb } from './db.ts';
import {
  hashPassword,
  verifyPassword,
  signJwt,
  requireAuth,
  optionalAuth,
  requireRoles,
  rateLimitAuth,
  checkLoginLockout,
  recordLoginFailure,
  clearLoginFailures,
  type AuthenticatedRequest,
  type UserRole,
} from './auth.ts';
import { buildPdfReport, buildUtf8Csv } from './export.ts';
import {
  validateStudentInput,
  calculateGradeLetter,
  validateEventSchedule,
  calculateAttendanceRate,
  executeClassTransferTransaction,
  recordAttendanceBatch,
  processDueEventReminders,
  computeRemindAt,
} from './domain.ts';
import { openApiSpec, renderApiDocsHtml } from './openapi.ts';
import { verifyFirebaseIdToken } from './firebaseAuth.ts';
import { requireFirebaseAuth, type FirebaseAuthRequest } from '../middleware/firebaseAuth.ts';
import { isCloudSqlConfigured } from '../db/index.ts';
import {
  getCloudSqlSummaryMetrics,
  getOrCreateUser,
  getStudentsForGuardianUid,
  syncLocalUserToCloudSqlSafely,
} from '../db/users.ts';

function saveBase64Upload(dataUrl: string, prefix = 'upload'): string | null {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) return null;
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 4 * 1024 * 1024) {
    throw new Error('Image exceeds 4 MB limit.');
  }
  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const safeName = `${prefix.replace(/[^a-z0-9_-]/gi, '')}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const resolved = path.resolve(uploadsDir, safeName);
  if (!resolved.startsWith(uploadsDir + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(resolved, buffer);
  return `/uploads/${safeName}`;
}

function logAudit(
  db: SqliteDb,
  userId: number | null,
  action: string,
  entityType: string,
  entityId: number | null,
  details: Record<string, unknown>,
  ip = ''
): void {
  db.prepare(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, action, entityType, entityId, JSON.stringify(details), ip);
}

export function createApp(db: SqliteDb) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  // Serve uploaded assets safely
  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir));

  // Health & OpenAPI Docs
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'anjali-house-sims', timestamp: new Date().toISOString() });
  });
  app.get('/api/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.get('/api/docs', (_req, res) => {
    res.type('html').send(renderApiDocsHtml());
  });

  // ==========================================
  // AUTHENTICATION & BOOTSTRAP
  // ==========================================
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const admin = db
      .prepare("SELECT id, email, password_hash FROM users WHERE role = 'ADMIN' ORDER BY id ASC LIMIT 1")
      .get() as { id: number; email: string; password_hash: string } | undefined;
    const envPassSet = Boolean(process.env.INITIAL_ADMIN_PASSWORD && process.env.INITIAL_ADMIN_PASSWORD.trim());
    const needsAdminSetup = !envPassSet && (!admin || !admin.password_hash);
    res.json({ success: true, needsAdminSetup, adminEmail: admin?.email || 'admin@anjalihouse.org' });
  });

  app.post('/api/auth/setup-admin', rateLimitAuth(20, 60_000), (req, res) => {
    const envPassSet = Boolean(process.env.INITIAL_ADMIN_PASSWORD && process.env.INITIAL_ADMIN_PASSWORD.trim());
    if (envPassSet) {
      res.status(403).json({ success: false, error: 'Administrator password is managed by server environment configuration.' });
      return;
    }
    const admin = db
      .prepare("SELECT id, username, email, full_name, role, password_hash FROM users WHERE role = 'ADMIN' ORDER BY id ASC LIMIT 1")
      .get() as
      | { id: number; username: string; email: string; full_name: string; role: UserRole; password_hash: string }
      | undefined;

    if (admin && admin.password_hash) {
      res.status(403).json({ success: false, error: 'Administrator account has already been claimed.' });
      return;
    }

    const password = String(req.body?.password || '');
    if (password.length < 6) {
      res.status(400).json({ success: false, error: 'Administrator password must be at least 6 characters.' });
      return;
    }
    const teacherPassword = req.body?.teacherPassword ? String(req.body.teacherPassword) : '';
    if (teacherPassword && teacherPassword.length < 6) {
      res.status(400).json({ success: false, error: 'Default teacher password must be at least 6 characters.' });
      return;
    }

    const hash = hashPassword(password);
    let adminId = admin?.id;
    if (admin) {
      db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hash, admin.id);
    } else {
      const result = db
        .prepare(
          `INSERT INTO users (username, email, full_name, full_name_km, password_hash, role, phone)
           VALUES ('admin', 'admin@anjalihouse.org', 'Sorn Panha', 'សុន បញ្ញា', ?, 'ADMIN', '+855 63 963 822')`
        )
        .run(hash);
      adminId = Number(result.lastInsertRowid);
    }

    if (teacherPassword) {
      db.prepare(
        `UPDATE users SET password_hash = ?, is_active = 1, updated_at = datetime('now')
         WHERE role = 'STAFF' AND (password_hash IS NULL OR password_hash = '')`
      ).run(hashPassword(teacherPassword));
    }

    const userRow = db
      .prepare('SELECT id, username, email, full_name, full_name_km, role, phone, avatar_url FROM users WHERE id = ?')
      .get(adminId!) as {
      id: number;
      username: string;
      email: string;
      full_name: string;
      full_name_km: string;
      role: UserRole;
      phone: string;
      avatar_url: string;
    };

    logAudit(db, userRow.id, 'ADMIN_CLAIMED', 'users', userRow.id, { email: userRow.email }, req.ip);
    const token = signJwt({
      sub: userRow.id,
      username: userRow.username,
      email: userRow.email,
      role: userRow.role,
      fullName: userRow.full_name,
    });
    res.json({ success: true, token, user: userRow });
  });

  app.post('/api/auth/login', rateLimitAuth(30, 60_000), (req, res) => {
    const identifier = String(req.body?.identifier || req.body?.email || req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const portal = req.body?.portal ? String(req.body.portal) : '';

    if (!identifier || !password) {
      res.status(400).json({ success: false, error: 'Username/email and password are required.' });
      return;
    }

    const lockKey = `${req.ip || 'local'}:${identifier.toLowerCase()}`;
    const lockState = checkLoginLockout(lockKey);
    if (lockState.locked) {
      res.status(429).json({
        success: false,
        error: `Too many failed sign-in attempts. Please wait ${Math.max(1, Math.ceil(lockState.retryAfterSec / 60))} minute(s) before trying again.`,
      });
      return;
    }

    const user = db
      .prepare(
        `SELECT id, username, email, full_name, full_name_km, password_hash, role, phone, avatar_url, is_active
         FROM users WHERE lower(email) = lower(?) OR lower(username) = lower(?) LIMIT 1`
      )
      .get(identifier, identifier) as
      | {
          id: number;
          username: string;
          email: string;
          full_name: string;
          full_name_km: string;
          password_hash: string;
          role: UserRole;
          phone: string;
          avatar_url: string;
          is_active: number;
        }
      | undefined;

    if (!user || !user.is_active || !user.password_hash || !verifyPassword(password, user.password_hash)) {
      const failRes = recordLoginFailure(lockKey);
      res.status(failRes.locked ? 429 : 401).json({
        success: false,
        error: failRes.locked
          ? 'Account sign-in temporarily locked for 15 minutes due to repeated failed attempts.'
          : 'Invalid credentials or account not activated.',
      });
      return;
    }

    if (portal === 'STAFF_ADMIN' && user.role === 'STUDENT') {
      res.status(403).json({
        success: false,
        error: 'Guardian accounts must sign in through the Guardian portal.',
      });
      return;
    }
    if (portal === 'STUDENT' && user.role !== 'STUDENT') {
      res.status(403).json({
        success: false,
        error: 'Admin and teacher accounts must sign in through the Admin & Teacher portal.',
      });
      return;
    }

    clearLoginFailures(lockKey);
    const token = signJwt({
      sub: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
    });
    logAudit(db, user.id, 'LOGIN', 'users', user.id, { username: user.username }, req.ip);

    const { password_hash: _ph, ...safeUser } = user;
    res.json({ success: true, token, user: safeUser });
  });

  app.post('/api/auth/firebase', rateLimitAuth(30, 60_000), async (req, res) => {
    try {
      const idToken = String(req.body?.idToken || '').trim();
      const portal = req.body?.portal ? String(req.body.portal) : '';
      if (!idToken) {
        res.status(400).json({ success: false, error: 'Firebase ID token is required.' });
        return;
      }

      const verified = await verifyFirebaseIdToken(idToken);
      const isBootstrapEmail = verified.email === 'chayvirekchhey18@gmail.com';

      let user = db
        .prepare(
          `SELECT id, username, email, full_name, full_name_km, role, phone, avatar_url, is_active
           FROM users WHERE lower(email) = lower(?) LIMIT 1`
        )
        .get(verified.email) as
        | {
            id: number;
            username: string;
            email: string;
            full_name: string;
            full_name_km: string;
            role: UserRole;
            phone: string;
            avatar_url: string;
            is_active: number;
          }
        | undefined;

      if (!user) {
        const baseUsername = verified.email
          .split('@')[0]
          .replace(/[^a-z0-9._-]/gi, '')
          .slice(0, 24) || 'user';
        let candidateUsername = baseUsername;
        let suffix = 1;
        while (db.prepare('SELECT id FROM users WHERE lower(username) = lower(?)').get(candidateUsername)) {
          candidateUsername = `${baseUsername}${suffix++}`;
        }

        const assignedRole: UserRole = isBootstrapEmail ? 'ADMIN' : 'STUDENT';
        const insertRes = db
          .prepare(
            `INSERT INTO users (username, email, full_name, full_name_km, password_hash, role, phone, is_active)
             VALUES (?, ?, ?, '', '', ?, '', 1)`
          )
          .run(candidateUsername, verified.email, verified.name, assignedRole);

        user = db
          .prepare(
            `SELECT id, username, email, full_name, full_name_km, role, phone, avatar_url, is_active
             FROM users WHERE id = ?`
          )
          .get(Number(insertRes.lastInsertRowid)) as typeof user;

        logAudit(db, user!.id, 'FIREBASE_USER_CREATED', 'users', user!.id, { email: verified.email, role: assignedRole }, req.ip);
      } else if (!user.is_active) {
        res.status(403).json({ success: false, error: 'Account is disabled. Contact the administrator.' });
        return;
      }

      if (portal === 'STAFF_ADMIN' && user!.role === 'STUDENT') {
        res.status(403).json({
          success: false,
          error: 'Guardian Google accounts must sign in through the Student / Guardian portal.',
        });
        return;
      }
      if (portal === 'STUDENT' && user!.role !== 'STUDENT') {
        res.status(403).json({
          success: false,
          error: 'Admin and teacher accounts must sign in through the Admin & Teacher portal.',
        });
        return;
      }

      await syncLocalUserToCloudSqlSafely({
        uid: verified.uid,
        username: user!.username,
        email: user!.email,
        fullName: user!.full_name,
        fullNameKm: user!.full_name_km,
        role: user!.role,
        phone: user!.phone,
      });

      const token = signJwt({
        sub: user!.id,
        username: user!.username,
        email: user!.email,
        role: user!.role,
        fullName: user!.full_name,
      });
      logAudit(db, user!.id, 'FIREBASE_GOOGLE_LOGIN', 'users', user!.id, { email: verified.email }, req.ip);
      res.json({ success: true, token, user });
    } catch (err) {
      res.status(401).json({
        success: false,
        error: err instanceof Error ? err.message : 'Firebase authentication failed.',
      });
    }
  });

  // Public Student/Guardian registration (strictly locked to view-only STUDENT role;
  // Admin and Teacher roles can never be self-registered).
  app.post('/api/auth/register', rateLimitAuth(20, 60_000), (req, res) => {
    const fullName = String(req.body?.full_name || '').trim();
    const fullNameKm = String(req.body?.full_name_km || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim();
    const password = String(req.body?.password || '');

    if (fullName.length < 2 || username.length < 3 || !/^[a-z0-9._-]+$/i.test(username) || !email.includes('@') || password.length < 6) {
      res.status(400).json({
        success: false,
        error: 'Valid full name, username (min 3 letters/numbers, no spaces; dots optional), email, and password (min 6 chars) are required.',
      });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE lower(email) = lower(?) OR lower(username) = lower(?) LIMIT 1')
      .get(email, username);
    if (existing) {
      res.status(409).json({ success: false, error: 'An account with this email or username already exists.' });
      return;
    }

    const role: UserRole = 'STUDENT';
    const result = db
      .prepare(
        `INSERT INTO users (username, email, full_name, full_name_km, password_hash, role, phone, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(username, email, fullName, fullNameKm, hashPassword(password), role, phone);

    const newUserId = Number(result.lastInsertRowid);
    const createdUser = db
      .prepare('SELECT id, username, email, full_name, full_name_km, role, phone, avatar_url, is_active FROM users WHERE id = ?')
      .get(newUserId) as {
      id: number;
      username: string;
      email: string;
      full_name: string;
      full_name_km: string;
      role: UserRole;
      phone: string;
      avatar_url: string;
      is_active: number;
    };

    logAudit(db, newUserId, 'USER_REGISTERED', 'users', newUserId, { username, role }, req.ip);
    void syncLocalUserToCloudSqlSafely({
      uid: `local-${createdUser.id}`,
      username: createdUser.username,
      email: createdUser.email,
      fullName: createdUser.full_name,
      fullNameKm: createdUser.full_name_km,
      role: 'STUDENT',
      phone: createdUser.phone,
    });
    const token = signJwt({
      sub: createdUser.id,
      username: createdUser.username,
      email: createdUser.email,
      role: createdUser.role,
      fullName: createdUser.full_name,
    });
    res.status(201).json({ success: true, token, user: createdUser });
  });

  app.post('/api/auth/forgot-password', rateLimitAuth(15, 60_000), (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      res.status(400).json({ success: false, error: 'Email is required.' });
      return;
    }
    const user = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(email) as
      | { id: number }
      | undefined;
    if (user) {
      const code = crypto.randomInt(100000, 999999).toString();
      const exp = Math.floor(Date.now() / 1000) + 15 * 60;
      db.prepare('UPDATE users SET reset_token = ?, reset_token_exp = ? WHERE id = ?').run(code, exp, user.id);
      logAudit(db, user.id, 'PASSWORD_RESET_REQUESTED', 'users', user.id, { email }, req.ip);
    }
    res.json({
      success: true,
      message: 'If an account matches that email, a reset verification code has been issued by the administrator.',
    });
  });

  app.post('/api/auth/reset-password', rateLimitAuth(15, 60_000), (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!email || !code || newPassword.length < 6) {
      res.status(400).json({ success: false, error: 'Email, reset code, and new password (min 6 chars) are required.' });
      return;
    }
    const user = db
      .prepare('SELECT id, reset_token, reset_token_exp FROM users WHERE lower(email) = lower(?)')
      .get(email) as { id: number; reset_token: string | null; reset_token_exp: number | null } | undefined;

    if (
      !user ||
      !user.reset_token ||
      !user.reset_token_exp ||
      user.reset_token_exp < Math.floor(Date.now() / 1000) ||
      user.reset_token !== code
    ) {
      res.status(400).json({ success: false, error: 'Invalid or expired reset code.' });
      return;
    }

    db.prepare(
      "UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_exp = NULL, updated_at = datetime('now') WHERE id = ?"
    ).run(hashPassword(newPassword), user.id);
    logAudit(db, user.id, 'PASSWORD_RESET', 'users', user.id, { email }, req.ip);
    res.json({ success: true, message: 'Password updated successfully.' });
  });

  app.post('/api/auth/change-password', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6) {
      res.status(400).json({ success: false, error: 'New password must be at least 6 characters.' });
      return;
    }
    const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user!.sub) as
      | { id: number; password_hash: string }
      | undefined;
    if (!user || !verifyPassword(currentPassword, user.password_hash)) {
      res.status(400).json({ success: false, error: 'Current password is incorrect.' });
      return;
    }
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
      hashPassword(newPassword),
      user.id
    );
    logAudit(db, user.id, 'PASSWORD_CHANGED', 'users', user.id, {}, req.ip);
    res.json({ success: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = db
      .prepare('SELECT id, username, email, full_name, full_name_km, role, phone, avatar_url, is_active FROM users WHERE id = ?')
      .get(req.user!.sub);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }
    res.json({ success: true, user });
  });

  // ==========================================
  // SECURE FILE UPLOAD
  // ==========================================
  app.post('/api/uploads', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    try {
      const dataUrl = String(req.body?.dataUrl || '');
      const prefix = String(req.body?.prefix || 'img');
      const savedUrl = saveBase64Upload(dataUrl, prefix);
      if (!savedUrl) {
        res.status(400).json({ success: false, error: 'Only PNG, JPG, or WEBP base64 images are accepted.' });
        return;
      }
      res.json({ success: true, url: savedUrl });
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : 'Upload failed' });
    }
  });

  // ==========================================
  // DASHBOARD OVERVIEW (REAL DB METRICS)
  // ==========================================
  app.get('/api/dashboard/overview', requireAuth, (req: AuthenticatedRequest, res) => {
    const isStudent = req.user!.role === 'STUDENT';
    const totalStudents = isStudent
      ? (
          db
            .prepare("SELECT COUNT(*) AS cnt FROM students WHERE deleted_at IS NULL AND registration_status = 'APPROVED' AND user_id = ?")
            .get(req.user!.sub) as { cnt: number }
        ).cnt
      : (
          db
            .prepare("SELECT COUNT(*) AS cnt FROM students WHERE deleted_at IS NULL AND registration_status = 'APPROVED'")
            .get() as { cnt: number }
        ).cnt;
    const pendingRegistrations = isStudent
      ? (
          db
            .prepare("SELECT COUNT(*) AS cnt FROM students WHERE deleted_at IS NULL AND registration_status = 'PENDING' AND user_id = ?")
            .get(req.user!.sub) as { cnt: number }
        ).cnt
      : (
          db
            .prepare("SELECT COUNT(*) AS cnt FROM students WHERE deleted_at IS NULL AND registration_status = 'PENDING'")
            .get() as { cnt: number }
        ).cnt;
    const totalTeachers = (db.prepare("SELECT COUNT(*) AS cnt FROM teachers WHERE status = 'ACTIVE'").get() as { cnt: number }).cnt;
    const totalClasses = (db.prepare("SELECT COUNT(*) AS cnt FROM classes WHERE status = 'ACTIVE'").get() as { cnt: number }).cnt;
    const totalEvents = (db.prepare("SELECT COUNT(*) AS cnt FROM events WHERE status != 'CANCELLED'").get() as { cnt: number }).cnt;
    const totalNews = (db.prepare('SELECT COUNT(*) AS cnt FROM news WHERE is_published = 1').get() as { cnt: number }).cnt;

    const latestDateRow = db
      .prepare('SELECT attendance_date FROM attendance ORDER BY attendance_date DESC LIMIT 1')
      .get() as { attendance_date: string } | undefined;
    const refDate = latestDateRow?.attendance_date || new Date().toISOString().slice(0, 10);

    const todayAtt = isStudent
      ? (db
          .prepare(
            `SELECT a.status FROM attendance a
             JOIN students s ON s.id = a.student_id
             WHERE a.attendance_date = ? AND s.user_id = ? AND s.deleted_at IS NULL`
          )
          .all(refDate, req.user!.sub) as Array<{ status: string }>)
      : (db.prepare('SELECT status FROM attendance WHERE attendance_date = ?').all(refDate) as Array<{ status: string }>);

    const presentToday = todayAtt.filter((a) => a.status === 'PRESENT').length;
    const excusedToday = todayAtt.filter((a) => a.status === 'EXCUSED').length;
    const lateToday = todayAtt.filter((a) => a.status === 'LATE').length;
    const absencesToday = todayAtt.filter((a) => a.status === 'ABSENT').length;
    const attendanceRate = calculateAttendanceRate(todayAtt);

    const recentRegistrations = isStudent
      ? db
          .prepare(
            `SELECT s.id, s.student_code, s.full_name, s.full_name_km, s.photo_url, s.enrollment_date, s.registration_status, s.status,
                    c.name AS class_name, c.name_km AS class_name_km
             FROM students s LEFT JOIN classes c ON c.id = s.class_id
             WHERE s.deleted_at IS NULL AND s.user_id = ?
             ORDER BY s.id DESC LIMIT 6`
          )
          .all(req.user!.sub)
      : db
          .prepare(
            `SELECT s.id, s.student_code, s.full_name, s.full_name_km, s.photo_url, s.enrollment_date, s.registration_status, s.status,
                    c.name AS class_name, c.name_km AS class_name_km
             FROM students s LEFT JOIN classes c ON c.id = s.class_id
             WHERE s.deleted_at IS NULL
             ORDER BY s.id DESC LIMIT 6`
          )
          .all();

    const studentsByClass = db
      .prepare(
        `SELECT c.id, c.name, c.name_km, c.program, c.capacity, COUNT(s.id) AS student_count
         FROM classes c
         LEFT JOIN students s ON s.class_id = c.id AND s.deleted_at IS NULL AND s.status = 'ACTIVE' AND s.registration_status = 'APPROVED'
         WHERE c.status = 'ACTIVE'
         GROUP BY c.id
         ORDER BY student_count DESC`
      )
      .all();

    const upcomingEvents = db
      .prepare(
        `SELECT e.id, e.title, e.title_km, e.start_date, e.start_time, e.location, e.status,
                ec.name AS category_name, ec.name_km AS category_name_km, ec.color AS category_color
         FROM events e
         JOIN event_categories ec ON ec.id = e.category_id
         WHERE e.status != 'CANCELLED'
         ORDER BY e.start_date ASC, e.start_time ASC
         LIMIT 5`
      )
      .all();

    const latestNews = db
      .prepare('SELECT id, title, title_km, summary, summary_km, category, image_url, published_at FROM news WHERE is_published = 1 ORDER BY published_at DESC LIMIT 3')
      .all();

    const classesPreviewRaw = db
      .prepare(
        `SELECT c.id, c.class_code, c.name, c.name_km, c.program, c.grade_level, c.room, c.schedule, c.capacity,
                t.full_name AS teacher_name, t.full_name_km AS teacher_name_km,
                COUNT(s.id) AS enrolled_count
         FROM classes c
         LEFT JOIN teachers t ON t.id = c.teacher_id
         LEFT JOIN students s ON s.class_id = c.id AND s.deleted_at IS NULL AND s.status = 'ACTIVE'
         WHERE c.status = 'ACTIVE'
         GROUP BY c.id
         ORDER BY c.id ASC
         LIMIT 4`
      )
      .all() as Array<{
      id: number;
      class_code: string;
      name: string;
      name_km: string;
      program: string;
      grade_level: string;
      room: string;
      schedule: string;
      capacity: number;
      teacher_name: string | null;
      teacher_name_km: string | null;
      enrolled_count: number;
    }>;

    // Build 7-day SQL attendance sparklines and today's class attendance rate
    const sparkRows = db
      .prepare(
        `SELECT class_id, attendance_date,
                COUNT(*) AS total,
                SUM(CASE WHEN status IN ('PRESENT', 'LATE') THEN 1 ELSE 0 END) AS attended,
                SUM(CASE WHEN status = 'ABSENT' THEN 1 ELSE 0 END) AS absent
         FROM attendance
         WHERE attendance_date >= date(?, '-6 days')
         GROUP BY class_id, attendance_date
         ORDER BY attendance_date ASC`
      )
      .all(refDate) as Array<{
      class_id: number;
      attendance_date: string;
      total: number;
      attended: number;
      absent: number;
    }>;

    const attendanceByClass = classesPreviewRaw.map((cls) => {
      const clsHistory = sparkRows.filter((r) => r.class_id === cls.id);
      const sparkline = clsHistory.map((r) => ({
        date: r.attendance_date,
        rate: r.total > 0 ? Math.round((r.attended / r.total) * 1000) / 10 : 0,
      }));
      const todayEntry = clsHistory.find((r) => r.attendance_date === refDate);
      const todayRate = todayEntry && todayEntry.total > 0 ? Math.round((todayEntry.attended / todayEntry.total) * 1000) / 10 : 0;
      return {
        ...cls,
        today_rate: todayRate,
        present_today: todayEntry?.attended ?? 0,
        absent_today: todayEntry?.absent ?? 0,
        sparkline,
      };
    });

    const trendRows = db
      .prepare(
        `SELECT attendance_date,
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END) AS present,
                SUM(CASE WHEN status = 'ABSENT' THEN 1 ELSE 0 END) AS absent,
                SUM(CASE WHEN status = 'LATE' THEN 1 ELSE 0 END) AS late,
                SUM(CASE WHEN status = 'EXCUSED' THEN 1 ELSE 0 END) AS excused
         FROM attendance
         WHERE attendance_date >= date(?, '-6 days')
         GROUP BY attendance_date
         ORDER BY attendance_date ASC`
      )
      .all(refDate) as Array<{
      attendance_date: string;
      total: number;
      present: number;
      absent: number;
      late: number;
      excused: number;
    }>;

    const attendanceTrend = trendRows.map((row) => ({
      date: row.attendance_date,
      total: row.total,
      present: row.present,
      absent: row.absent,
      late: row.late,
      excused: row.excused,
      rate: row.total > 0 ? Math.round(((row.present + row.late) / row.total) * 1000) / 10 : 0,
    }));

    const followUpStudents = isStudent
      ? db
          .prepare(
            `SELECT a.id AS attendance_id, a.student_id, s.student_code, s.full_name, s.full_name_km, s.photo_url,
                    s.class_id, c.name AS class_name, c.name_km AS class_name_km,
                    s.guardian_name, s.guardian_phone, a.status, a.note, a.attendance_date
             FROM attendance a
             JOIN students s ON s.id = a.student_id
             LEFT JOIN classes c ON c.id = a.class_id
             WHERE a.attendance_date = ? AND a.status IN ('ABSENT', 'LATE') AND s.user_id = ? AND s.deleted_at IS NULL
             ORDER BY CASE WHEN a.status = 'ABSENT' THEN 0 ELSE 1 END, s.full_name ASC`
          )
          .all(refDate, req.user!.sub)
      : db
          .prepare(
            `SELECT a.id AS attendance_id, a.student_id, s.student_code, s.full_name, s.full_name_km, s.photo_url,
                    s.class_id, c.name AS class_name, c.name_km AS class_name_km,
                    s.guardian_name, s.guardian_phone, a.status, a.note, a.attendance_date
             FROM attendance a
             JOIN students s ON s.id = a.student_id
             LEFT JOIN classes c ON c.id = a.class_id
             WHERE a.attendance_date = ? AND a.status IN ('ABSENT', 'LATE') AND s.deleted_at IS NULL
             ORDER BY CASE WHEN a.status = 'ABSENT' THEN 0 ELSE 1 END, s.full_name ASC`
          )
          .all(refDate);

    const avgGradeRow = isStudent
      ? (db
          .prepare(
            `SELECT ROUND(AVG(g.score), 1) AS avg_score
             FROM grades g JOIN students s ON s.id = g.student_id
             WHERE s.user_id = ? AND s.deleted_at IS NULL`
          )
          .get(req.user!.sub) as { avg_score: number | null } | undefined)
      : (db.prepare('SELECT ROUND(AVG(score), 1) AS avg_score FROM grades').get() as { avg_score: number | null } | undefined);

    const studentProfile = isStudent
      ? db
          .prepare(
            `SELECT s.id, s.student_code, s.full_name, s.full_name_km, c.name AS class_name, c.name_km AS class_name_km
             FROM students s LEFT JOIN classes c ON c.id = s.class_id
             WHERE s.user_id = ? AND s.deleted_at IS NULL
             ORDER BY s.id ASC LIMIT 1`
          )
          .get(req.user!.sub) || null
      : null;

    const studentGrades = isStudent
      ? db
          .prepare(
            `SELECT sub.name AS subject_name, sub.name_km AS subject_name_km, ROUND(AVG(g.score), 1) AS score
             FROM grades g
             JOIN students s ON s.id = g.student_id
             JOIN subjects sub ON sub.id = g.subject_id
             WHERE s.user_id = ? AND s.deleted_at IS NULL
             GROUP BY sub.id
             ORDER BY sub.id ASC LIMIT 5`
          )
          .all(req.user!.sub)
      : [];

    const unreadNotificationsCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM notifications
           WHERE is_read = 0 AND (user_id IS NULL OR user_id = ?)`
        )
        .get(req.user!.sub) as { cnt: number }
    ).cnt;

    const recentLogs = !isStudent
      ? db
          .prepare(
            `SELECT al.id, al.action, al.entity_type, al.created_at, u.full_name
             FROM audit_logs al LEFT JOIN users u ON u.id = al.user_id
             ORDER BY al.id DESC LIMIT 6`
          )
          .all()
      : [];

    res.json({
      success: true,
      data: {
        totalStudents,
        pendingRegistrations,
        totalTeachers,
        totalClasses,
        upcomingClassesCount: totalClasses,
        totalEvents,
        totalNews,
        unreadNotificationsCount,
        presentToday,
        excusedToday,
        lateToday,
        absencesToday,
        attendanceRate,
        attendanceRefDate: refDate,
        averageScore: avgGradeRow?.avg_score ?? 0,
        classesPreview: classesPreviewRaw,
        attendanceByClass,
        attendanceTrend,
        followUpStudents,
        studentProfile,
        studentGrades,
        recentLogs,
        recentRegistrations,
        studentsByClass,
        upcomingEvents,
        latestNews,
      },
    });
  });

  // ==========================================
  // STUDENTS & REGISTRATION
  // ==========================================
  app.get('/api/students', requireAuth, (req: AuthenticatedRequest, res) => {
    const search = String(req.query.search || '').trim();
    const classId = req.query.classId ? Number(req.query.classId) : null;
    const regStatus = String(req.query.registrationStatus || '').trim();
    const status = String(req.query.status || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(250, Math.max(1, Number(req.query.limit) || 150));
    const offset = (page - 1) * limit;

    const conditions: string[] = ['s.deleted_at IS NULL'];
    const params: Array<string | number> = [];

    if (req.user!.role === 'STUDENT') {
      conditions.push('s.user_id = ?');
      params.push(req.user!.sub);
    }
    if (search) {
      conditions.push('(s.full_name LIKE ? OR s.full_name_km LIKE ? OR s.student_code LIKE ? OR s.guardian_name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (classId) {
      conditions.push('s.class_id = ?');
      params.push(classId);
    }
    if (regStatus) {
      conditions.push('s.registration_status = ?');
      params.push(regStatus);
    }
    if (status) {
      conditions.push('s.status = ?');
      params.push(status);
    }

    const whereSql = conditions.join(' AND ');
    const totalRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM students s WHERE ${whereSql}`)
      .get(...params) as { cnt: number };

    const items = db
      .prepare(
        `SELECT s.*, c.name AS class_name, c.name_km AS class_name_km, c.program
         FROM students s
         LEFT JOIN classes c ON c.id = s.class_id
         WHERE ${whereSql}
         ORDER BY s.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    res.json({
      success: true,
      items,
      pagination: { page, limit, total: totalRow.cnt, totalPages: Math.ceil(totalRow.cnt / limit) },
    });
  });

  app.post('/api/students', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const validation = validateStudentInput(req.body || {});
    if (!validation.valid) {
      res.status(400).json({ success: false, error: validation.errors.join(' ') });
      return;
    }

    const fullName = String(req.body.full_name).trim();
    const fullNameKm = String(req.body.full_name_km || '').trim();
    const dob = String(req.body.date_of_birth).trim();
    const gender = String(req.body.gender).trim();
    const guardianName = String(req.body.guardian_name).trim();
    const guardianPhone = String(req.body.guardian_phone).trim();
    const address = String(req.body.address).trim();
    const classId = req.body.class_id ? Number(req.body.class_id) : null;
    const enrollmentDate = String(req.body.enrollment_date || new Date().toISOString().slice(0, 10));
    const notes = String(req.body.notes || '').trim();

    let photoUrl = String(req.body.photo_url || '').trim();
    if (photoUrl.startsWith('data:image/')) {
      try {
        photoUrl = saveBase64Upload(photoUrl, 'student') || '';
      } catch (err) {
        res.status(400).json({ success: false, error: err instanceof Error ? err.message : 'Invalid photo' });
        return;
      }
    }

    // Duplicate detection on full_name + date_of_birth
    const dup = db
      .prepare('SELECT id, student_code FROM students WHERE lower(full_name) = lower(?) AND date_of_birth = ? AND deleted_at IS NULL')
      .get(fullName, dob) as { id: number; student_code: string } | undefined;
    if (dup) {
      res.status(409).json({
        success: false,
        error: `A student with this name and date of birth is already registered (#${dup.student_code}).`,
      });
      return;
    }

    // Generate or validate student_code
    let studentCode = String(req.body.student_code || '').trim();
    if (!studentCode) {
      const maxRow = db.prepare('SELECT MAX(id) AS maxId FROM students').get() as { maxId: number | null };
      studentCode = String(50001 + (maxRow.maxId || 0));
    } else {
      const codeExists = db.prepare('SELECT id FROM students WHERE student_code = ?').get(studentCode);
      if (codeExists) {
        res.status(409).json({ success: false, error: `Student ID ${studentCode} already exists.` });
        return;
      }
    }

    const isPrivileged = req.user && (req.user.role === 'ADMIN' || req.user.role === 'STAFF');
    const regStatus = isPrivileged && req.body.registration_status === 'APPROVED' ? 'APPROVED' : 'PENDING';
    const ownerUserId = req.user?.sub || null;

    const result = db
      .prepare(
        `INSERT INTO students (
          student_code, full_name, full_name_km, date_of_birth, gender, photo_url, class_id,
          guardian_name, guardian_phone, address, enrollment_date, registration_status, status, notes, user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
      )
      .run(
        studentCode,
        fullName,
        fullNameKm,
        dob,
        gender,
        photoUrl,
        classId,
        guardianName,
        guardianPhone,
        address,
        enrollmentDate,
        regStatus,
        notes,
        ownerUserId
      );

    const newId = Number(result.lastInsertRowid);
    if (regStatus === 'PENDING') {
      db.prepare(
        `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
         VALUES (NULL, 'REGISTRATION_PENDING', ?, ?, ?, ?, 'students', ?)`
      ).run(
        `New Student Registration: ${fullName}`,
        `ការចុះឈ្មោះសិស្សថ្មី៖ ${fullNameKm || fullName}`,
        `Student ID #${studentCode} is awaiting administrative review.`,
        `លេខសម្គាល់សិស្ស #${studentCode} កំពុងរង់ចាំការអនុម័ត។`,
        newId
      );
    }

    logAudit(db, ownerUserId, 'STUDENT_CREATED', 'students', newId, { studentCode, regStatus }, req.ip);
    const created = db
      .prepare(
        `SELECT s.*, c.name AS class_name, c.name_km AS class_name_km
         FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.id = ?`
      )
      .get(newId);
    res.status(201).json({ success: true, item: created });
  });

  app.get('/api/students/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const student = db
      .prepare(
        `SELECT s.*, c.name AS class_name, c.name_km AS class_name_km, c.program
         FROM students s LEFT JOIN classes c ON c.id = s.class_id
         WHERE s.id = ? AND s.deleted_at IS NULL`
      )
      .get(id) as ({ user_id: number | null } & Record<string, unknown>) | undefined;

    if (!student) {
      res.status(404).json({ success: false, error: 'Student not found' });
      return;
    }
    if (req.user!.role === 'STUDENT' && student.user_id !== req.user!.sub) {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }

    const attendance = db
      .prepare(
        `SELECT a.*, c.name AS class_name FROM attendance a
         LEFT JOIN classes c ON c.id = a.class_id
         WHERE a.student_id = ? ORDER BY a.attendance_date DESC LIMIT 30`
      )
      .all(id);
    const grades = db
      .prepare(
        `SELECT g.*, sub.name AS subject_name, sub.name_km AS subject_name_km, ay.name AS academic_year
         FROM grades g
         JOIN subjects sub ON sub.id = g.subject_id
         JOIN academic_years ay ON ay.id = g.academic_year_id
         WHERE g.student_id = ? ORDER BY g.updated_at DESC`
      )
      .all(id);
    const transfers = db
      .prepare(
        `SELECT ct.*, fc.name AS from_class_name, tc.name AS to_class_name, u.full_name AS actor_name
         FROM class_transfers ct
         LEFT JOIN classes fc ON fc.id = ct.from_class_id
         JOIN classes tc ON tc.id = ct.to_class_id
         LEFT JOIN users u ON u.id = ct.transferred_by
         WHERE ct.student_id = ? ORDER BY ct.created_at DESC`
      )
      .all(id);

    res.json({ success: true, item: student, attendance, grades, transfers });
  });

  app.put('/api/students/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM students WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ success: false, error: 'Student not found' });
      return;
    }

    const validation = validateStudentInput({
      full_name: req.body.full_name ?? existing.full_name,
      date_of_birth: req.body.date_of_birth ?? existing.date_of_birth,
      gender: req.body.gender ?? existing.gender,
      guardian_name: req.body.guardian_name ?? existing.guardian_name,
      guardian_phone: req.body.guardian_phone ?? existing.guardian_phone,
      address: req.body.address ?? existing.address,
    });
    if (!validation.valid) {
      res.status(400).json({ success: false, error: validation.errors.join(' ') });
      return;
    }

    let photoUrl = String(req.body.photo_url ?? existing.photo_url ?? '');
    if (photoUrl.startsWith('data:image/')) {
      photoUrl = saveBase64Upload(photoUrl, 'student') || '';
    }

    db.prepare(
      `UPDATE students SET
        full_name = ?, full_name_km = ?, date_of_birth = ?, gender = ?, photo_url = ?,
        class_id = ?, guardian_name = ?, guardian_phone = ?, address = ?, status = ?, notes = ?,
        updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      String(req.body.full_name ?? existing.full_name).trim(),
      String(req.body.full_name_km ?? existing.full_name_km ?? '').trim(),
      String(req.body.date_of_birth ?? existing.date_of_birth).trim(),
      String(req.body.gender ?? existing.gender).trim(),
      photoUrl,
      req.body.class_id !== undefined ? (req.body.class_id ? Number(req.body.class_id) : null) : (existing.class_id as number | null),
      String(req.body.guardian_name ?? existing.guardian_name).trim(),
      String(req.body.guardian_phone ?? existing.guardian_phone).trim(),
      String(req.body.address ?? existing.address).trim(),
      String(req.body.status ?? existing.status),
      String(req.body.notes ?? existing.notes ?? ''),
      id
    );

    logAudit(db, req.user!.sub, 'STUDENT_UPDATED', 'students', id, { full_name: req.body.full_name }, req.ip);
    const updated = db
      .prepare(
        `SELECT s.*, c.name AS class_name, c.name_km AS class_name_km
         FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.id = ?`
      )
      .get(id);
    res.json({ success: true, item: updated });
  });

  app.delete('/api/students/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const result = db.prepare("UPDATE students SET deleted_at = datetime('now') WHERE id = ? AND deleted_at IS NULL").run(id);
    if (result.changes === 0) {
      res.status(404).json({ success: false, error: 'Student not found' });
      return;
    }
    logAudit(db, req.user!.sub, 'STUDENT_DELETED', 'students', id, {}, req.ip);
    res.json({ success: true });
  });

  app.post('/api/students/:id/approve', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const decision = req.body?.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const classId = req.body?.class_id ? Number(req.body.class_id) : undefined;

    const student = db.prepare('SELECT id, full_name, full_name_km, user_id FROM students WHERE id = ? AND deleted_at IS NULL').get(id) as
      | { id: number; full_name: string; full_name_km: string; user_id: number | null }
      | undefined;
    if (!student) {
      res.status(404).json({ success: false, error: 'Student not found' });
      return;
    }

    if (classId !== undefined) {
      db.prepare("UPDATE students SET registration_status = ?, class_id = ?, updated_at = datetime('now') WHERE id = ?").run(
        decision,
        classId,
        id
      );
    } else {
      db.prepare("UPDATE students SET registration_status = ?, updated_at = datetime('now') WHERE id = ?").run(decision, id);
    }

    db.prepare(
      `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
       VALUES (?, 'REGISTRATION_UPDATE', ?, ?, ?, ?, 'students', ?)`
    ).run(
      student.user_id,
      `Registration ${decision === 'APPROVED' ? 'Approved' : 'Rejected'}: ${student.full_name}`,
      `ការចុះឈ្មោះត្រូវបាន${decision === 'APPROVED' ? 'អនុម័ត' : 'បដិសេធ'}៖ ${student.full_name_km || student.full_name}`,
      `Student registration status updated to ${decision}.`,
      `ស្ថានភាពចុះឈ្មោះសិស្សត្រូវបានកែប្រែទៅជា ${decision}។`,
      id
    );

    logAudit(db, req.user!.sub, `REGISTRATION_${decision}`, 'students', id, { classId }, req.ip);
    res.json({ success: true, registration_status: decision });
  });

  // ==========================================
  // CLASS TRANSFERS (ATOMIC TRANSACTION)
  // ==========================================
  app.get('/api/class-transfers', requireRoles('ADMIN', 'STAFF'), (_req, res) => {
    const items = db
      .prepare(
        `SELECT ct.*, s.student_code, s.full_name AS student_name, s.full_name_km AS student_name_km,
                fc.name AS from_class_name, fc.name_km AS from_class_name_km,
                tc.name AS to_class_name, tc.name_km AS to_class_name_km,
                u.full_name AS transferred_by_name
         FROM class_transfers ct
         JOIN students s ON s.id = ct.student_id
         LEFT JOIN classes fc ON fc.id = ct.from_class_id
         JOIN classes tc ON tc.id = ct.to_class_id
         LEFT JOIN users u ON u.id = ct.transferred_by
         ORDER BY ct.created_at DESC, ct.id DESC`
      )
      .all();
    res.json({ success: true, items });
  });

  app.post('/api/class-transfers', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const studentId = Number(req.body?.student_id);
    const toClassId = Number(req.body?.to_class_id);
    const effectiveDate = String(req.body?.effective_date || new Date().toISOString().slice(0, 10));
    const reason = String(req.body?.reason || '').trim();

    if (!studentId || !toClassId) {
      res.status(400).json({ success: false, error: 'Student and destination class are required.' });
      return;
    }

    const result = executeClassTransferTransaction(db, {
      studentId,
      toClassId,
      effectiveDate,
      reason,
      actorUserId: req.user!.sub,
    });

    if (!result.success) {
      res.status(result.statusCode || 400).json({ success: false, error: result.error });
      return;
    }
    res.status(201).json({ success: true, transferId: result.transferId, data: result });
  });

  // ==========================================
  // CLASSES, TEACHERS, SUBJECTS, YEARS
  // ==========================================
  app.get('/api/classes', optionalAuth, (_req, res) => {
    const items = db
      .prepare(
        `SELECT c.*, t.full_name AS teacher_name, t.full_name_km AS teacher_name_km,
                ay.name AS academic_year,
                (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.deleted_at IS NULL AND s.status = 'ACTIVE') AS enrolled_count
         FROM classes c
         LEFT JOIN teachers t ON t.id = c.teacher_id
         LEFT JOIN academic_years ay ON ay.id = c.academic_year_id
         ORDER BY c.id ASC`
      )
      .all();
    res.json({ success: true, items });
  });

  app.post('/api/classes', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const classCode = String(req.body?.class_code || '').trim().toUpperCase();
    const name = String(req.body?.name || '').trim();
    const nameKm = String(req.body?.name_km || name).trim();
    const program = String(req.body?.program || '').trim();
    const gradeLevel = String(req.body?.grade_level || '').trim();
    const teacherId = req.body?.teacher_id ? Number(req.body.teacher_id) : null;
    const capacity = Math.max(1, Number(req.body?.capacity || 30));
    const room = String(req.body?.room || '').trim();
    const schedule = String(req.body?.schedule || '').trim();

    if (!classCode || !name || !program) {
      res.status(400).json({ success: false, error: 'Class code, name, and program are required.' });
      return;
    }
    const ay = db.prepare('SELECT id FROM academic_years WHERE is_current = 1').get() as { id: number } | undefined;
    try {
      const result = db
        .prepare(
          `INSERT INTO classes (class_code, name, name_km, program, grade_level, teacher_id, academic_year_id, capacity, room, schedule)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(classCode, name, nameKm, program, gradeLevel, teacherId, ay?.id || null, capacity, room, schedule);
      logAudit(db, req.user!.sub, 'CLASS_CREATED', 'classes', Number(result.lastInsertRowid), { classCode, name }, req.ip);
      res.status(201).json({ success: true, id: Number(result.lastInsertRowid) });
    } catch {
      res.status(409).json({ success: false, error: 'Class code already exists.' });
    }
  });

  app.put('/api/classes/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM classes WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ success: false, error: 'Class not found' });
      return;
    }
    const enrolled = (
      db.prepare("SELECT COUNT(*) AS cnt FROM students WHERE class_id = ? AND deleted_at IS NULL AND status = 'ACTIVE'").get(id) as {
        cnt: number;
      }
    ).cnt;
    const capacity = Number(req.body?.capacity ?? existing.capacity);
    if (capacity < enrolled) {
      res.status(400).json({ success: false, error: `Capacity cannot be lower than current enrollment (${enrolled}).` });
      return;
    }
    db.prepare(
      `UPDATE classes SET name = ?, name_km = ?, program = ?, grade_level = ?, teacher_id = ?, capacity = ?, room = ?, schedule = ?, status = ?
       WHERE id = ?`
    ).run(
      String(req.body?.name ?? existing.name),
      String(req.body?.name_km ?? existing.name_km),
      String(req.body?.program ?? existing.program),
      String(req.body?.grade_level ?? existing.grade_level),
      req.body?.teacher_id !== undefined ? (req.body.teacher_id ? Number(req.body.teacher_id) : null) : (existing.teacher_id as number | null),
      capacity,
      String(req.body?.room ?? existing.room),
      String(req.body?.schedule ?? existing.schedule),
      String(req.body?.status ?? existing.status),
      id
    );
    logAudit(db, req.user!.sub, 'CLASS_UPDATED', 'classes', id, {}, req.ip);
    res.json({ success: true });
  });

  app.delete('/api/classes/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const enrolled = (
      db.prepare("SELECT COUNT(*) AS cnt FROM students WHERE class_id = ? AND deleted_at IS NULL").get(id) as { cnt: number }
    ).cnt;
    if (enrolled > 0) {
      res.status(409).json({
        success: false,
        error: `Cannot delete class with ${enrolled} assigned students. Transfer students first.`,
      });
      return;
    }
    db.prepare('DELETE FROM classes WHERE id = ?').run(id);
    logAudit(db, req.user!.sub, 'CLASS_DELETED', 'classes', id, {}, req.ip);
    res.json({ success: true });
  });

  app.get('/api/teachers', requireAuth, (_req, res) => {
    const items = db
      .prepare(
        `SELECT t.*, (SELECT COUNT(*) FROM classes c WHERE c.teacher_id = t.id AND c.status = 'ACTIVE') AS class_count
         FROM teachers t ORDER BY t.id ASC`
      )
      .all();
    res.json({ success: true, items });
  });

  app.post('/api/teachers', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const teacherCode = String(req.body?.teacher_code || `TCH-${Date.now().toString().slice(-4)}`).trim();
    const fullName = String(req.body?.full_name || '').trim();
    const fullNameKm = String(req.body?.full_name_km || '').trim();
    const gender = String(req.body?.gender || 'Female').trim();
    const specialty = String(req.body?.subject_specialty || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const email = String(req.body?.email || '').trim();
    const joinedDate = String(req.body?.joined_date || new Date().toISOString().slice(0, 10));

    if (!fullName || !specialty || !phone || !email) {
      res.status(400).json({ success: false, error: 'Name, specialty, phone, and email are required.' });
      return;
    }
    try {
      const result = db
        .prepare(
          `INSERT INTO teachers (teacher_code, full_name, full_name_km, gender, subject_specialty, phone, email, joined_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(teacherCode, fullName, fullNameKm, gender, specialty, phone, email, joinedDate);
      logAudit(db, req.user!.sub, 'TEACHER_CREATED', 'teachers', Number(result.lastInsertRowid), { fullName }, req.ip);
      res.status(201).json({ success: true, id: Number(result.lastInsertRowid) });
    } catch {
      res.status(409).json({ success: false, error: 'Teacher code already exists.' });
    }
  });

  app.put('/api/teachers/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM teachers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ success: false, error: 'Teacher not found' });
      return;
    }
    db.prepare(
      `UPDATE teachers SET full_name = ?, full_name_km = ?, gender = ?, subject_specialty = ?, phone = ?, email = ?, status = ?
       WHERE id = ?`
    ).run(
      String(req.body?.full_name ?? existing.full_name),
      String(req.body?.full_name_km ?? existing.full_name_km),
      String(req.body?.gender ?? existing.gender),
      String(req.body?.subject_specialty ?? existing.subject_specialty),
      String(req.body?.phone ?? existing.phone),
      String(req.body?.email ?? existing.email),
      String(req.body?.status ?? existing.status),
      id
    );
    logAudit(db, req.user!.sub, 'TEACHER_UPDATED', 'teachers', id, {}, req.ip);
    res.json({ success: true });
  });

  app.delete('/api/teachers/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM teachers WHERE id = ?').run(id);
    logAudit(db, req.user!.sub, 'TEACHER_DELETED', 'teachers', id, {}, req.ip);
    res.json({ success: true });
  });

  app.get('/api/subjects', requireAuth, (_req, res) => {
    res.json({ success: true, items: db.prepare('SELECT * FROM subjects ORDER BY id ASC').all() });
  });

  app.post('/api/subjects', requireRoles('ADMIN', 'STAFF'), (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const name = String(req.body?.name || '').trim();
    const nameKm = String(req.body?.name_km || name).trim();
    const program = String(req.body?.program || 'Core Studies').trim();
    if (!code || !name) {
      res.status(400).json({ success: false, error: 'Subject code and name are required.' });
      return;
    }
    try {
      const r = db.prepare('INSERT INTO subjects (code, name, name_km, program) VALUES (?, ?, ?, ?)').run(code, name, nameKm, program);
      res.status(201).json({ success: true, id: Number(r.lastInsertRowid) });
    } catch {
      res.status(409).json({ success: false, error: 'Subject code already exists.' });
    }
  });

  app.get('/api/academic-years', requireAuth, (_req, res) => {
    res.json({ success: true, items: db.prepare('SELECT * FROM academic_years ORDER BY id DESC').all() });
  });

  // ==========================================
  // ATTENDANCE
  // ==========================================
  app.get('/api/attendance', requireAuth, (req: AuthenticatedRequest, res) => {
    const date = String(req.query.date || '').trim();
    const month = String(req.query.month || '').trim();
    const classId = req.query.classId ? Number(req.query.classId) : null;
    const studentId = req.query.studentId ? Number(req.query.studentId) : null;

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (req.user!.role === 'STUDENT') {
      conditions.push('s.user_id = ?');
      params.push(req.user!.sub);
    }
    if (date) {
      conditions.push('a.attendance_date = ?');
      params.push(date);
    }
    if (month) {
      conditions.push('a.attendance_date LIKE ?');
      params.push(`${month}%`);
    }
    if (classId) {
      conditions.push('a.class_id = ?');
      params.push(classId);
    }
    if (studentId) {
      conditions.push('a.student_id = ?');
      params.push(studentId);
    }

    const items = db
      .prepare(
        `SELECT a.*, s.student_code, s.full_name AS student_name, s.full_name_km AS student_name_km,
                c.name AS class_name, c.name_km AS class_name_km
         FROM attendance a
         JOIN students s ON s.id = a.student_id
         JOIN classes c ON c.id = a.class_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY a.attendance_date DESC, s.full_name ASC`
      )
      .all(...params) as Array<{ status: string } & Record<string, unknown>>;

    const summary = {
      total: items.length,
      present: items.filter((r) => r.status === 'PRESENT').length,
      absent: items.filter((r) => r.status === 'ABSENT').length,
      late: items.filter((r) => r.status === 'LATE').length,
      excused: items.filter((r) => r.status === 'EXCUSED').length,
      rate: calculateAttendanceRate(items),
    };

    res.json({ success: true, items, summary });
  });

  app.post('/api/attendance', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const classId = Number(req.body?.class_id);
    const attendanceDate = String(req.body?.attendance_date || '');
    const session = (req.body?.session || 'FULL_DAY') as 'MORNING' | 'AFTERNOON' | 'FULL_DAY';
    const allowUpdate = req.body?.allow_update !== false;
    const records = Array.isArray(req.body?.records) ? req.body.records : [];

    if (!classId || !attendanceDate || records.length === 0) {
      res.status(400).json({ success: false, error: 'Class, date, and attendance records are required.' });
      return;
    }

    const result = recordAttendanceBatch(db, {
      classId,
      attendanceDate,
      session,
      records,
      actorUserId: req.user!.sub,
      allowUpdate,
    });

    if (!result.success) {
      res.status(400).json({ success: false, error: result.error });
      return;
    }
    logAudit(db, req.user!.sub, 'ATTENDANCE_RECORDED', 'attendance', classId, result, req.ip);
    res.json(result);
  });

  app.post('/api/attendance/follow-up', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const studentId = Number(req.body?.student_id);
    const attendanceDate = String(req.body?.attendance_date || '').trim();
    const nextStatus = String(req.body?.status || 'EXCUSED').toUpperCase();
    const note = String(req.body?.note || 'Excused after guardian follow-up').trim();

    if (!studentId || !attendanceDate || !['EXCUSED', 'PRESENT', 'ABSENT', 'LATE'].includes(nextStatus)) {
      res.status(400).json({ success: false, error: 'Valid student_id, attendance_date, and status are required.' });
      return;
    }

    const result = db
      .prepare('UPDATE attendance SET status = ?, note = ?, recorded_by = ? WHERE student_id = ? AND attendance_date = ?')
      .run(nextStatus, note, req.user!.sub, studentId, attendanceDate);

    if (result.changes === 0) {
      res.status(404).json({ success: false, error: 'Attendance record not found for that student and date.' });
      return;
    }
    logAudit(db, req.user!.sub, 'FOLLOWUP_UPDATED', 'attendance', studentId, { attendanceDate, nextStatus, note }, req.ip);
    res.json({ success: true, status: nextStatus });
  });

  // ==========================================
  // ACADEMIC GRADES
  // ==========================================
  app.get('/api/grades', requireAuth, (req: AuthenticatedRequest, res) => {
    const classId = req.query.classId ? Number(req.query.classId) : null;
    const studentId = req.query.studentId ? Number(req.query.studentId) : null;
    const semester = String(req.query.semester || '').trim();

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (req.user!.role === 'STUDENT') {
      conditions.push('s.user_id = ?');
      params.push(req.user!.sub);
    }
    if (classId) {
      conditions.push('g.class_id = ?');
      params.push(classId);
    }
    if (studentId) {
      conditions.push('g.student_id = ?');
      params.push(studentId);
    }
    if (semester) {
      conditions.push('g.semester = ?');
      params.push(semester);
    }

    const items = db
      .prepare(
        `SELECT g.*, s.student_code, s.full_name AS student_name, s.full_name_km AS student_name_km,
                c.name AS class_name, sub.name AS subject_name, sub.name_km AS subject_name_km,
                ay.name AS academic_year
         FROM grades g
         JOIN students s ON s.id = g.student_id
         JOIN classes c ON c.id = g.class_id
         JOIN subjects sub ON sub.id = g.subject_id
         JOIN academic_years ay ON ay.id = g.academic_year_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY g.updated_at DESC`
      )
      .all(...params) as Array<{ score: number } & Record<string, unknown>>;

    const avgScore =
      items.length > 0 ? Math.round((items.reduce((acc, g) => acc + Number(g.score), 0) / items.length) * 10) / 10 : 0;

    res.json({ success: true, items, averageScore: avgScore });
  });

  app.post('/api/grades', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const studentId = Number(req.body?.student_id);
    const classId = Number(req.body?.class_id);
    const subjectId = Number(req.body?.subject_id);
    const academicYearId = Number(
      req.body?.academic_year_id ||
        (db.prepare('SELECT id FROM academic_years WHERE is_current = 1').get() as { id: number }).id
    );
    const semester = (req.body?.semester || 'SEMESTER_1') as 'SEMESTER_1' | 'SEMESTER_2';
    const score = Number(req.body?.score);
    const remarks = String(req.body?.remarks || '').trim();

    if (!studentId || !classId || !subjectId || Number.isNaN(score) || score < 0 || score > 100) {
      res.status(400).json({ success: false, error: 'Student, class, subject, and score (0-100) are required.' });
      return;
    }

    const letter = calculateGradeLetter(score);
    const existing = db
      .prepare('SELECT id FROM grades WHERE student_id = ? AND subject_id = ? AND academic_year_id = ? AND semester = ?')
      .get(studentId, subjectId, academicYearId, semester) as { id: number } | undefined;

    if (existing) {
      db.prepare(
        "UPDATE grades SET score = ?, grade_letter = ?, remarks = ?, class_id = ?, recorded_by = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(score, letter, remarks, classId, req.user!.sub, existing.id);
    } else {
      db.prepare(
        `INSERT INTO grades (student_id, class_id, subject_id, academic_year_id, semester, score, grade_letter, remarks, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(studentId, classId, subjectId, academicYearId, semester, score, letter, remarks, req.user!.sub);
    }

    logAudit(db, req.user!.sub, 'GRADE_SAVED', 'grades', studentId, { subjectId, score, letter }, req.ip);
    res.json({ success: true, grade_letter: letter });
  });

  app.put('/api/grades/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM grades WHERE id = ?').get(id) as
      | { id: number; student_id: number; score: number; remarks: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ success: false, error: 'Grade record not found.' });
      return;
    }
    const score = Number(req.body?.score ?? existing.score);
    if (Number.isNaN(score) || score < 0 || score > 100) {
      res.status(400).json({ success: false, error: 'Score must be between 0 and 100.' });
      return;
    }
    const remarks = String(req.body?.remarks ?? existing.remarks ?? '').trim();
    const letter = calculateGradeLetter(score);
    db.prepare(
      "UPDATE grades SET score = ?, grade_letter = ?, remarks = ?, recorded_by = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(score, letter, remarks, req.user!.sub, id);
    logAudit(db, req.user!.sub, 'GRADE_UPDATED', 'grades', id, { score, letter }, req.ip);
    res.json({ success: true, grade_letter: letter });
  });

  app.delete('/api/grades/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM grades WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ success: false, error: 'Grade record not found.' });
      return;
    }
    logAudit(db, req.user!.sub, 'GRADE_DELETED', 'grades', id, {}, req.ip);
    res.json({ success: true });
  });

  // ==========================================
  // CALENDAR & EVENTS MANAGEMENT
  // ==========================================
  app.get('/api/event-categories', (_req, res) => {
    res.json({ success: true, items: db.prepare('SELECT * FROM event_categories ORDER BY id ASC').all() });
  });

  app.post('/api/event-categories', requireRoles('ADMIN', 'STAFF'), (req, res) => {
    const name = String(req.body?.name || '').trim();
    const nameKm = String(req.body?.name_km || name).trim();
    const color = String(req.body?.color || '#1765D8').trim();
    if (!name) {
      res.status(400).json({ success: false, error: 'Category name is required.' });
      return;
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    try {
      const r = db
        .prepare('INSERT INTO event_categories (slug, name, name_km, color, is_system) VALUES (?, ?, ?, ?, 0)')
        .run(slug, name, nameKm, color);
      res.status(201).json({ success: true, id: Number(r.lastInsertRowid) });
    } catch {
      res.status(409).json({ success: false, error: 'Category already exists.' });
    }
  });

  app.get('/api/events', optionalAuth, (req, res) => {
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const search = String(req.query.search || '').trim();
    const startDate = String(req.query.startDate || '').trim();
    const endDate = String(req.query.endDate || '').trim();
    const classId = req.query.classId ? Number(req.query.classId) : null;

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (categoryId) {
      conditions.push('e.category_id = ?');
      params.push(categoryId);
    }
    if (search) {
      conditions.push('(e.title LIKE ? OR e.title_km LIKE ? OR e.location LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (startDate) {
      conditions.push('e.end_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('e.start_date <= ?');
      params.push(endDate);
    }
    if (classId) {
      conditions.push('e.assigned_class_id = ?');
      params.push(classId);
    }

    const items = db
      .prepare(
        `SELECT e.*, ec.name AS category_name, ec.name_km AS category_name_km, ec.color AS category_color,
                t.full_name AS teacher_name, t.full_name_km AS teacher_name_km,
                c.name AS class_name, c.name_km AS class_name_km
         FROM events e
         JOIN event_categories ec ON ec.id = e.category_id
         LEFT JOIN teachers t ON t.id = e.responsible_teacher_id
         LEFT JOIN classes c ON c.id = e.assigned_class_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY e.start_date ASC, e.start_time ASC`
      )
      .all(...params);

    res.json({ success: true, items });
  });

  app.post('/api/events', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const titleKm = String(req.body?.title_km || title).trim();
    const description = String(req.body?.description || '').trim();
    const descriptionKm = String(req.body?.description_km || description).trim();
    const categoryId = Number(req.body?.category_id || 1);
    const startDate = String(req.body?.start_date || '').trim();
    const endDate = String(req.body?.end_date || startDate).trim();
    const startTime = String(req.body?.start_time || '08:00').trim();
    const endTime = String(req.body?.end_time || '10:00').trim();
    const location = String(req.body?.location || 'Anjali House Campus, Siem Reap').trim();
    const latitude = Number(req.body?.latitude || 13.3633);
    const longitude = Number(req.body?.longitude || 103.8564);
    const responsibleTeacherId = req.body?.responsible_teacher_id ? Number(req.body.responsible_teacher_id) : null;
    const assignedClassId = req.body?.assigned_class_id ? Number(req.body.assigned_class_id) : null;
    const status = String(req.body?.status || 'SCHEDULED');

    if (!title) {
      res.status(400).json({ success: false, error: 'Event title is required.' });
      return;
    }

    const schedCheck = validateEventSchedule(startDate, endDate, startTime, endTime);
    if (!schedCheck.valid) {
      res.status(400).json({ success: false, error: schedCheck.error });
      return;
    }

    let coverImageUrl = String(req.body?.cover_image_url || '').trim();
    if (coverImageUrl.startsWith('data:image/')) {
      coverImageUrl = saveBase64Upload(coverImageUrl, 'event') || '';
    }

    const result = db
      .prepare(
        `INSERT INTO events (
          title, title_km, description, description_km, category_id, start_date, end_date,
          start_time, end_time, location, latitude, longitude, cover_image_url,
          responsible_teacher_id, assigned_class_id, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title,
        titleKm,
        description,
        descriptionKm,
        categoryId,
        startDate,
        endDate,
        startTime,
        endTime,
        location,
        latitude,
        longitude,
        coverImageUrl,
        responsibleTeacherId,
        assignedClassId,
        status,
        req.user!.sub
      );

    const eventId = Number(result.lastInsertRowid);
    if (assignedClassId) {
      db.prepare("INSERT INTO event_participants (event_id, participant_type, participant_ref_id) VALUES (?, 'CLASS', ?)").run(
        eventId,
        assignedClassId
      );
    }

    const minutesBefore = Number(req.body?.reminder_minutes || 60);
    const remindAt = computeRemindAt(startDate, startTime, minutesBefore);
    db.prepare(
      `INSERT OR IGNORE INTO event_reminders (event_id, user_id, minutes_before, remind_at)
       VALUES (?, ?, ?, ?)`
    ).run(eventId, req.user!.sub, minutesBefore, remindAt);

    db.prepare(
      `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
       VALUES (NULL, 'EVENT_CREATED', ?, ?, ?, ?, 'events', ?)`
    ).run(
      `New Event: ${title}`,
      `ព្រឹត្តិការណ៍ថ្មី៖ ${titleKm}`,
      `${startDate} ${startTime} at ${location}`,
      `ថ្ងៃ ${startDate} ម៉ោង ${startTime} នៅ ${location}`,
      eventId
    );

    logAudit(db, req.user!.sub, 'EVENT_CREATED', 'events', eventId, { title, startDate }, req.ip);
    res.status(201).json({ success: true, id: eventId });
  });

  app.put('/api/events/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ success: false, error: 'Event not found' });
      return;
    }

    const startDate = String(req.body?.start_date ?? existing.start_date);
    const endDate = String(req.body?.end_date ?? existing.end_date);
    const startTime = String(req.body?.start_time ?? existing.start_time);
    const endTime = String(req.body?.end_time ?? existing.end_time);
    const schedCheck = validateEventSchedule(startDate, endDate, startTime, endTime);
    if (!schedCheck.valid) {
      res.status(400).json({ success: false, error: schedCheck.error });
      return;
    }

    const title = String(req.body?.title ?? existing.title);
    const titleKm = String(req.body?.title_km ?? existing.title_km);
    const status = String(req.body?.status ?? existing.status);

    db.prepare(
      `UPDATE events SET
        title = ?, title_km = ?, description = ?, description_km = ?, category_id = ?,
        start_date = ?, end_date = ?, start_time = ?, end_time = ?, location = ?,
        responsible_teacher_id = ?, assigned_class_id = ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      title,
      titleKm,
      String(req.body?.description ?? existing.description),
      String(req.body?.description_km ?? existing.description_km),
      Number(req.body?.category_id ?? existing.category_id),
      startDate,
      endDate,
      startTime,
      endTime,
      String(req.body?.location ?? existing.location),
      req.body?.responsible_teacher_id !== undefined
        ? req.body.responsible_teacher_id
          ? Number(req.body.responsible_teacher_id)
          : null
        : (existing.responsible_teacher_id as number | null),
      req.body?.assigned_class_id !== undefined
        ? req.body.assigned_class_id
          ? Number(req.body.assigned_class_id)
          : null
        : (existing.assigned_class_id as number | null),
      status,
      id
    );

    const notifType = status === 'CANCELLED' ? 'EVENT_CANCELLED' : 'EVENT_UPDATED';
    db.prepare(
      `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
       VALUES (NULL, ?, ?, ?, ?, ?, 'events', ?)`
    ).run(
      notifType,
      `${status === 'CANCELLED' ? 'Cancelled' : 'Updated'}: ${title}`,
      `${status === 'CANCELLED' ? 'លុបចោល' : 'កែប្រែ'}៖ ${titleKm}`,
      `${startDate} ${startTime}`,
      `ថ្ងៃ ${startDate} ម៉ោង ${startTime}`,
      id
    );

    logAudit(db, req.user!.sub, 'EVENT_UPDATED', 'events', id, { title, status }, req.ip);
    res.json({ success: true });
  });

  app.delete('/api/events/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT title, title_km FROM events WHERE id = ?').get(id) as
      | { title: string; title_km: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ success: false, error: 'Event not found' });
      return;
    }
    db.prepare('DELETE FROM events WHERE id = ?').run(id);
    db.prepare(
      `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
       VALUES (NULL, 'EVENT_CANCELLED', ?, ?, ?, ?, 'events', ?)`
    ).run(
      `Event Removed: ${existing.title}`,
      `ព្រឹត្តិការណ៍ត្រូវបានលុប៖ ${existing.title_km}`,
      'This scheduled event has been removed from the calendar.',
      'ព្រឹត្តិការណ៍នេះត្រូវបានដកចេញពីប្រតិទិន។',
      id
    );
    logAudit(db, req.user!.sub, 'EVENT_DELETED', 'events', id, {}, req.ip);
    res.json({ success: true });
  });

  app.post('/api/events/:id/reminders', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const eventId = Number(req.params.id);
    const minutesBefore = Math.max(5, Number(req.body?.minutes_before || 60));
    const event = db.prepare('SELECT start_date, start_time FROM events WHERE id = ?').get(eventId) as
      | { start_date: string; start_time: string }
      | undefined;
    if (!event) {
      res.status(404).json({ success: false, error: 'Event not found' });
      return;
    }
    const remindAt = computeRemindAt(event.start_date, event.start_time, minutesBefore);
    db.prepare(
      `INSERT OR REPLACE INTO event_reminders (event_id, user_id, minutes_before, remind_at, delivery_status)
       VALUES (?, ?, ?, ?, 'PENDING')`
    ).run(eventId, req.user!.sub, minutesBefore, remindAt);
    res.json({ success: true, remind_at: remindAt });
  });

  // ==========================================
  // NEWS & GALLERY
  // ==========================================
  app.get('/api/news', (_req, res) => {
    res.json({ success: true, items: db.prepare('SELECT * FROM news ORDER BY published_at DESC, id DESC').all() });
  });

  app.post('/api/news', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const titleKm = String(req.body?.title_km || title).trim();
    const summary = String(req.body?.summary || '').trim();
    const summaryKm = String(req.body?.summary_km || summary).trim();
    const content = String(req.body?.content || summary).trim();
    const contentKm = String(req.body?.content_km || content).trim();
    const category = String(req.body?.category || 'Campus Update').trim();
    const publishedAt = String(req.body?.published_at || new Date().toISOString().slice(0, 10));
    let imageUrl = String(req.body?.image_url || '').trim();

    if (!title || !summary) {
      res.status(400).json({ success: false, error: 'Title and summary are required.' });
      return;
    }
    if (imageUrl.startsWith('data:image/')) {
      imageUrl = saveBase64Upload(imageUrl, 'news') || '';
    }

    const r = db
      .prepare(
        `INSERT INTO news (title, title_km, summary, summary_km, content, content_km, category, image_url, author_id, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(title, titleKm, summary, summaryKm, content, contentKm, category, imageUrl, req.user!.sub, publishedAt);

    db.prepare(
      `INSERT INTO notifications (user_id, type, title, title_km, body, body_km, related_entity, related_id)
       VALUES (NULL, 'NEWS_PUBLISHED', ?, ?, ?, ?, 'news', ?)`
    ).run(`News: ${title}`, `ព័ត៌មានថ្មី៖ ${titleKm}`, summary, summaryKm, Number(r.lastInsertRowid));

    res.status(201).json({ success: true, id: Number(r.lastInsertRowid) });
  });

  app.put('/api/news/:id', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM news WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ success: false, error: 'News item not found' });
      return;
    }
    const title = String(req.body?.title ?? existing.title).trim();
    const titleKm = String(req.body?.title_km ?? existing.title_km).trim();
    const summary = String(req.body?.summary ?? existing.summary).trim();
    const summaryKm = String(req.body?.summary_km ?? existing.summary_km).trim();
    const content = String(req.body?.content ?? summary).trim();
    const contentKm = String(req.body?.content_km ?? content).trim();
    const category = String(req.body?.category ?? existing.category).trim();
    db.prepare(
      `UPDATE news SET title = ?, title_km = ?, summary = ?, summary_km = ?, content = ?, content_km = ?, category = ?
       WHERE id = ?`
    ).run(title, titleKm, summary, summaryKm, content, contentKm, category, id);
    logAudit(db, req.user!.sub, 'NEWS_UPDATED', 'news', id, { title }, req.ip);
    res.json({ success: true });
  });

  app.delete('/api/news/:id', requireRoles('ADMIN', 'STAFF'), (req, res) => {
    db.prepare('DELETE FROM news WHERE id = ?').run(Number(req.params.id));
    res.json({ success: true });
  });

  app.get('/api/gallery', (_req, res) => {
    res.json({ success: true, items: db.prepare('SELECT * FROM gallery ORDER BY id DESC').all() });
  });

  app.post('/api/gallery', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const titleKm = String(req.body?.title_km || title).trim();
    const category = String(req.body?.category || 'Campus').trim();
    const caption = String(req.body?.caption || '').trim();
    const captionKm = String(req.body?.caption_km || caption).trim();
    let imageUrl = String(req.body?.image_url || '').trim();

    if (!title || !imageUrl) {
      res.status(400).json({ success: false, error: 'Title and image are required.' });
      return;
    }
    if (imageUrl.startsWith('data:image/')) {
      imageUrl = saveBase64Upload(imageUrl, 'gallery') || '';
    }

    const r = db
      .prepare(
        `INSERT INTO gallery (title, title_km, category, image_url, caption, caption_km, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(title, titleKm, category, imageUrl, caption, captionKm, req.user!.sub);
    res.status(201).json({ success: true, id: Number(r.lastInsertRowid) });
  });

  app.delete('/api/gallery/:id', requireRoles('ADMIN', 'STAFF'), (req, res) => {
    db.prepare('DELETE FROM gallery WHERE id = ?').run(Number(req.params.id));
    res.json({ success: true });
  });

  // ==========================================
  // Q&A AND CONTACT
  // ==========================================
  app.get('/api/questions', optionalAuth, (req: AuthenticatedRequest, res) => {
    const mineOnly = req.query.mine === '1';
    if (mineOnly && req.user) {
      res.json({
        success: true,
        items: db.prepare('SELECT * FROM questions WHERE user_id = ? ORDER BY created_at DESC').all(req.user.sub),
      });
      return;
    }
    if (req.user && (req.user.role === 'ADMIN' || req.user.role === 'STAFF')) {
      res.json({ success: true, items: db.prepare('SELECT * FROM questions ORDER BY created_at DESC').all() });
      return;
    }
    const uid = req.user?.sub || -1;
    res.json({
      success: true,
      items: db
        .prepare('SELECT * FROM questions WHERE is_private = 0 OR user_id = ? ORDER BY created_at DESC')
        .all(uid),
    });
  });

  app.post('/api/questions', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const subject = String(req.body?.subject || '').trim();
    const questionText = String(req.body?.question_text || '').trim();
    const isPrivate = req.body?.is_private ? 1 : 0;
    if (!subject || !questionText) {
      res.status(400).json({ success: false, error: 'Subject and question text are required.' });
      return;
    }
    const r = db
      .prepare(
        `INSERT INTO questions (user_id, author_name, subject, question_text, is_private, status)
         VALUES (?, ?, ?, ?, ?, 'OPEN')`
      )
      .run(req.user!.sub, req.user!.fullName, subject, questionText, isPrivate);
    res.status(201).json({ success: true, id: Number(r.lastInsertRowid) });
  });

  app.post('/api/questions/:id/reply', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const reply = String(req.body?.admin_reply || '').trim();
    if (!reply) {
      res.status(400).json({ success: false, error: 'Reply text is required.' });
      return;
    }
    db.prepare(
      "UPDATE questions SET admin_reply = ?, status = 'ANSWERED', replied_by = ?, replied_at = datetime('now') WHERE id = ?"
    ).run(reply, req.user!.sub, id);
    res.json({ success: true });
  });

  app.get('/api/contact', requireRoles('ADMIN', 'STAFF'), (_req, res) => {
    res.json({ success: true, items: db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC').all() });
  });

  app.post('/api/contact', optionalAuth, (req: AuthenticatedRequest, res) => {
    if (req.user?.role === 'STUDENT') {
      res.status(403).json({ success: false, error: 'Student and parent portal accounts have read-only access.' });
      return;
    }
    const senderName = String(req.body?.sender_name || '').trim();
    const senderEmail = String(req.body?.sender_email || '').trim();
    const senderPhone = String(req.body?.sender_phone || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();

    if (!senderName || !senderEmail.includes('@') || !subject || !message) {
      res.status(400).json({ success: false, error: 'Name, valid email, subject, and message are required.' });
      return;
    }
    const r = db
      .prepare(
        `INSERT INTO contact_messages (sender_name, sender_email, sender_phone, subject, message)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(senderName, senderEmail, senderPhone, subject, message);
    res.status(201).json({ success: true, id: Number(r.lastInsertRowid) });
  });

  app.put('/api/contact/:id', requireRoles('ADMIN', 'STAFF'), (req, res) => {
    const status = String(req.body?.status || 'RESOLVED');
    db.prepare('UPDATE contact_messages SET status = ? WHERE id = ?').run(status, Number(req.params.id));
    res.json({ success: true });
  });

  // ==========================================
  // NOTIFICATIONS, REPORTS, USERS, AUDIT, SETTINGS
  // ==========================================
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = db
      .prepare(
        `SELECT * FROM notifications
         WHERE user_id IS NULL OR user_id = ?
         ORDER BY created_at DESC, id DESC LIMIT 40`
      )
      .all(req.user!.sub);
    res.json({ success: true, items });
  });

  app.post('/api/notifications/:id/read', requireRoles('ADMIN', 'STAFF'), (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(Number(req.params.id));
    res.json({ success: true });
  });

  app.post('/api/notifications/process-reminders', requireRoles('ADMIN', 'STAFF'), (_req, res) => {
    const dispatched = processDueEventReminders(db);
    res.json({ success: true, dispatched });
  });

  app.get('/api/reports/summary', requireRoles('ADMIN', 'STAFF'), (_req, res) => {
    const classStats = db
      .prepare(
        `SELECT c.id, c.class_code, c.name, c.name_km, c.capacity,
                COUNT(DISTINCT s.id) AS enrolled,
                ROUND(AVG(g.score), 1) AS avg_score
         FROM classes c
         LEFT JOIN students s ON s.class_id = c.id AND s.deleted_at IS NULL AND s.status = 'ACTIVE'
         LEFT JOIN grades g ON g.class_id = c.id
         GROUP BY c.id`
      )
      .all();

    const attendanceBreakdown = db
      .prepare('SELECT status, COUNT(*) AS count FROM attendance GROUP BY status')
      .all();

    const transferCount = (db.prepare('SELECT COUNT(*) AS cnt FROM class_transfers').get() as { cnt: number }).cnt;
    const genderBreakdown = db
      .prepare("SELECT gender, COUNT(*) AS count FROM students WHERE deleted_at IS NULL GROUP BY gender")
      .all();

    res.json({
      success: true,
      data: {
        classStats,
        attendanceBreakdown,
        transferCount,
        genderBreakdown,
      },
    });
  });

  app.get('/api/reports/export', requireRoles('ADMIN', 'STAFF'), (req, res) => {
    const type = String(req.query.type || 'attendance').toLowerCase();
    const format = String(req.query.format || 'csv').toLowerCase();
    const today = new Date().toISOString().slice(0, 10);

    let title = 'Attendance Report';
    let headers: string[] = [];
    let rows: Array<Array<string | number | null | undefined>> = [];

    if (type === 'grades') {
      title = 'Term Results Report';
      headers = ['Student ID', 'Student Name', 'Class', 'Subject', 'Term', 'Score', 'Grade'];
      const gradeRows = db
        .prepare(
          `SELECT s.student_code, s.full_name, c.name AS class_name, sub.name AS subject_name,
                  g.semester, g.score, g.grade_letter
           FROM grades g
           JOIN students s ON s.id = g.student_id
           JOIN classes c ON c.id = g.class_id
           JOIN subjects sub ON sub.id = g.subject_id
           WHERE s.deleted_at IS NULL
           ORDER BY c.name ASC, s.student_code ASC`
        )
        .all() as Array<{
        student_code: string;
        full_name: string;
        class_name: string;
        subject_name: string;
        semester: string;
        score: number;
        grade_letter: string;
      }>;
      rows = gradeRows.map((r) => [
        r.student_code,
        r.full_name,
        r.class_name,
        r.subject_name,
        r.semester,
        r.score,
        r.grade_letter,
      ]);
    } else if (type === 'students') {
      title = 'Enrolled Students Roster';
      headers = ['Student ID', 'Full Name', 'Gender', 'Class', 'Guardian', 'Phone'];
      const stRows = db
        .prepare(
          `SELECT s.student_code, s.full_name, s.gender, c.name AS class_name, s.guardian_name, s.guardian_phone
           FROM students s
           LEFT JOIN classes c ON c.id = s.class_id
           WHERE s.deleted_at IS NULL AND s.status = 'ACTIVE'
           ORDER BY c.id ASC, s.student_code ASC`
        )
        .all() as Array<{
        student_code: string;
        full_name: string;
        gender: string;
        class_name: string | null;
        guardian_name: string;
        guardian_phone: string;
      }>;
      rows = stRows.map((r) => [
        r.student_code,
        r.full_name,
        r.gender,
        r.class_name || 'Unassigned',
        r.guardian_name,
        r.guardian_phone,
      ]);
    } else {
      title = 'Attendance Summary Report';
      headers = ['Date', 'Student Name', 'Class', 'Status', 'Session', 'Notes'];
      const attRows = db
        .prepare(
          `SELECT a.attendance_date, s.full_name, c.name AS class_name, a.status, a.session, a.note
           FROM attendance a
           JOIN students s ON s.id = a.student_id
           JOIN classes c ON c.id = a.class_id
           WHERE s.deleted_at IS NULL
           ORDER BY a.attendance_date DESC, c.id ASC, s.full_name ASC
           LIMIT 350`
        )
        .all() as Array<{
        attendance_date: string;
        full_name: string;
        class_name: string;
        status: string;
        session: string;
        note: string;
      }>;
      rows = attRows.map((r) => [r.attendance_date, r.full_name, r.class_name, r.status, r.session, r.note || '-']);
    }

    if (format === 'pdf') {
      const pdfBuf = buildPdfReport(title, `Siem Reap, Cambodia | Generated ${today}`, headers, rows);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="anjali-house-${type}-${today}.pdf"`);
      res.send(pdfBuf);
      return;
    }

    const csvBuf = buildUtf8Csv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="anjali-house-${type}-${today}.csv"`);
    res.send(csvBuf);
  });

  app.get('/api/users', requireRoles('ADMIN'), (_req, res) => {
    const items = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.full_name, u.full_name_km, u.role, u.phone, u.is_active,
                CASE WHEN length(u.password_hash) > 0 THEN 1 ELSE 0 END AS has_password,
                (SELECT COUNT(*) FROM students s WHERE s.user_id = u.id AND s.deleted_at IS NULL) AS linked_students_count,
                u.created_at
         FROM users u ORDER BY u.id ASC`
      )
      .all();
    res.json({ success: true, items });
  });

  app.post('/api/users', requireRoles('ADMIN'), (req: AuthenticatedRequest, res) => {
    const fullName = String(req.body?.full_name || '').trim();
    const fullNameKm = String(req.body?.full_name_km || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = (req.body?.role || 'STAFF') as UserRole;
    const phone = String(req.body?.phone || '').trim();
    const password = String(req.body?.password || '');
    const studentId = req.body?.student_id ? Number(req.body.student_id) : null;

    if (!fullName || !username || !email.includes('@') || password.length < 6) {
      res.status(400).json({ success: false, error: 'All fields and password (min 6 chars) are required.' });
      return;
    }

    try {
      const r = db
        .prepare(
          `INSERT INTO users (username, email, full_name, full_name_km, password_hash, role, phone)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(username, email, fullName, fullNameKm, hashPassword(password), role, phone);
      const newUserId = Number(r.lastInsertRowid);
      if (role === 'STUDENT' && studentId) {
        db.prepare("UPDATE students SET user_id = ?, updated_at = datetime('now') WHERE id = ? AND deleted_at IS NULL").run(
          newUserId,
          studentId
        );
      }
      logAudit(db, req.user!.sub, 'USER_CREATED', 'users', newUserId, { username, role, studentId }, req.ip);
      res.status(201).json({ success: true, id: newUserId });
    } catch {
      res.status(409).json({ success: false, error: 'Email or username already exists.' });
    }
  });

  app.put('/api/users/:id', requireRoles('ADMIN'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }
    const password = req.body?.password !== undefined ? String(req.body.password) : undefined;
    if (password !== undefined && password.length < 6) {
      res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
      return;
    }
    const role = String(req.body?.role ?? existing.role);
    const isActive =
      req.body?.is_active !== undefined
        ? req.body.is_active
          ? 1
          : 0
        : password
          ? 1
          : Number(existing.is_active);
    db.prepare("UPDATE users SET role = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?").run(role, isActive, id);
    if (password) {
      db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hashPassword(password), id);
      logAudit(db, req.user!.sub, 'USER_PASSWORD_RESET', 'users', id, { role }, req.ip);
    } else {
      logAudit(db, req.user!.sub, 'USER_UPDATED', 'users', id, { role, isActive }, req.ip);
    }
    res.json({ success: true });
  });

  app.post('/api/users/activate-teachers', requireRoles('ADMIN'), (req: AuthenticatedRequest, res) => {
    const password = String(req.body?.password || '');
    if (password.length < 6) {
      res.status(400).json({ success: false, error: 'Default teacher password must be at least 6 characters.' });
      return;
    }
    const result = db
      .prepare(
        `UPDATE users SET password_hash = ?, is_active = 1, updated_at = datetime('now')
         WHERE role = 'STAFF' AND (password_hash IS NULL OR password_hash = '')`
      )
      .run(hashPassword(password));
    logAudit(db, req.user!.sub, 'TEACHERS_ACTIVATED', 'users', null, { count: result.changes }, req.ip);
    res.json({ success: true, activatedCount: result.changes });
  });

  app.get('/api/audit-logs', requireRoles('ADMIN'), (_req, res) => {
    const items = db
      .prepare(
        `SELECT al.*, u.username, u.full_name
         FROM audit_logs al LEFT JOIN users u ON u.id = al.user_id
         ORDER BY al.id DESC LIMIT 60`
      )
      .all();
    res.json({ success: true, items });
  });

  app.get('/api/settings', (_req, res) => {
    const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
    const settings: Record<string, string> = {};
    for (const r of rows) settings[r.key] = r.value;
    res.json({ success: true, settings });
  });

  app.put('/api/settings', requireRoles('ADMIN', 'STAFF'), (req: AuthenticatedRequest, res) => {
    const updates = req.body?.settings;
    if (!updates || typeof updates !== 'object') {
      res.status(400).json({ success: false, error: 'Settings object required.' });
      return;
    }
    const stmt = db.prepare("INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))");
    for (const [k, v] of Object.entries(updates)) {
      stmt.run(String(k), String(v ?? ''));
    }
    logAudit(db, req.user!.sub, 'SETTINGS_UPDATED', 'app_settings', null, { keys: Object.keys(updates) }, req.ip);
    res.json({ success: true });
  });

  app.get('/api/cloudsql/profile', requireFirebaseAuth, async (req: FirebaseAuthRequest, res) => {
    try {
      if (!isCloudSqlConfigured()) {
        res.status(503).json({ success: false, error: 'Database service unavailable.' });
        return;
      }
      const fb = req.firebaseUser!;
      const email = String(fb.email || '').toLowerCase();
      const role = email === 'chayvirekchhey18@gmail.com' ? 'ADMIN' : 'STUDENT';
      const profile = await getOrCreateUser({
        uid: fb.uid,
        username: email ? email.split('@')[0] : fb.uid.slice(0, 12),
        email,
        fullName: typeof fb.name === 'string' && fb.name.trim() ? fb.name.trim() : email || 'Anjali User',
        role,
      });
      res.json({ success: true, profile });
    } catch (error: unknown) {
      console.error('Failed to sync Cloud SQL profile:', error);
      const message = error instanceof Error ? error.message : 'Failed to load profile.';
      res.status(500).json({ success: false, error: message });
    }
  });

  app.get('/api/cloudsql/overview', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      if (!isCloudSqlConfigured()) {
        res.json({ success: true, enabled: false });
        return;
      }
      if (req.user!.role === 'STUDENT') {
        const linkedStudents = await getStudentsForGuardianUid(`local-${req.user!.sub}`);
        res.json({ success: true, enabled: true, role: 'STUDENT', linkedStudents });
        return;
      }
      const summary = await getCloudSqlSummaryMetrics();
      res.json({ success: true, enabled: true, role: req.user!.role, summary });
    } catch (error: unknown) {
      console.error('Failed to load Cloud SQL overview:', error);
      const message = error instanceof Error ? error.message : 'Failed to load overview.';
      res.status(500).json({ success: false, error: message });
    }
  });

  return app;
}
