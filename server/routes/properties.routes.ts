import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../config/db.ts';
import { authenticate, optionalAuth, requireApprovedBroker, requireRole } from '../middlewares/auth.ts';
import { validateBody } from '../middlewares/validate.ts';
import { distributeRentalIncome, executePayout, previewPayout } from '../services/payout.service.ts';
import {
  approveProperty,
  rejectProperty,
  submitPropertyForApproval,
  transitionPropertyStatus,
} from '../services/property.service.ts';
import { ApiError } from '../utils/ApiError.ts';
import { computeUnitPrice } from '../utils/money.ts';
import {
  createPropertySchema,
  rejectPropertySchema,
  rentalDistributionSchema,
  sellPropertySchema,
  statusTransitionSchema,
  updatePropertySchema,
} from '../validators/schemas.ts';

export const propertiesRouter = Router();

function formatPropertyRow(row: Record<string, unknown>) {
  const totalUnits = Number(row.totalUnits || 0);
  const unitsSold = Number(row.unitsSold || 0);
  const fundingPct = totalUnits > 0 ? Number(((unitsSold / totalUnits) * 100).toFixed(2)) : 0;

  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description),
    type: String(row.type),
    address: String(row.address),
    city: String(row.city),
    state: String(row.state),
    pincode: String(row.pincode),
    geo: { lat: Number(row.geoLat), lng: Number(row.geoLng) },
    areaSqft: Number(row.areaSqft),
    images: typeof row.images === 'string' ? JSON.parse(row.images) : row.images || [],
    documents: typeof row.documents === 'string' ? JSON.parse(row.documents) : row.documents || [],
    valuation: Number(row.valuation),
    totalUnits,
    unitPrice: Number(row.unitPrice),
    minUnits: Number(row.minUnits),
    maxUnitsPerInvestor: Number(row.maxUnitsPerInvestor),
    unitsSold,
    remainingUnits: Math.max(0, totalUnits - unitsSold),
    fundingPct,
    expectedAppreciationPct: Number(row.expectedAppreciationPct),
    rentalYieldPct: Number(row.rentalYieldPct),
    holdingPeriodMonths: Number(row.holdingPeriodMonths),
    status: String(row.status),
    rejectionReason: row.rejectionReason ? String(row.rejectionReason) : null,
    brokerId: String(row.brokerId),
    brokerName: row.brokerName ? String(row.brokerName) : null,
    approvedBy: row.approvedBy ? String(row.approvedBy) : null,
    salePrice: row.salePrice ? Number(row.salePrice) : null,
    soldAt: row.soldAt ? String(row.soldAt) : null,
    fundedAt: row.fundedAt ? String(row.fundedAt) : null,
    liveAt: row.liveAt ? String(row.liveAt) : null,
    investorCount: Number(row.investorCount ?? 0),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

propertiesRouter.get('/', optionalAuth, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const offset = (page - 1) * limit;

  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
  const type = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const brokerId = typeof req.query.brokerId === 'string' ? req.query.brokerId.trim() : '';
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
  const minFunding = req.query.minFunding ? Number(req.query.minFunding) : null;
  const sortParam = typeof req.query.sort === 'string' ? req.query.sort : '-createdAt';

  const where: string[] = [];
  const params: Array<string | number> = [];

  const isAdmin = req.user?.role === 'ADMIN';
  if (status && status !== 'ALL') {
    where.push('p.status = ?');
    params.push(status);
  } else if (!isAdmin) {
    where.push(`p.status IN ('LIVE', 'FUNDED', 'HOLDING', 'SOLD')`);
  }

  if (city) {
    where.push('LOWER(p.city) = LOWER(?)');
    params.push(city);
  }
  if (type && type !== 'ALL') {
    where.push('p.type = ?');
    params.push(type);
  }
  if (brokerId) {
    where.push('p.brokerId = ?');
    params.push(brokerId);
  }
  if (search) {
    where.push('(LOWER(p.title) LIKE LOWER(?) OR LOWER(p.city) LIKE LOWER(?) OR LOWER(p.address) LIKE LOWER(?))');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (minPrice !== null && Number.isFinite(minPrice)) {
    where.push('p.unitPrice >= ?');
    params.push(minPrice);
  }
  if (maxPrice !== null && Number.isFinite(maxPrice)) {
    where.push('p.unitPrice <= ?');
    params.push(maxPrice);
  }
  if (minFunding !== null && Number.isFinite(minFunding)) {
    where.push('(CAST(p.unitsSold AS REAL) / p.totalUnits * 100) >= ?');
    params.push(minFunding);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sortMap: Record<string, string> = {
    '-createdAt': 'p.createdAt DESC',
    createdAt: 'p.createdAt ASC',
    unitPrice: 'p.unitPrice ASC',
    '-unitPrice': 'p.unitPrice DESC',
    '-fundingPct': '(CAST(p.unitsSold AS REAL) / p.totalUnits) DESC',
    '-expectedAppreciationPct': 'p.expectedAppreciationPct DESC',
    '-valuation': 'p.valuation DESC',
  };
  const orderSql = sortMap[sortParam] || 'p.createdAt DESC';

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM properties p ${whereSql}`)
    .get(...params) as { total: number };

  const rows = db
    .prepare(
      `SELECT p.*, u.name AS brokerName,
        (SELECT COUNT(DISTINCT i.investorId) FROM investments i WHERE i.propertyId = p.id AND i.status != 'REFUNDED') AS investorCount
       FROM properties p
       JOIN users u ON u.id = p.brokerId
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as Record<string, unknown>[];

  const total = Number(countRow.total);
  res.json({
    success: true,
    data: {
      items: rows.map(formatPropertyRow),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

propertiesRouter.get('/:id', optionalAuth, (req, res, next) => {
  try {
    const row = db
      .prepare(
        `SELECT p.*, u.name AS brokerName,
          (SELECT COUNT(DISTINCT i.investorId) FROM investments i WHERE i.propertyId = p.id AND i.status != 'REFUNDED') AS investorCount
         FROM properties p
         JOIN users u ON u.id = p.brokerId
         WHERE p.id = ?`
      )
      .get(req.params.id) as Record<string, unknown> | undefined;

    if (!row) {
      throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
    }

    const prop = formatPropertyRow(row);
    const isAdmin = req.user?.role === 'ADMIN';
    const isOwnerBroker = req.user?.role === 'BROKER' && req.user.id === prop.brokerId;
    if (['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(String(prop.status)) && !isAdmin && !isOwnerBroker) {
      throw new ApiError(403, 'FORBIDDEN', 'This property is not publicly listed');
    }

    const payout = db
      .prepare('SELECT salePrice, platformFee, distributable, executedAt FROM payouts WHERE propertyId = ?')
      .get(prop.id) as Record<string, unknown> | undefined;

    const rentals = db
      .prepare('SELECT id, totalRent, monthLabel, executedAt FROM rental_distributions WHERE propertyId = ? ORDER BY executedAt DESC')
      .all(prop.id) as Record<string, unknown>[];

    let myOwnedUnits = 0;
    if (req.user?.role === 'INVESTOR') {
      const own = db
        .prepare(
          `SELECT COALESCE(SUM(units), 0) AS units FROM investments WHERE investorId = ? AND propertyId = ? AND status = 'ACTIVE'`
        )
        .get(req.user.id, prop.id) as { units: number };
      myOwnedUnits = Number(own.units || 0);
    }

    res.json({
      success: true,
      data: {
        ...prop,
        payout: payout || null,
        rentals,
        myOwnedUnits,
      },
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.post(
  '/',
  authenticate,
  requireRole('BROKER', 'ADMIN'),
  requireApprovedBroker,
  validateBody(createPropertySchema),
  (req, res, next) => {
    try {
      const body = req.body;
      const unitPrice = computeUnitPrice(body.valuation, body.totalUnits);
      const settings = db.prepare('SELECT maxOwnershipPct FROM settings WHERE id = 1').get() as
        | { maxOwnershipPct: number }
        | undefined;
      const defaultMaxUnits = Math.max(
        1,
        Math.floor((body.totalUnits * (settings?.maxOwnershipPct ?? 49)) / 100)
      );
      const maxUnitsPerInvestor = body.maxUnitsPerInvestor
        ? Math.min(body.maxUnitsPerInvestor, body.totalUnits)
        : defaultMaxUnits;

      const id = `prop_${crypto.randomUUID().slice(0, 12)}`;
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO properties (
          id, title, description, type, address, city, state, pincode, geoLat, geoLng,
          areaSqft, images, documents, valuation, totalUnits, unitPrice, minUnits, maxUnitsPerInvestor,
          unitsSold, expectedAppreciationPct, rentalYieldPct, holdingPeriodMonths, status,
          brokerId, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'DRAFT', ?, ?, ?)`
      ).run(
        id,
        body.title,
        body.description,
        body.type,
        body.address,
        body.city,
        body.state,
        body.pincode,
        body.geoLat,
        body.geoLng,
        body.areaSqft,
        JSON.stringify(body.images || []),
        JSON.stringify(body.documents || []),
        body.valuation,
        body.totalUnits,
        unitPrice,
        body.minUnits,
        maxUnitsPerInvestor,
        body.expectedAppreciationPct,
        body.rentalYieldPct,
        body.holdingPeriodMonths,
        req.user!.id,
        now,
        now
      );

      const created = db
        .prepare('SELECT p.*, u.name AS brokerName FROM properties p JOIN users u ON u.id = p.brokerId WHERE p.id = ?')
        .get(id) as Record<string, unknown>;

      res.status(201).json({
        success: true,
        data: formatPropertyRow(created),
        message: 'Property draft saved',
      });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.patch(
  '/:id',
  authenticate,
  requireRole('BROKER', 'ADMIN'),
  requireApprovedBroker,
  validateBody(updatePropertySchema),
  (req, res, next) => {
    try {
      const existing = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id) as
        | Record<string, string | number | null>
        | undefined;
      if (!existing) {
        throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
      }

      const isAdmin = req.user!.role === 'ADMIN';
      if (!isAdmin && existing.brokerId !== req.user!.id) {
        throw new ApiError(403, 'FORBIDDEN', 'You can only edit your own property listings');
      }

      const status = String(existing.status);
      if (!isAdmin && !['DRAFT', 'REJECTED'].includes(status)) {
        throw new ApiError(403, 'FORBIDDEN', 'Brokers can only edit properties in DRAFT or REJECTED status');
      }

      const invCount = db
        .prepare('SELECT COUNT(*) AS cnt FROM investments WHERE propertyId = ?')
        .get(req.params.id) as { cnt: number };

      const updates = req.body;
      const lockedFinancialAttempt =
        updates.valuation !== undefined ||
        updates.totalUnits !== undefined ||
        updates.minUnits !== undefined;

      if ((invCount.cnt > 0 || ['LIVE', 'FUNDED', 'HOLDING', 'SOLD'].includes(status)) && lockedFinancialAttempt) {
        throw new ApiError(
          403,
          'FINANCIALS_LOCKED',
          'Valuation, total units, and unit price are immutable once a property is LIVE or has investments'
        );
      }

      const nextValuation = updates.valuation ?? Number(existing.valuation);
      const nextTotalUnits = updates.totalUnits ?? Number(existing.totalUnits);
      const nextUnitPrice = computeUnitPrice(nextValuation, nextTotalUnits);

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE properties SET
          title = ?, description = ?, type = ?, address = ?, city = ?, state = ?, pincode = ?,
          geoLat = ?, geoLng = ?, areaSqft = ?, images = ?, documents = ?,
          valuation = ?, totalUnits = ?, unitPrice = ?, minUnits = ?, maxUnitsPerInvestor = ?,
          expectedAppreciationPct = ?, rentalYieldPct = ?, holdingPeriodMonths = ?, updatedAt = ?
         WHERE id = ?`
      ).run(
        updates.title ?? existing.title,
        updates.description ?? existing.description,
        updates.type ?? existing.type,
        updates.address ?? existing.address,
        updates.city ?? existing.city,
        updates.state ?? existing.state,
        updates.pincode ?? existing.pincode,
        updates.geoLat ?? existing.geoLat,
        updates.geoLng ?? existing.geoLng,
        updates.areaSqft ?? existing.areaSqft,
        updates.images ? JSON.stringify(updates.images) : existing.images,
        updates.documents ? JSON.stringify(updates.documents) : existing.documents,
        nextValuation,
        nextTotalUnits,
        nextUnitPrice,
        updates.minUnits ?? existing.minUnits,
        updates.maxUnitsPerInvestor ?? existing.maxUnitsPerInvestor,
        updates.expectedAppreciationPct ?? existing.expectedAppreciationPct,
        updates.rentalYieldPct ?? existing.rentalYieldPct,
        updates.holdingPeriodMonths ?? existing.holdingPeriodMonths,
        now,
        req.params.id
      );

      const updated = db
        .prepare('SELECT p.*, u.name AS brokerName FROM properties p JOIN users u ON u.id = p.brokerId WHERE p.id = ?')
        .get(req.params.id) as Record<string, unknown>;

      res.json({
        success: true,
        data: formatPropertyRow(updated),
        message: 'Property updated',
      });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.post(
  '/:id/submit',
  authenticate,
  requireRole('BROKER', 'ADMIN'),
  requireApprovedBroker,
  (req, res, next) => {
    try {
      submitPropertyForApproval(String(req.params.id), req.user!.id, req.user!.role);
      res.json({ success: true, data: null, message: 'Property submitted for Admin approval' });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.post('/:id/approve', authenticate, requireRole('ADMIN'), (req, res, next) => {
  try {
    approveProperty(String(req.params.id), req.user!.id);
    res.json({ success: true, data: null, message: 'Property approved and moved to LIVE' });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.post(
  '/:id/reject',
  authenticate,
  requireRole('ADMIN'),
  validateBody(rejectPropertySchema),
  (req, res, next) => {
    try {
      rejectProperty(String(req.params.id), req.user!.id, req.body.reason);
      res.json({ success: true, data: null, message: 'Property rejected with feedback' });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.post(
  '/:id/status',
  authenticate,
  requireRole('ADMIN'),
  validateBody(statusTransitionSchema),
  (req, res, next) => {
    try {
      transitionPropertyStatus(String(req.params.id), req.body.status, req.user!.id);
      res.json({
        success: true,
        data: null,
        message:
          req.body.status === 'CANCELLED'
            ? 'Property cancelled and all investors refunded 100% to wallet'
            : 'Property moved to HOLDING',
      });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.get('/:id/payout-preview', authenticate, requireRole('ADMIN'), (req, res, next) => {
  try {
    const salePrice = Number(req.query.salePrice);
    if (!Number.isSafeInteger(salePrice) || salePrice <= 0) {
      throw new ApiError(400, 'INVALID_SALE_PRICE', 'Provide a valid positive integer salePrice in paise');
    }
    const preview = previewPayout(String(req.params.id), salePrice);
    res.json({ success: true, data: preview });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.post(
  '/:id/sell',
  authenticate,
  requireRole('ADMIN'),
  validateBody(sellPropertySchema),
  (req, res, next) => {
    try {
      const result = executePayout(String(req.params.id), req.body.salePrice, req.user!.id);
      res.json({
        success: true,
        data: result,
        message: 'Sale recorded and payouts credited to all investors',
      });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.post(
  '/:id/rental',
  authenticate,
  requireRole('ADMIN'),
  validateBody(rentalDistributionSchema),
  (req, res, next) => {
    try {
      const result = distributeRentalIncome(
        String(req.params.id),
        req.body.totalRent,
        req.body.monthLabel,
        req.user!.id
      );
      res.json({
        success: true,
        data: result,
        message: `Rental yield distributed for ${req.body.monthLabel}`,
      });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.get(
  '/:id/investors',
  authenticate,
  requireRole('BROKER', 'ADMIN'),
  (req, res, next) => {
    try {
      const prop = db.prepare('SELECT id, title, brokerId, totalUnits FROM properties WHERE id = ?').get(
        req.params.id
      ) as { id: string; title: string; brokerId: string; totalUnits: number } | undefined;

      if (!prop) {
        throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
      }
      if (req.user!.role === 'BROKER' && prop.brokerId !== req.user!.id) {
        throw new ApiError(403, 'FORBIDDEN', 'You can only view investors for your own properties');
      }

      const rows = db
        .prepare(
          `SELECT
            i.investorId,
            u.name,
            u.email,
            SUM(i.units) AS units,
            SUM(i.amount) AS amount,
            MAX(i.createdAt) AS lastInvestedAt
           FROM investments i
           JOIN users u ON u.id = i.investorId
           WHERE i.propertyId = ? AND i.status != 'REFUNDED'
           GROUP BY i.investorId, u.name, u.email
           ORDER BY units DESC`
        )
        .all(req.params.id) as Array<{
        investorId: string;
        name: string;
        email: string;
        units: number;
        amount: number;
        lastInvestedAt: string;
      }>;

      const isBroker = req.user!.role === 'BROKER';
      const investors = rows.map((r) => ({
        investorId: r.investorId,
        name: isBroker
          ? `${r.name.split(' ')[0]} ${r.name.split(' ')[1]?.[0] ?? ''}.`.trim()
          : r.name,
        email: isBroker ? `${r.email.slice(0, 2)}***@${r.email.split('@')[1]}` : r.email,
        units: Number(r.units),
        amount: Number(r.amount),
        ownershipPct: Number(((Number(r.units) / prop.totalUnits) * 100).toFixed(2)),
        lastInvestedAt: r.lastInvestedAt,
      }));

      res.json({ success: true, data: { propertyTitle: prop.title, totalUnits: prop.totalUnits, investors } });
    } catch (err) {
      next(err);
    }
  }
);
