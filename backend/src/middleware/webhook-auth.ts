import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';

/**
 * Opsional: aktif hanya jika WEBHOOK_SECRET diisi di environment.
 */
export function verifyWebhookSecret(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!env.WEBHOOK_SECRET) {
    next();
    return;
  }

  const provided = req.header('x-webhook-secret');
  if (provided !== env.WEBHOOK_SECRET) {
    next(
      new AppError(401, 'UNAUTHORIZED', 'Webhook secret tidak valid'),
    );
    return;
  }

  next();
}
