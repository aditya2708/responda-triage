import type {
  Category,
  Sentiment,
  Urgency,
} from '../../generated/client.js';

export const CATEGORY_LABELS: Record<Category, string> = {
  BUG_TECHNICAL: 'Bug/Technical Issue',
  BILLING: 'Billing',
  FEATURE_REQUEST: 'Feature Request',
  GENERAL_INQUIRY: 'General Inquiry',
};

export const SENTIMENT_LABELS: Record<Sentiment, string> = {
  POSITIVE: 'Positive',
  NEUTRAL: 'Neutral',
  NEGATIVE: 'Negative',
};

export const URGENCY_LABELS: Record<Urgency, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};
