import pino from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'triage-backend' },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-webhook-secret"]',
      '*.apiKey',
      '*.api_key',
      '*.LLM_API_KEY',
    ],
    censor: '[REDACTED]',
  },
  transport:
    env.NODE_ENV === 'development'
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
});
