# Walkthrough & Demo Guide

Panduan persiapan sesi **Live Code Walkthrough & Technical Review (30–45 menit)**.
Fokusnya bukan menghafal semua kode, tetapi bisa menjelaskan **alur, keputusan, trade-off,
dan batas kemampuan** sistem.

## 1. Sebelum Sesi

- [ ] `docker compose up -d --build` berjalan, semua service healthy.
- [ ] Dashboard terbuka di `http://localhost:8080`.
- [ ] Terminal siap di folder root project.
- [ ] Sudah pernah mencoba: filter, override, retry, kirim webhook.
- [ ] Sudah baca `REVIEW_NOTES.md` dan `AI_USAGE.md`.
- [ ] `.env` sudah berisi API key dan `ai_is_fallback=0` sudah diverifikasi.
- [ ] Tidak menampilkan isi `.env` atau API key di layar saat demo.

## 2. Pitch 30 Detik

> “Ini **Responda**, customer feedback triage system. Pesan pelanggan masuk lewat webhook, disimpan ke
> MySQL, lalu dianalisis AI untuk menentukan kategori, sentimen, urgensi, dan ringkasan.
> Kalau High/Critical, sistem otomatis membuat tiket Notion dan mengirim balasan WhatsApp.
> Tim operasional memantau semuanya di dashboard, bisa mengoreksi hasil AI, dan mengulang
> sinkronisasi yang gagal. Backend Node/Express + MySQL, frontend React, semuanya jalan
> dengan Docker Compose.”

## 3. Urutan Demo (35 menit)

| Waktu | Bagian | Yang dilakukan |
| --- | --- | --- |
| 2' | Pembuka | Jelaskan masalah bisnis & dua pengguna: pelanggan vs tim ops |
| 8' | Demo dashboard | Metrik, sebaran kategori, filter Kritis, search, override, retry |
| 8' | Demo webhook | Kirim webhook → tunjukkan triage & sync di DB/log |
| 8' | Arsitektur | Webhook → DB queue → worker → LLM → fallback → sync/retry |
| 5' | Testing & Docker | 24 test, e2e smoke, compose, healthcheck |
| 4' | Bagian C | Ringkas 3 jawaban REVIEW_NOTES |
| sisa | Q&A | Trade-off, keterbatasan, rencana perbaikan |

## 4. Demo Dashboard

1. Buka `http://localhost:8080`.
2. Tunjukkan instrument strip: total pesan, High/Critical, sync gagal, fallback.
3. Klik **Kritis** di rail → hanya insiden kritis.
4. Search **Siti** → satu hasil.
5. Klik **Ubah** pada satu baris → ubah kategori → simpan → tunjukkan toast + tag `manual`.
6. Klik **Sinkron ulang** pada baris dengan sync gagal → tunjukkan status berubah **Sukses**.
7. Buka responsive mode 390px → tunjukkan layout kartu.

Poin yang dijelaskan:

- Filter prioritas memakai data agregat dari backend.
- Override mengirim `PATCH` dan menandai `is_manual_override=true`.
- Retry memanggil `POST /retry-sync`; status PENDING → SUCCESS/FAILED.
- Auto-refresh 10 detik + tombol muat ulang.
- Warna dan badge adalah sinyal operasional, bukan dekorasi.

## 5. Demo Webhook

Gunakan PowerShell:

```powershell
$payload = @{
  message_id = "DEMO-WALK-" + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  sender_phone = "+6281234567890"
  customer_name = "Demo Walkthrough"
  message_text = "Aplikasi selalu force close saat saya klik tombol bayar!"
  timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:8080/api/webhooks/incoming-message" `
  -Method Post -Body $payload -ContentType "application/json"
```

Lalu tunjukkan:

```powershell
docker compose logs --tail 30 backend
```

Cek database:

```powershell
docker compose exec -T db mysql -utriage -ptriagepass triage -e `
  "SELECT message_id, ai_status, ai_is_fallback, category, sentiment, urgency, summary,
          notion_status, whatsapp_status
   FROM incidents ORDER BY id DESC LIMIT 1\G"
```

Yang dijelaskan:

- Response `202` cepat; pemrosesan AI dilakukan worker.
- `ai_is_fallback=0` berarti LLM asli dipakai.
- High/Critical memicu Notion + WhatsApp; status per channel disimpan.
- `sync_logs` menyimpan setiap attempt.

## 6. Arsitektur — Poin yang Wajib Bisa Dijelaskan

### Alur data

```text
POST webhook
  → validasi Zod
  → insert incidents (PENDING)
  → 202 Accepted

Worker (polling 1 detik + sinyal)
  → klaim PENDING → PROCESSING
  → panggil DeepSeek (JSON mode, timeout, retry 1x)
  → parse Zod + repair prompt sekali
  → fallback keyword jika gagal
  → simpan hasil + COMPLETED

Jika High/Critical
  → sync Notion & WhatsApp paralel
  → retry 3x exponential backoff + timeout
  → update status channel + sync_logs
```

### Keputusan penting

| Keputusan | Alasan | Trade-off |
| --- | --- | --- |
| Express, bukan NestJS | Skala kecil, cepat dibangun, mudah dijelaskan | Struktur harus disiplin manual |
| DB-driven worker, tanpa Redis | Mengurangi komponen; aman saat restart | Polling 1 detik; belum multi-worker |
| Idempotency `message_id` | Webhook bisa dikirim ulang | Perlu unique index & handling P2002 |
| JSON mode + Zod + repair + fallback | LLM tidak selalu patuh schema | Tambah kompleksitas, tapi pipeline tidak macet |
| Mock Notion/WhatsApp | Study case mensimulasikan integrasi | Belum membuktikan API produksi |
| Prisma 7.10.1 | v8 masih RC saat implementasi | Bukan versi paling baru |
| Nginx + Docker multi-stage | Frontend statis ringan; proxy `/api` | Build image lebih panjang |

### Jika ditanya “kenapa tidak pakai queue/Redis?”

Jawab: skala study case kecil dan tujuannya mengurangi komponen. Worker DB-driven sudah
tahan restart (recovery scan). Untuk produksi dengan traffic tinggi, saya akan pindah ke
queue (Redis/SQS) atau `SELECT ... FOR UPDATE SKIP LOCKED` multi-worker.

### Jika ditanya “bagaimana kalau LLM mengembalikan JSON rusak?”

1. `response_format: json_object`.
2. Ekstrak JSON dari code fence/teks.
3. Validasi Zod (enum ketat, summary ≤ 2 kalimat).
4. Satu repair prompt.
5. Fallback keyword; `ai_is_fallback=true`.
6. Pipeline tetap `COMPLETED`, tidak crash.

### Jika ditanya “bagaimana mencegah double WhatsApp?”

- Idempotency `message_id`.
- Status channel disimpan; sync hanya dipicu sekali per event.
- Retry memakai status per channel dan audit log.
- Di Bagian C, saya sarankan satu notification orchestrator + idempotency key per
  order/status/penerima, karena dua pengirim independen berisiko double message.

## 7. Bagian C — Ringkasan Jawaban

1. **Risiko production:** `notifyIncident` sinkron setelah `save()` → request bisa timeout/500
   padahal status sudah berubah; worker PHP-FPM bisa habis; retry membuat duplikat.
   Solusi: queue/job setelah commit, timeout, retry, circuit breaker, idempotency, feature flag.
2. **Regresi WhatsApp:** notifikasi existing + auto-reply AI bisa mengirim dua pesan,
   duplikat saat retry, out-of-order, bahkan loop. Solusi: satu pemilik pesan, bedakan event
   sistem vs pesan pelanggan, dedupe key, audit log, rate limit.
3. **Pre-release:** validasi status, otorisasi, async, timeout/retry, idempotency, dedupe,
   monitoring, staging test (AI down/lambat/429/500), contract test, rollback plan.
   Verdict: **Request changes** hingga blocking items terpenuhi.

## 8. Testing & Docker

```powershell
# Test backend
cd backend
npm test

# Health & status stack
docker compose ps
Invoke-RestMethod http://localhost:8080/api/health

# E2E smoke (stack harus jalan)
node tests/e2e/smoke.mjs
```

Jelaskan cakupan 24 test: webhook valid/invalid/duplikat, parsing & repair, fallback,
persistensi, retry/gagal total, low urgency skip, endpoint dashboard, override, retry sync.

## 9. Pertanyaan yang Mungkin Muncul

| Pertanyaan | Arah jawaban |
| --- | --- |
| Kenapa React + Vite? | Ringan, cepat, cukup untuk dashboard; build statis mudah di-Docker |
| Kenapa MySQL + Prisma? | Familiar, migration rapi, type-safe; MySQL sesuai stack perusahaan |
| Apa peran AI di pengembangan? | Mempercepat draft; semua diverifikasi test & QA; lihat AI_USAGE |
| Bagaimana menangani PII? | Saat ini log tidak menampilkan API key; untuk produksi perlu masking nomor/pesan |
| Apakah sudah production-ready? | Fitur study case selesai; production perlu auth, real integrations, queue, observability |
| Apa yang akan ditingkatkan? | Queue eksternal, auth/RBAC, real Notion/WA, metrics tracing, rate limiting, e2e CI |
| Kenapa ada fallback? | LLM tidak deterministik; fallback menjaga pipeline tetap selesai |
| Apakah `message_id` cukup untuk idempotency? | Untuk webhook ya; untuk event order Bagian C perlu event ID + status transition |

## 10. Yang Tidak Boleh Diklaim Berlebihan

- Jangan bilang integrasi Notion/WhatsApp sudah nyata; itu **mock**.
- Jangan bilang siap production scale; worker masih in-process.
- Jangan bilang test mencakup frontend secara otomatis; QA frontend dilakukan manual
  (Edge + Playwright) dan e2e smoke.
- Jangan menampilkan `.env` atau API key saat share screen.

## 11. Penutup

> “Yang saya tekankan: alur utama tidak boleh gagal hanya karena layanan AI bermasalah.
> Karena itu ada validasi, idempotency, async worker, retry, fallback, dan dashboard untuk
> retry manual. Dari code review Laravel, kesimpulannya PR perlu diubah menjadi async dan
> idempotent sebelum production.”
