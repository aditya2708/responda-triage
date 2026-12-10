import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  Incident,
  Prisma,
} from '../generated/client.js';
import {
  connectDatabase,
  disconnectDatabase,
  prisma,
} from '../src/db/prisma.js';
import { MockNotionService } from '../src/services/integrations/notion.service.js';
import { MockWhatsAppService } from '../src/services/integrations/whatsapp.service.js';
import { syncIncident } from '../src/services/sync/incident-sync.service.js';

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PREFIX = `TEST-SYNC-${RUN_ID}`;

const fastRetry = {
  maxAttempts: 3,
  baseDelayMs: 1,
  timeoutMs: 1000,
  jitterMs: 0,
};

async function createIncident(
  suffix: string,
  overrides: Partial<Prisma.IncidentUncheckedCreateInput> = {},
): Promise<Incident> {
  return prisma.incident.create({
    data: {
      messageId: `${PREFIX}-${suffix}`,
      senderPhone: '+6281234567890',
      customerName: 'Sync Test',
      messageText: 'Aplikasi force close saat saya klik tombol bayar!',
      receivedAt: new Date('2026-11-30T10:00:00Z'),
      category: 'BUG_TECHNICAL',
      sentiment: 'NEGATIVE',
      urgency: 'HIGH',
      summary: 'Aplikasi force close saat pembayaran. Perlu pengecekan teknis.',
      aiStatus: 'COMPLETED',
      ...overrides,
    },
  });
}

beforeAll(async () => {
  await connectDatabase(3, 500);
});

afterAll(async () => {
  await prisma.incident.deleteMany({
    where: { messageId: { startsWith: PREFIX } },
  });
  await disconnectDatabase();
});

describe('syncIncident', () => {
  it('retry Notion 2x gagal lalu sukses: 3 attempt, status SUCCESS, audit log lengkap', async () => {
    const incident = await createIncident('retry-success');
    const notion = new MockNotionService({ failFirst: 2, latencyMs: 0 });
    const whatsapp = new MockWhatsAppService({ failFirst: 0, latencyMs: 0 });

    const result = await syncIncident(incident, {
      dependencies: { notion, whatsapp },
      retryOptions: fastRetry,
    });

    const notionOutcome = result.outcomes.find(
      (outcome) => outcome.channel === 'NOTION',
    );
    const whatsappOutcome = result.outcomes.find(
      (outcome) => outcome.channel === 'WHATSAPP',
    );

    expect(notionOutcome?.status).toBe('SUCCESS');
    expect(notionOutcome?.attempts).toHaveLength(3);
    expect(whatsappOutcome?.status).toBe('SUCCESS');
    expect(whatsappOutcome?.attempts).toHaveLength(1);

    const saved = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });
    expect(saved.notionStatus).toBe('SUCCESS');
    expect(saved.whatsappStatus).toBe('SUCCESS');
    expect(saved.notionAttempts).toBe(3);
    expect(saved.whatsappAttempts).toBe(1);

    const logs = await prisma.syncLog.findMany({
      where: { incidentId: incident.id, channel: 'NOTION' },
      orderBy: { attempt: 'asc' },
    });
    expect(logs.map((log) => log.status)).toEqual([
      'FAILED',
      'FAILED',
      'SUCCESS',
    ]);
    expect(logs[0]?.errorMessage).toContain('Simulasi Notion gagal');
  });

  it('gagal total setelah 3 attempt, lalu retry manual berhasil', async () => {
    const incident = await createIncident('retry-exhausted');
    const failingNotion = new MockNotionService({
      failFirst: 99,
      latencyMs: 0,
    });
    const whatsapp = new MockWhatsAppService({ failFirst: 0, latencyMs: 0 });

    const first = await syncIncident(incident, {
      dependencies: { notion: failingNotion, whatsapp },
      retryOptions: fastRetry,
    });

    expect(
      first.outcomes.find((outcome) => outcome.channel === 'NOTION')?.status,
    ).toBe('FAILED');

    const failed = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });
    expect(failed.notionStatus).toBe('FAILED');
    expect(failed.notionAttempts).toBe(3);
    expect(failed.lastError).toContain('Notion');

    const retry = await syncIncident(failed, {
      channels: ['NOTION'],
      dependencies: {
        notion: new MockNotionService({ failFirst: 0, latencyMs: 0 }),
      },
      retryOptions: fastRetry,
    });

    expect(retry.outcomes[0]?.status).toBe('SUCCESS');

    const recovered = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });
    expect(recovered.notionStatus).toBe('SUCCESS');
    expect(recovered.notionAttempts).toBe(4);
    expect(recovered.lastError).toBeNull();

    const totalLogs = await prisma.syncLog.count({
      where: { incidentId: incident.id, channel: 'NOTION' },
    });
    expect(totalLogs).toBe(4);
  });

  it('tidak memicu sync untuk urgensi LOW', async () => {
    const incident = await createIncident('low-urgency', {
      urgency: 'LOW',
    });

    const result = await syncIncident(incident, {
      retryOptions: fastRetry,
    });

    expect(result.outcomes).toHaveLength(0);

    const saved = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });
    expect(saved.notionStatus).toBe('SKIPPED');
    expect(saved.whatsappStatus).toBe('SKIPPED');

    const logs = await prisma.syncLog.count({
      where: { incidentId: incident.id },
    });
    expect(logs).toBe(0);
  });
});
