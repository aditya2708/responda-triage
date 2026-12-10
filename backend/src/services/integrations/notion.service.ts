import { env } from '../../config/env.js';
import { ExternalServiceError } from '../../lib/external-service.error.js';

export interface NotionTicketInput {
  incidentId: bigint;
  customerName: string;
  category: string | null;
  urgency: string | null;
  summary: string | null;
  messageText: string;
}

export interface NotionService {
  createIncidentTicket(input: NotionTicketInput): Promise<{ externalId: string }>;
}

export interface MockNotionOptions {
  /** Jumlah panggilan pertama yang dibuat gagal (simulasi HTTP 500). */
  failFirst?: number;
  latencyMs?: number;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export class MockNotionService implements NotionService {
  private callCount = 0;
  private readonly failFirst: number;
  private readonly latencyMs: number;

  constructor(options: MockNotionOptions = {}) {
    this.failFirst = options.failFirst ?? 0;
    this.latencyMs = options.latencyMs ?? 50;
  }

  async createIncidentTicket(
    input: NotionTicketInput,
  ): Promise<{ externalId: string }> {
    this.callCount += 1;

    if (this.latencyMs > 0) {
      await sleep(this.latencyMs);
    }

    if (this.callCount <= this.failFirst) {
      throw new ExternalServiceError(
        `Simulasi Notion gagal membuat tiket (HTTP 500, call #${this.callCount})`,
        { statusCode: 500 },
      );
    }

    return {
      externalId: `NOTION-MOCK-${input.incidentId.toString()}-${Date.now()}`,
    };
  }
}

let instance: NotionService | undefined;

export function getNotionService(): NotionService {
  if (!instance) {
    instance = new MockNotionService({
      failFirst: env.MOCK_NOTION_FAIL_FIRST,
      latencyMs: 50,
    });
  }
  return instance;
}

export function resetNotionService(): void {
  instance = undefined;
}
