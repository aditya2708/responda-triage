import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  useIncidents,
  useMetrics,
  useRetryIncidentSync,
} from './api/hooks';
import type {
  Category,
  Incident,
  IncidentFilters,
  SyncStatusFilter,
  Urgency,
} from './api/types';
import { BrandMark } from './components/BrandMark';
import { CategoryDistribution } from './components/CategoryDistribution';
import { FilterBar } from './components/FilterBar';
import { IncidentTable } from './components/IncidentTable';
import { MetricStrip } from './components/MetricStrip';
import { OverrideDialog } from './components/OverrideDialog';
import { PriorityRail } from './components/PriorityRail';
import { Toast, type ToastMessage } from './components/Toast';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import { PAGE_SIZE } from './lib/constants';
import { formatTime } from './lib/format';

export function App() {
  const [urgency, setUrgency] = useState<Urgency | 'ALL'>('ALL');
  const [category, setCategory] = useState<Category | 'ALL'>('ALL');
  const [syncStatus, setSyncStatus] = useState<SyncStatusFilter | 'ALL'>(
    'ALL',
  );
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Incident | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    setPage(1);
  }, [urgency, category, syncStatus, debouncedSearch]);

  const filters = useMemo<IncidentFilters>(
    () => ({
      page,
      limit: PAGE_SIZE,
      ...(urgency !== 'ALL' ? { urgency } : {}),
      ...(category !== 'ALL' ? { category } : {}),
      ...(syncStatus !== 'ALL' ? { syncStatus } : {}),
      ...(debouncedSearch.trim()
        ? { search: debouncedSearch.trim() }
        : {}),
    }),
    [page, urgency, category, syncStatus, debouncedSearch],
  );

  const metricsQuery = useMetrics();
  const incidentsQuery = useIncidents(filters);
  const retryMutation = useRetryIncidentSync();

  const refreshMetrics = metricsQuery.refetch;
  const refreshIncidents = incidentsQuery.refetch;

  const refreshAll = useCallback(() => {
    void refreshMetrics();
    void refreshIncidents();
  }, [refreshMetrics, refreshIncidents]);

  const showToast = useCallback(
    (kind: ToastMessage['kind'], message: string) => {
      setToast({ id: Date.now(), kind, message });
    },
    [],
  );

  const closeToast = useCallback(() => setToast(null), []);

  const resetFilters = useCallback(() => {
    setUrgency('ALL');
    setCategory('ALL');
    setSyncStatus('ALL');
    setSearch('');
    setPage(1);
  }, []);

  const toggleSyncFailures = useCallback(() => {
    setSyncStatus((current) =>
      current === 'failed' ? 'ALL' : 'failed',
    );
  }, []);

  function handleRetrySync(incident: Incident) {
    retryMutation.mutate(incident.id, {
      onSuccess: () => {
        showToast(
          'success',
          'Sinkronisasi diantrekan. Status akan diperbarui otomatis.',
        );
      },
      onError: (error: unknown) => {
        showToast(
          'error',
          error instanceof Error
            ? error.message
            : 'Gagal mengantrekan sinkronisasi.',
        );
      },
    });
  }

  const isRefreshing =
    metricsQuery.isFetching || incidentsQuery.isFetching;
  const lastUpdated = Math.max(
    metricsQuery.dataUpdatedAt,
    incidentsQuery.dataUpdatedAt,
  );
  const hasActiveFilters =
    urgency !== 'ALL' ||
    category !== 'ALL' ||
    syncStatus !== 'ALL' ||
    search.trim() !== '';
  const retryingId = retryMutation.isPending
    ? retryMutation.variables
    : undefined;
  const incidentsError =
    incidentsQuery.error instanceof Error
      ? incidentsQuery.error.message
      : 'Periksa koneksi ke server lalu coba lagi.';

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar__inner">
          <div className="brand">
            <BrandMark />
            <div>
              <span className="brand__name">Responda</span>
              <span className="brand__tagline">
                Customer feedback &amp; incident triage
              </span>
            </div>
          </div>

          <div className="topbar__actions">
            <span className="live">
              <span className="live__dot" aria-hidden="true" />
              Live
            </span>
            <span className="updated">
              Diperbarui {formatTime(lastUpdated)}
            </span>
            <button
              type="button"
              className="btn btn--light"
              onClick={refreshAll}
              disabled={isRefreshing}
            >
              <RefreshCw
                size={15}
                className={isRefreshing ? 'spin' : ''}
                aria-hidden="true"
              />
              {isRefreshing ? 'Memuat…' : 'Muat ulang'}
            </button>
          </div>
        </div>
      </header>

      <main className="shell">
        {metricsQuery.isError ? (
          <div className="banner" role="alert">
            <span>Ringkasan metrik gagal dimuat.</span>
            <button
              type="button"
              onClick={() => void metricsQuery.refetch()}
            >
              Coba lagi
            </button>
          </div>
        ) : null}

        <MetricStrip
          metrics={metricsQuery.data}
          isLoading={metricsQuery.isLoading}
        />

        <div className="board">
          <PriorityRail
            metrics={metricsQuery.data}
            isLoading={metricsQuery.isLoading}
            selectedUrgency={urgency}
            onSelectUrgency={setUrgency}
            syncFilterActive={syncStatus === 'failed'}
            onToggleSyncFailures={toggleSyncFailures}
          />

          <div className="workspace">
            <CategoryDistribution
              metrics={metricsQuery.data}
              isLoading={metricsQuery.isLoading}
            />

            <FilterBar
              search={search}
              onSearchChange={setSearch}
              category={category}
              onCategoryChange={setCategory}
              syncStatus={syncStatus}
              onSyncStatusChange={setSyncStatus}
              onReset={resetFilters}
              hasActiveFilters={hasActiveFilters}
              total={incidentsQuery.data?.meta.total}
              isLoading={incidentsQuery.isLoading}
            />

            <IncidentTable
              incidents={incidentsQuery.data?.data ?? []}
              isLoading={incidentsQuery.isLoading}
              isError={incidentsQuery.isError}
              errorMessage={incidentsError}
              onReload={() => void incidentsQuery.refetch()}
              onEdit={setEditing}
              onRetrySync={handleRetrySync}
              retryingId={retryingId}
              page={page}
              totalPages={incidentsQuery.data?.meta.totalPages ?? 0}
              total={incidentsQuery.data?.meta.total ?? 0}
              onPageChange={setPage}
            />
          </div>
        </div>
      </main>

      <OverrideDialog
        incident={editing}
        onClose={() => setEditing(null)}
        onSaved={(message) => showToast('success', message)}
      />

      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
