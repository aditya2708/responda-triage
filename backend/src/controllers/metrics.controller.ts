import type { Request, Response } from 'express';
import { buildMetrics } from '../services/metrics.service.js';

export async function getMetrics(
  _req: Request,
  res: Response,
): Promise<void> {
  const metrics = await buildMetrics();
  res.json(metrics);
}
