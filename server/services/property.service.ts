import { db, runInTransaction } from '../config/db.ts';
import { ApiError } from '../utils/ApiError.ts';
import { postLedgerEntry } from './ledger.service.ts';
import { createAuditLog, createNotification } from './notification.service.ts';

export function submitPropertyForApproval(propertyId: string, actorId: string, actorRole: string): void {
  const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId) as
    | {
        id: string;
        title: string;
        status: string;
        brokerId: string;
        images: string;
        valuation: number;
        totalUnits: number;
      }
    | undefined;

  if (!prop) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
  if (actorRole !== 'ADMIN' && prop.brokerId !== actorId) {
    throw new ApiError(403, 'FORBIDDEN', 'You can only submit your own properties');
  }
  if (!['DRAFT', 'REJECTED'].includes(prop.status)) {
    throw new ApiError(409, 'INVALID_TRANSITION', `Cannot submit property from ${prop.status} status`);
  }

  const images = JSON.parse(prop.images || '[]') as unknown[];
  if (images.length < 3) {
    throw new ApiError(400, 'INSUFFICIENT_IMAGES', 'At least 3 property images are required before submission');
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE properties SET status = 'PENDING_APPROVAL', rejectionReason = NULL, updatedAt = ? WHERE id = ?`
  ).run(now, propertyId);

  const admins = db.prepare(`SELECT id FROM users WHERE role = 'ADMIN' AND isActive = 1`).all() as { id: string }[];
  for (const admin of admins) {
    createNotification({
      userId: admin.id,
      type: 'PROPERTY_SUBMITTED',
      title: `Property awaiting approval: ${prop.title}`,
      body: 'A broker submitted a listing for review.',
      link: '/admin/properties',
    });
  }
}

export function approveProperty(propertyId: string, adminId: string): void {
  const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId) as
    | { id: string; title: string; status: string; brokerId: string }
    | undefined;

  if (!prop) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
  if (prop.status !== 'PENDING_APPROVAL') {
    throw new ApiError(409, 'INVALID_TRANSITION', `Property must be PENDING_APPROVAL to approve (current: ${prop.status})`);
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE properties SET status = 'LIVE', approvedBy = ?, liveAt = ?, rejectionReason = NULL, updatedAt = ? WHERE id = ?`
  ).run(adminId, now, now, propertyId);

  createNotification({
    userId: prop.brokerId,
    type: 'PROPERTY_APPROVED',
    title: `Listing approved: ${prop.title}`,
    body: 'Your property is now LIVE on the marketplace.',
    link: `/broker/properties/${propertyId}`,
  });

  createAuditLog({
    actorId: adminId,
    actorRole: 'ADMIN',
    action: 'APPROVE_PROPERTY',
    targetType: 'Property',
    targetId: propertyId,
    details: { title: prop.title },
  });
}

export function rejectProperty(propertyId: string, adminId: string, reason: string): void {
  const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId) as
    | { id: string; title: string; status: string; brokerId: string }
    | undefined;

  if (!prop) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
  if (prop.status !== 'PENDING_APPROVAL') {
    throw new ApiError(409, 'INVALID_TRANSITION', `Property must be PENDING_APPROVAL to reject (current: ${prop.status})`);
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE properties SET status = 'REJECTED', rejectionReason = ?, updatedAt = ? WHERE id = ?`
  ).run(reason, now, propertyId);

  createNotification({
    userId: prop.brokerId,
    type: 'PROPERTY_REJECTED',
    title: `Listing rejected: ${prop.title}`,
    body: `Reason: ${reason}`,
    link: `/broker/properties`,
  });

  createAuditLog({
    actorId: adminId,
    actorRole: 'ADMIN',
    action: 'REJECT_PROPERTY',
    targetType: 'Property',
    targetId: propertyId,
    details: { title: prop.title, reason },
  });
}

export function transitionPropertyStatus(
  propertyId: string,
  targetStatus: 'HOLDING' | 'CANCELLED',
  adminId: string
): void {
  runInTransaction(() => {
    const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId) as
      | { id: string; title: string; status: string; brokerId: string }
      | undefined;

    if (!prop) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
    const now = new Date().toISOString();

    if (targetStatus === 'HOLDING') {
      if (prop.status !== 'FUNDED') {
        throw new ApiError(409, 'INVALID_TRANSITION', 'Only FUNDED properties can move to HOLDING');
      }
      db.prepare(`UPDATE properties SET status = 'HOLDING', updatedAt = ? WHERE id = ?`).run(now, propertyId);

      const investors = db
        .prepare(`SELECT DISTINCT investorId FROM investments WHERE propertyId = ? AND status = 'ACTIVE'`)
        .all(propertyId) as { investorId: string }[];
      for (const inv of investors) {
        createNotification({
          userId: inv.investorId,
          type: 'PROPERTY_HOLDING',
          title: `Property acquired: ${prop.title}`,
          body: 'Asset acquisition is complete and the holding period has begun.',
          link: '/investor/portfolio',
        });
      }

      createAuditLog({
        actorId: adminId,
        actorRole: 'ADMIN',
        action: 'MOVE_TO_HOLDING',
        targetType: 'Property',
        targetId: propertyId,
        details: { title: prop.title },
      });
      return;
    }

    if (targetStatus === 'CANCELLED') {
      if (prop.status !== 'LIVE') {
        throw new ApiError(409, 'INVALID_TRANSITION', 'Only LIVE properties can be cancelled with refunds');
      }

      const activeInvestments = db
        .prepare(`SELECT id, investorId, amount, units FROM investments WHERE propertyId = ? AND status = 'ACTIVE'`)
        .all(propertyId) as { id: string; investorId: string; amount: number; units: number }[];

      for (const inv of activeInvestments) {
        postLedgerEntry({
          userId: inv.investorId,
          type: 'REFUND',
          direction: 'CREDIT',
          amount: inv.amount,
          refType: 'Investment',
          refId: inv.id,
          note: `100% refund due to cancellation of ${prop.title}`,
        });

        db.prepare(`UPDATE investments SET status = 'REFUNDED', updatedAt = ? WHERE id = ?`).run(now, inv.id);

        createNotification({
          userId: inv.investorId,
          type: 'PROPERTY_CANCELLED',
          title: `Refund credited: ₹${(inv.amount / 100).toLocaleString('en-IN')}`,
          body: `${prop.title} was cancelled. Your investment was refunded 100% to your wallet.`,
          link: '/investor/wallet',
        });
      }

      db.prepare(`UPDATE properties SET status = 'CANCELLED', updatedAt = ? WHERE id = ?`).run(now, propertyId);

      createAuditLog({
        actorId: adminId,
        actorRole: 'ADMIN',
        action: 'CANCEL_PROPERTY_REFUND',
        targetType: 'Property',
        targetId: propertyId,
        details: { title: prop.title, refundedInvestments: activeInvestments.length },
      });
    }
  });
}
