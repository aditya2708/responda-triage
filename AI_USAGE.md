# AI_USAGE — Transparansi Penggunaan AI Coding Assistant

> **Bagian D — Quality Engineering, Docker & AI Workflow**
> Dokumen ini menjelaskan alat AI yang dipakai, contoh prompt, bagian yang dihasilkan AI,
> serta bug/kekurangan yang ditemukan dan diperbaiki selama pengerjaan.

## 1. Ringkasan

Proyek ini dikerjakan dengan bantuan **AI coding assistant** untuk mempercepat implementasi,
tetapi setiap keputusan arsitektur, hasil build, test, dan perilaku aplikasi diverifikasi
secara manual lewat test suite, Docker, dan QA visual browser.

**Prinsip yang dipegang:**

- AI menghasilkan draft; saya mengarahkan, meninjau, dan memverifikasi hasilnya.
- Tidak ada API key, password, atau isi `.env` yang diberikan ke AI atau ditulis di log.
- Semua kode yang dikumpulkan harus bisa dijelaskan saat live walkthrough.

## 2. Alat yang Digunakan

| Alat | Peran |
| --- | --- |
| **OpenCode** | Coding agent utama (membaca repo, menulis file, menjalankan test/command) |
| **DeepSeek V4.1 Flash 1017** | Model LLM yang menjalankan agent |
| **Skill `frontend-design`** | Panduan arah visual dashboard (tipografi, layout, menghindari desain template) |
| **Skill `prisma-orm-setup`** | Panduan setup Prisma 7 + MySQL (driver adapter, config, migrasi) |
| **Skill `vitest`** | Panduan penulisan test Vitest |
| **DeepSeek API** | LLM yang dipakai aplikasi untuk triage (runtime, bukan coding assistant) |

Environment: Windows 11, Node.js 22, Docker Desktop + WSL2, MySQL 8.4 container.

## 3. Alur Kerja AI

1. **Memahami studi kasus** — membaca `Technical Study Case.md`, memetakan deliverable A–D,
   lalu mendiskusikan stack sebelum menulis kode.
2. **Perencanaan** — menyusun dokumen perencanaan internal (tidak disertakan dalam repo submission).
3. **Implementasi bertahap** — backend → AI triage → sync/retry → frontend → Docker → docs.
4. **Verifikasi** — build TypeScript, 24 test backend, e2e smoke Docker, QA visual dengan
   Edge headless + Playwright, dan uji LLM nyata (`ai_is_fallback=0`).
5. **Dokumentasi** — README, REVIEW_NOTES, AI_USAGE, walkthrough.

## 4. Contoh Prompt Utama

Berikut prompt representatif yang digunakan selama pengerjaan (disusun ulang agar ringkas):

### 4.1 Memahami soal

```text
Baca Technical Study Case.md. Saya dapat take home test saat lamar pekerjaan.
Jangan dulu dikerjakan, pahami dulu saja.
```

### 4.2 Perencanaan & tracking

```text
Buat file dokumentasi rancangan/plan, file milestone dengan progress, dan file requirement
yang diperlukan. Centang yang sudah ada di sistem saat ini.
```

### 4.3 Fondasi backend

```text
Lanjut Fase 1: scaffold backend Node 22 + Express 5 + TypeScript strict + Prisma 7 + MySQL.
Buat schema incidents/sync_logs, migrasi awal, validasi env dengan Zod, logger Pino, dan
endpoint GET /api/health yang mengecek koneksi database.
```

### 4.4 Webhook & AI triage

```text
Implementasikan POST /api/webhooks/incoming-message dengan validasi Zod, idempotency
message_id, worker DB-driven, integrasi DeepSeek JSON mode, safe parsing dengan repair prompt
sekali, dan fallback keyword. Tambahkan test untuk payload valid/invalid/duplikat, parsing,
dan fallback saat LLM error.
```

### 4.5 Integrasi & retry

```text
Buat mock Notion dan WhatsApp dengan failure injection deterministic, retry exponential
backoff + timeout + audit log sync_logs. Trigger otomatis untuk High/Critical. Tambahkan
endpoint incidents, metrics, override kategori, dan retry-sync beserta test-nya.
```

### 4.6 Dashboard

```text
Buat dashboard React (Vite + TypeScript) dengan arah visual "meja triase operasional":
command bar navy, rail prioritas, instrument strip, dan dispatch log. Jangan memakai template
kartu SaaS generik. Sertakan filter urgensi, override, retry, loading/empty/error state, dan
layout mobile.
```

### 4.7 Docker & submission

```text
Buat Dockerfile multi-stage backend (termasuk target migrate + seed), Dockerfile frontend
nginx, docker-compose full stack dengan healthcheck, README lengkap, dan e2e smoke test.
Verifikasi docker compose up -d --build dan jalankan e2e.
```

### 4.8 Code review Laravel

```text
Review snippet Laravel Bagian C. Tulis REVIEW_NOTES.md yang membahas risiko blocking
notifyIncident, regresi double WhatsApp, dan checklist pre-release + saran arsitektur.
Tidak perlu menulis kode Laravel.
```

## 5. Bagian yang Dihasilkan AI

| Area | Kontribusi AI | Verifikasi |
| --- | --- | --- |
| Dokumentasi perencanaan | Draft rencana & milestone internal | Tidak disertakan dalam repo submission |
| Backend scaffold | Express app, env Zod, logger, error handler, health route | `npm run build`, health E2E |
| Prisma schema & migrasi | Model incidents/sync_logs, enum, index | Migrasi diterapkan, query berjalan |
| AI triage | Prompt, client DeepSeek, safe parser, fallback | 12 test webhook/triage |
| Sync & retry | Mock Notion/WA, retry helper, audit log | 3 test sync + E2E retry |
| Dashboard API | Repository, controller, route, metrics, override, retry | 9 test endpoint dashboard |
| Frontend | Komponen React, hooks TanStack Query, CSS responsif | Build, QA browser desktop/mobile |
| Docker | Multi-stage Dockerfile, nginx, compose, seed | `docker compose up` + e2e smoke |
| Dokumentasi | README, REVIEW_NOTES, AI_USAGE, walkthrough | Dibaca ulang & disesuaikan |

## 6. Bug / Kekurangan yang Ditemukan dan Diperbaiki

| # | Masalah | Penyebab | Perbaikan |
| --- | --- | --- | --- |
| 1 | Prisma 8 masih RC | `latest` CLI menunjuk `8.0.0-rc` | Pin **Prisma 7.10.1** + `@prisma/client` 7.10.1 |
| 2 | `prisma migrate dev` gagal P3014 | User MySQL tidak punya izin shadow database | Grant dev + init script `docker/mysql/init/01-dev-grants.sh` |
| 3 | Build backend error `TS2349` pada `pino-http` | Default import CJS tidak kompatibel dengan `verbatimModuleSyntax` | Ganti ke named import `{ pinoHttp }` |
| 4 | Build frontend error `TS1294` | `erasableSyntaxOnly` melarang parameter properties | Tulis field class eksplisit di `ApiError` |
| 5 | Hitungan rail prioritas 0 | API mengirim key metrik Inggris (`High`), UI memakai label Indonesia (`Tinggi`) | Mapping `METRIC_KEYS` di frontend |
| 6 | Kolom aksi tabel terpotong | Lebar kolom tidak terkontrol | `table-layout: fixed` + `colgroup` + tombol ditata vertikal |
| 7 | Mobile hanya menampilkan kolom pesan | Tabel terlalu lebar untuk layar kecil | Layout kartu mobile terpisah |
| 8 | Test webhook flaky | Worker ikut memproses baris saat test | Mock modul worker pada test webhook |
| 9 | Docker backend gagal start | Port 3000 masih dipakai proses node lama | Hentikan proses lama sebelum `docker compose up` |
| 10 | Seed menumpuk audit log | Upsert tidak membersihkan `sync_logs` | Hapus log demo sebelum seed |
| 11 | Prisma generate di Docker butuh env | `prisma.config.ts` memanggil `env('DATABASE_URL')` | Dummy `DATABASE_URL` di build stage |
| 12 | Import ganda di test | Sisa iterasi | Gabungkan import dari modul yang sama |
| 13 | Advisory high `effect@3.20.0` (transitive Prisma) | `npm audit --omit=dev` | Pin `overrides.effect=3.22.1`; audit production menjadi **0 vulnerabilities**, build/test/Docker tetap lulus |

## 7. Yang Diverifikasi Manual (Bukan Hanya “Percaya AI”)

- `npm run build` backend & frontend.
- **24 test** backend (Vitest + Supertest) lulus.
- E2E smoke terhadap stack Docker: frontend → health → webhook → triage → metrics → override.
- Retry E2E: Notion gagal 2x → attempt ke-3 sukses; audit log lengkap.
- LLM nyata: `ai_is_fallback=0`, kategori/urgensi/summary masuk akal.
- QA visual Edge + Playwright: filter, dialog override, simpan, retry, search, mobile;
  tidak ada console error.
- `docker compose up -d --build` dari volume kosong: db healthy, migrate + seed, backend,
  frontend, e2e lulus.

## 8. Keamanan & Kerahasiaan

- **API key** ditempel manual oleh saya ke `.env`; agent **tidak membaca/mencetak** isi
  `.env`. Verifikasi runtime hanya menampilkan `keyLoaded=true`, bukan nilai key.
- `.env` ada di `.gitignore`; yang di-commit hanya `.env.example`.
- Secret tidak ditulis di source code, README, log, atau dokumen ini.
- Log aplikasi tidak menampilkan API key (Pino redaction untuk header sensitif).
- `form.txt` (data lamaran pribadi) tidak di-commit.

## 9. Batasan Penggunaan AI

- AI bisa menghasilkan kode yang terlihat benar tetapi salah secara perilaku; karena itu
  build, test, dan QA browser dijalankan di setiap fase.
- Nama model LLM bisa berbeda antar akun; `LLM_MODEL` dibuat configurable, dan fallback
  memastikan aplikasi tetap berjalan.
- Integrasi Notion/WhatsApp sengaja mock; bukan bukti integrasi API produksi.
- Dokumen ini jujur mencatat bahwa AI mempercepat implementasi, tetapi keputusan akhir,
  verifikasi, dan tanggung jawab hasil tetap pada kandidat.

## 10. Pernyataan Tanggung Jawab

Saya menggunakan AI sebagai alat bantu percepatan, bukan pengganti pemahaman. Seluruh alur
utama (webhook → validasi → simpan → worker → LLM/fallback → sync/retry → dashboard) sudah
saya jalankan dan verifikasi. Poin-poin yang perlu dijelaskan saat walkthrough saya siapkan
secara terpisah di luar repository.
