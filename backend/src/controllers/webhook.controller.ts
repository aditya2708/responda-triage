import type { Request, Response } from 'express';
import { incidentRepository } from '../repositories/incident.repository.js';
import { incomingMessageSchema } from '../schemas/webhook.schema.js';
import { notifyTriageWorker } from '../services/triage/worker.js';

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

export async function receiveIncomingMessage(
  req: Request,
  res: Response,
): Promise<void> {
  const payload = incomingMessageSchema.parse(req.body);

  const existing = await incidentRepository.findByMessageId(payload.message_id);
  if (existing) {
    res.status(200).json({
      incidentId: Number(existing.id),
      messageId: existing.messageId,
      status: 'duplicate',
      duplicate: true,
    });
    return;
  }

  try {
    const incident = await incidentRepository.create({
      messageId: payload.message_id,
      senderPhone: payload.sender_phone,
      customerName: payload.customer_name,
      messageText: payload.message_text,
      receivedAt: new Date(payload.timestamp),
    });

    notifyTriageWorker();

    res.status(202).json({
      incidentId: Number(incident.id),
      messageId: incident.messageId,
      status: 'accepted',
    });
  } catch (error) {
    // Race condition: dua request dengan message_id sama masuk bersamaan.
    if (isUniqueConstraintError(error)) {
      const duplicate = await incidentRepository.findByMessageId(
        payload.message_id,
      );
      if (duplicate) {
        res.status(200).json({
          incidentId: Number(duplicate.id),
          messageId: duplicate.messageId,
          status: 'duplicate',
          duplicate: true,
        });
        return;
      }
    }

    throw error;
  }
}
