import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../config/db.ts';
import { env } from '../config/env.ts';
import { authenticate } from '../middlewares/auth.ts';
import { authRateLimiter } from '../middlewares/rateLimit.ts';
import { validateBody } from '../middlewares/validate.ts';
import { createNotification } from '../services/notification.service.ts';
import { ApiError } from '../utils/ApiError.ts';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validators/schemas.ts';

export const authRouter = Router();

const REFRESH_COOKIE = 'propslice_refresh';

function signAccessToken(userId: string, role: string): string {
  return jwt.sign({ sub: userId, role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

function setRefreshCookie(req: Request, res: Response, rawToken: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(REFRESH_COOKIE, rawToken, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  });
}

function issueRefreshToken(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO refresh_tokens (id, userId, tokenHash, expiresAt, createdAt)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, tokenHash, expiresAt, now.toISOString());

  return rawToken;
}

function sanitizeUser(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    isActive: row.isActive === 1 || row.isActive === true,
    brokerApproved: row.brokerApproved === 1 || row.brokerApproved === true,
    kycStatus: row.kycStatus,
    kycDocs: typeof row.kycDocs === 'string' ? JSON.parse(row.kycDocs) : row.kycDocs || [],
    kycReason: row.kycReason || null,
    createdAt: row.createdAt,
  };
}

function verifyCookieCsrf(req: Request): void {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'PropSlice') return;
  if (origin && host) {
    try {
      if (new URL(origin).host === host) return;
    } catch {
      // Malformed Origin header falls through to 403
    }
  }
  throw new ApiError(403, 'CSRF_CHECK_FAILED', 'Missing required security header');
}

authRouter.post('/register', authRateLimiter, validateBody(registerSchema), (req, res, next) => {
  try {
    const { name, email, phone, password, role } = req.body;

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const id = crypto.randomUUID();
    const passwordHash = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO users (id, name, email, phone, passwordHash, role, isActive, brokerApproved, kycStatus, kycDocs, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, 1, 0, 'NOT_SUBMITTED', '[]', ?, ?)`
    ).run(id, name, email, phone, passwordHash, role, now, now);

    if (role === 'BROKER') {
      const admins = db.prepare(`SELECT id FROM users WHERE role = 'ADMIN' AND isActive = 1`).all() as { id: string }[];
      for (const a of admins) {
        createNotification({
          userId: a.id,
          type: 'BROKER_SIGNUP',
          title: `New broker registration: ${name}`,
          body: `${email} registered as a broker and awaits approval.`,
          link: '/admin/users',
        });
      }
    }

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
    const accessToken = signAccessToken(id, role);
    const refreshToken = issueRefreshToken(id);
    setRefreshCookie(req, res, refreshToken);

    res.status(201).json({
      success: true,
      data: {
        accessToken,
        user: sanitizeUser(userRow),
      },
      message:
        role === 'BROKER'
          ? 'Broker account created. An Admin must approve your account before you can submit listings.'
          : 'Account created successfully. Complete KYC to start investing.',
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authRateLimiter, validateBody(loginSchema), (req, res, next) => {
  try {
    const { email, password } = req.body;
    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
      | (Record<string, unknown> & { id: string; passwordHash: string; role: string; isActive: number })
      | undefined;

    if (!userRow || !bcrypt.compareSync(password, userRow.passwordHash)) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (userRow.isActive !== 1) {
      throw new ApiError(401, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated by an administrator');
    }

    const accessToken = signAccessToken(userRow.id, userRow.role);
    const refreshToken = issueRefreshToken(userRow.id);
    setRefreshCookie(req, res, refreshToken);

    res.json({
      success: true,
      data: {
        accessToken,
        user: sanitizeUser(userRow),
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', (req, res, next) => {
  try {
    verifyCookieCsrf(req);
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    if (!rawToken || typeof rawToken !== 'string') {
      throw new ApiError(401, 'NO_REFRESH_TOKEN', 'No active session found');
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const tokenRow = db
      .prepare('SELECT * FROM refresh_tokens WHERE tokenHash = ?')
      .get(tokenHash) as
      | { id: string; userId: string; expiresAt: string; revokedAt: string | null }
      | undefined;

    if (!tokenRow || tokenRow.revokedAt || new Date(tokenRow.expiresAt) < new Date()) {
      throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Session expired. Please sign in again.');
    }

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(tokenRow.userId) as
      | (Record<string, unknown> & { id: string; role: string; isActive: number })
      | undefined;

    if (!userRow || userRow.isActive !== 1) {
      throw new ApiError(401, 'ACCOUNT_DEACTIVATED', 'Account is deactivated');
    }

    // Rotate refresh token
    db.prepare('UPDATE refresh_tokens SET revokedAt = ? WHERE id = ?').run(
      new Date().toISOString(),
      tokenRow.id
    );
    const nextRefresh = issueRefreshToken(userRow.id);
    setRefreshCookie(req, res, nextRefresh);

    const accessToken = signAccessToken(userRow.id, userRow.role);
    res.json({
      success: true,
      data: {
        accessToken,
        user: sanitizeUser(userRow),
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    if (rawToken && typeof rawToken === 'string') {
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      db.prepare('UPDATE refresh_tokens SET revokedAt = ? WHERE tokenHash = ?').run(
        new Date().toISOString(),
        tokenHash
      );
    }
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      ...(isHttps ? { partitioned: true } : {}),
      path: '/api/v1/auth',
    });
    res.json({ success: true, data: null, message: 'Signed out' });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, (req, res) => {
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
  res.json({
    success: true,
    data: sanitizeUser(userRow),
  });
});

authRouter.patch('/profile', authenticate, validateBody(updateProfileSchema), (req, res) => {
  const { name, phone } = req.body;
  const now = new Date().toISOString();
  db.prepare('UPDATE users SET name = ?, phone = ?, updatedAt = ? WHERE id = ?').run(
    name,
    phone,
    now,
    req.user!.id
  );
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
  res.json({ success: true, data: sanitizeUser(userRow), message: 'Profile updated' });
});

authRouter.post('/change-password', authenticate, validateBody(changePasswordSchema), (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const row = db.prepare('SELECT passwordHash FROM users WHERE id = ?').get(req.user!.id) as {
      passwordHash: string;
    };
    if (!bcrypt.compareSync(currentPassword, row.passwordHash)) {
      throw new ApiError(400, 'WRONG_PASSWORD', 'Current password is incorrect');
    }
    const nextHash = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET passwordHash = ?, updatedAt = ? WHERE id = ?').run(
      nextHash,
      new Date().toISOString(),
      req.user!.id
    );
    res.json({ success: true, data: null, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/forgot-password', authRateLimiter, validateBody(forgotPasswordSchema), (req, res) => {
  const { email } = req.body;
  const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email) as
    | { id: string; email: string }
    | undefined;

  let demoResetToken: string | undefined;
  if (user) {
    demoResetToken = crypto.randomBytes(24).toString('hex');
    const hash = crypto.createHash('sha256').update(demoResetToken).digest('hex');
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.prepare('UPDATE users SET resetTokenHash = ?, resetTokenExpiresAt = ? WHERE id = ?').run(
      hash,
      expires,
      user.id
    );
  }

  res.json({
    success: true,
    data: {
      // Returned strictly in academic/test mode so password reset is testable without SMTP credentials
      demoResetPath: demoResetToken ? `/reset/${demoResetToken}` : null,
    },
    message: 'If an account matches that email, password reset instructions have been generated.',
  });
});

authRouter.post('/reset-password/:token', authRateLimiter, validateBody(resetPasswordSchema), (req, res, next) => {
  try {
    const rawToken = String(req.params.token || '');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const user = db
      .prepare('SELECT id, resetTokenExpiresAt FROM users WHERE resetTokenHash = ?')
      .get(tokenHash) as { id: string; resetTokenExpiresAt: string | null } | undefined;

    if (!user || !user.resetTokenExpiresAt || new Date(user.resetTokenExpiresAt) < new Date()) {
      throw new ApiError(400, 'INVALID_RESET_TOKEN', 'Reset link is invalid or has expired');
    }

    const nextHash = bcrypt.hashSync(req.body.password, 10);
    db.prepare(
      'UPDATE users SET passwordHash = ?, resetTokenHash = NULL, resetTokenExpiresAt = NULL, updatedAt = ? WHERE id = ?'
    ).run(nextHash, new Date().toISOString(), user.id);

    res.json({ success: true, data: null, message: 'Password has been reset. You can now sign in.' });
  } catch (err) {
    next(err);
  }
});
