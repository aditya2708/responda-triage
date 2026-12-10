export type Urgency = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type Category =
  | 'BUG_TECHNICAL'
  | 'BILLING'
  | 'FEATURE_REQUEST'
  | 'GENERAL_INQUIRY';
export type Sentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
export type AiStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type SyncStatus = 'SKIPPED' | 'PENDING' | 'SUCCESS' | 'FAILED';
export type SyncStatusFilter = 'failed' | 'success' | 'skipped' | 'pending';

export interface Incident {
  id: number;
  messageId: string;
  senderPhone: string;
  customerName: string;
  messageText: string;
  receivedAt: string;
  category: Category | null;
  categoryLabel: string | null;
  sentiment: Sentiment | null;
  sentimentLabel: string | null;
  urgency: Urgency | null;
  urgencyLabel: string | null;
  summary: string | null;
  aiStatus: AiStatus;
  aiIsFallback: boolean;
  notionStatus: SyncStatus;
  whatsappStatus: SyncStatus;
  notionAttempts: number;
  whatsappAttempts: number;
  lastError: string | null;
  isManualOverride: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface IncidentListResponse {
  data: Incident[];
  meta: IncidentListMeta;
}

export interface Metrics {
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

export interface IncidentFilters {
  page: number;
  limit: number;
  urgency?: Urgency;
  category?: Category;
  syncStatus?: SyncStatusFilter;
  search?: string;
}

export interface UpdateIncidentPayload {
  category?: Category;
  urgency?: Urgency;
}

export interface UpdateIncidentResponse {
  data: Incident;
  syncTriggered: boolean;
}

export interface RetrySyncResponse {
  incidentId: number;
  channels: Array<'NOTION' | 'WHATSAPP'>;
  status: string;
}
