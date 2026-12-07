import { Request, Response, NextFunction } from 'express';
import { HttpError } from '../utils/httpError.js';

export const errorHandler = (
  err: Error & { statusCode?: number; code?: string; details?: Record<string, string> },
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const isHttpErr = err instanceof HttpError;
  const statusCode = err.statusCode || 500;
  const isDev = process.env.NODE_ENV === 'development';
  const message =
    statusCode >= 500 && !isDev && !isHttpErr
      ? 'Internal Server Error'
      : err.message || 'Internal Server Error';

  console.error(`[Error] ${statusCode} - ${err.message}`);

  res.status(statusCode).json({
    success: false,
    message,
    error: {
      code: err.code || (statusCode === 403 ? 'FORBIDDEN' : 'SERVER_ERROR'),
      message,
      ...(err.details ? { details: err.details } : {}),
      ...(isDev && statusCode >= 500 ? { stack: err.stack } : {}),
    },
  });
};
