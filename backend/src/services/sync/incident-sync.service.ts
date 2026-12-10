import type { Incident } from '../../../generated/client.js';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { logger } from '../../lib/logger.js';
import {
  RetryExhaustedError,
  withRetry,
  type AttemptRecord,
  type RetryOptions,
} from '../../lib/retry.js';
import {
  getNotionService,
  type NotionService,
} from '../integrations/notion.service.js';
import {
  getWhatsAppService,
  type WhatsAppService,
} from '../integrations/whatsapp.service.js';

export type SyncChannelName = 'NOTION' | 'WHATSAPP';

export interface SyncChannelOutcome {
  channel: SyncChannelName;
  status: 'SUCCESS' | 'FAILED';
  attempts: AttemptRecord[];
  error?: string;
}

export interface SyncDependencies {
  notion?: NotionService;
  whatsapp?: WhatsAppService;
}

export interface SyncIncidentOptions {
  channels?: SyncChannelName[];
  dependencies?: SyncDependencies;
  retryOptions?: Partial<RetryOptions>;
}

export interface SyncIncidentResult {
  outcomes: SyncChannelOutcome[];
}

const ALL_CHANNELS: SyncChannelName[] = ['NOTION', 'WHATSAPP'];

function isHighPriority(urgency: Incident['urgency']): boolean {
  return urgency === 'HIGH' || urgency === 'CRITICAL';
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return 'Unknown error';
}

async function persistAttempts(
  incidentId: bigint,
  channel: SyncChannelName,
  attempts: AttemptRecord[],
): Promise<void> {
  if (attempts.length === 0) {
    return;
  }

  await prisma.syncLog.createMany({
    data: attempts.map((attempt) => ({
      incidentId,
      channel,
      attempt: attempt.attempt,
      status: attempt.success ? 'SUCCESS' : 'FAILED',
      errorMessage: attempt.success ? null : errorMessage(attempt.error),
      durationMs: attempt.durationMs,
    })),
  });
}

async function updateChannelStatus(
  incidentId: bigint,
  channel: SyncChannelName,
  status: 'SUCCESS' | 'FAILED',
  attemptCount: number,
): Promise<void> {
  await prisma.incident.update({
    where: { id: incidentId },
    data:
      channel === 'NOTION'
        ? {
            notionStatus: status,
            notionAttempts: { increment: attemptCount },
          }
        : {
            whatsappStatus: status,
            whatsappAttempts: { increment: attemptCount },
          },
  });
}

async function runChannel(
  incident: Incident,
  channel: SyncChannelName,
  dependencies: SyncDependencies,
  retryOptions: RetryOptions,
): Promise<SyncChannelOutcome> {
  let operation: () => Promise<unknown>;

  if (channel === 'NOTION') {
    const service = dependencies.notion ?? getNotionService();
    operation = () =>
      service.createIncidentTicket({
        incidentId: incident.id,
        customerName: incident.customerName,
        category: incident.category,
        urgency: incident.urgency,
        summary: incident.summary,
        messageText: incident.messageText,
      });
  } else {
    const service = dependencies.whatsapp ?? getWhatsAppService();
    operation = () =>
      service.sendAutoReply({
        phone: incident.senderPhone,
        customerName: incident.customerName,
        messageText: incident.messageText,
        summary: incident.summary,
      });
  }

  try {
    const { attempts } = await withRetry(() => operation(), retryOptions);
    await persistAttempts(incident.id, channel, attempts);
    await updateChannelStatus(incident.id, channel, 'SUCCESS', attempts.length);

    return { channel, status: 'SUCCESS', attempts };
  } catch (error) {
    const attempts =
      error instanceof RetryExhaustedError ? error.attempts : [];

    await persistAttempts(incident.id, channel, attempts);
    await updateChannelStatus(
      incident.id,
      channel,
      'FAILED',
      attempts.length,
    );

    logger.warn(
      {
        incidentId: incident.id.toString(),
        channel,
        attempts: attempts.length,
        err: error,
      },
      'Sinkronisasi channel gagal',
    );

    return {
      channel,
      status: 'FAILED',
      attempts,
      error: errorMessage(error),
    };
  }
}

/**
 * Sinkronisasi insiden ke Notion & WhatsApp (mock).
 * - Tanpa `channels`: hanya berjalan untuk urgensi HIGH/CRITICAL.
 * - Dengan `channels`: dipakai untuk retry manual, apa pun urgensinya.
 */
export async function syncIncident(
  incident: Incident,
  options: SyncIncidentOptions = {},
): Promise<SyncIncidentResult> {
  const requestedChannels =
    options.channels ??
    (isHighPriority(incident.urgency) ? ALL_CHANNELS : []);

  const channels = [...new Set(requestedChannels)];
  if (channels.length === 0) {
    return { outcomes: [] };
  }

  await prisma.incident.update({
    where: { id: incident.id },
    data: {
      ...(channels.includes('NOTION') ? { notionStatus: 'PENDING' } : {}),
      ...(channels.includes('WHATSAPP') ? { whatsappStatus: 'PENDING' } : {}),
    },
  });

  const retryOptions: RetryOptions = {
    maxAttempts: env.RETRY_MAX_ATTEMPTS,
    baseDelayMs: env.RETRY_BASE_DELAY_MS,
    timeoutMs: env.HTTP_TIMEOUT_MS,
    jitterMs: 100,
    ...options.retryOptions,
  };

  const dependencies = options.dependencies ?? {};
  const outcomes = await Promise.all(
    channels.map((channel) =>
      runChannel(incident, channel, dependencies, retryOptions),
    ),
  );

  const finalIncident = await prisma.incident.findUniqueOrThrow({
    where: { id: incident.id },
  });

  const newErrors = outcomes
    .filter((outcome) => outcome.status === 'FAILED')
    .map((outcome) => `${outcome.channel}: ${outcome.error ?? 'unknown error'}`);

  const stillHasFailure =
    finalIncident.notionStatus === 'FAILED' ||
    finalIncident.whatsappStatus === 'FAILED';

  const lastError =
    newErrors.length > 0
      ? newErrors.join('; ')
      : stillHasFailure
        ? finalIncident.lastError
        : null;

  await prisma.incident.update({
    where: { id: incident.id },
    data: { lastError },
  });

  logger.info(
    {
      incidentId: incident.id.toString(),
      outcomes: outcomes.map((outcome) => ({
        channel: outcome.channel,
        status: outcome.status,
        attempts: outcome.attempts.length,
      })),
    },
    'Sinkronisasi insiden selesai',
  );

  return { outcomes };
}
