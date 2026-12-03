import crypto from 'node:crypto';
import { Router } from 'express';
import { db, runInTransaction } from '../config/db.ts';
import { authenticate, requireRole } from '../middlewares/auth.ts';
import { investRateLimiter } from '../middlewares/rateLimit.ts';
import { validateBody } from '../middlewares/validate.ts';
import { executeInvestment } from '../services/investment.service.ts';
import { getWalletBalance, postLedgerEntry } from '../services/ledger.service.ts';
import { createNotification } from '../services/notification.service.ts';
import { ApiError } from '../utils/ApiError.ts';
import { createSecondaryListingSchema, investSchema } from '../validators/schemas.ts';

export const investmentsRouter = Router();

investmentsRouter.post(
  '/investments',
  authenticate,
  requireRole('INVESTOR'),
  investRateLimiter,
  validateBody(investSchema),
  (req, res, next) => {
    try {
      const result = executeInvestment({
        investorId: req.user!.id,
        propertyId: req.body.propertyId,
        units: req.body.units,
        idempotencyKey: req.body.idempotencyKey,
      });

      res.status(201).json({
        success: true,
        data: result,
        message: `You now own ${result.investment.ownershipPct}% of ${result.property.title}`,
      });
    } catch (err) {
      next(err);
    }
  }
);

investmentsRouter.get('/investments/me', authenticate, requireRole('INVESTOR'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT
        i.*,
        p.title AS propertyTitle,
        p.city AS propertyCity,
        p.type AS propertyType,
        p.totalUnits,
        p.unitPrice,
        p.valuation,
        p.expectedAppreciationPct,
        p.rentalYieldPct,
        p.status AS propertyStatus,
        p.salePrice,
        p.images AS propertyImages
       FROM investments i
       JOIN properties p ON p.id = i.propertyId
       WHERE i.investorId = ?
       ORDER BY i.createdAt DESC`
    )
    .all(req.user!.id) as Record<string, unknown>[];

  const items = rows.map((r) => {
    const totalUnits = Number(r.totalUnits);
    const units = Number(r.units);
    const images = typeof r.propertyImages === 'string' ? JSON.parse(r.propertyImages) : [];
    return {
      id: r.id,
      propertyId: r.propertyId,
      propertyTitle: r.propertyTitle,
      propertyCity: r.propertyCity,
      propertyType: r.propertyType,
      propertyImage: images[0]?.url || '',
      units,
      totalUnits,
      ownershipPct: Number(((units / totalUnits) * 100).toFixed(2)),
      amount: Number(r.amount),
      status: r.status,
      payoutAmount: Number(r.payoutAmount || 0),
      propertyStatus: r.propertyStatus,
      createdAt: r.createdAt,
    };
  });

  res.json({ success: true, data: items });
});

investmentsRouter.get('/portfolio/summary', authenticate, requireRole('INVESTOR'), (req, res) => {
  const investorId = req.user!.id;
  const walletBalance = getWalletBalance(investorId);

  const rows = db
    .prepare(
      `SELECT
        p.id AS propertyId,
        p.title,
        p.city,
        p.type,
        p.status AS propertyStatus,
        p.totalUnits,
        p.unitPrice,
        p.expectedAppreciationPct,
        p.rentalYieldPct,
        p.images,
        p.liveAt,
        p.soldAt,
        SUM(CASE WHEN i.status != 'REFUNDED' THEN i.units ELSE 0 END) AS units,
        SUM(CASE WHEN i.status != 'REFUNDED' THEN i.amount ELSE 0 END) AS investedAmount,
        SUM(CASE WHEN i.status = 'EXITED' THEN i.payoutAmount ELSE 0 END) AS exitPayouts,
        MAX(CASE WHEN i.status = 'ACTIVE' THEN 1 ELSE 0 END) AS hasActive
       FROM investments i
       JOIN properties p ON p.id = i.propertyId
       WHERE i.investorId = ?
       GROUP BY p.id
       HAVING SUM(CASE WHEN i.status != 'REFUNDED' THEN i.units ELSE 0 END) > 0
       ORDER BY MAX(i.createdAt) DESC`
    )
    .all(investorId) as Record<string, unknown>[];

  const rentalTotalRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS totalRental FROM transactions WHERE userId = ? AND type = 'RENTAL' AND direction = 'CREDIT'`
    )
    .get(investorId) as { totalRental: number };

  let totalInvested = 0;
  let activeCurrentValue = 0;
  let totalExitPayouts = 0;

  const holdings = rows.map((r) => {
    const units = Number(r.units);
    const totalUnits = Number(r.totalUnits);
    const investedAmount = Number(r.investedAmount);
    const exitPayouts = Number(r.exitPayouts);
    const propertyStatus = String(r.propertyStatus);
    const ownershipPct = Number(((units / totalUnits) * 100).toFixed(2));
    const images = typeof r.images === 'string' ? JSON.parse(r.images) : [];

    // Estimate active holding appreciation modestly using property's expected appreciation rate over elapsed months (min 1 yr demo baseline for HOLDING)
    let estimatedValue = investedAmount;
    if (propertyStatus === 'EXITED' || propertyStatus === 'SOLD') {
      estimatedValue = exitPayouts;
    } else if (propertyStatus === 'HOLDING' || propertyStatus === 'FUNDED') {
      const rate = Number(r.expectedAppreciationPct || 0) / 100;
      const multiplier = propertyStatus === 'HOLDING' ? 1 + rate * 0.5 : 1 + rate * 0.15;
      estimatedValue = Math.round(investedAmount * multiplier);
    }

    totalInvested += investedAmount;
    if (propertyStatus === 'SOLD') {
      totalExitPayouts += exitPayouts;
    } else {
      activeCurrentValue += estimatedValue;
    }

    const realizedOrEstimated = propertyStatus === 'SOLD' ? exitPayouts : estimatedValue;
    const roiPct =
      investedAmount > 0
        ? Number((((realizedOrEstimated - investedAmount) / investedAmount) * 100).toFixed(2))
        : 0;

    return {
      propertyId: r.propertyId,
      title: r.title,
      city: r.city,
      type: r.type,
      image: images[0]?.url || '',
      propertyStatus,
      units,
      totalUnits,
      ownershipPct,
      investedAmount,
      estimatedValue: propertyStatus === 'SOLD' ? 0 : estimatedValue,
      payoutReceived: exitPayouts,
      roiPct,
    };
  });

  const totalRentalIncome = Number(rentalTotalRow.totalRental || 0);
  const totalPayouts = totalExitPayouts + totalRentalIncome;
  const overallValue = activeCurrentValue + totalPayouts;
  const overallRoiPct =
    totalInvested > 0
      ? Number((((overallValue - totalInvested) / totalInvested) * 100).toFixed(2))
      : 0;

  const allocation = holdings
    .filter((h) => h.propertyStatus !== 'SOLD')
    .map((h) => ({
      name: String(h.title),
      value: h.investedAmount,
      ownershipPct: h.ownershipPct,
    }));

  res.json({
    success: true,
    data: {
      walletBalance,
      totalInvested,
      currentValue: activeCurrentValue,
      totalPayouts,
      totalRentalIncome,
      overallRoiPct,
      holdingsCount: holdings.length,
      allocation,
      holdings,
    },
  });
});

// P2 Bonus: Secondary Market Routes
investmentsRouter.get('/secondary', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT s.*, p.title AS propertyTitle, p.city, p.type, p.totalUnits, p.unitPrice AS originalUnitPrice, p.images, u.name AS sellerName
       FROM secondary_listings s
       JOIN properties p ON p.id = s.propertyId
       JOIN users u ON u.id = s.sellerId
       WHERE s.status = 'OPEN'
       ORDER BY s.createdAt DESC`
    )
    .all() as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => {
      const images = typeof r.images === 'string' ? JSON.parse(r.images) : [];
      return {
        id: r.id,
        sellerId: r.sellerId,
        sellerName: String(r.sellerName).split(' ')[0],
        propertyId: r.propertyId,
        propertyTitle: r.propertyTitle,
        city: r.city,
        type: r.type,
        image: images[0]?.url || '',
        units: Number(r.units),
        totalUnits: Number(r.totalUnits),
        ownershipPct: Number(((Number(r.units) / Number(r.totalUnits)) * 100).toFixed(2)),
        pricePerUnit: Number(r.pricePerUnit),
        originalUnitPrice: Number(r.originalUnitPrice),
        totalPrice: Number(r.units) * Number(r.pricePerUnit),
        status: r.status,
        createdAt: r.createdAt,
      };
    }),
  });
});

investmentsRouter.post(
  '/secondary',
  authenticate,
  requireRole('INVESTOR'),
  validateBody(createSecondaryListingSchema),
  (req, res, next) => {
    try {
      const { propertyId, units, pricePerUnit } = req.body;
      const prop = db.prepare('SELECT id, status, title FROM properties WHERE id = ?').get(propertyId) as
        | { id: string; status: string; title: string }
        | undefined;
      if (!prop) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
      if (!['FUNDED', 'HOLDING'].includes(prop.status)) {
        throw new ApiError(409, 'INVALID_STATUS', 'Secondary transfers are only allowed for FUNDED or HOLDING properties');
      }

      const owned = db
        .prepare(
          `SELECT COALESCE(SUM(units), 0) AS total FROM investments WHERE investorId = ? AND propertyId = ? AND status = 'ACTIVE'`
        )
        .get(req.user!.id, propertyId) as { total: number };
      const alreadyListed = db
        .prepare(
          `SELECT COALESCE(SUM(units), 0) AS listed FROM secondary_listings WHERE sellerId = ? AND propertyId = ? AND status = 'OPEN'`
        )
        .get(req.user!.id, propertyId) as { listed: number };

      const availableToList = Number(owned.total) - Number(alreadyListed.listed);
      if (units > availableToList) {
        throw new ApiError(400, 'INSUFFICIENT_OWNED_UNITS', `You only have ${availableToList} unlisted unit(s) available`);
      }

      const id = `sec_${crypto.randomUUID().slice(0, 10)}`;
      db.prepare(
        `INSERT INTO secondary_listings (id, sellerId, propertyId, units, pricePerUnit, status, createdAt)
         VALUES (?, ?, ?, ?, ?, 'OPEN', ?)`
      ).run(id, req.user!.id, propertyId, units, pricePerUnit, new Date().toISOString());

      res.status(201).json({
        success: true,
        data: { id },
        message: `Listed ${units} unit(s) of ${prop.title} on the secondary market`,
      });
    } catch (err) {
      next(err);
    }
  }
);

investmentsRouter.post('/secondary/:id/buy', authenticate, requireRole('INVESTOR'), (req, res, next) => {
  try {
    const buyerId = req.user!.id;
    if (req.user!.kycStatus !== 'APPROVED') {
      throw new ApiError(403, 'KYC_REQUIRED', 'Complete KYC approval before purchasing secondary units');
    }

    const result = runInTransaction(() => {
      const listing = db
        .prepare('SELECT * FROM secondary_listings WHERE id = ?')
        .get(req.params.id) as
        | {
            id: string;
            sellerId: string;
            propertyId: string;
            units: number;
            pricePerUnit: number;
            status: string;
          }
        | undefined;

      if (!listing) throw new ApiError(404, 'LISTING_NOT_FOUND', 'Secondary listing not found');
      if (listing.status !== 'OPEN') throw new ApiError(409, 'LISTING_CLOSED', 'This listing is no longer available');
      if (listing.sellerId === buyerId) throw new ApiError(400, 'SELF_TRADE', 'You cannot buy your own listing');

      const totalPrice = listing.units * listing.pricePerUnit;
      const buyerBalance = getWalletBalance(buyerId);
      if (buyerBalance < totalPrice) {
        throw new ApiError(400, 'INSUFFICIENT_BALANCE', 'Insufficient wallet balance for this secondary purchase');
      }

      const now = new Date().toISOString();
      const lock = db
        .prepare(`UPDATE secondary_listings SET status = 'SOLD', buyerId = ?, soldAt = ? WHERE id = ? AND status = 'OPEN'`)
        .run(buyerId, now, listing.id);
      if (lock.changes === 0) {
        throw new ApiError(409, 'LISTING_CLOSED', 'Another investor just purchased this listing');
      }

      // Transfer units from seller's ACTIVE investments to buyer
      const sellerInvs = db
        .prepare(
          `SELECT id, units, amount FROM investments WHERE investorId = ? AND propertyId = ? AND status = 'ACTIVE' ORDER BY createdAt ASC`
        )
        .all(listing.sellerId, listing.propertyId) as Array<{ id: string; units: number; amount: number }>;

      let toDeduct = listing.units;
      for (const inv of sellerInvs) {
        if (toDeduct <= 0) break;
        if (inv.units <= toDeduct) {
          toDeduct -= inv.units;
          db.prepare(`DELETE FROM investments WHERE id = ?`).run(inv.id);
        } else {
          const perUnitOriginal = Math.round(inv.amount / inv.units);
          const remainingUnits = inv.units - toDeduct;
          db.prepare(`UPDATE investments SET units = ?, amount = ?, updatedAt = ? WHERE id = ?`).run(
            remainingUnits,
            remainingUnits * perUnitOriginal,
            now,
            inv.id
          );
          toDeduct = 0;
        }
      }

      if (toDeduct > 0) {
        throw new ApiError(409, 'SELLER_INSUFFICIENT_UNITS', 'Seller no longer holds enough active units');
      }

      const newInvId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO investments (id, investorId, propertyId, units, amount, status, payoutAmount, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, 'ACTIVE', 0, ?, ?)`
      ).run(newInvId, buyerId, listing.propertyId, listing.units, totalPrice, now, now);

      postLedgerEntry({
        userId: buyerId,
        type: 'SECONDARY_BUY',
        direction: 'DEBIT',
        amount: totalPrice,
        refType: 'SecondaryListing',
        refId: listing.id,
        note: `Purchased ${listing.units} secondary unit(s)`,
      });

      postLedgerEntry({
        userId: listing.sellerId,
        type: 'SECONDARY_SELL',
        direction: 'CREDIT',
        amount: totalPrice,
        refType: 'SecondaryListing',
        refId: listing.id,
        note: `Sold ${listing.units} secondary unit(s)`,
      });

      createNotification({
        userId: listing.sellerId,
        type: 'SECONDARY_SOLD',
        title: `Secondary units sold: ₹${(totalPrice / 100).toLocaleString('en-IN')}`,
        body: `Your ${listing.units} unit(s) were purchased and proceeds credited to your wallet.`,
        link: '/investor/wallet',
      });

      return { listingId: listing.id, units: listing.units, totalPrice };
    });

    res.json({ success: true, data: result, message: 'Secondary market units transferred to your portfolio' });
  } catch (err) {
    next(err);
  }
});

investmentsRouter.delete('/secondary/:id', authenticate, requireRole('INVESTOR'), (req, res, next) => {
  try {
    const info = db
      .prepare(`UPDATE secondary_listings SET status = 'CANCELLED' WHERE id = ? AND sellerId = ? AND status = 'OPEN'`)
      .run(req.params.id, req.user!.id);
    if (info.changes === 0) {
      throw new ApiError(404, 'LISTING_NOT_FOUND', 'Open listing not found for your account');
    }
    res.json({ success: true, data: null, message: 'Listing cancelled' });
  } catch (err) {
    next(err);
  }
});
