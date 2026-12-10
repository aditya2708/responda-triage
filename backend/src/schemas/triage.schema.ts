import { z } from 'zod';

const categoryAliases: Record<string, string> = {
  'BUG/TECHNICAL ISSUE': 'BUG_TECHNICAL',
  'BUG/TECHNICAL': 'BUG_TECHNICAL',
  BUG_TECHNICAL: 'BUG_TECHNICAL',
  BUG: 'BUG_TECHNICAL',
  TECHNICAL: 'BUG_TECHNICAL',
  'TECHNICAL ISSUE': 'BUG_TECHNICAL',
  BILLING: 'BILLING',
  'FEATURE REQUEST': 'FEATURE_REQUEST',
  FEATURE_REQUEST: 'FEATURE_REQUEST',
  'GENERAL INQUIRY': 'GENERAL_INQUIRY',
  GENERAL_INQUIRY: 'GENERAL_INQUIRY',
  GENERAL: 'GENERAL_INQUIRY',
};

const normalizeCategory = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  const key = value.trim().toUpperCase().replace(/\s+/g, ' ');
  return categoryAliases[key] ?? key.replace(/[\s-]+/g, '_');
};

const normalizeEnumValue = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
};

const normalizeSummary = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;

  const cleaned = value.replace(/\s+/g, ' ').trim();
  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const twoSentences = sentences.slice(0, 2).join(' ').trim();

  return twoSentences.slice(0, 500);
};

export const triageResultSchema = z.object({
  category: z.preprocess(
    normalizeCategory,
    z.enum(['BUG_TECHNICAL', 'BILLING', 'FEATURE_REQUEST', 'GENERAL_INQUIRY']),
  ),
  sentiment: z.preprocess(
    normalizeEnumValue,
    z.enum(['POSITIVE', 'NEUTRAL', 'NEGATIVE']),
  ),
  urgency: z.preprocess(
    normalizeEnumValue,
    z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  ),
  summary: z.preprocess(
    normalizeSummary,
    z.string().trim().min(1).max(500),
  ),
});

export type TriageResult = z.infer<typeof triageResultSchema>;
