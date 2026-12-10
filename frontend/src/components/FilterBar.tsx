import { RotateCcw, Search, X } from 'lucide-react';
import type { Category, SyncStatusFilter } from '../api/types';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  SYNC_FILTER_LABELS,
} from '../lib/constants';
import { formatNumber } from '../lib/format';

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  category: Category | 'ALL';
  onCategoryChange: (value: Category | 'ALL') => void;
  syncStatus: SyncStatusFilter | 'ALL';
  onSyncStatusChange: (value: SyncStatusFilter | 'ALL') => void;
  onReset: () => void;
  hasActiveFilters: boolean;
  total: number | undefined;
  isLoading: boolean;
}

const syncFilterOptions: Array<SyncStatusFilter | 'ALL'> = [
  'ALL',
  'failed',
  'pending',
  'success',
  'skipped',
];

export function FilterBar({
  search,
  onSearchChange,
  category,
  onCategoryChange,
  syncStatus,
  onSyncStatusChange,
  onReset,
  hasActiveFilters,
  total,
  isLoading,
}: FilterBarProps) {
  return (
    <section className="filters" aria-label="Filter insiden">
      <label className="search">
        <Search size={15} aria-hidden="true" />
        <span className="sr-only">Cari insiden</span>
        <input
          type="search"
          value={search}
          placeholder="Cari nama, nomor, atau isi pesan"
          onChange={(event) => onSearchChange(event.target.value)}
        />
        {search ? (
          <button
            type="button"
            className="search__clear"
            aria-label="Hapus pencarian"
            onClick={() => onSearchChange('')}
          >
            <X size={14} />
          </button>
        ) : null}
      </label>

      <select
        aria-label="Filter kategori"
        value={category}
        onChange={(event) =>
          onCategoryChange(event.target.value as Category | 'ALL')
        }
      >
        <option value="ALL">Semua kategori</option>
        {CATEGORY_ORDER.map((code) => (
          <option key={code} value={code}>
            {CATEGORY_LABELS[code]}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter status sinkronisasi"
        value={syncStatus}
        onChange={(event) =>
          onSyncStatusChange(
            event.target.value as SyncStatusFilter | 'ALL',
          )
        }
      >
        {syncFilterOptions.map((value) => (
          <option key={value} value={value}>
            {SYNC_FILTER_LABELS[value]}
          </option>
        ))}
      </select>

      {hasActiveFilters ? (
        <button type="button" className="filters__reset" onClick={onReset}>
          <RotateCcw size={13} aria-hidden="true" />
          Reset filter
        </button>
      ) : null}

      <span className="filters__count" aria-live="polite">
        {isLoading
          ? 'Memuat insiden…'
          : total === undefined
            ? '—'
            : `${formatNumber(total)} insiden`}
      </span>
    </section>
  );
}
