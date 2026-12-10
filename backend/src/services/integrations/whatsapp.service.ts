import { env } from '../../config/env.js';
import { ExternalServiceError } from '../../lib/external-service.error.js';

export interface WhatsAppReplyInput {
  phone: string;
  customerName: string;
  messageText: string;
  summary: string | null;
}

export interface WhatsAppService {
  sendAutoReply(input: WhatsAppReplyInput): Promise<{ messageId: string }>;
}

export interface MockWhatsAppOptions {
  /** Jumlah panggilan pertama yang dibuat gagal (simulasi HTTP 500). */
  failFirst?: number;
  latencyMs?: number;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export class MockWhatsAppService implements WhatsAppService {
  private callCount = 0;
  private readonly failFirst: number;
  private readonly latencyMs: number;

  constructor(options: MockWhatsAppOptions = {}) {
    this.failFirst = options.failFirst ?? 0;
    this.latencyMs = options.latencyMs ?? 50;
  }

  async sendAutoReply(
    input: WhatsAppReplyInput,
  ): Promise<{ messageId: string }> {
    this.callCount += 1;

    if (this.latencyMs > 0) {
      await sleep(this.latencyMs);
    }

    if (this.callCount <= this.failFirst) {
      throw new ExternalServiceError(
        `Simulasi WhatsApp gagal mengirim balasan (HTTP 500, call #${this.callCount})`,
        { statusCode: 500 },
      );
    }

    return {
      messageId: `WA-MOCK-${input.phone}-${Date.now()}`,
    };
  }
}

let instance: WhatsAppService | undefined;

export function getWhatsAppService(): WhatsAppService {
  if (!instance) {
    instance = new MockWhatsAppService({
      failFirst: env.MOCK_WHATSAPP_FAIL_FIRST,
      latencyMs: 50,
    });
  }
  return instance;
}

export function resetWhatsAppService(): void {
  instance = undefined;
}
