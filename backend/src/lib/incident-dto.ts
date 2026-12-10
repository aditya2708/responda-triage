import type { Incident } from '../../generated/client.js';
import {
  CATEGORY_LABELS,
  SENTIMENT_LABELS,
  URGENCY_LABELS,
} from './labels.js';

export function toIncidentDto(incident: Incident) {
  return {
    id: Number(incident.id),
    messageId: incident.messageId,
    senderPhone: incident.senderPhone,
    customerName: incident.customerName,
    messageText: incident.messageText,
    receivedAt: incident.receivedAt.toISOString(),
    category: incident.category,
    categoryLabel: incident.category
      ? CATEGORY_LABELS[incident.category]
      : null,
    sentiment: incident.sentiment,
    sentimentLabel: incident.sentiment
      ? SENTIMENT_LABELS[incident.sentiment]
      : null,
    urgency: incident.urgency,
    urgencyLabel: incident.urgency
      ? URGENCY_LABELS[incident.urgency]
      : null,
    summary: incident.summary,
    aiStatus: incident.aiStatus,
    aiIsFallback: incident.aiIsFallback,
    notionStatus: incident.notionStatus,
    whatsappStatus: incident.whatsappStatus,
    notionAttempts: incident.notionAttempts,
    whatsappAttempts: incident.whatsappAttempts,
    lastError: incident.lastError,
    isManualOverride: incident.isManualOverride,
    createdAt: incident.createdAt.toISOString(),
    updatedAt: incident.updatedAt.toISOString(),
  };
}

export type IncidentDto = ReturnType<typeof toIncidentDto>;
