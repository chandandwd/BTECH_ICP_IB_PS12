import crypto from 'node:crypto';
import { db, runInTransaction } from '../config/db.ts';
import { ApiError } from '../utils/ApiError.ts';

export type LedgerTxType =
  | 'TOPUP'
  | 'INVESTMENT'
  | 'PAYOUT'
  | 'REFUND'
  | 'COMMISSION'
  | 'WITHDRAWAL'
  | 'FEE'
  | 'RENTAL'
  | 'SECONDARY_BUY'
  | 'SECONDARY_SELL';

export type LedgerDirection = 'CREDIT' | 'DEBIT';

export interface PostLedgerInput {
  userId: string;
  type: LedgerTxType;
  direction: LedgerDirection;
  amount: number; // paise, positive integer
  refType: string;
  refId: string;
  gatewayPaymentId?: string | null;
  note?: string;
}

export interface LedgerTransactionRow {
  id: string;
  userId: string;
  type: LedgerTxType;
  direction: LedgerDirection;
  amount: number;
  balanceAfter: number;
  refType: string;
  refId: string;
  gatewayPaymentId: string | null;
  note: string;
  createdAt: string;
}

export function getWalletBalance(userId: string): number {
  const row = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount ELSE 0 END), 0) AS balance
       FROM transactions
       WHERE userId = ?`
    )
    .get(userId) as { balance: number } | undefined;

  return Number(row?.balance ?? 0);
}

export function postLedgerEntry(input: PostLedgerInput): LedgerTransactionRow {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    throw new ApiError(400, 'INVALID_AMOUNT', 'Transaction amount must be a positive integer in paise');
  }

  return runInTransaction(() => {
    if (input.gatewayPaymentId) {
      const existing = db
        .prepare('SELECT id FROM transactions WHERE gatewayPaymentId = ?')
        .get(input.gatewayPaymentId);
      if (existing) {
        throw new ApiError(409, 'DUPLICATE_PAYMENT', 'Gateway payment has already been credited');
      }
    }

    const currentBalance = getWalletBalance(input.userId);
    const nextBalance =
      input.direction === 'CREDIT' ? currentBalance + input.amount : currentBalance - input.amount;

    if (input.direction === 'DEBIT' && nextBalance < 0) {
      throw new ApiError(
        400,
        'INSUFFICIENT_BALANCE',
        `Insufficient wallet balance. Shortfall: ₹${((input.amount - currentBalance) / 100).toLocaleString('en-IN')}`
      );
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    db.prepare(
      `INSERT INTO transactions (id, userId, type, direction, amount, balanceAfter, refType, refId, gatewayPaymentId, note, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.userId,
      input.type,
      input.direction,
      input.amount,
      nextBalance,
      input.refType,
      input.refId,
      input.gatewayPaymentId ?? null,
      input.note ?? '',
      createdAt
    );

    return {
      id,
      userId: input.userId,
      type: input.type,
      direction: input.direction,
      amount: input.amount,
      balanceAfter: nextBalance,
      refType: input.refType,
      refId: input.refId,
      gatewayPaymentId: pinut.gatewayPaymentId ?? null,
      note: input.note ?? '',
      createdAt,
    };
  });
}
