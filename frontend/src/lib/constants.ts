import type {
  Category,
  Sentiment,
  SyncStatus,
  Urgency,
} from '../api/types';

export const PAGE_SIZE = 20;

export const URGENCY_ORDER: Urgency[] = [
  'CRITICAL',
  'HIGH',
  'MEDIUM',
  'LOW',
];

export const URGENCY_LABELS: Record<Urgency, string> = {
  LOW: 'Rendah',
  MEDIUM: 'Sedang',
  HIGH: 'Tinggi',
  CRITICAL: 'Kritis',
};

export const URGENCY_COLORS: Record<Urgency, string> = {
  LOW: '#0f9d76',
  MEDIUM: '#b7791f',
  HIGH: '#d9480f',
  CRITICAL: '#c92a2a',
};

export const CATEGORY_ORDER: Category[] = [
  'BUG_TECHNICAL',
  'BILLING',
  'FEATURE_REQUEST',
  'GENERAL_INQUIRY',
];

export const CATEGORY_LABELS: Record<Category, string> = {
  BUG_TECHNICAL: 'Bug/Technical Issue',
  BILLING: 'Billing',
  FEATURE_REQUEST: 'Feature Request',
  GENERAL_INQUIRY: 'General Inquiry',
};

export const CATEGORY_COLORS: Record<Category, string> = {
  BUG_TECHNICAL: '#c92a2a',
  BILLING: '#2f5bff',
  FEATURE_REQUEST: '#6f4bff',
  GENERAL_INQUIRY: '#5c6b82',
};

export const SENTIMENT_LABELS: Record<Sentiment, string> = {
  POSITIVE: 'Positif',
  NEUTRAL: 'Netral',
  NEGATIVE: 'Negatif',
};

export const SYNC_STATUS_LABELS: Record<SyncStatus, string> = {
  SKIPPED: 'Dilewati',
  PENDING: 'Menunggu',
  SUCCESS: 'Sukses',
  FAILED: 'Gagal',
};

export const SYNC_FILTER_LABELS = {
  ALL: 'Semua status sinkron',
  failed: 'Ada yang gagal',
  success: 'Sukses',
  pending: 'Menunggu',
  skipped: 'Dilewati',
} as const;
