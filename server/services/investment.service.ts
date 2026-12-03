import crypto from 'node:crypto';
import { db, runInTransaction } from '../config/db.ts';
import { ApiError } from '../utils/ApiError.ts';
import { getWalletBalance, postLedgerEntry } from './ledger.service.ts';
import { createNotification } from './notification.service.ts';

export interface InvestResult {
  investment: {
    _id: string;
    units: number;
    amount: number;
    ownershipPct: number;
    status: string;
  };
  property: {
    id: string;
    title: string;
    unitsSold: number;
    totalUnits: number;
    fundingPct: number;
    status: string;
  };
  walletBalance: number;
}

export function executeInvestment(params: {
  investorId: string;
  propertyId: string;
  units: number;
  idempotencyKey?: string;
}): InvestResult {
  const { investorId, propertyId, units, idempotencyKey } = params;

  if (!Number.isSafeInteger(units) || units <= 0) {
    throw new ApiError(400, 'INVALID_UNITS', 'Units must be a positive whole number');
  }

  return runInTransaction(() => {
    if (idempotencyKey) {
      const existingInv = db
        .prepare('SELECT * FROM investments WHERE idempotencyKey = ? AND investorId = ?')
        .get(idempotencyKey, investorId) as
        | { id: string; propertyId: string; units: number; amount: number; status: string }
        | undefined;
      if (existingInv) {
        const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(existingInv.propertyId) as {
          id: string;
          title: string;
          unitsSold: number;
          totalUnits: number;
          status: string;
        };
        return {
          investment: {
            _id: existingInv.id,
            units: existingInv.units,
            amount: existingInv.amount,
            ownershipPct: Number(((existingInv.units / prop.totalUnits) * 100).toFixed(4)),
            status: existingInv.status,
          },
          property: {
            id: prop.id,
            title: prop.title,
            unitsSold: prop.unitsSold,
            totalUnits: prop.totalUnits,
            fundingPct: Number(((prop.unitsSold / prop.totalUnits) * 100).toFixed(2)),
            status: prop.status,
          },
          walletBalance: getWalletBalance(investorId),
        };
      }
    }

    const investor = db
      .prepare('SELECT id, name, role, isActive, kycStatus FROM users WHERE id = ?')
      .get(investorId) as
      | { id: string; name: string; role: string; isActive: number; kycStatus: string }
      | undefined;

    if (!investor || investor.isActive !== 1) {
      throw new ApiError(401, 'ACCOUNT_INACTIVE', 'Your account is inactive or missing');
    }
    if (investor.role !== 'INVESTOR') {
      throw new ApiError(403, 'FORBIDDEN', 'Only investor accounts can purchase property units');
    }
    if (investor.kycStatus !== 'APPROVED') {
      throw new ApiError(
        403,
        'KYC_REQUIRED',
        'Complete KYC verification and await Admin approval before investing'
      );
    }

    const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId) as
      | {
          id: string;
          title: string;
          status: string;
          valuation: number;
          totalUnits: number;
          unitPrice: number;
          minUnits: number;
          maxUnitsPerInvestor: number;
          unitsSold: number;
          brokerId: string;
        }
      | undefined;

    if (!property) {
      throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
    }
    if (property.status !== 'LIVE') {
      throw new ApiError(
        409,
        'PROPERTY_NOT_LIVE',
        `Property is currently ${property.status} and not accepting investments`
      );
    }
    if (units < property.minUnits) {
      throw new ApiError(
        400,
        'BELOW_MIN_UNITS',
        `Minimum investment is ${property.minUnits} unit(s)`
      );
    }

    const remainingUnits = property.totalUnits - property.unitsSold;
    if (remainingUnits <= 0 || units > remainingUnits) {
      throw new ApiError(
        409,
        'INSUFFICIENT_UNITS',
        remainingUnits <= 0
          ? 'This property is already 100% funded'
          : `Only ${remainingUnits} unit(s) remain`
      );
    }

    const settings = db
      .prepare('SELECT brokerCommissionPct, maxOwnershipPct FROM settings WHERE id = 1')
      .get() as { brokerCommissionPct: number; maxOwnershipPct: number } | undefined;

    const globalMaxUnits = settings
      ? Math.max(1, Math.floor((property.totalUnits * settings.maxOwnershipPct) / 100))
      : property.maxUnitsPerInvestor;
    const effectiveMaxUnits = Math.min(property.maxUnitsPerInvestor, globalMaxUnits);

    const existingOwnedRow = db
      .prepare(
        `SELECT COALESCE(SUM(units), 0) AS totalOwned
         FROM investments
         WHERE investorId = ? AND propertyId = ? AND status = 'ACTIVE'`
      )
      .get(investorId, propertyId) as { totalOwned: number };

    if (existingOwnedRow.totalOwned + units > effectiveMaxUnits) {
      const allowedMore = Math.max(0, effectiveMaxUnits - existingOwnedRow.totalOwned);
      throw new ApiError(
        400,
        'MAX_OWNERSHIP_EXCEEDED',
        `Per-investor cap is ${effectiveMaxUnits} units (${((effectiveMaxUnits / property.totalUnits) * 100).toFixed(1)}%). You can buy at most ${allowedMore} more unit(s).`
      );
    }

    // Server computes exact amount in paise; never trusts client-supplied money values
    const amount = units * property.unitPrice;
    const walletBalance = getWalletBalance(investorId);
    if (walletBalance < amount) {
      const shortfall = amount - walletBalance;
      throw new ApiError(
        400,
        'INSUFFICIENT_BALANCE',
        `Insufficient wallet balance. Add ₹${(shortfall / 100).toLocaleString('en-IN')} more to complete this investment.`,
        { required: amount, available: walletBalance, shortfall }
      );
    }

    const now = new Date().toISOString();
    // Conditional atomic update preventing overselling under concurrent requests
    const updateInfo = db
      .prepare(
        `UPDATE properties
         SET unitsSold = unitsSold + ?, updatedAt = ?
         WHERE id = ? AND status = 'LIVE' AND unitsSold <= totalUnits - ?`
      )
      .run(units, now, propertyId, units);

    if (updateInfo.changes === 0) {
      const latest = db
        .prepare('SELECT unitsSold, totalUnits FROM properties WHERE id = ?')
        .get(propertyId) as { unitsSold: number; totalUnits: number };
      const left = Math.max(0, latest.totalUnits - latest.unitsSold);
      throw new ApiError(409, 'INSUFFICIENT_UNITS', `Only ${left} units remain`);
    }

    const investmentId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO investments (id, investorId, propertyId, units, amount, status, payoutAmount, idempotencyKey, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE', 0, ?, ?, ?)`
    ).run(investmentId, investorId, propertyId, units, amount, idempotencyKey ?? null, now, now);

    const ledgerRow = postLedgerEntry({
      userId: investorId,
      type: 'INVESTMENT',
      direction: 'DEBIT',
      amount,
      refType: 'Investment',
      refId: investmentId,
      note: `Purchased ${units} unit(s) of ${property.title}`,
    });

    const updatedProp = db
      .prepare('SELECT id, title, unitsSold, totalUnits, status, valuation, brokerId FROM properties WHERE id = ?')
      .get(propertyId) as {
      id: string;
      title: string;
      unitsSold: number;
      totalUnits: number;
      status: string;
      valuation: number;
      brokerId: string;
    };

    if (updatedProp.unitsSold === updatedProp.totalUnits) {
      db.prepare(
        `UPDATE properties SET status = 'FUNDED', fundedAt = ?, updatedAt = ? WHERE id = ?`
      ).run(now, now, propertyId);
      updatedProp.status = 'FUNDED';

      const commissionPct = settings?.brokerCommissionPct ?? 1;
      const commissionPaise = Math.floor((updatedProp.valuation * Math.round(commissionPct * 100)) / 10000);
      if (commissionPaise > 0) {
        postLedgerEntry({
          userId: updatedProp.brokerId,
          type: 'COMMISSION',
          direction: 'CREDIT',
          amount: commissionPaise,
          refType: 'Property',
          refId: propertyId,
          note: `Broker commission (${commissionPct}%) for 100% funding of ${updatedProp.title}`,
        });

        createNotification({
          userId: updatedProp.brokerId,
          type: 'FUNDING_COMPLETE',
          title: `${updatedProp.title} is 100% funded`,
          body: `All ${updatedProp.totalUnits} units sold. Commission of ₹${(commissionPaise / 100).toLocaleString('en-IN')} credited to your ledger.`,
          link: `/broker/properties/${propertyId}`,
        });
      }

      const propertyInvestors = db
        .prepare(`SELECT DISTINCT investorId FROM investments WHERE propertyId = ? AND status = 'ACTIVE'`)
        .all(propertyId) as { investorId: string }[];
      for (const row of propertyInvestors) {
        createNotification({
          userId: row.investorId,
          type: 'FUNDING_COMPLETE',
          title: `${updatedProp.title} reached 100% funding`,
          body: 'The property is now FUNDED and awaiting acquisition confirmation.',
          link: `/properties/${propertyId}`,
        });
      }
    }

    const ownershipPct = Number(((units / updatedProp.totalUnits) * 100).toFixed(4));
    const fundingPct = Number(((updatedProp.unitsSold / updatedProp.totalUnits) * 100).toFixed(2));

    return {
      investment: {
        _id: investmentId,
        units,
        amount,
        ownershipPct,
        status: 'ACTIVE',
      },
      property: {
        id: updatedProp.id,
        title: updatedProp.title,
        unitsSold: updatedProp.unitsSold,
        totalUnits: updatedProp.totalUnits,
        fundingPct,
        status: updatedProp.status,
      },
      walletBalance: ledgerRow.balanceAfter,
    };
  });
}
