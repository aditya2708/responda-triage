import type { Metrics } from '../api/types';
import { formatNumber } from '../lib/format';

interface MetricStripProps {
  metrics: Metrics | undefined;
  isLoading: boolean;
}

interface MetricItem {
  label: string;
  value: number | undefined;
  hint: string;
  tone?: 'attention' | 'alert';
}

export function MetricStrip({ metrics, isLoading }: MetricStripProps) {
  const syncFailures =
    (metrics?.syncFailures.notion ?? 0) +
    (metrics?.syncFailures.whatsapp ?? 0);

  const items: MetricItem[] = [
    {
      label: 'Pesan masuk',
      value: metrics?.totalMessages,
      hint: 'Total webhook yang diterima',
    },
    {
      label: 'Prioritas tinggi',
      value: metrics?.highCriticalTickets,
      hint: 'Urgensi tinggi dan kritis',
      tone: (metrics?.highCriticalTickets ?? 0) > 0 ? 'attention' : undefined,
    },
    {
      label: 'Sinkronisasi gagal',
      value: metrics ? syncFailures : undefined,
      hint: 'Notion dan WhatsApp',
      tone: syncFailures > 0 ? 'alert' : undefined,
    },
    {
      label: 'Hasil fallback',
      value: metrics?.aiFallbackCount,
      hint: 'LLM tidak tersedia atau format rusak',
    },
  ];

  return (
    <section className="metrics" aria-label="Ringkasan operasional">
      {items.map((item) => (
        <div
          className={`metric${item.tone ? ` metric--${item.tone}` : ''}`}
          key={item.label}
        >
          <span className="metric__label">{item.label}</span>
          {isLoading || item.value === undefined ? (
            <span className="skeleton skeleton--value" aria-hidden="true" />
          ) : (
            <strong className="metric__value">
              {formatNumber(item.value)}
            </strong>
          )}
          <span className="metric__hint">{item.hint}</span>
        </div>
      ))}
    </section>
  );
}
