import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from './env.ts';

const dbAbsolutePath = path.resolve(process.cwd(), env.DB_PATH);
fs.mkdirSync(path.dirname(dbAbsolutePath), { recursive: true });

export const db = new DatabaseSync(dbAbsolutePath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      passwordHash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('ADMIN', 'BROKER', 'INVESTOR')),
      isActive INTEGER NOT NULL DEFAULT 1,
      brokerApproved INTEGER NOT NULL DEFAULT 0,
      kycStatus TEXT NOT NULL DEFAULT 'NOT_SUBMITTED' CHECK (kycStatus IN ('NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED')),
      kycDocs TEXT NOT NULL DEFAULT '[]',
      kycReason TEXT,
      resetTokenHash TEXT,
      resetTokenExpiresAt TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tokenHash TEXT NOT NULL UNIQUE,
      expiresAt TEXT NOT NULL,
      revokedAt TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('APARTMENT', 'VILLA', 'COMMERCIAL', 'PLOT', 'WAREHOUSE')),
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode TEXT NOT NULL,
      geoLat REAL NOT NULL DEFAULT 28.4595,
      geoLng REAL NOT NULL DEFAULT 77.0266,
      areaSqft INTEGER NOT NULL,
      images TEXT NOT NULL DEFAULT '[]',
      documents TEXT NOT NULL DEFAULT '[]',
      valuation INTEGER NOT NULL,
      totalUnits INTEGER NOT NULL,
      unitPrice INTEGER NOT NULL,
      minUnits INTEGER NOT NULL,
      maxUnitsPerInvestor INTEGER NOT NULL,
      unitsSold INTEGER NOT NULL DEFAULT 0,
      expectedAppreciationPct REAL NOT NULL,
      rentalYieldPct REAL NOT NULL,
      holdingPeriodMonths INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'LIVE', 'FUNDED', 'HOLDING', 'SOLD', 'REJECTED', 'CANCELLED')),
      rejectionReason TEXT,
      brokerId TEXT NOT NULL REFERENCES users(id),
      approvedBy TEXT REFERENCES users(id),
      salePrice INTEGER,
      soldAt TEXT,
      fundedAt TEXT,
      liveAt TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(status);
    CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city);
    CREATE INDEX IF NOT EXISTS idx_properties_broker ON properties(brokerId);

    CREATE TABLE IF NOT EXISTS investments (
      id TEXT PRIMARY KEY,
      investorId TEXT NOT NULL REFERENCES users(id),
      propertyId TEXT NOT NULL REFERENCES properties(id),
      units INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXITED', 'REFUNDED')),
      payoutAmount INTEGER NOT NULL DEFAULT 0,
      idempotencyKey TEXT UNIQUE,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_investments_investor_property ON investments(investorId, propertyId);
    CREATE INDEX IF NOT EXISTS idx_investments_property ON investments(propertyId);

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id),
      type TEXT NOT NULL CHECK (type IN ('TOPUP', 'INVESTMENT', 'PAYOUT', 'REFUND', 'COMMISSION', 'WITHDRAWAL', 'FEE', 'RENTAL', 'SECONDARY_BUY', 'SECONDARY_SELL')),
      direction TEXT NOT NULL CHECK (direction IN ('CREDIT', 'DEBIT')),
      amount INTEGER NOT NULL CHECK (amount > 0),
      balanceAfter INTEGER NOT NULL,
      refType TEXT NOT NULL,
      refId TEXT NOT NULL,
      gatewayPaymentId TEXT UNIQUE,
      note TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(userId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS topup_orders (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      razorpayOrderId TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'PAID', 'FAILED')),
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id TEXT PRIMARY KEY,
      propertyId TEXT NOT NULL UNIQUE REFERENCES properties(id),
      salePrice INTEGER NOT NULL,
      platformFee INTEGER NOT NULL,
      distributable INTEGER NOT NULL,
      items TEXT NOT NULL,
      executedBy TEXT NOT NULL REFERENCES users(id),
      executedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rental_distributions (
      id TEXT PRIMARY KEY,
      propertyId TEXT NOT NULL REFERENCES properties(id),
      totalRent INTEGER NOT NULL,
      monthLabel TEXT NOT NULL,
      items TEXT NOT NULL,
      executedBy TEXT NOT NULL REFERENCES users(id),
      executedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS secondary_listings (
      id TEXT PRIMARY KEY,
      sellerId TEXT NOT NULL REFERENCES users(id),
      propertyId TEXT NOT NULL REFERENCES properties(id),
      units INTEGER NOT NULL,
      pricePerUnit INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SOLD', 'CANCELLED')),
      buyerId TEXT REFERENCES users(id),
      createdAt TEXT NOT NULL,
      soldAt TEXT
    );

    CREATE TABLE IF NOT EXISTS withdrawals (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
      bankDetails TEXT NOT NULL,
      processedBy TEXT REFERENCES users(id),
      rejectionReason TEXT,
      createdAt TEXT NOT NULL,
      processedAt TEXT
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      id TEXT PRIMARY KEY,
      propertyId TEXT NOT NULL REFERENCES properties(id),
      investorId TEXT NOT NULL REFERENCES users(id),
      brokerId TEXT NOT NULL REFERENCES users(id),
      messages TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'REPLIED', 'CLOSED')),
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id),
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      link TEXT NOT NULL DEFAULT '/',
      isRead INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(userId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actorId TEXT NOT NULL REFERENCES users(id),
      actorRole TEXT NOT NULL,
      action TEXT NOT NULL,
      targetType TEXT NOT NULL,
      targetId TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '{}',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      platformFeePct REAL NOT NULL DEFAULT 2,
      brokerCommissionPct REAL NOT NULL DEFAULT 1,
      maxOwnershipPct REAL NOT NULL DEFAULT 49,
      updatedAt TEXT NOT NULL
    );
  `);
}

let inTransaction = false;

export function runInTransaction<T>(fn: () => T): T {
  if (inTransaction) {
    return fn();
  }
  inTransaction = true;
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if already rolled back
    }
    throw err;
  } finally {
    inTransaction = false;
  }
}
