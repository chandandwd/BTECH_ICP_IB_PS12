import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../config/db.ts';
import { env } from '../config/env.ts';
import { ApiError } from '../utils/ApiError.ts';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'ADMIN' | 'BROKER' | 'INVESTOR';
  isActive: boolean;
  brokerApproved: boolean;
  kycStatus: 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface TokenPayload {
  sub: string;
  role: string;
}

function loadActiveUser(userId: string): AuthUser | null {
  const row = db
    .prepare(
      `SELECT id, name, email, phone, role, isActive, brokerApproved, kycStatus
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        name: string;
        email: string;
        phone: string;
        role: 'ADMIN' | 'BROKER' | 'INVESTOR';
        isActive: number;
        brokerApproved: number;
        kycStatus: 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
      }
    | undefined;

  if (!row || row.isActive !== 1) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    isActive: row.isActive === 1,
    brokerApproved: row.brokerApproved === 1,
    kycStatus: row.kycStatus,
  };
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new ApiError(401, 'UNAUTHENTICATED', 'Authentication token is required'));
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    const user = loadActiveUser(decoded.sub);
    if (!user) {
      return next(new ApiError(401, 'ACCOUNT_DEACTIVATED', 'Account is deactivated or does not exist'));
    }
    req.user = user;
    next();
  } catch {
    next(new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token'));
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    const user = loadActiveUser(decoded.sub);
    if (user) {
      req.user = user;
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export function requireRole(...roles: Array<'ADMIN' | 'BROKER' | 'INVESTOR'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new ApiError(401, 'UNAUTHENTICATED', 'Authentication is required'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action'));
    }
    next();
  };
}

export function requireApprovedBroker(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    return next(new ApiError(401, 'UNAUTHENTICATED', 'Authentication is required'));
  }
  if (req.user.role === 'BROKER' && !req.user.brokerApproved) {
    return next(
      new ApiError(
        403,
        'BROKER_PENDING_APPROVAL',
        'Your broker account must be approved by an Admin before managing listings'
      )
    );
  }
  next();
}
