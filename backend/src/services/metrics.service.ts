import type { Category, Urgency } from '../../generated/client.js';
import { prisma } from '../db/prisma.js';
import { CATEGORY_LABELS, URGENCY_LABELS } from '../lib/labels.js';

export interface MetricsResponse {
  totalMessages: number;
  highCriticalTickets: number;
  aiFallbackCount: number;
  byCategory: Record<string, number>;
  byUrgency: Record<string, number>;
  syncFailures: {
    notion: number;
    whatsapp: number;
  };
}

export async function buildMetrics(): Promise<MetricsResponse> {
  const categories = Object.keys(CATEGORY_LABELS) as Category[];
  const urgencies = Object.keys(URGENCY_LABELS) as Urgency[];

  const [
    totalMessages,
    highCriticalTickets,
    aiFallbackCount,
    notionFailed,
    whatsappFailed,
    categoryCounts,
    urgencyCounts,
  ] = await Promise.all([
    prisma.incident.count(),
    prisma.incident.count({
      where: { urgency: { in: ['HIGH', 'CRITICAL'] } },
    }),
    prisma.incident.count({ where: { aiIsFallback: true } }),
    prisma.incident.count({ where: { notionStatus: 'FAILED' } }),
    prisma.incident.count({ where: { whatsappStatus: 'FAILED' } }),
    Promise.all(
      categories.map((category) =>
        prisma.incident.count({ where: { category } }),
      ),
    ),
    Promise.all(
      urgencies.map((urgency) => prisma.incident.count({ where: { urgency } })),
    ),
  ]);

  return {
    totalMessages,
    highCriticalTickets,
    aiFallbackCount,
    byCategory: Object.fromEntries(
      categories.map((category, index) => [
        CATEGORY_LABELS[category],
        categoryCounts[index] ?? 0,
      ]),
    ),
    byUrgency: Object.fromEntries(
      urgencies.map((urgency, index) => [
        URGENCY_LABELS[urgency],
        urgencyCounts[index] ?? 0,
      ]),
    ),
    syncFailures: {
      notion: notionFailed,
      whatsapp: whatsappFailed,
    },
  };
}
