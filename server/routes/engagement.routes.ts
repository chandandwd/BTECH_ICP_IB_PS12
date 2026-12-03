import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../config/db.ts';
import { authenticate, requireRole } from '../middlewares/auth.ts';
import { validateBody } from '../middlewares/validate.ts';
import { createNotification } from '../services/notification.service.ts';
import { ApiError } from '../utils/ApiError.ts';
import { createEnquirySchema, kycSubmitSchema, replyEnquirySchema } from '../validators/schemas.ts';

export const engagementRouter = Router();

engagementRouter.post('/kyc', authenticate, requireRole('INVESTOR'), validateBody(kycSubmitSchema), (req, res) => {
  const { idType, idLabel, docs } = req.body;
  const now = new Date().toISOString();
  const formattedDocs = docs.map((d: { url: string; publicId?: string; name?: string }) => ({
    ...d,
    idType,
    idLabel,
  }));

  db.prepare(`UPDATE users SET kycStatus = 'PENDING', kycDocs = ?, kycReason = NULL, updatedAt = ? WHERE id = ?`).run(
    JSON.stringify(formattedDocs),
    now,
    req.user!.id
  );

  const admins = db.prepare(`SELECT id FROM users WHERE role = 'ADMIN' AND isActive = 1`).all() as { id: string }[];
  for (const a of admins) {
    createNotification({
      userId: a.id,
      type: 'KYC_SUBMITTED',
      title: `KYC submitted by ${req.user!.name}`,
      body: `${idType.replace('_DEMO', '')} (${idLabel}) awaits review.`,
      link: '/admin/kyc',
    });
  }

  res.json({
    success: true,
    data: { kycStatus: 'PENDING', kycDocs: formattedDocs },
    message: 'KYC documents submitted for Admin verification',
  });
});

engagementRouter.post('/enquiries', authenticate, requireRole('INVESTOR'), validateBody(createEnquirySchema), (req, res, next) => {
  try {
    const { propertyId, message } = req.body;
    const prop = db.prepare('SELECT id, title, brokerId FROM properties WHERE id = ?').get(propertyId) as
      | { id: string; title: string; brokerId: string }
      | undefined;

    if (!prop) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found');

    const id = `enq_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const messages = [{ from: 'INVESTOR', senderName: req.user!.name, text: message, at: now }];

    db.prepare(
      `INSERT INTO enquiries (id, propertyId, investorId, brokerId, messages, status, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?)`
    ).run(id, propertyId, req.user!.id, prop.brokerId, JSON.stringify(messages), now, now);

    createNotification({
      userId: prop.brokerId,
      type: 'NEW_ENQUIRY',
      title: `New enquiry on ${prop.title}`,
      body: `${req.user!.name}: "${message.slice(0, 80)}"`,
      link: `/broker/properties/${propertyId}`,
    });

    res.status(201).json({
      success: true,
      data: { id, propertyId, status: 'OPEN', messages },
      message: 'Enquiry sent to the property broker',
    });
  } catch (err) {
    next(err);
  }
});

engagementRouter.get('/enquiries', authenticate, (req, res) => {
  const propertyId = typeof req.query.propertyId === 'string' ? req.query.propertyId.trim() : '';
  const where: string[] = [];
  const params: string[] = [];

  if (req.user!.role === 'INVESTOR') {
    where.push('e.investorId = ?');
    params.push(req.user!.id);
  } else if (req.user!.role === 'BROKER') {
    where.push('e.brokerId = ?');
    params.push(req.user!.id);
  }
  if (propertyId) {
    where.push('e.propertyId = ?');
    params.push(propertyId);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT e.*, p.title AS propertyTitle, p.city AS propertyCity,
              inv.name AS investorName, brk.name AS brokerName
       FROM enquiries e
       JOIN properties p ON p.id = e.propertyId
       JOIN users inv ON inv.id = e.investorId
       JOIN users brk ON brk.id = e.brokerId
       ${whereSql}
       ORDER BY e.updatedAt DESC`
    )
    .all(...params) as Record<string, unknown>[];

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r,
      messages: typeof r.messages === 'string' ? JSON.parse(r.messages) : [],
    })),
  });
});

engagementRouter.post('/enquiries/:id/reply', authenticate, validateBody(replyEnquirySchema), (req, res, next) => {
  try {
    const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id) as
      | { id: string; propertyId: string; investorId: string; brokerId: string; messages: string }
      | undefined;

    if (!enq) throw new ApiError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry thread not found');

    const isInvestorOwner = req.user!.role === 'INVESTOR' && enq.investorId === req.user!.id;
    const isBrokerOwner = req.user!.role === 'BROKER' && enq.brokerId === req.user!.id;
    const isAdmin = req.user!.role === 'ADMIN';

    if (!isInvestorOwner && !isBrokerOwner && !isAdmin) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this enquiry thread');
    }

    const messages = JSON.parse(enq.messages || '[]') as Array<Record<string, unknown>>;
    const now = new Date().toISOString();
    messages.push({
      from: req.user!.role,
      senderName: req.user!.name,
      text: req.body.text,
      at: now,
    });

    const nextStatus = req.user!.role === 'BROKER' ? 'REPLIED' : 'OPEN';
    db.prepare(`UPDATE enquiries SET messages = ?, status = ?, updatedAt = ? WHERE id = ?`).run(
      JSON.stringify(messages),
      nextStatus,
      now,
      enq.id
    );

    const recipientId = req.user!.id === enq.brokerId ? enq.investorId : enq.brokerId;
    createNotification({
      userId: recipientId,
      type: 'ENQUIRY_REPLY',
      title: `New reply from ${req.user!.name}`,
      body: req.body.text.slice(0, 90),
      link: recipientId === enq.investorId ? '/investor/enquiries' : `/broker/properties/${enq.propertyId}`,
    });

    res.json({ success: true, data: { id: enq.id, status: nextStatus, messages }, message: 'Reply posted' });
  } catch (err) {
    next(err);
  }
});

engagementRouter.get('/notifications', authenticate, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT 40')
    .all(req.user!.id) as Record<string, unknown>[];

  const unreadCount = rows.filter((r) => r.isRead === 0).length;
  res.json({
    success: true,
    data: {
      unreadCount,
      items: rows.map((r) => ({ ...r, read: r.isRead === 1 })),
    },
  });
});

engagementRouter.patch('/notifications/read-all', authenticate, (req, res) => {
  db.prepare('UPDATE notifications SET isRead = 1 WHERE userId = ?').run(req.user!.id);
  res.json({ success: true, data: null, message: 'All notifications marked read' });
});

engagementRouter.patch('/notifications/:id/read', authenticate, (req, res) => {
  db.prepare('UPDATE notifications SET isRead = 1 WHERE id = ? AND userId = ?').run(
    req.params.id,
    req.user!.id
  );
  res.json({ success: true, data: null });
});
