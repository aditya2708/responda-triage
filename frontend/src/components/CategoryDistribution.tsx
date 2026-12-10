import type { Metrics } from '../api/types';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
} from '../lib/constants';
import { formatNumber } from '../lib/format';

interface CategoryDistributionProps {
  metrics: Metrics | undefined;
  isLoading: boolean;
}

export function CategoryDistribution({
  metrics,
  isLoading,
}: CategoryDistributionProps) {
  const categories = CATEGORY_ORDER.map((code) => ({
    code,
    label: CATEGORY_LABELS[code],
    color: CATEGORY_COLORS[code],
    count: metrics?.byCategory[CATEGORY_LABELS[code]] ?? 0,
  }));

  const total = categories.reduce((sum, item) => sum + item.count, 0);

  return (
    <section className="distribution" aria-label="Sebaran kategori">
      <header className="section-head">
        <div>
          <h2>Sebaran kategori</h2>
          <p>
            {isLoading
              ? 'Menghitung kategori…'
              : total > 0
                ? `${formatNumber(total)} pesan sudah dianalisis`
                : 'Belum ada pesan yang selesai dianalisis'}
          </p>
        </div>
      </header>

      {isLoading ? (
        <span className="skeleton skeleton--bar" aria-hidden="true" />
      ) : (
        <div
          className="distribution__bar"
          role="img"
          aria-label={categories
            .map((item) => `${item.label}: ${item.count}`)
            .join(', ')}
        >
          {total === 0 ? (
            <span className="distribution__empty" />
          ) : (
            categories
              .filter((item) => item.count > 0)
              .map((item) => (
                <span
                  key={item.code}
                  style={{
                    width: `${(item.count / total) * 100}%`,
                    backgroundColor: item.color,
                  }}
                  title={`${item.label}: ${item.count}`}
                />
              ))
          )}
        </div>
      )}

      <ul className="distribution__legend">
        {categories.map((item) => (
          <li key={item.code}>
            <span
              className="legend-dot"
              style={{ backgroundColor: item.color }}
            />
            <span>{item.label}</span>
            <strong>{isLoading ? '—' : formatNumber(item.count)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
