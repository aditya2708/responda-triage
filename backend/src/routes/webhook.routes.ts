import { Router } from 'express';
import { receiveIncomingMessage } from '../controllers/webhook.controller.js';
import { verifyWebhookSecret } from '../middleware/webhook-auth.js';

export const webhookRouter = Router();

webhookRouter.post(
  '/webhooks/incoming-message',
  verifyWebhookSecret,
  receiveIncomingMessage,
);
