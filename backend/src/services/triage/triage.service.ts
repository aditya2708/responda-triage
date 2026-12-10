import type { Incident } from '../../../generated/client.js';
import { prisma } from '../../db/prisma.js';
import { logger } from '../../lib/logger.js';
import {
  triageResultSchema,
  type TriageResult,
} from '../../schemas/triage.schema.js';
import {
  DeepSeekChatClient,
  hasLlmApiKey,
  type LlmChatClient,
} from '../llm/llm-client.js';
import { fallbackTriage } from './fallback.js';
import { buildInitialMessages, buildRepairMessages } from './prompt.js';

export interface AnalyzeResult {
  result: TriageResult;
  isFallback: boolean;
  fallbackReason?: string;
}

export interface AnalyzeOptions {
  /** Inject client palsu pada test, atau implementasi LLM lain. */
  client?: LlmChatClient;
}

type ParseOutcome =
  | { ok: true; data: TriageResult }
  | { ok: false; error: string };

function extractJsonObject(raw: string): string | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? raw).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');

  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  return candidate.slice(start, end + 1);
}

export function parseTriageResponse(raw: string): ParseOutcome {
  const json = extractJsonObject(raw);
  if (!json) {
    return { ok: false, error: 'Respons tidak mengandung objek JSON' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    return {
      ok: false,
      error: `JSON tidak dapat diparse: ${error instanceof Error ? error.message : 'unknown'}`,
    };
  }

  const validated = triageResultSchema.safeParse(parsed);
  if (!validated.success) {
    return {
      ok: false,
      error: validated.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; '),
    };
  }

  return { ok: true, data: validated.data };
}

export async function analyzeMessage(
  messageText: string,
  options: AnalyzeOptions = {},
): Promise<AnalyzeResult> {
  const injectedClient = options.client;

  if (!injectedClient && !hasLlmApiKey()) {
    return {
      result: fallbackTriage(messageText),
      isFallback: true,
      fallbackReason: 'LLM_API_KEY belum dikonfigurasi',
    };
  }

  const client = injectedClient ?? new DeepSeekChatClient();

  try {
    const firstRaw = await client.complete(buildInitialMessages(messageText));
    const firstParsed = parseTriageResponse(firstRaw);
    if (firstParsed.ok) {
      return { result: firstParsed.data, isFallback: false };
    }

    logger.warn(
      { error: firstParsed.error },
      'Output LLM tidak valid, mencoba repair prompt',
    );

    const repairRaw = await client.complete(
      buildRepairMessages(messageText, firstRaw, firstParsed.error),
    );
    const repairParsed = parseTriageResponse(repairRaw);
    if (repairParsed.ok) {
      return { result: repairParsed.data, isFallback: false };
    }

    logger.warn(
      { error: repairParsed.error },
      'Repair prompt tetap gagal, memakai fallback triage',
    );

    return {
      result: fallbackTriage(messageText),
      isFallback: true,
      fallbackReason: repairParsed.error,
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unknown LLM error';
    logger.warn({ err: error }, 'LLM gagal, memakai fallback triage');

    return {
      result: fallbackTriage(messageText),
      isFallback: true,
      fallbackReason: reason,
    };
  }
}

export async function triageIncident(
  incident: Incident,
  options: AnalyzeOptions = {},
): Promise<AnalyzeResult> {
  const analysis = await analyzeMessage(incident.messageText, options);

  await prisma.incident.update({
    where: { id: incident.id },
    data: {
      category: analysis.result.category,
      sentiment: analysis.result.sentiment,
      urgency: analysis.result.urgency,
      summary: analysis.result.summary,
      aiStatus: 'COMPLETED',
      aiIsFallback: analysis.isFallback,
      lastError: null,
    },
  });

  if (analysis.isFallback) {
    logger.warn(
      { incidentId: incident.id.toString(), reason: analysis.fallbackReason },
      'Triage selesai memakai fallback',
    );
  }

  return analysis;
}
