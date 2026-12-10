import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Pencil,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import type { Incident } from '../api/types';
import { formatDateTime, formatNumber, getInitials } from '../lib/format';
import {
  AiState,
  CategoryBadge,
  SentimentLabel,
  SyncStatusPill,
  UrgencyBadge,
} from './badges';

interface IncidentTableProps {
  incidents: Incident[];
  isLoading: boolean;
  isError: boolean;
  errorMessage: string;
  onReload: () => void;
  onEdit: (incident: Incident) => void;
  onRetrySync: (incident: Incident) => void;
  retryingId: number | undefined;
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}

function canRetry(incident: Incident): boolean {
  return (
    incident.notionStatus === 'FAILED' ||
    incident.notionStatus === 'PENDING' ||
    incident.whatsappStatus === 'FAILED' ||
    incident.whatsappStatus === 'PENDING'
  );
}

function TableSkeleton() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, rowIndex) => (
        <tr className="skeleton-row" key={rowIndex}>
          <td>
            <span className="skeleton skeleton--line skeleton--wide" />
            <span className="skeleton skeleton--line" />
            <span className="skeleton skeleton--line skeleton--short" />
          </td>
          <td>
            <span className="skeleton skeleton--pill" />
          </td>
          <td>
            <span className="skeleton skeleton--pill" />
          </td>
          <td>
            <span className="skeleton skeleton--line" />
          </td>
          <td>
            <span className="skeleton skeleton--line skeleton--short" />
          </td>
          <td>
            <span className="skeleton skeleton--pill" />
          </td>
        </tr>
      ))}
    </>
  );
}

function MobileSkeleton() {
  return (
    <>
      {Array.from({ length: 4 }).map((_, index) => (
        <div className="mobile-card skeleton-card" key={index}>
          <span className="skeleton skeleton--line skeleton--wide" />
          <span className="skeleton skeleton--line" />
          <span className="skeleton skeleton--line skeleton--short" />
          <span className="skeleton skeleton--pill" />
        </div>
      ))}
    </>
  );
}

interface IncidentActionsProps {
  incident: Incident;
  retryingId: number | undefined;
  onEdit: (incident: Incident) => void;
  onRetrySync: (incident: Incident) => void;
}

function IncidentActions({
  incident,
  retryingId,
  onEdit,
  onRetrySync,
}: IncidentActionsProps) {
  const isRetrying = retryingId === incident.id;

  return (
    <>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={() => onEdit(incident)}
        aria-label={`Ubah kategori untuk ${incident.customerName}`}
      >
        <Pencil size={13} aria-hidden="true" />
        Ubah
      </button>
      {canRetry(incident) ? (
        <button
          type="button"
          className="btn btn--retry btn--sm"
          onClick={() => onRetrySync(incident)}
          disabled={isRetrying}
          aria-label={`Sinkron ulang insiden ${incident.customerName}`}
        >
          <RotateCw
            size={13}
            className={isRetrying ? 'spin' : ''}
            aria-hidden="true"
          />
          {isRetrying ? 'Mengantre…' : 'Sinkron ulang'}
        </button>
      ) : null}
    </>
  );
}

export function IncidentTable({
  incidents,
  isLoading,
  isError,
  errorMessage,
  onReload,
  onEdit,
  onRetrySync,
  retryingId,
  page,
  totalPages,
  total,
  onPageChange,
}: IncidentTableProps) {
  const showEmpty = !isLoading && !isError && incidents.length === 0;

  return (
    <section className="feed" aria-labelledby="feed-title">
      <header className="feed__head">
        <div>
          <h2 id="feed-title">Log insiden</h2>
          <p>
            {isLoading
              ? 'Memuat data insiden…'
              : `${formatNumber(total)} insiden dalam antrean`}
          </p>
        </div>
      </header>

      {isError ? (
        <div className="state" role="alert">
          <AlertTriangle size={28} aria-hidden="true" />
          <h3>Data gagal dimuat</h3>
          <p>{errorMessage}</p>
          <button type="button" className="btn btn--primary" onClick={onReload}>
            Coba lagi
          </button>
        </div>
      ) : showEmpty ? (
        <div className="state">
          <Inbox size={28} aria-hidden="true" />
          <h3>Tidak ada insiden yang cocok</h3>
          <p>
            Coba ubah filter prioritas, kategori, atau kata kunci
            pencarian.
          </p>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="incident-table">
              <colgroup>
                <col style={{ width: '38%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '14%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Pelanggan dan pesan</th>
                  <th scope="col">Kategori</th>
                  <th scope="col">Urgensi</th>
                  <th scope="col">Sinkronisasi</th>
                  <th scope="col">Masuk</th>
                  <th scope="col" className="incident-table__actions-head">
                    Tindakan
                  </th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? <TableSkeleton /> : null}

                {!isLoading
                  ? incidents.map((incident) => {
                      const rowTone = incident.urgency
                        ? incident.urgency.toLowerCase()
                        : 'none';

                      return (
                        <tr
                          key={incident.id}
                          className={`incident-row incident-row--${rowTone}`}
                        >
                          <td>
                            <div className="person">
                              <span className="avatar" aria-hidden="true">
                                {getInitials(incident.customerName)}
                              </span>
                              <div className="person__content">
                                <div className="person__top">
                                  <strong>{incident.customerName}</strong>
                                  <span className="phone">
                                    {incident.senderPhone}
                                  </span>
                                </div>
                                <p
                                  className="message"
                                  title={incident.messageText}
                                >
                                  {incident.messageText}
                                </p>
                                <p className="summary">
                                  <Sparkles
                                    size={11}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {incident.summary ??
                                      'Menunggu ringkasan dari AI.'}
                                  </span>
                                </p>
                                <span className="message-id">
                                  {incident.messageId}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td>
                            <CategoryBadge
                              category={incident.category}
                              label={incident.categoryLabel}
                              isFallback={incident.aiIsFallback}
                              isManualOverride={incident.isManualOverride}
                            />
                            <div className="category-meta">
                              <SentimentLabel
                                sentiment={incident.sentiment}
                              />
                              <AiState status={incident.aiStatus} />
                            </div>
                          </td>

                          <td>
                            <UrgencyBadge urgency={incident.urgency} />
                          </td>

                          <td>
                            <div className="sync-stack">
                              <SyncStatusPill
                                channel="Notion"
                                status={incident.notionStatus}
                                attempts={incident.notionAttempts}
                              />
                              <SyncStatusPill
                                channel="WhatsApp"
                                status={incident.whatsappStatus}
                                attempts={incident.whatsappAttempts}
                              />
                            </div>
                          </td>

                          <td>
                            <time
                              className="timestamp"
                              dateTime={incident.receivedAt}
                            >
                              {formatDateTime(incident.receivedAt)}
                            </time>
                          </td>

                          <td>
                            <div className="row-actions">
                              <IncidentActions
                                incident={incident}
                                retryingId={retryingId}
                                onEdit={onEdit}
                                onRetrySync={onRetrySync}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  : null}
              </tbody>
            </table>
          </div>

          <div className="mobile-feed" aria-label="Daftar insiden">
            {isLoading ? <MobileSkeleton /> : null}

            {!isLoading
              ? incidents.map((incident) => {
                  const cardTone = incident.urgency
                    ? incident.urgency.toLowerCase()
                    : 'none';

                  return (
                    <article
                      className={`mobile-card mobile-card--${cardTone}`}
                      key={incident.id}
                    >
                      <div className="mobile-card__head">
                        <span className="avatar" aria-hidden="true">
                          {getInitials(incident.customerName)}
                        </span>
                        <div className="mobile-card__identity">
                          <div className="person__top">
                            <strong>{incident.customerName}</strong>
                            <span className="phone">
                              {incident.senderPhone}
                            </span>
                          </div>
                          <span className="message-id">
                            {incident.messageId}
                          </span>
                        </div>
                        <UrgencyBadge urgency={incident.urgency} />
                      </div>

                      <p className="message">{incident.messageText}</p>
                      <p className="summary">
                        <Sparkles size={11} aria-hidden="true" />
                        <span>
                          {incident.summary ?? 'Menunggu ringkasan dari AI.'}
                        </span>
                      </p>

                      <div className="mobile-card__badges">
                        <CategoryBadge
                          category={incident.category}
                          label={incident.categoryLabel}
                          isFallback={incident.aiIsFallback}
                          isManualOverride={incident.isManualOverride}
                        />
                        <SentimentLabel sentiment={incident.sentiment} />
                        <AiState status={incident.aiStatus} />
                      </div>

                      <div className="mobile-card__sync">
                        <SyncStatusPill
                          channel="Notion"
                          status={incident.notionStatus}
                          attempts={incident.notionAttempts}
                        />
                        <SyncStatusPill
                          channel="WhatsApp"
                          status={incident.whatsappStatus}
                          attempts={incident.whatsappAttempts}
                        />
                        <time
                          className="timestamp"
                          dateTime={incident.receivedAt}
                        >
                          {formatDateTime(incident.receivedAt)}
                        </time>
                      </div>

                      <div className="mobile-card__actions">
                        <IncidentActions
                          incident={incident}
                          retryingId={retryingId}
                          onEdit={onEdit}
                          onRetrySync={onRetrySync}
                        />
                      </div>
                    </article>
                  );
                })
              : null}
          </div>

          <footer className="feed__foot">
            <span>
              Halaman {page} dari {Math.max(totalPages, 1)}
            </span>
            <div className="pager">
              <button
                type="button"
                className="pager__btn"
                onClick={() => onPageChange(page - 1)}
                disabled={page <= 1}
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft size={14} aria-hidden="true" />
                Sebelumnya
              </button>
              <button
                type="button"
                className="pager__btn"
                onClick={() => onPageChange(page + 1)}
                disabled={page >= totalPages}
                aria-label="Halaman berikutnya"
              >
                Berikutnya
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </footer>
        </>
      )}
    </section>
  );
}
