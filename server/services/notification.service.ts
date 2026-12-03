import crypto from 'node:crypto';
import { db } from '../config/db.ts';

export function createNotification(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
}): void {
  db.prepare(
    `INSERT INTO notifications (id, userId, type, title, body, link, isRead, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    crypto.randomUUID(),
    params.userId,
    params.type,
    params.title,
    params.body,
    params.link ?? '/',
    new Date().toISOString()
  );
}

export function createAuditLog(params: {
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
}): void {
  db.prepare(
    `INSERT INTO audit_logs (id, actorId, actorRole, action, targetType, targetId, details, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.actorId,
    params.actorRole,
    params.action,
    params.targetType,
    params.targetId,
    JSON.stringify(params.details ?? {}),
    new Date().toISOString()
  );
}
