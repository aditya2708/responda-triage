import type { TriageResult } from '../../schemas/triage.schema.js';
import {
  CATEGORY_LABELS,
  URGENCY_LABELS,
} from '../../lib/labels.js';

const bugSignals =
  /(error|bug|crash|force close|forceclose|force closed|gagal|tidak bisa|gak bisa|tidak dapat|blank|loading terus|hang|lemot|exception|rusak|berhenti)/i;
const billingSignals =
  /(bayar|pembayaran|tagihan|invoice|refund|harga|biaya|langganan|subscription|saldo|transfer|charge|billing|uang)/i;
const billingIssueSignals =
  /(refund|tagihan|invoice|saldo|terpotong|double charge|belum masuk|belum diterima|salah|gagal|tidak bisa|komplain|keluhan)/i;
const featureSignals =
  /(fitur|feature|request|tambahkan|tambahin|usul|saran|mohon tambah|bisakah|bisa tidak)/i;
const negativeSignals =
  /(kecewa|marah|kesal|parah|buruk|jelek|gagal|error|crash|tidak bisa|gak bisa|tolong|segera|darurat|force close|refund|belum)/i;
const positiveSignals =
  /(terima kasih|makasih|bagus|mantap|suka|puas|keren|thank you|nice)/i;
const criticalSignals =
  /(semua (user|pengguna)|tidak bisa login sama sekali|data (hilang|hilang semua)|force close terus|crash terus|server down|sistem down|tidak bisa bayar|gagal bayar|uang terpotong|kebocoran data)/i;
const highSignals =
  /(force close|crash|tidak bisa|gak bisa|gagal|error|refund|tagihan salah|double charge|kehilangan data|segera|darurat)/i;
const mediumSignals =
  /(lambat|lemot|telat|delay|bingung|salah|kendala|masalah|belum)/i;

/**
 * Fallback deterministik ketika LLM tidak tersedia / mengembalikan format rusak.
 * Tujuannya menjaga pipeline tetap selesai dengan hasil yang wajar, bukan menggantikan LLM.
 */
export function fallbackTriage(messageText: string): TriageResult {
  let category: TriageResult['category'];

  if (bugSignals.test(messageText)) {
    category = 'BUG_TECHNICAL';
  } else if (billingSignals.test(messageText) && billingIssueSignals.test(messageText)) {
    category = 'BILLING';
  } else if (featureSignals.test(messageText)) {
    category = 'FEATURE_REQUEST';
  } else {
    category = 'GENERAL_INQUIRY';
  }

  const sentiment: TriageResult['sentiment'] = negativeSignals.test(messageText)
    ? 'NEGATIVE'
    : positiveSignals.test(messageText)
      ? 'POSITIVE'
      : 'NEUTRAL';

  let urgency: TriageResult['urgency'] = 'LOW';
  if (criticalSignals.test(messageText)) {
    urgency = 'CRITICAL';
  } else if (highSignals.test(messageText)) {
    urgency = 'HIGH';
  } else if (mediumSignals.test(messageText)) {
    urgency = 'MEDIUM';
  }

  return {
    category,
    sentiment,
    urgency,
    summary: `Pesan pelanggan terdeteksi sebagai ${CATEGORY_LABELS[category]} dengan urgensi ${URGENCY_LABELS[urgency]}. Tim operasional perlu menindaklanjuti sesuai prioritas.`,
  };
}
