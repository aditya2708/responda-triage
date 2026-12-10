import type { Metrics, Urgency } from '../api/types';
import {
  URGENCY_COLORS,
  URGENCY_LABELS,
  URGENCY_ORDER,
} from '../lib/constants';
import { formatNumber } from '../lib/format';

// Backend mengirim key metrik dalam label Inggris (Low/Medium/High/Critical).
const METRIC_KEYS: Record<Urgency, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

interface PriorityRailProps {
  metrics: Metrics | undefined;
  isLoading: boolean;
  selectedUrgency: Urgency | 'ALL';
  onSelectUrgency: (value: Urgency | 'ALL') => void;
  syncFilterActive: boolean;
  onToggleSyncFailures: () => void;
}

export function PriorityRail({
  metrics,
  isLoading,
  selectedUrgency,
  onSelectUrgency,
  syncFilterActive,
  onToggleSyncFailures,
}: PriorityRailProps) {
  const totalFailures =
    (metrics?.syncFailures.notion ?? 0) +
    (metrics?.syncFailures.whatsapp ?? 0);

  return (
    <aside className="rail" aria-label="Filter prioritas">
      <h2 className="rail__title">Prioritas</h2>

      <button
        type="button"
        className="rail__item"
        aria-pressed={selectedUrgency === 'ALL'}
        onClick={() => onSelectUrgency('ALL')}
      >
        <span
          className="rail__dot"
          style={{ backgroundColor: '#10243e' }}
        />
        Semua pesan
        <span className="rail__count">
          {isLoading || !metrics ? '—' : formatNumber(metrics.totalMessages)}
        </span>
      </button>

      {URGENCY_ORDER.map((urgency) => (
        <button
          type="button"
          className="rail__item"
          key={urgency}
          aria-pressed={selectedUrgency === urgency}
          onClick={() => onSelectUrgency(urgency)}
        >
          <span
            className="rail__dot"
            style={{ backgroundColor: URGENCY_COLORS[urgency] }}
          />
          {URGENCY_LABELS[urgency]}
          <span className="rail__count">
            {isLoading || !metrics
              ? '—'
              : formatNumber(
                  metrics.byUrgency[METRIC_KEYS[urgency]] ?? 0,
                )}
          </span>
        </button>
      ))}

      <div className="rail__divider" />

      <h2 className="rail__subtitle">Status sinkron</h2>
      <div className="sync-summary">
        <button
          type="button"
          className={`sync-summary__button${syncFilterActive ? ' is-active' : ''}`}
          aria-pressed={syncFilterActive}
          onClick={onToggleSyncFailures}
        >
          <span>Gagal sinkron</span>
          <strong className={totalFailures > 0 ? 'sync-summary__bad' : ''}>
            {isLoading || !metrics ? '—' : formatNumber(totalFailures)}
          </strong>
        </button>
        <div className="sync-summary__row">
          <span>Notion</span>
          <span>
            {isLoading || !metrics
              ? '—'
              : formatNumber(metrics.syncFailures.notion)}
          </span>
        </div>
        <div className="sync-summary__row">
          <span>WhatsApp</span>
          <span>
            {isLoading || !metrics
              ? '—'
              : formatNumber(metrics.syncFailures.whatsapp)}
          </span>
        </div>
      </div>

      <p className="rail__note">
        Data diperbarui otomatis setiap 10 detik. Klik prioritas untuk
        menyaring log.
      </p>
    </aside>
  );
}
