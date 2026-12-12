# REVIEW_NOTES — Code Review & Regression Analysis (Bagian C)

> **Bagian C — Existing System Code Review & Regression Check (Laravel / PHP)**
> Tidak ada kode aplikasi Laravel yang diubah. Ini review sebelum PR dirilis.
>
> **Verdict: Request changes — belum aman dirilis apa adanya.**

## 1. Konteks PR

PR menambahkan `AiTriageClient::notifyIncident()` secara sinkron di akhir
`OrderStatusController::updateStatus()`.

Alur sekarang:

1. Ambil order.
2. Simpan status baru.
3. Kirim WhatsApp jika status berubah ke `delayed`.
4. Panggil AI Triage secara sinkron.
5. Baru kembalikan response.

Masalah utamanya ada di dua hal:

- panggilan layanan eksternal di jalur utama;
- notifikasi WhatsApp jadi punya dua pengirim.

---

## 2. Q1 — Risiko production saat AI lambat/down

**Risiko utama: partial success.** `save()` sudah commit sebelum `notifyIncident()`.
Kalau AI timeout/error, response bisa `500` padahal status order sudah berubah. Retry dari
klien bisa membuat tiket/insiden ganda.

**Severity: High**, karena `updateStatus` adalah alur operasional inti.

Dampak yang mungkin:

- Request `updateStatus` ikut lambat; worker web/PHP-FPM bisa penuh.
- AI down → request gagal setelah order tersimpan.
- AI mengembalikan 429/500 tanpa retry → insiden tidak terkirim.
- Client retry → duplikasi kalau AI tidak idempotent.
- Dua update bersamaan → notifikasi/insiden bisa dobel.
- Traffic spike → kegagalan AI merambat ke endpoint utama (cascading failure).

Yang belum terlihat di snippet:

- `try/catch`, timeout, queue/job, retry/backoff, circuit breaker;
- idempotency key, validasi status, monitoring, feature flag.

Kalau semua itu sudah ada di dalam `AiTriageClient` atau `NotificationService`, tunjukkan
konfigurasinya. Jangan mengandalkan asumsi bahwa client sudah aman.

**Rekomendasi:**

1. Validasi status, transisi yang diizinkan, dan otorisasi.
2. Simpan status dalam transaksi + row lock, lalu return `200/202` dengan status sync.
3. Dispatch event setelah commit.
4. Worker queue memanggil AI dengan timeout, retry/backoff, circuit breaker, dan
   idempotency key.
5. Tambahkan outbox jika event tidak boleh hilang, plus feature flag dan monitoring.

---

## 3. Q2 — Regresi notifikasi WhatsApp existing

Saat status menjadi `delayed`, `NotificationService` mengirim satu pesan ke pelanggan.
Kalau `notifyIncident()` juga memicu auto-reply AI untuk High/Critical, satu event bisa
menghasilkan **dua pesan** ke nomor yang sama.

**Catatan kontrak:** payload `notifyIncident` di snippet hanya membawa `order_id`,
`customer_phone`, dan `status`. Tidak ada `message_id`, `message_text`, `timestamp`, atau
`event_id`. Endpoint `notifyIncident` juga belum ada di repo AI Triage. Jadi apakah event
sistem seperti `delayed` memang memicu auto-reply masih harus dipastikan; jangan anggap
perilaku ini sudah pasti.

Risiko utama:

- Double message, atau duplicate kalau request/queue di-retry.
- Out-of-order dan isi pesan yang tidak konsisten.
- Loop kalau auto-reply masuk kembali ke webhook.
- Rate limit/ban dan kebijakan template WhatsApp.
- Audit sulit karena tidak jelas sistem mana yang mengirim pesan.

**Rekomendasi:**

- Satu pemilik komunikasi pelanggan; jangan biarkan `NotificationService` dan AI mengirim
  sendiri-sendiri.
- Auto-reply AI hanya untuk pesan inbound dari pelanggan.
- Idempotency per pesan + log pengiriman + cooldown per nomor.
- Feature flag per kanal/segmen, dan uji dengan nomor staging.

**Test yang wajib ada:**

- Transisi ke `delayed` sekali → tepat 1 pesan.
- Retry request yang sama → 0 pesan tambahan.
- AI Triage down → notifikasi existing tetap terkirim.
- Worker retry → tidak ada pesan ganda.

---

## 4. Q3 — Checklist pre-release & saran arsitektur

### Blocking — wajib sebelum production

- [ ] Validasi status, transisi yang diizinkan, dan otorisasi/IDOR.
- [ ] Pindahkan `notifyIncident` ke queue, dispatch setelah commit.
- [ ] Timeout, retry/backoff, circuit breaker, dan `try/catch` di job.
- [ ] Idempotency key untuk AI dan request `updateStatus`.
- [ ] Satu pemilik WhatsApp + dedupe + log pengiriman.
- [ ] Feature flag, monitoring, alert, dan rollback plan.
- [ ] Test staging: AI lambat, down, 429, 500, timeout, retry, duplicate.
- [ ] Contract test payload `notifyIncident` + versioning.
- [ ] Queue worker punya supervisor dan `failed_jobs`/dead-letter.

### Alur target

```text
Request → validasi → DB transaction → return 200/202
→ event setelah commit → queue worker → AI (timeout/retry) → status sync
```
