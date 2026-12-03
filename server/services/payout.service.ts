import crypto from 'node:crypto';
import { db, runInTransaction } from '../config/db.ts';
import { ApiError } from '../utils/ApiError.ts';
import { calculatePayoutDistribution, type HoldingInput, type PayoutPreviewResult } from '../utils/money.ts';
import { postLedgerEntry } from './ledger.service.ts';
import { createAuditLog, createNotification } from './notification.service.ts';

function getAggregatedHoldings(propertyId: string): HoldingInput[] {
  const rows = db
    .prepare(
      `SELECT
        i.investorId,
        u.name AS investorName,
        u.email AS investorEmail,
        SUM(i.units) AS units,
        SUM(i.amount) AS investedAmount
       FROM investments i
       JOIN users u ON u.id = i.investorId
       WHERE i.propertyId = ? AND i.status = 'ACTIVE'
       GROUP BY i.investorId, u.name, u.email
       HAVING SUM(i.units) > 0
       ORDER BY SUM(i.units) DESC`
    )
    .all(propertyId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    investorId: String(r.investorId),
    investorName: String(r.investorName),
    investorEmail: String(r.investorEmail),
    units: Number(r.units),
    investedAmount: Number(r.investedAmount),
  }));
}

export function previewPayout(propertyId: string, salePricePaise: number): PayoutPreviewResult & {
  propertyTitle: string;
  valuation: number;
  status: string;
} {
  if (!Number.isSafeInteger(salePricePaise) || salePricePaise <= 0) {
    throw new ApiError(400, 'INVALID_SALE_PRICE', 'Sale price must be a positive integer in paise');
  }

  const property = db
    .prepare('SELECT id, title, valuation, totalUnits, unitsSold, status FROM properties WHERE id = ?')
    .get(propertyId) as
    | { id: string; title: string; valuation: number; totalUnits: number; unitsSold: number; status: string }
    | undefined;

  if (!property) {
    throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
  }

  const settings = db.prepare('SELECT platformFeePct FROM settings WHERE id = 1').get() as
    | { platformFeePct: number }
    | undefined;
  const feePct = settings?.platformFeePct ?? 2;

  const holdings = getAggregatedHoldings(propertyId);
  const distribution = calculatePayoutDistribution(
    salePricePaise,
    feePct,
    property.totalUnits,
    holdings
  );

  return {
    ...distribution,
    propertyTitle: property.title,
    valuation: property.valuation,
    status: property.status,
  };
}

export function executePayout(propertyId: string, salePricePaise: number, adminId: string) {
  if (!Number.isSafeInteger(salePricePaise) || salePricePaise <= 0) {
    throw new ApiError(400, 'INVALID_SALE_PRICE', 'Sale price must be a positive integer in paise');
  }

  return runInTransaction(() => {
    const property = db
      .prepare('SELECT id, title, valuation, totalUnits, unitsSold, status FROM properties WHERE id = ?')
      .get(propertyId) as
      | { id: string; title: string; valuation: number; totalUnits: number; unitsSold: number; status: string }
      | undefined;

    if (!property) {
      throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
    }

    if (property.status === 'SOLD') {
      throw new ApiError(409, 'ALREADY_SOLD', 'Property has already been sold and payouts distributed');
    }

    const existingPayout = db
      .prepare('SELECT id FROM payouts WHERE propertyId = ?')
      .get(propertyId);
    if (existingPayout) {
      throw new ApiError(409, 'ALREADY_SOLD', 'Payout has already been executed for this property');
    }

    if (property.status !== 'HOLDING') {
      throw new ApiError(
        409,
        'INVALID_STATUS',
        `Property must be in HOLDING status before recording a sale (current: ${property.status})`
      );
    }

    const settings = db.prepare('SELECT platformFeePct FROM settings WHERE id = 1').get() as
      | { platformFeePct: number }
      | undefined;
    const feePct = settings?.platformFeePct ?? 2;

    const holdings = getAggregatedHoldings(propertyId);
    if (holdings.length === 0) {
      throw new ApiError(400, 'NO_HOLDINGS', 'No active investor holdings found for this property');
    }

    const dist = calculatePayoutDistribution(
      salePricePaise,
      feePct,
      property.totalUnits,
      holdings
    );

    const payoutId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO payouts (id, propertyId, salePrice, platformFee, distributable, items, executedBy, executedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      payoutId,
      propertyId,
      dist.salePrice,
      dist.platformFee,
      dist.distributable,
      JSON.stringify(dist.items),
      adminId,
      now
    );

    for (const item of dist.items) {
      postLedgerEntry({
        userId: item.investorId,
        type: 'PAYOUT',
        direction: 'CREDIT',
        amount: item.amount,
        refType: 'Payout',
        refId: payoutId,
        note: `Sale payout (${item.ownershipPct}%) for ${property.title}`,
      });

      // Distribute payoutAmount proportionally across investor's ACTIVE investment records for this property
      const invRows = db
        .prepare(
          `SELECT id, units FROM investments WHERE investorId = ? AND propertyId = ? AND status = 'ACTIVE' ORDER BY createdAt ASC`
        )
        .all(item.investorId, propertyId) as { id: string; units: number }[];

      let remainingInvestorPayout = item.amount;
      invRows.forEach((inv, idx) => {
        const share =
          idx === invRows.length - 1
            ? remainingInvestorPayout
            : Math.floor((item.amount * inv.units) / item.units);
        remainingInvestorPayout -= share;
        db.prepare(
          `UPDATE investments SET status = 'EXITED', payoutAmount = ?, updatedAt = ? WHERE id = ?`
        ).run(share, now, inv.id);
      });

      createNotification({
        userId: item.investorId,
        type: 'PAYOUT_CREDITED',
        title: `Sale payout received: ₹${(item.amount / 100).toLocaleString('en-IN')}`,
        body: `${property.title} sold at ₹${(salePricePaise / 100).toLocaleString('en-IN')}. Your ROI: ${item.roiPct}%.`,
        link: '/investor/portfolio',
      });
    }

    if (dist.platformFee > 0) {
      postLedgerEntry({
        userId: adminId,
        type: 'FEE',
        direction: 'CREDIT',
        amount: dist.platformFee,
        refType: 'Payout',
        refId: payoutId,
        note: `Platform exit fee (${feePct}%) from sale of ${property.title}`,
      });
    }

    db.prepare(
      `UPDATE properties SET status = 'SOLD', salePrice = ?, soldAt = ?, updatedAt = ? WHERE id = ?`
    ).run(salePricePaise, now, now, propertyId);

    createAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'RECORD_SALE_PAYOUT',
      targetType: 'Property',
      targetId: propertyId,
      details: { salePricePaise, platformFee: dist.platformFee, distributable: dist.distributable },
    });

    return {
      payoutId,
      ...dist,
      executedAt: now,
    };
  });
}

export function distributeRentalIncome(
  propertyId: string,
  totalRentPaise: number,
  monthLabel: string,
  adminId: string
) {
  if (!Number.isSafeInteger(totalRentPaise) || totalRentPaise <= 0) {
    throw new ApiError(400, 'INVALID_RENT', 'Rental amount must be a positive integer in paise');
  }

  return runInTransaction(() => {
    const property = db
      .prepare('SELECT id, title, totalUnits, status FROM properties WHERE id = ?')
      .get(propertyId) as { id: string; title: string; totalUnits: number; status: string } | undefined;

    if (!property) {
      throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
    }
    if (property.status !== 'HOLDING') {
      throw new ApiError(409, 'INVALID_STATUS', 'Rental income can only be distributed for HOLDING properties');
    }

    const holdings = getAggregatedHoldings(propertyId);
    if (holdings.length === 0) {
      throw new ApiError(400, 'NO_HOLDINGS', 'No active investors found for this property');
    }

    const dist = calculatePayoutDistribution(totalRentPaise, 0, property.totalUnits, holdings);
    const rentalId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO rental_distributions (id, propertyId, totalRent, monthLabel, items, executedBy, executedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(rentalId, propertyId, totalRentPaise, monthLabel, JSON.stringify(dist.items), adminId, now);

    for (const item of dist.items) {
      if (item.amount > 0) {
        postLedgerEntry({
          userId: item.investorId,
          type: 'RENTAL',
          direction: 'CREDIT',
          amount: item.amount,
          refType: 'Rental',
          refId: rentalId,
          note: `${monthLabel} rental yield (${item.ownershipPct}%) for ${property.title}`,
        });

        createNotification({
          userId: item.investorId,
          type: 'RENTAL_CREDITED',
          title: `Rental income credited: ₹${(item.amount / 100).toLocaleString('en-IN')}`,
          body: `${monthLabel} rental distribution for ${property.title}.`,
          link: '/investor/wallet',
        });
      }
    }

    createAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'DISTRIBUTE_RENTAL',
      targetType: 'Property',
      targetId: propertyId,
      details: { totalRentPaise, monthLabel },
    });

    return { rentalId, monthLabel, ...dist, executedAt: now };
  });
}
