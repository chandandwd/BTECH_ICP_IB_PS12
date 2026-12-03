import { Router } from 'express';
import { db } from '../config/db.ts';
import { authenticate, requireRole } from '../middlewares/auth.ts';
import { getWalletBalance } from '../services/ledger.service.ts';

export const brokerRouter = Router();

brokerRouter.get('/broker/properties', authenticate, requireRole('BROKER'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(DISTINCT i.investorId) FROM investments i WHERE i.propertyId = p.id AND i.status != 'REFUNDED') AS investorCount,
        (SELECT COUNT(*) FROM enquiries e WHERE e.propertyId = p.id) AS enquiryCount
       FROM properties p
       WHERE p.brokerId = ?
       ORDER BY p.createdAt DESC`
    )
    .all(req.user!.id) as Record<string, unknown>[];

  const items = rows.map((r) => {
    const totalUnits = Number(r.totalUnits);
    const unitsSold = Number(r.unitsSold);
    const images = typeof r.images === 'string' ? JSON.parse(r.images) : [];
    const documents = typeof r.documents === 'string' ? JSON.parse(r.documents) : [];
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      type: r.type,
      address: r.address,
      city: r.city,
      state: r.state,
      pincode: r.pincode,
      geo: { lat: Number(r.geoLat), lng: Number(r.geoLng) },
      areaSqft: Number(r.areaSqft),
      images,
      documents,
      valuation: Number(r.valuation),
      totalUnits,
      unitPrice: Number(r.unitPrice),
      minUnits: Number(r.minUnits),
      maxUnitsPerInvestor: Number(r.maxUnitsPerInvestor),
      unitsSold,
      fundingPct: totalUnits > 0 ? Number(((unitsSold / totalUnits) * 100).toFixed(2)) : 0,
      expectedAppreciationPct: Number(r.expectedAppreciationPct),
      rentalYieldPct: Number(r.rentalYieldPct),
      holdingPeriodMonths: Number(r.holdingPeriodMonths),
      status: r.status,
      rejectionReason: r.rejectionReason || null,
      investorCount: Number(r.investorCount || 0),
      enquiryCount: Number(r.enquiryCount || 0),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  });

  res.json({ success: true, data: items });
});

brokerRouter.get('/broker/stats', authenticate, requireRole('BROKER'), (req, res) => {
  const brokerId = req.user!.id;
  const props = db
    .prepare('SELECT id, title, status, valuation, unitsSold, totalUnits, unitPrice FROM properties WHERE brokerId = ?')
    .all(brokerId) as Array<{
    id: string;
    title: string;
    status: string;
    valuation: number;
    unitsSold: number;
    totalUnits: number;
    unitPrice: number;
  }>;

  const commRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS totalCommission FROM transactions WHERE userId = ? AND type = 'COMMISSION' AND direction = 'CREDIT'`
    )
    .get(brokerId) as { totalCommission: number };

  const openEnquiries = db
    .prepare(`SELECT COUNT(*) AS cnt FROM enquiries WHERE brokerId = ? AND status = 'OPEN'`)
    .get(brokerId) as { cnt: number };

  let totalRaised = 0;
  let liveCount = 0;
  let fundedCount = 0;
  let pendingCount = 0;

  const fundingChart = props.map((p) => {
    const raised = p.unitsSold * p.unitPrice;
    if (!['DRAFT', 'REJECTED', 'CANCELLED'].includes(p.status)) {
      totalRaised += raised;
    }
    if (p.status === 'LIVE') liveCount++;
    if (['FUNDED', 'HOLDING', 'SOLD'].includes(p.status)) fundedCount++;
    if (p.status === 'PENDING_APPROVAL') pendingCount++;
    return {
      name: p.title.length > 20 ? `${p.title.slice(0, 18)}…` : p.title,
      fundingPct: Number(((p.unitsSold / p.totalUnits) * 100).toFixed(1)),
      raisedLakhs: Number((raised / 10000000).toFixed(2)),
    };
  });

  res.json({
    success: true,
    data: {
      brokerApproved: req.user!.brokerApproved,
      totalListings: props.length,
      liveCount,
      fundedCount,
      pendingCount,
      totalRaised,
      commissionEarned: Number(commRow.totalCommission || 0),
      walletBalance: getWalletBalance(brokerId),
      openEnquiries: Number(openEnquiries.cnt || 0),
      fundingChart,
    },
  });
});
