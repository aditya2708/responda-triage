import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  Incident,
  Prisma,
} from '../generated/client.js';
import { createApp } from '../src/app.js';
import {
  connectDatabase,
  disconnectDatabase,
  prisma,
} from '../src/db/prisma.js';

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PREFIX = `TEST-DASH-${RUN_ID}`;
const app = createApp();

async function createIncident(
  suffix: string,
  overrides: Partial<Prisma.IncidentUncheckedCreateInput> = {},
): Promise<Incident> {
  return prisma.incident.create({
    data: {
      messageId: `${PREFIX}-${suffix}`,
      senderPhone: '+6281234567890',
      customerName: `Dashboard ${suffix}`,
      messageText: `Pesan test dashboard ${suffix}`,
      receivedAt: new Date('2026-11-30T10:00:00Z'),
      category: 'BUG_TECHNICAL',
      sentiment: 'NEGATIVE',
      urgency: 'HIGH',
      summary: 'Ringkasan test dashboard. Perlu tindak lanjut.',
      aiStatus: 'COMPLETED',
      ...overrides,
    },
  });
}

async function waitFor(
  predicate: () => Promise<boolean>,
  timeoutMs = 5000,
): Promise<void> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error('Timeout menunggu kondisi terpenuhi');
}

let highBug: Incident;
let lowBilling: Incident;
let failedCritical: Incident;
let mediumFeature: Incident;

beforeAll(async () => {
  await connectDatabase(3, 500);

  highBug = await createIncident('high-bug', {
    urgency: 'HIGH',
    category: 'BUG_TECHNICAL',
    notionStatus: 'SUCCESS',
    whatsappStatus: 'SUCCESS',
  });

  lowBilling = await createIncident('low-billing', {
    urgency: 'LOW',
    category: 'BILLING',
    sentiment: 'NEUTRAL',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
  });

  failedCritical = await createIncident('failed-critical', {
    urgency: 'CRITICAL',
    category: 'BILLING',
    notionStatus: 'FAILED',
    whatsappStatus: 'SUCCESS',
    lastError: 'NOTION: Simulasi gagal',
  });

  mediumFeature = await createIncident('medium-feature', {
    urgency: 'MEDIUM',
    category: 'FEATURE_REQUEST',
    sentiment: 'POSITIVE',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
  });
});

afterAll(async () => {
  await prisma.incident.deleteMany({
    where: { messageId: { startsWith: PREFIX } },
  });
  await disconnectDatabase();
});

describe('GET /api/incidents', () => {
  it('memfilter berdasarkan urgensi dan search', async () => {
    const response = await request(app)
      .get('/api/incidents')
      .query({ urgency: 'HIGH', search: PREFIX });

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].messageId).toBe(highBug.messageId);
    expect(response.body.data[0].urgencyLabel).toBe('High');
  });

  it('mendukung pagination', async () => {
    const response = await request(app)
      .get('/api/incidents')
      .query({ page: 1, limit: 2, search: PREFIX });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.meta).toMatchObject({
      page: 1,
      limit: 2,
      total: 4,
      totalPages: 2,
    });
  });

  it('memfilter syncStatus=failed', async () => {
    const response = await request(app)
      .get('/api/incidents')
      .query({ syncStatus: 'failed', search: PREFIX });

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].messageId).toBe(failedCritical.messageId);
  });
});

describe('GET /api/incidents/:id', () => {
  it('mengembalikan detail incident', async () => {
    const response = await request(app).get(
      `/api/incidents/${mediumFeature.id.toString()}`,
    );

    expect(response.status).toBe(200);
    expect(response.body.data.messageId).toBe(mediumFeature.messageId);
    expect(response.body.data.categoryLabel).toBe('Feature Request');
  });

  it('mengembalikan 404 untuk ID yang tidak ada', async () => {
    const response = await request(app).get('/api/incidents/999999999');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('INCIDENT_NOT_FOUND');
  });
});

describe('GET /api/metrics', () => {
  it('menghitung metrik sesuai isi database', async () => {
    const [
      totalMessages,
      highCriticalTickets,
      bugCount,
      criticalCount,
      notionFailed,
    ] = await Promise.all([
      prisma.incident.count(),
      prisma.incident.count({
        where: { urgency: { in: ['HIGH', 'CRITICAL'] } },
      }),
      prisma.incident.count({ where: { category: 'BUG_TECHNICAL' } }),
      prisma.incident.count({ where: { urgency: 'CRITICAL' } }),
      prisma.incident.count({ where: { notionStatus: 'FAILED' } }),
    ]);

    const response = await request(app).get('/api/metrics');

    expect(response.status).toBe(200);
    expect(response.body.totalMessages).toBe(totalMessages);
    expect(response.body.highCriticalTickets).toBe(highCriticalTickets);
    expect(response.body.byCategory['Bug/Technical Issue']).toBe(bugCount);
    expect(response.body.byUrgency.Critical).toBe(criticalCount);
    expect(response.body.syncFailures.notion).toBe(notionFailed);
  });
});

describe('PATCH /api/incidents/:id/category', () => {
  it('menyimpan override kategori dan menandai isManualOverride', async () => {
    const response = await request(app)
      .patch(`/api/incidents/${lowBilling.id.toString()}/category`)
      .send({ category: 'FEATURE_REQUEST' });

    expect(response.status).toBe(200);
    expect(response.body.syncTriggered).toBe(false);
    expect(response.body.data.category).toBe('FEATURE_REQUEST');
    expect(response.body.data.isManualOverride).toBe(true);

    const saved = await prisma.incident.findUniqueOrThrow({
      where: { id: lowBilling.id },
    });
    expect(saved.category).toBe('FEATURE_REQUEST');
    expect(saved.isManualOverride).toBe(true);
    expect(saved.notionStatus).toBe('SKIPPED');
  });
});

describe('POST /api/incidents/:id/retry-sync', () => {
  it('mengantrekan retry untuk channel FAILED lalu berhasil', async () => {
    const response = await request(app)
      .post(`/api/incidents/${failedCritical.id.toString()}/retry-sync`)
      .send({});

    expect(response.status).toBe(202);
    expect(response.body.status).toBe('queued');
    expect(response.body.channels).toContain('NOTION');

    await waitFor(async () => {
      const saved = await prisma.incident.findUnique({
        where: { id: failedCritical.id },
      });
      return saved?.notionStatus === 'SUCCESS';
    });

    const saved = await prisma.incident.findUniqueOrThrow({
      where: { id: failedCritical.id },
    });
    expect(saved.notionStatus).toBe('SUCCESS');
    expect(saved.whatsappStatus).toBe('SUCCESS');

    const successLogs = await prisma.syncLog.count({
      where: {
        incidentId: failedCritical.id,
        channel: 'NOTION',
        status: 'SUCCESS',
      },
    });
    expect(successLogs).toBeGreaterThan(0);
  });

  it('menolak retry jika tidak ada channel FAILED/PENDING', async () => {
    const response = await request(app)
      .post(`/api/incidents/${highBug.id.toString()}/retry-sync`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('NO_SYNC_TO_RETRY');
  });
});
