import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import { logger } from './lib/logger.js';
import { healthRouter } from './routes/health.routes.js';
import { incidentRouter } from './routes/incident.routes.js';
import { metricsRouter } from './routes/metrics.routes.js';
import { webhookRouter } from './routes/webhook.routes.js';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(pinoHttp({ logger }));

  app.use('/api', healthRouter);
  app.use('/api', webhookRouter);
  app.use('/api', incidentRouter);
  app.use('/api', metricsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
