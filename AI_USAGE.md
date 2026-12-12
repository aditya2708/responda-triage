# AI_USAGE — Transparansi Penggunaan AI Coding Assistant

> **Bagian D — Quality Engineering, Docker & AI Workflow**

## 1. Ringkasan peran

Saya memakai AI coding assistant untuk mempercepat implementasi. AI menulis sebagian
besar draft kode; saya menentukan stack dan alur, memberi arahan, menjalankan
build/test/Docker, mengecek UI, dan memutuskan hasil akhir.

Saya **tidak mengklaim semua kode atau perbaikan diketik manual**. Pekerjaan yang saya
lakukan sendiri di luar coding: mengisi `.env`, menjalankan perintah, dan menilai hasil
QA. Detail verifikasi ada di §6.

## 2. Alat yang dipakai

**Coding assistant**

- **OpenCode** — coding agent utama: membaca repo, menulis file, menjalankan test/command.
- **DeepSeek V4.1 Flash 1017** — model LLM yang menjalankan agent.
- **Skill `frontend-design`** — panduan arah visual dashboard.
- **Skill `prisma-orm-setup`** — panduan setup Prisma 7 + MySQL.
- **Skill `vitest`** — panduan penulisan test.

**Runtime aplikasi**

- **DeepSeek API** — LLM untuk triage, bukan coding assistant.

Environment: Windows 11, Node.js 22, Docker Desktop + WSL2, MySQL 8.4 container.

## 3. Contoh prompt utama

Prompt di bawah disusun ulang agar ringkas.

```text
Baca Technical Study Case.md. Saya dapat take-home test. Pahami dulu, jangan dikerjakan.
```

```text
Scaffold backend Node 22 + Express 5 + TypeScript strict + Prisma 7 + MySQL.
Buat schema incidents/sync_logs, migrasi, validasi env Zod, logger Pino, dan /api/health.
```

```text
Implementasikan POST /api/webhooks/incoming-message dengan validasi Zod, idempotency
message_id, worker DB-driven, DeepSeek JSON mode, repair prompt sekali, dan fallback
keyword. Tambahkan test valid/invalid/duplikat, parsing, dan fallback.
```

```text
Buat mock Notion dan WhatsApp dengan failure injection, retry backoff + timeout,
audit log sync_logs, trigger High/Critical, endpoint metrics, override, dan retry-sync.
```

```text
Buat dashboard React dengan arah visual "meja triase operasional": command bar navy,
rail prioritas, instrument strip, dispatch log. Sertakan filter, override, retry,
loading/empty/error state, dan layout mobile.
```

```text
Buat Dockerfile multi-stage backend (target migrate + seed), Dockerfile frontend nginx,
docker-compose full stack dengan healthcheck, README, dan e2e smoke test.
```

```text
Review snippet Laravel Bagian C. Tulis REVIEW_NOTES.md yang membahas risiko blocking
notifyIncident, regresi double WhatsApp, dan checklist pre-release. Tidak perlu menulis
kode Laravel.
```

## 4. Bagian yang dihasilkan AI

**Backend & data**

- **Backend scaffold** — Express app, env Zod, logger, error handler, health route.
  Verifikasi: build + health check manual.
- **Prisma schema & migrasi** — model incidents/sync_logs, enum, index.
  Verifikasi: migrasi diterapkan, query berjalan.
- **AI triage** — prompt, client DeepSeek, safe parser, fallback.
  Verifikasi: 13 test webhook/triage.
- **Sync & retry** — mock Notion/WA, retry helper, audit log.
  Verifikasi: 3 integration test sync.

**Antarmuka & operasional**

- **Dashboard API** — repository, controller, route, metrics, override, retry.
  Verifikasi: 9 test endpoint dashboard.
- **Frontend** — komponen React, hooks TanStack Query, CSS responsif.
  Verifikasi: build + QA browser manual.
- **Docker & docs** — multi-stage Dockerfile, nginx, compose, seed, README.
  Verifikasi: `docker compose up` + e2e smoke manual.

## 5. Bug / kekurangan yang ditemukan dan diperbaiki

Sebagian besar patch di daftar ini dikerjakan dengan bantuan AI agent. Gejala muncul saat
build/test/Docker/QA; saya mengarahkan perbaikan, menjalankan verifikasi, dan memutuskan
hasil akhir. Saya tidak menulis semua patch sendiri.

**Build & dependency**

1. **Prisma 8 masih RC** — muncul saat install/generate. Perbaikan: pin Prisma 7.10.1;
   verifikasi lewat lockfile dan build.
2. **`prisma migrate dev` gagal P3014** — muncul saat migrasi lokal. Perbaikan: grant
   shadow DB + init script; verifikasi dengan migrasi ulang.
3. **Build error `TS2349` pada `pino-http`** — muncul saat build. Perbaikan: named import
   `{ pinoHttp }`; verifikasi build ulang.
4. **Build error `TS1294` di `ApiError`** — muncul saat build frontend. Perbaikan: field
   class eksplisit; verifikasi build ulang.
5. **Advisory `effect@3.20.0`** — muncul saat `npm audit --omit=dev`. Perbaikan: override
   ke 3.22.1; verifikasi audit 0 vulnerabilities.

**UI & QA**

6. **Hitungan rail prioritas 0** — muncul saat QA browser. Perbaikan: mapping
   `METRIC_KEYS`; verifikasi di UI.
7. **Kolom aksi tabel terpotong** — muncul saat QA browser. Perbaikan:
   `table-layout: fixed` + `colgroup`; verifikasi di UI.
8. **Mobile hanya menampilkan kolom pesan** — muncul saat QA mobile. Perbaikan: layout
   kartu mobile; verifikasi di UI.

**Test, seed, Docker, API**

9. **Test webhook flaky** — muncul saat `npm test`. Perbaikan: mock modul worker;
   verifikasi test ulang.
10. **Seed menumpuk audit log** — muncul saat seed/QA. Perbaikan: hapus `sync_logs` demo
    sebelum seed; verifikasi seed ulang.
11. **Prisma generate di Docker butuh env** — muncul saat Docker build. Perbaikan: dummy
    `DATABASE_URL` di build stage; verifikasi compose ulang.
12. **Body JSON rusak dibalas 500** — muncul saat audit API. Perbaikan: handler
    `INVALID_JSON`; verifikasi manual 400.

## 6. Verifikasi

**Automated / bisa dijalankan ulang**

- `npm run build` backend & frontend.
- **25 test** backend (Vitest + Supertest); suite lengkap butuh MySQL dan perlu dijalankan
  ulang setelah test malformed JSON ditambahkan.
- Integration test `sync.test.ts`: Notion gagal 2x → attempt ke-3 sukses; audit log lengkap.

**Manual saat pengembangan**

- E2E smoke Docker: frontend → health → webhook → triage → metrics → override.
- LLM nyata: `ai_is_fallback=0`, kategori/urgensi/summary masuk akal.
- QA visual Edge + Playwright: filter, dialog override, simpan, retry, search, mobile.
- `docker compose up -d --build` dari volume kosong: db healthy, migrate + seed, e2e lulus.

Catatan: log/artefak E2E Docker, LLM nyata, dan QA Playwright tidak disimpan di repo.
Kalau diminta saat interview, saya siap menjalankan ulang atau menunjukkan screenshot.

## 7. Keamanan & batasan

- API key diisi manual ke `.env`; agent tidak membaca/mencetak isi `.env`.
- `.env` yang tersedia hanya `.env.example`.
- Log aplikasi meredaksi header sensitif; API key tidak ditulis di source/README.
- AI bisa menghasilkan kode yang terlihat benar tapi salah. Karena itu build, test, dan QA
  tetap dijalankan.
- Integrasi Notion/WhatsApp sengaja mock; bukan bukti integrasi API produksi.

## 8. Tanggung jawab

Saya memakai AI sebagai alat bantu percepatan, bukan pengganti pemahaman. Saya bertanggung
jawab atas keputusan akhir, hasil verifikasi, dan penjelasan alur utama saat walkthrough.
