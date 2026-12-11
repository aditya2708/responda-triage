import { logger } from '../../lib/logger.js';
import { incidentRepository } from '../../repositories/incident.repository.js';
import { syncIncident } from '../sync/incident-sync.service.js';
import { triageIncident } from './triage.service.js';

const POLL_INTERVAL_MS = 1000;
const STUCK_THRESHOLD_MS = 5 * 60 * 1000;

let interval: NodeJS.Timeout | undefined;
let processing = false;
let kickScheduled = false;

async function processNextIncident(): Promise<boolean> {
  if (processing) {
    return false;
  }

  processing = true;

  try {
    const pending = await incidentRepository.findOldestPending();
    if (!pending) {
      return false;
    }

    // Klaim atomik: hanya satu worker yang boleh memproses baris ini.
    const claimed = await incidentRepository.markProcessing(pending.id);
    if (claimed.count === 0) {
      return false;
    }

    const incident = await incidentRepository.findById(pending.id);
    if (!incident) {
      return false;
    }

    try {
      await triageIncident(incident);

      // High/Critical memicu sync Notion + WhatsApp (mock).
      const updated = await incidentRepository.findById(incident.id);
      if (
        updated &&
        (updated.urgency === 'HIGH' || updated.urgency === 'CRITICAL')
      ) {
        try {
          await syncIncident(updated);
        } catch (syncError) {
          logger.error(
            { err: syncError, incidentId: updated.id.toString() },
            'Sinkronisasi otomatis gagal dijalankan',
          );
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown triage error';
      logger.error(
        { err: error, incidentId: incident.id.toString() },
        'Proses triage gagal',
      );
      await incidentRepository.markFailed(incident.id, message).catch((updateError: unknown) => {
        logger.error(
          { err: updateError },
          'Gagal menandai incident sebagai FAILED',
        );
      });
    }

    return true;
  } finally {
    processing = false;
  }
}

/**
 * Beri sinyal agar worker segera memeriksa antrean (tanpa menunggu polling).
 */
export function notifyTriageWorker(): void {
  if (kickScheduled) {
    return;
  }

  kickScheduled = true;
  setTimeout(() => {
    kickScheduled = false;
    void processNextIncident()
      .then((processed) => {
        if (processed) {
          notifyTriageWorker();
        }
      })
      .catch((error: unknown) => {
        logger.error({ err: error }, 'Triage worker error');
      });
  }, 0);
}

export async function startTriageWorker(): Promise<void> {
  const recovered = await incidentRepository.resetStuckProcessing(
    new Date(Date.now() - STUCK_THRESHOLD_MS),
  );

  if (recovered.count > 0) {
    logger.warn(
      { count: recovered.count },
      'Incident PROCESSING yang macet di-reset ke PENDING',
    );
  }

  interval = setInterval(() => {
    void processNextIncident()
      .then((processed) => {
        if (processed) {
          notifyTriageWorker();
        }
      })
      .catch((error: unknown) => {
        logger.error({ err: error }, 'Triage worker polling error');
      });
  }, POLL_INTERVAL_MS);

  logger.info({ pollIntervalMs: POLL_INTERVAL_MS }, 'Triage worker dimulai');
  notifyTriageWorker();
}

export function stopTriageWorker(): void {
  if (interval) {
    clearInterval(interval);
    interval = undefined;
  }
}
