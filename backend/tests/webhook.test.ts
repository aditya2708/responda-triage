import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import {
  connectDatabase,
  disconnectDatabase,
  prisma,
} from '../src/db/prisma.js';

// Worker tidak perlu berjalan selama test webhook — kita hanya menguji kontrak HTTP + persistensi.
vi.mock('../src/services/triage/worker.js', () => ({
  notifyTriageWorker: vi.fn(),
  startTriageWorker: vi.fn(),
  stopTriageWorker: vi.fn(),
}));

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PREFIX = `TEST-WH-${RUN_ID}`;
const app = createApp();

function buildPayload(
  suffix: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    message_id: `${PREFIX}-${suffix}`,
    sender_phone: '+6281234567890',
    customer_name: 'Budi Santoso',
    message_text:
      'Aplikasi selalu force close saat saya klik tombol bayar!',
    timestamp: '2026-11-30T10:00:00Z',
    ...overrides,
  };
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

describe('POST /api/webhooks/incoming-message', () => {
  it('menerima payload valid, membalas 202, dan menyimpan incident PENDING', async () => {
    const payload = buildPayload('valid');

    const response = await request(app)
      .post('/api/webhooks/incoming-message')
      .send(payload);

    expect(response.status).toBe(202);
    expect(response.body).toMatchObject({
      status: 'accepted',
      messageId: payload.message_id,
    });

    const saved = await prisma.incident.findUnique({
      where: { messageId: payload.message_id as string },
    });

    expect(saved).not.toBeNull();
    expect(saved?.aiStatus).toBe('PENDING');
    expect(saved?.senderPhone).toBe(payload.sender_phone);
    expect(saved?.customerName).toBe(payload.customer_name);
  });

  it('menolak payload tanpa field wajib dengan 422', async () => {
    const response = await request(app)
      .post('/api/webhooks/incoming-message')
      .send({ message_id: `${PREFIX}-invalid` });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.length).toBeGreaterThan(0);
  });

  it('menolak timestamp yang bukan ISO-8601 dengan 422', async () => {
    const payload = buildPayload('bad-timestamp', {
      timestamp: '30-11-2026 10:00',
    });

    const response = await request(app)
      .post('/api/webhooks/incoming-message')
      .send(payload);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('menolak body JSON yang rusak dengan 400', async () => {
    const response = await request(app)
      .post('/api/webhooks/incoming-message')
      .set('Content-Type', 'application/json')
      .send('{"message_id":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });

  it('mengembalikan 200 duplicate dan tidak membuat baris baru untuk message_id sama', async () => {
    const payload = buildPayload('duplicate');

    const first = await request(app)
      .post('/api/webhooks/incoming-message')
      .send(payload);
    const second = await request(app)
      .post('/api/webhooks/incoming-message')
      .send(payload);

    expect(first.status).toBe(202);
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({
      status: 'duplicate',
      duplicate: true,
      messageId: payload.message_id,
    });

    const count = await prisma.incident.count({
      where: { messageId: payload.message_id as string },
    });
    expect(count).toBe(1);
  });
});
