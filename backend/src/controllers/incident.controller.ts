import type { Request, Response } from 'express';
import { incidentRepository } from '../repositories/incident.repository.js';
import {
  incidentIdSchema,
  listIncidentsQuerySchema,
  retrySyncSchema,
  updateIncidentCategorySchema,
} from '../schemas/incident.schema.js';
import { AppError } from '../lib/errors.js';
import { toIncidentDto } from '../lib/incident-dto.js';
import { logger } from '../lib/logger.js';
import {
  syncIncident,
  type SyncChannelName,
} from '../services/sync/incident-sync.service.js';
import type { Incident } from '../../generated/client.js';

function getRetryableChannels(incident: Incident): SyncChannelName[] {
  const channels: SyncChannelName[] = [];

  if (
    incident.notionStatus === 'FAILED' ||
    incident.notionStatus === 'PENDING'
  ) {
    channels.push('NOTION');
  }

  if (
    incident.whatsappStatus === 'FAILED' ||
    incident.whatsappStatus === 'PENDING'
  ) {
    channels.push('WHATSAPP');
  }

  return channels;
}

export async function listIncidents(
  req: Request,
  res: Response,
): Promise<void> {
  const query = listIncidentsQuerySchema.parse(req.query);
  const { items, total } = await incidentRepository.list(query);

  res.json({
    data: items.map(toIncidentDto),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  });
}

export async function getIncident(
  req: Request,
  res: Response,
): Promise<void> {
  const id = incidentIdSchema.parse(req.params.id);
  const incident = await incidentRepository.findById(id);

  if (!incident) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident tidak ditemukan');
  }

  res.json({ data: toIncidentDto(incident) });
}

export async function updateIncidentCategory(
  req: Request,
  res: Response,
): Promise<void> {
  const id = incidentIdSchema.parse(req.params.id);
  const body = updateIncidentCategorySchema.parse(req.body);

  const existing = await incidentRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident tidak ditemukan');
  }

  const nextUrgency = body.urgency ?? existing.urgency;
  const shouldTriggerSync =
    (nextUrgency === 'HIGH' || nextUrgency === 'CRITICAL') &&
    existing.notionStatus === 'SKIPPED' &&
    existing.whatsappStatus === 'SKIPPED';

  const updated = await incidentRepository.update(id, {
    ...(body.category !== undefined ? { category: body.category } : {}),
    ...(body.urgency !== undefined ? { urgency: body.urgency } : {}),
    isManualOverride: true,
    ...(shouldTriggerSync
      ? { notionStatus: 'PENDING' as const, whatsappStatus: 'PENDING' as const }
      : {}),
  });

  if (shouldTriggerSync) {
    void syncIncident(updated).catch((error: unknown) => {
      logger.error(
        { err: error, incidentId: updated.id.toString() },
        'Sinkronisasi setelah override gagal dijalankan',
      );
    });
  }

  res.json({
    data: toIncidentDto(updated),
    syncTriggered: shouldTriggerSync,
  });
}

export async function retryIncidentSync(
  req: Request,
  res: Response,
): Promise<void> {
  const id = incidentIdSchema.parse(req.params.id);
  const body = retrySyncSchema.parse(req.body ?? {});

  const incident = await incidentRepository.findById(id);
  if (!incident) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident tidak ditemukan');
  }

  const channels = body.channels ?? getRetryableChannels(incident);
  if (channels.length === 0) {
    throw new AppError(
      400,
      'NO_SYNC_TO_RETRY',
      'Tidak ada channel berstatus FAILED/PENDING yang perlu di-retry',
    );
  }

  const updated = await incidentRepository.update(id, {
    ...(channels.includes('NOTION')
      ? { notionStatus: 'PENDING' as const }
      : {}),
    ...(channels.includes('WHATSAPP')
      ? { whatsappStatus: 'PENDING' as const }
      : {}),
  });

  void syncIncident(updated, { channels }).catch((error: unknown) => {
    logger.error(
      { err: error, incidentId: updated.id.toString(), channels },
      'Retry sinkronisasi gagal dijalankan',
    );
  });

  res.status(202).json({
    incidentId: Number(updated.id),
    channels,
    status: 'queued',
  });
}
