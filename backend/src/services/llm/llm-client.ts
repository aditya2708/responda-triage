import OpenAI from 'openai';
import { env } from '../../config/env.js';

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface LlmChatClient {
  complete(messages: ChatMessage[]): Promise<string>;
}

export function hasLlmApiKey(): boolean {
  const key = env.LLM_API_KEY?.trim();
  return Boolean(key && !key.startsWith('sk-xxxxxxxx'));
}

export class DeepSeekChatClient implements LlmChatClient {
  private readonly client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      apiKey: env.LLM_API_KEY ?? 'missing-api-key',
      baseURL: env.LLM_BASE_URL,
      timeout: env.LLM_TIMEOUT_MS,
      maxRetries: 1,
    });
  }

  async complete(messages: ChatMessage[]): Promise<string> {
    const completion = await this.client.chat.completions.create({
      model: env.LLM_MODEL,
      messages,
      temperature: 0.2,
      max_tokens: 500,
      response_format: { type: 'json_object' },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content || content.trim() === '') {
      throw new Error('LLM mengembalikan respons kosong');
    }

    return content;
  }
}
