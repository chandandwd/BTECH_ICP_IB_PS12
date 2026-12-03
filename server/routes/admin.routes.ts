import { Router } from 'express';
import { db, runInTransaction } from '../config/db.ts';
import { authenticate, requireRole } from '../middlewares/auth.ts';
import { validateBody } from '../middlewares/validate.ts';
import { seedDatabase } from '../scripts/seedData.ts';
import { postLedgerEntry } from '../services/ledger.service.ts';
import { createAuditLog, createNotification } from '../services/notification.service.ts';
import { ApiError } from '../utils/ApiError.ts';
import {
  adminUserUpdateSchema,
  kycDecisionSchema,
  settingsUpdateSchema,
  withdrawalDecisionSchema,
} from '../validators/schemas.ts';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('ADMIN'));

adminRouter.get('/admin/stats', (_req, res) => {
  const aumRow = db
    .prepare(
      `SELECT COALESCE(SUM(valuation), 0) AS totalAum, COALESCE(SUM(unitsSold * unitPrice), 0) AS totalRaised
       FROM properties WHERE status IN ('LIVE', 'FUNDED', 'HOLDING', 'SOLD')`
    )
    .get() as { totalAum: number; totalRaised: number };

  const feeRow = db
    .prepare(`SELECT COALESCE(SUM(amount), 0) AS fees FROM transactions WHERE type = 'FEE' AND direction = 'CREDIT'`)
    .get() as { fees: number };

  const userCounts = db
    .prepare(`SELECT role, COUNT(*) AS cnt FROM users GROUP BY role`)
    .all() as Array<{ role: string; cnt: number }>;

  const propCounts = db
    .prepare(`SELECT status, COUNT(*) AS cnt FROM properties GROUP BY status`)
    .all() as Array<{ status: string; cnt: number }>;

  const pendingKycCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE kycStatus = 'PENDING'`)
    .get() as { cnt: number };

  const pendingBrokerCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'BROKER' AND brokerApproved = 0`)
    .get() as { cnt: number };

  const pendingWithdrawalCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM withdrawals WHERE status = 'PENDING'`)
    .get() as { cnt: number };

  const topFundedProps = db
    .prepare(
      `SELECT title, (unitsSold * unitPrice) AS raised, valuation, status
       FROM properties
       WHERE status IN ('LIVE', 'FUNDED', 'HOLDING', 'SOLD')
       ORDER BY raised DESC LIMIT 6`
    )
    .all() as Array<{ title: string; raised: number; valuation: number; status: string }>;

  res.json({
    success: true,
    data: {
      totalAum: Number(aumRow.totalAum || 0),
      totalRaised: Number(aumRow.totalRaised || 0),
      platformFeesEarned: Number(feeRow.fees || 0),
      usersByRole: Object.fromEntries(userCounts.map((u) => [u.role, Number(u.cnt)])),
      propertiesByStatus: Object.fromEntries(propCounts.map((p) => [p.status, Number(p.cnt)])),
      pendingQueues: {
        properties: Number(propCounts.find((p) => p.status === 'PENDING_APPROVAL')?.cnt || 0),
        kyc: Number(pendingKycCount.cnt || 0),
        brokers: Number(pendingBrokerCount.cnt || 0),
        withdrawals: Number(pendingWithdrawalCount.cnt || 0),
      },
      raisedChart: topFundedProps.map((p) => ({
        name: p.title.length > 18 ? `${p.title.slice(0, 16)}…` : p.title,
        raisedLakhs: Number((p.raised / 10000000).toFixed(2)),
        targetLakhs: Number((p.valuation / 10000000).toFixed(2)),
      })),
    },
  });
});

adminRouter.get('/admin/users', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const role = typeof req.query.role === 'string' ? req.query.role.trim().toUpperCase() : '';

  const where: string[] = [];
  const params: string[] = [];

  if (role && role !== 'ALL') {
    where.push('role = ?');
    params.push(role);
  }
  if (search) {
    where.push('(LOWER(name) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?) OR phone LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT id, name, email, phone, role, isActive, brokerApproved, kycStatus, kycDocs, kycReason, createdAt
       FROM users ${whereSql} ORDER BY createdAt DESC`
    )
    .all(...params) as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r,
      isActive: r.isActive === 1,
      brokerApproved: r.brokerApproved === 1,
      kycDocs: typeof r.kycDocs === 'string' ? JSON.parse(r.kycDocs) : [],
    })),
  });
});

adminRouter.patch('/admin/users/:id', validateBody(adminUserUpdateSchema), (req, res, next) => {
  try {
    const target = db.prepare('SELECT id, name, role, isActive, brokerApproved FROM users WHERE id = ?').get(
      req.params.id
    ) as { id: string; name: string; role: string; isActive: number; brokerApproved: number } | undefined;

    if (!target) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
    if (target.id === req.user!.id && req.body.isActive === false) {
      throw new ApiError(400, 'SELF_DEACTIVATE', 'You cannot deactivate your own admin account');
    }

    const nextActive = req.body.isActive !== undefined ? (req.body.isActive ? 1 : 0) : target.isActive;
    const nextRole = req.body.role ?? target.role;
    const nextBrokerApproved =
      req.body.brokerApproved !== undefined ? (req.body.brokerApproved ? 1 : 0) : target.brokerApproved;

    db.prepare('UPDATE users SET isActive = ?, role = ?, brokerApproved = ?, updatedAt = ? WHERE id = ?').run(
      nextActive,
      nextRole,
      nextBrokerApproved,
      new Date().toISOString(),
      target.id
    );

    if (req.body.brokerApproved === true && target.brokerApproved === 0) {
      createNotification({
        userId: target.id,
        type: 'BROKER_APPROVED',
        title: 'Broker account approved',
        body: 'You can now create and submit fractional property listings.',
        link: '/broker/properties/new',
      });
    }

    createAuditLog({
      actorId: req.user!.id,
      actorRole: 'ADMIN',
      action: 'UPDATE_USER',
      targetType: 'User',
      targetId: target.id,
      details: req.body,
    });

    res.json({ success: true, data: null, message: `Updated ${target.name}` });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/admin/kyc', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'PENDING';
  const whereSql = status === 'ALL' ? `WHERE role = 'INVESTOR'` : `WHERE role = 'INVESTOR' AND kycStatus = ?`;
  const rows = (status === 'ALL'
    ? db.prepare(`SELECT id, name, email, phone, kycStatus, kycDocs, kycReason, updatedAt FROM users ${whereSql} ORDER BY updatedAt DESC`).all()
    : db.prepare(`SELECT id, name, email, phone, kycStatus, kycDocs, kycReason, updatedAt FROM users ${whereSql} ORDER BY updatedAt DESC`).all(status)) as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r,
      kycDocs: typeof r.kycDocs === 'string' ? JSON.parse(r.kycDocs) : [],
    })),
  });
});

adminRouter.patch('/admin/kyc/:userId', validateBody(kycDecisionSchema), (req, res, next) => {
  try {
    const user = db.prepare('SELECT id, name, kycStatus FROM users WHERE id = ?').get(req.params.userId) as
      | { id: string; name: string; kycStatus: string }
      | undefined;
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');

    const { decision, reason } = req.body;
    if (decision === 'REJECTED' && (!reason || reason.trim().length < 3)) {
      throw new ApiError(400, 'REASON_REQUIRED', 'Please provide a reason when rejecting KYC');
    }

    db.prepare('UPDATE users SET kycStatus = ?, kycReason = ?, updatedAt = ? WHERE id = ?').run(
      decision,
      decision === 'REJECTED' ? reason : null,
      new Date().toISOString(),
      user.id
    );

    createNotification({
      userId: user.id,
      type: decision === 'APPROVED' ? 'KYC_APPROVED' : 'KYC_REJECTED',
      title: decision === 'APPROVED' ? 'KYC verification approved' : 'KYC verification rejected',
      body:
        decision === 'APPROVED'
          ? 'You are now verified to invest in live properties.'
          : `Reason: ${reason}. Please re-submit your KYC documents.`,
      link: decision === 'APPROVED' ? '/properties' : '/investor/kyc',
    });

    createAuditLog({
      actorId: req.user!.id,
      actorRole: 'ADMIN',
      action: `KYC_${decision}`,
      targetType: 'User',
      targetId: user.id,
      details: { reason: reason || null },
    });

    res.json({ success: true, data: null, message: `KYC ${decision.toLowerCase()} for ${user.name}` });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/admin/withdrawals', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
  const whereSql = status && status !== 'ALL' ? 'WHERE w.status = ?' : '';
  const rows = (status && status !== 'ALL'
    ? db
        .prepare(
          `SELECT w.*, u.name AS userName, u.email AS userEmail, u.role AS userRole
           FROM withdrawals w JOIN users u ON u.id = w.userId ${whereSql} ORDER BY w.createdAt DESC`
        )
        .all(status)
    : db
        .prepare(
          `SELECT w.*, u.name AS userName, u.email AS userEmail, u.role AS userRole
           FROM withdrawals w JOIN users u ON u.id = w.userId ORDER BY w.createdAt DESC`
        )
        .all()) as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r,
      amount: Number(r.amount),
      bankDetails: typeof r.bankDetails === 'string' ? JSON.parse(r.bankDetails) : r.bankDetails,
    })),
  });
});

adminRouter.patch('/admin/withdrawals/:id', validateBody(withdrawalDecisionSchema), (req, res, next) => {
  try {
    const { decision, reason } = req.body;

    runInTransaction(() => {
      const wdr = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(req.params.id) as
        | { id: string; userId: string; amount: number; status: string }
        | undefined;
      if (!wdr) throw new ApiError(404, 'WITHDRAWAL_NOT_FOUND', 'Withdrawal request not found');
      if (wdr.status !== 'PENDING') {
        throw new ApiError(409, 'ALREADY_PROCESSED', `Withdrawal is already ${wdr.status}`);
      }

      const now = new Date().toISOString();
      if (decision === 'APPROVED') {
        postLedgerEntry({
          userId: wdr.userId,
          type: 'WITHDRAWAL',
          direction: 'DEBIT',
          amount: wdr.amount,
          refType: 'Withdrawal',
          refId: wdr.id,
          note: 'Bank withdrawal approved and settled',
        });
      }

      db.prepare(
        `UPDATE withdrawals SET status = ?, processedBy = ?, rejectionReason = ?, processedAt = ? WHERE id = ?`
      ).run(decision, req.user!.id, decision === 'REJECTED' ? reason || 'Declined by Admin' : null, now, wdr.id);

      createNotification({
        userId: wdr.userId,
        type: `WITHDRAWAL_${decision}`,
        title: `Withdrawal ${decision.toLowerCase()}: ₹${(wdr.amount / 100).toLocaleString('en-IN')}`,
        body:
          decision === 'APPROVED'
            ? 'Funds have been debited from your wallet and queued for bank settlement.'
            : `Reason: ${reason || 'Declined by Admin'}`,
        link: '/investor/wallet',
      });

      createAuditLog({
        actorId: req.user!.id,
        actorRole: 'ADMIN',
        action: `WITHDRAWAL_${decision}`,
        targetType: 'Withdrawal',
        targetId: wdr.id,
        details: { amount: wdr.amount, reason: reason || null },
      });
    });

    res.json({ success: true, data: null, message: `Withdrawal ${decision.toLowerCase()}` });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/admin/settings', (_req, res) => {
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  res.json({ success: true, data: settings });
});

adminRouter.patch('/admin/settings', validateBody(settingsUpdateSchema), (req, res) => {
  const { platformFeePct, brokerCommissionPct, maxOwnershipPct } = req.body;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE settings SET platformFeePct = ?, brokerCommissionPct = ?, maxOwnershipPct = ?, updatedAt = ? WHERE id = 1`
  ).run(platformFeePct, brokerCommissionPct, maxOwnershipPct, now);

  createAuditLog({
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'UPDATE_SETTINGS',
    targetType: 'Settings',
    targetId: '1',
    details: { platformFeePct, brokerCommissionPct, maxOwnershipPct },
  });

  const updated = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  res.json({ success: true, data: updated, message: 'Platform settings updated' });
});

adminRouter.get('/admin/audit-logs', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT a.*, u.name AS actorName, u.email AS actorEmail
       FROM audit_logs a
       JOIN users u ON u.id = a.actorId
       ORDER BY a.createdAt DESC LIMIT 100`
    )
    .all() as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r,
      details: typeof r.details === 'string' ? JSON.parse(r.details) : r.details,
    })),
  });
});

adminRouter.post('/admin/reset-seed', (_req, res) => {
  const result = seedDatabase(true);
  res.json({ success: true, data: result, message: 'Demo database reset to initial seed state' });
});
