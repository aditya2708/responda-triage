import {
  Check,
  Clock3,
  Loader2,
  Minus,
  X,
} from 'lucide-react';
import type {
  AiStatus,
  Category,
  Sentiment,
  SyncStatus,
  Urgency,
} from '../api/types';
import {
  SENTIMENT_LABELS,
  SYNC_STATUS_LABELS,
  URGENCY_LABELS,
} from '../lib/constants';

interface CategoryBadgeProps {
  category: Category | null;
  label: string | null;
  isFallback: boolean;
  isManualOverride: boolean;
}

export function CategoryBadge({
  category,
  label,
  isFallback,
  isManualOverride,
}: CategoryBadgeProps) {
  if (!category) {
    return (
      <span className="category-badge category-badge--empty">
        <span className="category-badge__dot" />
        Belum dianalisis
      </span>
    );
  }

  return (
    <span className="category-badge" data-category={category}>
      <span className="category-badge__dot" />
      {label}
      {isManualOverride ? <span className="tag">manual</span> : null}
      {isFallback ? (
        <span className="tag tag--fallback">fallback</span>
      ) : null}
    </span>
  );
}

export function UrgencyBadge({ urgency }: { urgency: Urgency | null }) {
  if (!urgency) {
    return <span className="urgency urgency--empty">—</span>;
  }

  return (
    <span className={`urgency urgency--${urgency.toLowerCase()}`}>
      {URGENCY_LABELS[urgency]}
    </span>
  );
}

export function SentimentLabel({
  sentiment,
}: {
  sentiment: Sentiment | null;
}) {
  if (!sentiment) {
    return null;
  }

  return (
    <span
      className={`sentiment sentiment--${sentiment.toLowerCase()}`}
    >
      <span className="sentiment__dot" />
      {SENTIMENT_LABELS[sentiment]}
    </span>
  );
}

interface SyncStatusPillProps {
  channel: string;
  status: SyncStatus;
  attempts: number;
}

export function SyncStatusPill({
  channel,
  status,
  attempts,
}: SyncStatusPillProps) {
  const icon =
    status === 'SUCCESS' ? (
      <Check size={11} aria-hidden="true" />
    ) : status === 'FAILED' ? (
      <X size={11} aria-hidden="true" />
    ) : status === 'PENDING' ? (
      <Clock3 size={11} aria-hidden="true" />
    ) : (
      <Minus size={11} aria-hidden="true" />
    );

  const attemptText =
    attempts > 0 ? ` · ${attempts} percobaan` : '';

  return (
    <span
      className={`sync-pill sync-pill--${status.toLowerCase()}`}
      title={`${channel}: ${SYNC_STATUS_LABELS[status]}${attemptText}`}
    >
      {icon}
      <span className="sync-pill__channel">{channel}</span>
      <span className="sync-pill__status">
        {SYNC_STATUS_LABELS[status]}
      </span>
    </span>
  );
}

export function AiState({ status }: { status: AiStatus }) {
  if (status === 'PENDING' || status === 'PROCESSING') {
    return (
      <span className="ai-state">
        <Loader2 size={11} className="spin" aria-hidden="true" />
        Menganalisis
      </span>
    );
  }

  if (status === 'FAILED') {
    return (
      <span className="ai-state ai-state--failed">
        <X size={11} aria-hidden="true" />
        Analisis gagal
      </span>
    );
  }

  return null;
}
