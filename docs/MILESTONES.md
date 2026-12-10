# Milestones & Progress — Incident Triage System

> Tracker progres pengerjaan. Update file ini setiap selesai satu fase/task.
>
> - **Terakhir diperbarui:** 11 Desember 2026
> - **Rencana teknis:** [`PLAN.md`](./PLAN.md)
> - **Checklist deliverable:** [`REQUIREMENTS.md`](./REQUIREMENTS.md)

## Legenda

| Simbol | Arti            |
| ------ | --------------- |
| ✅     | Selesai         |
| 🟨     | Sedang berjalan |
| ⬜     | Belum dimulai   |
| ⛔     | Terblokir       |

## Ringkasan Progres

| Fase | Nama                                              | Estimasi | Status | Aktual |
| ---- | ------------------------------------------------- | -------- | ------ | ------ |
| 0    | Perencanaan & dokumen                             | 1 jam    | ✅     | ~1 jam |
| 1    | Fondasi backend                                   | 4 jam    | ✅     | ~2 jam |
| 2    | Webhook + AI triage pipeline                      | 5 jam    | ✅     | ~3 jam |
| 3    | Mock integrasi + retry + endpoint dashboard       | 5 jam    | ✅     | ~3 jam |
| 4    | Frontend dashboard                               | 6 jam    | ✅     | ~4 jam |
| 5    | Test suite, Docker, seed, README                  | 5 jam    | ✅     | ~2 jam |
| 6    | REVIEW_NOTES, AI_USAGE, smoke test, polish        | 4 jam    | ✅     | ~2 jam |

**Progres keseluruhan: 7/7 fase (100%).**

---

## Fase 0 — Perencanaan & Dokumen ✅

- [x] Baca dan pahami `Technical Study Case.md`
- [x] Putuskan stack: Node 22 + Express 5 + TypeScript
- [x] Putuskan database: MySQL 8.4 + Prisma
- [x] Putuskan AI provider: DeepSeek API (OpenAI-compatible) + fallback
- [x] Putuskan frontend: React 19 + Vite + TypeScript
- [x] Putuskan containerization: Docker Compose (backend, frontend, db)
- [x] Tulis `docs/PLAN.md` (arsitektur, API, data model, risiko)
- [x] Tulis `docs/REQUIREMENTS.md` (checklist deliverable)
- [x] Tulis `docs/MILESTONES.md` (file ini)

**Deliverable:** dokumen perencanaan lengkap sebagai acuan implementasi.

---

## Fase 1 — Fondasi Backend ✅

- [x] Scaffold `/backend`: `package.json`, `tsconfig.json` (strict), script dev/build/test
- [x] Setup Express app (`app.ts`) + `server.ts`, error handler global, 404 handler
- [x] Logger Pino + request logging
- [x] Validasi env dengan Zod (`src/config`)
- [x] Prisma init + `schema.prisma` (incidents, sync_logs, enums, index)
- [x] Initial migration (MySQL 8.4 container, port host 3307)
- [x] Prisma client singleton + retry koneksi saat boot
- [x] Endpoint `GET /api/health` (cek DB)
- [x] `.env.example` root + `.env` lokal
- [x] Verifikasi: `npm run build` lolos, health endpoint `200 { status: "ok", database: "up" }`

**Catatan:** memakai **Prisma 7.10.1** (stabil) karena Prisma 8 masih release candidate.
MySQL berjalan sebagai container Docker; user dev diberi privilege untuk shadow database migration.

**Acceptance criteria:** `GET /api/health` → `200 { status: "ok" }`, migrasi sukses, server jalan di port 3000. ✅

---

## Fase 2 — Webhook + AI Triage Pipeline ✅

- [x] Zod schema payload webhook (+ timestamp ISO-8601)
- [x] `POST /api/webhooks/incoming-message` → `202`, duplikat `message_id` → `200 duplicate`
- [x] Repository layer incident (create, find, update status, claim)
- [x] Worker DB-driven: klaim `PENDING` → `PROCESSING` → proses → `COMPLETED`
- [x] Recovery scan saat boot (PENDING + stuck PROCESSING)
- [x] LLM client DeepSeek (SDK `openai`, JSON mode, timeout, retry 1x)
- [x] Prompt triage + Zod schema output LLM (normalisasi label & batas 2 kalimat)
- [x] Safe parser: ekstraksi JSON, validasi, repair prompt sekali, fallback keyword
- [x] Persist hasil triage (category, sentiment, urgency, summary, ai_is_fallback)
- [x] Test #1–#6 + tambahan → total **12 test lulus**
- [x] Verifikasi E2E: webhook `202` → worker memproses → DB `COMPLETED`
- [x] Webhook secret opsional via header `X-Webhook-Secret`

**Acceptance criteria:** kirim payload contoh → `202` → beberapa detik kemudian field triage terisi.
Payload invalid → `422`. LLM error/format rusak → tetap `COMPLETED` dengan `ai_is_fallback=true`. ✅
(Diverifikasi dengan fallback karena `LLM_API_KEY` belum diisi.)

**Estimasi:** 5 jam.

---

## Fase 3 — Mock Integrasi + Retry + Endpoint Dashboard ✅

- [x] Adapter interface `NotionService` & `WhatsAppService` + implementasi mock
- [x] Failure injection deterministic (`MOCK_*_FAIL_FIRST`) + latency simulasi
- [x] Retry helper: timeout, exponential backoff + jitter, hanya timeout/429/5xx
- [x] Trigger sync otomatis untuk `HIGH`/`CRITICAL` (paralel per channel)
- [x] Status per channel + `sync_logs` per attempt
- [x] `GET /api/incidents` (filter urgency/category/status/search + pagination)
- [x] `GET /api/incidents/:id`
- [x] `GET /api/metrics`
- [x] `PATCH /api/incidents/:id/category` (manual override + trigger sync jika perlu)
- [x] `POST /api/incidents/:id/retry-sync`
- [x] Test #7–#9 + test endpoint dashboard → total **24 test lulus**
- [x] Verifikasi E2E retry: Notion gagal 2x → **3 attempt → SUCCESS**, WhatsApp 1 attempt → SUCCESS

**Acceptance criteria:** pesan critical memicu 2 sync; failure injection menghasilkan 3 attempt lalu
`FAILED`; retry berhasil setelah failure injection habis; log audit lengkap. ✅

**Estimasi:** 5 jam.

---

## Fase 4 — Frontend Dashboard ✅

- [x] Scaffold `/frontend` (Vite + React 19 + TypeScript)
- [x] API client + TanStack Query hooks (auto-refresh 10 detik)
- [x] Metrics strip: total pesan, High/Critical, sync gagal, fallback AI
- [x] Sebaran kategori (stacked bar + legend)
- [x] Tabel insiden: pelanggan/pesan, kategori, sentimen, urgensi, status Notion/WhatsApp, waktu
- [x] Badge kategori/urgency/status + warna konsisten
- [x] Rail prioritas sebagai filter urgensi (plus shortcut sync gagal)
- [x] Search debounce + filter kategori + filter status sync
- [x] Modal override kategori/urgensi
- [x] Tombol retry sync dengan feedback + toast
- [x] Loading/empty/error state, pagination, auto-refresh
- [x] Layout kartu khusus mobile (badge, sync, aksi tetap terlihat)
- [x] Seed data demo 14 insiden (variasi kategori, urgensi, sync)
- [x] QA visual & interaksi via Edge headless + Playwright: filter, dialog, save, retry, search, mobile — tanpa console error
- [x] Screenshot dokumentasi di `docs/screenshots/`

**Acceptance criteria:** dashboard menampilkan data real dari backend; override dan retry bekerja
end-to-end; filter berfungsi; responsif di desktop & mobile. ✅

**Estimasi:** 6 jam.

---

## Fase 5 — Test Suite, Docker, Seed, README ✅

- [x] Semua test backend hijau (24 test)
- [x] `Dockerfile` backend multi-stage (deps → build → prod-deps → runtime) + non-root user
- [x] Target `migrate` (migrate deploy + seed) di Dockerfile backend
- [x] `Dockerfile` frontend multi-stage (build Vite → nginx) + `nginx.conf` proxy `/api`
- [x] `.dockerignore` backend & frontend
- [x] `docker-compose.yml` final: db (healthcheck + volume + init grant), migrate, backend, frontend
- [x] Seed 14 insiden demo idempotent (`prisma/seed.ts`)
- [x] `.env.example` root final (port host, DB, LLM, mock, retry)
- [x] `README.md`: quick start Docker, local dev, API, testing, struktur, env, keputusan teknis
- [x] `/tests/e2e/smoke.mjs` — smoke test stack Docker (frontend, health, webhook, triage, metrics, override)
- [x] Grant shadow database untuk `prisma migrate dev` via `docker/mysql/init/01-dev-grants.sh`
- [x] Verifikasi `docker compose up -d --build`: db healthy, migrate sukses + seed, backend healthy, frontend jalan
- [x] Verifikasi e2e: `node tests/e2e/smoke.mjs` lulus semua langkah
- [x] Verifikasi production build di `http://localhost:8080`: font & UI termuat, tanpa console error

**Acceptance criteria:** `docker compose up -d --build` dari fresh clone + `.env` → dashboard di
`localhost:8080` menampilkan data seed; test lulus dari README. ✅

**Estimasi:** 5 jam.

---

## Fase 6 — Bagian C, AI Usage, Polish ✅

- [x] `REVIEW_NOTES.md`: Q1 (risiko blocking `notifyIncident` + dual-write)
- [x] `REVIEW_NOTES.md`: Q2 (regresi double WhatsApp + loop + mitigasi)
- [x] `REVIEW_NOTES.md`: Q3 (checklist pre-release + arsitektur async/queue/outbox)
- [x] `REVIEW_NOTES.md`: verdict **Request changes** + pertanyaan untuk developer
- [x] `AI_USAGE.md`: tools, 8 contoh prompt, area hasil AI, 12 bug yang diperbaiki
- [x] `AI_USAGE.md`: keamanan `.env`/API key + batasan penggunaan AI
- [x] `docs/WALKTHROUGH.md`: panduan demo 35 menit + pertanyaan yang mungkin muncul
- [x] Update README, REQUIREMENTS, MILESTONES ke status final
- [x] Fresh-volume Docker test: `down -v` → `up -d --build` → migrate + seed + e2e
- [x] Verifikasi LLM nyata (`ai_is_fallback=0`) + sync Notion/WA sukses
- [x] Git init + commit lokal, memastikan `.env`/`form.txt` tidak ikut

**Acceptance criteria:** semua deliverable lengkap, repo siap dikirim, demo lancar. ✅

**Estimasi:** 4 jam.

---

## Log Update

| Tanggal         | Update                                                                 |
| --------------- | ---------------------------------------------------------------------- |
| 10 Des 2026     | Fase 0 selesai: dokumen rencana, milestone, dan requirement dibuat.    |
| 11 Des 2026     | Fase 1 selesai: backend Express+TS, Prisma 7.10.1, MySQL container, migrasi `init`, health endpoint terverifikasi. |
| 11 Des 2026     | Fase 2 selesai: webhook + idempotency, worker DB-driven, DeepSeek client + safe parse + fallback, 12 test lulus, verifikasi E2E fallback. |
| 11 Des 2026     | Fase 3 selesai: mock Notion/WA + retry backoff + audit log, endpoint incidents/metrics/override/retry, 24 test lulus, E2E retry Notion 2x gagal → sukses. |
| 11 Des 2026     | Fase 4 selesai: dashboard React (Vite) desktop & mobile, filter/override/retry/search, seed 14 insiden, QA visual via Edge + Playwright, screenshot di `docs/screenshots/`. |
| 11 Des 2026     | Fase 5 selesai: Docker multi-stage + compose full stack, migrate+seed otomatis, README, e2e smoke, verifikasi stack di port 8080. |
| 11 Des 2026     | Fase 6 selesai: REVIEW_NOTES, AI_USAGE, walkthrough guide, update checklist, fresh-volume Docker test, verifikasi LLM nyata, git init + commit. |

---

## Next Action — Submission

> 1. Push repo ke GitHub/GitLab **private**.
> 2. Invite reviewer sesuai instruksi perusahaan.
> 3. Latihan demo mengikuti `docs/WALKTHROUGH.md`.
> 4. Pastikan `.env` tidak pernah ikut ter-commit.
