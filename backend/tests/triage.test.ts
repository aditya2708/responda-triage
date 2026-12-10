import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectDatabase,
  disconnectDatabase,
  prisma,
} from '../src/db/prisma.js';
import type {
  ChatMessage,
  LlmChatClient,
} from '../src/services/llm/llm-client.js';
import {
  analyzeMessage,
  parseTriageResponse,
  triageIncident,
} from '../src/services/triage/triage.service.js';

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PREFIX = `TEST-TRIAGE-${RUN_ID}`;

const validResult = {
  category: 'BUG_TECHNICAL',
  sentiment: 'NEGATIVE',
  urgency: 'HIGH',
  summary:
    'Aplikasi force close saat tombol bayar diklik. Tim teknis perlu memeriksa alur pembayaran.',
};

const validJson = JSON.stringify(validResult);

interface FakeClient extends LlmChatClient {
  calls: ChatMessage[][];
}

function createFakeClient(responses: string[]): FakeClient {
  const calls: ChatMessage[][] = [];
  let index = 0;

  return {
    calls,
    async complete(messages: ChatMessage[]): Promise<string> {
      calls.push(messages);
      const response = responses[index] ?? responses[responses.length - 1];
      index += 1;

      if (response === undefined) {
        throw new Error('Tidak ada respons fake yang dikonfigurasi');
      }
      if (response.startsWith('THROW:')) {
        throw new Error(response.slice('THROW:'.length));
      }

      return response;
    },
  };
}

async function createTestIncident(
  suffix: string,
  messageText: string,
): Promise<{ id: bigint }> {
  return prisma.incident.create({
    data: {
      messageId: `${PREFIX}-${suffix}`,
      senderPhone: '+6281234567890',
      customerName: 'Budi Santoso',
      messageText,
      receivedAt: new Date('2026-11-30T10:00:00Z'),
    },
    select: { id: true },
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

describe('parseTriageResponse', () => {
  it('mem-parse JSON valid dan menormalkan label kategori dari LLM', () => {
    const raw = JSON.stringify({
      category: 'Bug/Technical Issue',
      sentiment: 'negative',
      urgency: 'High',
      summary:
        'Aplikasi crash saat pembayaran. Perlu pengecekan tim teknis segera. Kalimat ketiga harus dibuang.',
    });

    const parsed = parseTriageResponse(raw);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.data.category).toBe('BUG_TECHNICAL');
    expect(parsed.data.sentiment).toBe('NEGATIVE');
    expect(parsed.data.urgency).toBe('HIGH');
    expect(parsed.data.summary).not.toContain('Kalimat ketiga');
  });

  it('mem-parse JSON yang dibungkus code fence', () => {
    const raw = '```json\n' + validJson + '\n```';
    const parsed = parseTriageResponse(raw);

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.category).toBe('BUG_TECHNICAL');
    }
  });
});

describe('analyzeMessage', () => {
  it('memakai hasil LLM valid tanpa fallback', async () => {
    const client = createFakeClient([validJson]);

    const analysis = await analyzeMessage('Aplikasi force close saat bayar', {
      client,
    });

    expect(analysis.isFallback).toBe(false);
    expect(analysis.result.category).toBe('BUG_TECHNICAL');
    expect(analysis.result.urgency).toBe('HIGH');
    expect(client.calls).toHaveLength(1);
  });

  it('melakukan satu repair prompt jika respons pertama tidak valid', async () => {
    const client = createFakeClient(['bukan json sama sekali', validJson]);

    const analysis = await analyzeMessage('Aplikasi force close saat bayar', {
      client,
    });

    expect(analysis.isFallback).toBe(false);
    expect(analysis.result.category).toBe('BUG_TECHNICAL');
    expect(client.calls).toHaveLength(2);
  });

  it('memakai fallback deterministik jika dua respons LLM tetap tidak valid', async () => {
    const client = createFakeClient(['{rusak', 'masih rusak']);

    const analysis = await analyzeMessage(
      'Aplikasi selalu force close saat saya klik tombol bayar!',
      { client },
    );

    expect(analysis.isFallback).toBe(true);
    expect(analysis.result.category).toBe('BUG_TECHNICAL');
    expect(analysis.result.sentiment).toBe('NEGATIVE');
    expect(analysis.result.urgency).toBe('HIGH');
    expect(analysis.result.summary.length).toBeGreaterThan(0);
    expect(client.calls).toHaveLength(2);
  });

  it('memakai fallback saat LLM timeout/error', async () => {
    const client = createFakeClient(['THROW:Request timed out']);

    const analysis = await analyzeMessage('Saya mau tanya jam operasional', {
      client,
    });

    expect(analysis.isFallback).toBe(true);
    expect(analysis.fallbackReason).toContain('timed out');
    expect(analysis.result.category).toBe('GENERAL_INQUIRY');
    expect(client.calls).toHaveLength(1);
  });
});

describe('triageIncident', () => {
  it('menyimpan hasil LLM ke database dengan status COMPLETED', async () => {
    const incident = await createTestIncident(
      'persist-llm',
      'Aplikasi force close saat bayar',
    );
    const client = createFakeClient([validJson]);

    const fullIncident = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });
    await triageIncident(fullIncident, { client });

    const saved = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });

    expect(saved.aiStatus).toBe('COMPLETED');
    expect(saved.aiIsFallback).toBe(false);
    expect(saved.category).toBe('BUG_TECHNICAL');
    expect(saved.sentiment).toBe('NEGATIVE');
    expect(saved.urgency).toBe('HIGH');
    expect(saved.summary).toBe(validResult.summary);
  });

  it('menandai aiIsFallback saat LLM tidak dapat dipakai', async () => {
    const incident = await createTestIncident(
      'persist-fallback',
      'Saya kecewa, aplikasi error terus dan tidak bisa dibuka',
    );
    const client = createFakeClient(['THROW:503 Service Unavailable']);

    const fullIncident = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });
    await triageIncident(fullIncident, { client });

    const saved = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });

    expect(saved.aiStatus).toBe('COMPLETED');
    expect(saved.aiIsFallback).toBe(true);
    expect(saved.category).toBe('BUG_TECHNICAL');
    expect(saved.urgency).toBe('HIGH');
  });
});
