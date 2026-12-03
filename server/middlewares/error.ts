import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ApiError } from '../utils/ApiError.ts';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'UPLOAD_ERROR',
        message: err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the 5 MB limit' : err.message,
      },
    });
    return;
  }

  if (err instanceof Error && err.message.includes('SQLITE_CONSTRAINT')) {
    res.status(409).json({
      success: false,
      error: {
        code: 'CONFLICT',
        message: 'A conflicting record already exists',
      },
    });
    return;
  }

  console.error('Unhandled API Error:', err);
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred',
    },
  });
}
