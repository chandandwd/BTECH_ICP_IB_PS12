import crypto from 'node:crypto';
import { Router } from 'express';
import { db, runInTransaction } from '../config/db.ts';
import { env } from '../config/env.ts';
import { authenticate, requireRole } from '../middlewares/auth.ts';
import { validateBody } from '../middlewares/validate.ts';
import { getWalletBalance, postLedgerEntry } from '../services/ledger.service.ts';
import { createNotification } from '../services/notification.service.ts';
import { ApiError } from '../utils/ApiError.ts';
import { topupOrderSchema, topupVerifySchema, withdrawalRequestSchema } from '../validators/schemas.ts';

export const walletRouter = Router();

walletRouter.get('/wallet', authenticate, (req, res) => {
  const balance = getWalletBalance(req.user!.id);
  const pendingRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS pendingAmount
       FROM withdrawals WHERE userId = ? AND status = 'PENDING'`
    )
    .get(req.user!.id) as { pendingAmount: number };

  const totalsRow = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'TOPUP' AND direction = 'CREDIT' THEN amount ELSE 0 END), 0) AS totalTopups,
        COALESCE(SUM(CASE WHEN type = 'PAYOUT' AND direction = 'CREDIT' THEN amount ELSE 0 END), 0) AS totalPayouts,
        COALESCE(SUM(CASE WHEN type = 'COMMISSION' AND direction = 'CREDIT' THEN amount ELSE 0 END), 0) AS totalCommissions,
        COALESCE(SUM(CASE WHEN type = 'WITHDRAWAL' AND direction = 'DEBIT' THEN amount ELSE 0 END), 0) AS totalWithdrawn
       FROM transactions WHERE userId = ?`
    )
    .get(req.user!.id) as Record<string, number>;

  res.json({
    success: true,
    data: {
      balance,
      pendingWithdrawals: Number(pendingRow.pendingAmount || 0),
      availableToWithdraw: Math.max(0, balance - Number(pendingRow.pendingAmount || 0)),
      totalTopups: Number(totalsRow.totalTopups || 0),
      totalPayouts: Number(totalsRow.totalPayouts || 0),
      totalCommissions: Number(totalsRow.totalCommissions || 0),
      totalWithdrawn: Number(totalsRow.totalWithdrawn || 0),
    },
  });
});

walletRouter.post(
  '/wallet/topup/order',
  authenticate,
  requireRole('INVESTOR'),
  validateBody(topupOrderSchema),
  (req, res) => {
    const amount = Number(req.body.amount);
    const id = crypto.randomUUID();
    const razorpayOrderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO topup_orders (id, userId, amount, razorpayOrderId, status, createdAt)
       VALUES (?, ?, ?, ?, 'CREATED', ?)`
    ).run(id, req.user!.id, amount, razorpayOrderId, now);

    // Precompute simulated test-mode payment credentials for the test gateway modal
    const testPaymentId = `pay_test_${crypto.randomBytes(8).toString('hex')}`;
    const testSignature = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${testPaymentId}`)
      .digest('hex');

    res.status(201).json({
      success: true,
      data: {
        orderId: id,
        razorpayOrderId,
        amount,
        currency: 'INR',
        keyId: env.RAZORPAY_KEY_ID,
        testMode: true,
        // Test-mode gateway checkout simulation fields
        simulatedPayment: {
          razorpayPaymentId: testPaymentId,
          razorpaySignature: testSignature,
        },
      },
    });
  }
);

walletRouter.post(
  '/wallet/topup/verify',
  authenticate,
  requireRole('INVESTOR'),
  validateBody(topupVerifySchema),
  (req, res, next) => {
    try {
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

      const expectedSignature = crypto
        .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(razorpaySignature, 'utf8');
      const expBuf = Buffer.from(expectedSignature, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        throw new ApiError(400, 'INVALID_SIGNATURE', 'Payment gateway signature verification failed');
      }

      const result = runInTransaction(() => {
        const order = db
          .prepare('SELECT * FROM topup_orders WHERE razorpayOrderId = ? AND userId = ?')
          .get(razorpayOrderId, req.user!.id) as
          | { id: string; userId: string; amount: number; status: string }
          | undefined;

        if (!order) {
          throw new ApiError(404, 'ORDER_NOT_FOUND', 'Top-up order not found');
        }
        if (order.status === 'PAID') {
          throw new ApiError(409, 'DUPLICATE_PAYMENT', 'This payment order has already been credited');
        }

        const ledgerRow = postLedgerEntry({
          userId: req.user!.id,
          type: 'TOPUP',
          direction: 'CREDIT',
          amount: order.amount,
          refType: 'TopupOrder',
          refId: order.id,
          gatewayPaymentId: razorpayPaymentId,
          note: `Wallet top-up via Razorpay Test (${razorpayPaymentId})`,
        });

        db.prepare(`UPDATE topup_orders SET status = 'PAID' WHERE id = ?`).run(order.id);

        return {
          transaction: ledgerRow,
          balance: ledgerRow.balanceAfter,
        };
      });

      res.json({
        success: true,
        data: result,
        message: 'Wallet topped up successfully',
      });
    } catch (err) {
      next(err);
    }
  }
);

walletRouter.post(
  '/wallet/withdraw',
  authenticate,
  requireRole('INVESTOR', 'BROKER'),
  validateBody(withdrawalRequestSchema),
  (req, res, next) => {
    try {
      const { amount, bankDetails } = req.body;
      const balance = getWalletBalance(req.user!.id);
      const pendingRow = db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) AS pendingAmount FROM withdrawals WHERE userId = ? AND status = 'PENDING'`
        )
        .get(req.user!.id) as { pendingAmount: number };

      const available = balance - Number(pendingRow.pendingAmount || 0);
      if (amount > available) {
        throw new ApiError(
          400,
          'INSUFFICIENT_BALANCE',
          `Available balance for withdrawal is ₹${(available / 100).toLocaleString('en-IN')}`
        );
      }

      const id = `wdr_${crypto.randomUUID().slice(0, 10)}`;
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO withdrawals (id, userId, amount, status, bankDetails, createdAt)
         VALUES (?, ?, ?, 'PENDING', ?, ?)`
      ).run(id, req.user!.id, amount, JSON.stringify(bankDetails), now);

      const admins = db.prepare(`SELECT id FROM users WHERE role = 'ADMIN' AND isActive = 1`).all() as { id: string }[];
      for (const a of admins) {
        createNotification({
          userId: a.id,
          type: 'WITHDRAWAL_REQUEST',
          title: `Withdrawal request: ₹${(amount / 100).toLocaleString('en-IN')}`,
          body: `${req.user!.name} requested a bank withdrawal.`,
          link: '/admin/withdrawals',
        });
      }

      res.status(201).json({
        success: true,
        data: { id, amount, status: 'PENDING', bankDetails, createdAt: now },
        message: 'Withdrawal request submitted for Admin approval',
      });
    } catch (err) {
      next(err);
    }
  }
);

walletRouter.get('/wallet/withdrawals', authenticate, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM withdrawals WHERE userId = ? ORDER BY createdAt DESC')
    .all(req.user!.id) as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r,
      amount: Number(r.amount),
      bankDetails: typeof r.bankDetails === 'string' ? JSON.parse(r.bankDetails) : r.bankDetails,
    })),
  });
});

walletRouter.get('/transactions', authenticate, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const offset = (page - 1) * limit;

  const type = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';
  const direction = typeof req.query.direction === 'string' ? req.query.direction.trim().toUpperCase() : '';
  const fromDate = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const toDate = typeof req.query.to === 'string' ? req.query.to.trim() : '';

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (req.user!.role !== 'ADMIN' || req.query.scope === 'me') {
    where.push('t.userId = ?');
    params.push(req.user!.id);
  }
  if (type && type !== 'ALL') {
    where.push('t.type = ?');
    params.push(type);
  }
  if (direction && direction !== 'ALL') {
    where.push('t.direction = ?');
    params.push(direction);
  }
  if (fromDate) {
    where.push('t.createdAt >= ?');
    params.push(fromDate);
  }
  if (toDate) {
    where.push('t.createdAt <= ?');
    params.push(`${toDate}T23:59:59.999Z`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM transactions t ${whereSql}`)
    .get(...params) as { total: number };

  const rows = db
    .prepare(
      `SELECT t.*, u.name AS userName, u.email AS userEmail
       FROM transactions t
       JOIN users u ON u.id = t.userId
       ${whereSql}
       ORDER BY t.createdAt DESC, t.rowid DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as Record<string, unknown>[];

  const total = Number(countRow.total);
  res.json({
    success: true,
    data: {
      items: rows.map((r) => ({ ...r, amount: Number(r.amount), balanceAfter: Number(r.balanceAfter) })),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});
