# Requirement Checklist — Technical Study Case

> Checklist deliverable yang dipetakan langsung ke [`Technical Study Case.md`](../Technical%20Study%20Case.md).
> Status diperbarui setiap akhir fase (lihat [`MILESTONES.md`](./MILESTONES.md)).
>
> - **Terakhir diperbarui:** 11 Desember 2026

## Legenda

| Simbol | Arti                          |
| ------ | ----------------------------- |
| ✅     | Selesai / tersedia            |
| 🟨     | Sedang dikerjakan             |
| ⬜     | Belum ada                    |
| ⛔     | Terblokir (butuh keputusan)   |

## Kondisi Sistem Saat Ini

Repository sudah berisi aplikasi lengkap dan seluruh deliverable studi kasus. Dokumen ini
menjadi checklist final sebelum submission.

| Item                          | Status | Catatan                                      |
| ----------------------------- | ------ | -------------------------------------------- |
| `Technical Study Case.md`     | ✅     | Dokumen soal dari perusahaan                 |
| `docs/PLAN.md`                | ✅     | Rencana teknis & arsitektur                  |
| `docs/MILESTONES.md`          | ✅     | Tracker progres (7/7 fase)                   |
| `docs/REQUIREMENTS.md`        | ✅     | Dokumen ini                                  |
| `REVIEW_NOTES.md`             | ✅     | Jawaban Bagian C (Laravel review)            |
| `AI_USAGE.md`                 | ✅     | Dokumentasi penggunaan AI                    |
| `docs/WALKTHROUGH.md`         | ✅     | Panduan demo & tanya jawab                   |
| Kode backend                  | ✅     | Webhook, triage, sync/retry, metrics, override — API lengkap |
| Kode frontend                 | ✅     | Dashboard React + Vite, desktop & mobile     |
| Automated test                | ✅     | 24 test backend + e2e smoke Docker            |
| Stack Docker Compose          | ✅     | db, migrate+seed, backend, frontend (healthy) |
| MySQL (Docker)                | ✅     | Container healthy, migrasi `init` diterapkan |
| Docker Desktop + WSL2         | ✅     | Docker 29.10.1, Compose v5.8.1               |

---

## 0. Prasyarat & Keputusan Teknis

- [x] Stack backend diputuskan: Node.js 22 + Express 5 + TypeScript
- [x] Database diputuskan: MySQL 8.4 + Prisma
- [x] AI provider diputuskan: DeepSeek API (OpenAI-compatible) + fallback mock
- [x] Frontend diputuskan: React 19 + Vite + TypeScript
- [x] Containerization diputuskan: Docker Compose (backend, frontend, db)
- [x] Docker Desktop + WSL2 terpasang dan berjalan (Docker 29.10.1, Compose v5.8.1)
- [x] API key DeepSeek tersedia dan terverifikasi (LLM nyata, `ai_is_fallback=0`; tidak di-commit)

---

## A. Backend & AI Orchestration Service

| ID  | Requirement                                                                 | Status | Bukti / Catatan |
| --- | --------------------------------------------------------------------------- | ------ | --------------- |
| A1  | REST API dengan `POST /api/webhooks/incoming-message`                        | ✅     | Endpoint + validasi + 202 |
| A2  | Validasi payload webhook (sukses & gagal)                                   | ✅     | Zod; sukses 202, invalid 422 |
| A3  | Simpan data mentah pesan ke MySQL                                           | ✅     | Tabel `incidents`; status PENDING |
| A4  | Integrasi LLM DeepSeek untuk analisis `message_text`                        | ✅     | Client OpenAI-compatible; LLM nyata terverifikasi (`ai_is_fallback=0`) |
| A5  | Structured output: `category`, `sentiment`, `urgency`, `summary`            | ✅     | Skema Zod + persist ke DB |
| A6  | Kategori sesuai spesifikasi: Bug/Technical Issue, Billing, Feature Request, General Inquiry | ✅ | Enum + normalisasi label |
| A7  | Sentiment: Positive / Neutral / Negative                                    | ✅     | Enum + normalisasi |
| A8  | Urgency: Low / Medium / High / Critical                                     | ✅     | Enum + normalisasi |
| A9  | Summary actionable maksimal 2 kalimat                                       | ✅     | Dibatasi 2 kalimat + max 500 char |
| A10 | Parsing output LLM aman jika format tidak sesuai (Zod + repair + fallback)  | ✅     | Code fence, repair prompt, fallback keyword |
| A11 | Notion sync mock untuk urgensi High/Critical (buat tiket)                   | ✅     | Mock + failure injection + audit log |
| A12 | WhatsApp auto-reply mock ke `sender_phone` untuk High/Critical              | ✅     | Mock + failure injection + audit log |
| A13 | Error handling & retry saat layanan eksternal timeout / 429 / 500          | ✅     | Retry 3x exponential backoff + timeout + jitter |
| A14 | (Bonus) Idempotency `message_id` — webhook duplikat tidak membuat data ganda | ✅    | Unique index + 200 duplicate |
| A15 | (Bonus) Audit log percobaan sync (`sync_logs`)                              | ✅     | Setiap attempt tercatat (channel, status, error, durasi) |

---

## B. Operational Monitoring Dashboard (React)

| ID  | Requirement                                                                 | Status | Bukti / Catatan |
| --- | --------------------------------------------------------------------------- | ------ | --------------- |
| B1  | Web app React (ES6+) terhubung ke backend                                   | ✅     | React 19 + Vite + TS + TanStack Query |
| B2  | Metrics overview: total pesan masuk                                         | ✅     | Instrument strip |
| B3  | Metrics overview: distribusi kategori                                       | ✅     | Stacked bar + legend |
| B4  | Metrics overview: jumlah tiket High/Critical                                | ✅     | "Prioritas tinggi" |
| B5  | Incident feed table berisi hasil analisis AI                                | ✅     | Tabel desktop + kartu mobile |
| B6  | Badge kategori pada tabel                                                   | ✅     | Termasuk tag manual/fallback |
| B7  | Badge urgensi pada tabel                                                    | ✅     | Warna per tingkat |
| B8  | Status sinkronisasi Notion & WhatsApp pada tabel                            | ✅     | Pill status + jumlah attempt di tooltip |
| B9  | Filter berdasarkan urgensi                                                  | ✅     | Rail prioritas |
| B10 | Manual override kategori                                                    | ✅     | Modal + PATCH endpoint |
| B11 | Re-trigger/retry proses sinkronisasi yang gagal                             | ✅     | Tombol sinkron ulang + toast |
| B12 | (Bonus) Loading/empty/error state + auto-refresh                            | ✅     | Skeleton, state, refresh 10 detik, pagination |

---

## C. Existing System Code Review & Regression Check (Laravel)

> **Tidak perlu menulis kode Laravel.** Jawaban ditulis di `REVIEW_NOTES.md`.

| ID  | Requirement                                                                 | Status | Bukti / Catatan |
| --- | --------------------------------------------------------------------------- | ------ | --------------- |
| C1  | File `REVIEW_NOTES.md` tersedia                                             | ✅     | `REVIEW_NOTES.md` |
| C2  | Q1: Analisis risiko production — `notifyIncident()` blocking/lambat/down mengganggu `updateStatus` | ✅ | Risiko dual-write, timeout, cascading failure, rekomendasi async/queue |
| C3  | Q2: Analisis regresi notifikasi WhatsApp existing vs auto-reply AI (double message/loop) | ✅ | Double message, loop, dedupe, single owner |
| C4  | Q3: Checklist validasi pre-release + saran perbaikan arsitektur             | ✅     | Blocking checklist + event/queue/outbox/idempotency |

---

## D. Quality Engineering, Docker & AI Workflow

| ID  | Requirement                                                                 | Status | Bukti / Catatan |
| --- | --------------------------------------------------------------------------- | ------ | --------------- |
| D1  | Minimal 3 automated test (Pytest/Jest/dll)                                  | ✅     | 24 test backend + e2e smoke stack Docker |
| D2  | Test validasi payload webhook (sukses & gagal)                              | ✅     | `tests/webhook.test.ts` |
| D3  | Test parsing output AI Triage                                               | ✅     | `tests/triage.test.ts` (valid, code fence, repair, fallback) |
| D4  | Test fallback/error handling saat API eksternal gagal                       | ✅     | `tests/sync.test.ts` (retry 2x gagal → sukses, gagal total, low urgency) |
| D5  | `Dockerfile` backend                                                        | ✅     | Multi-stage + target migrate + non-root runtime |
| D6  | `Dockerfile` frontend                                                       | ✅     | Build Vite → nginx |
| D7  | `docker-compose.yml` menjalankan backend + frontend + database              | ✅     | Plus service migrate/seed + healthcheck |
| D8  | `AI_USAGE.md`: AI assistant yang digunakan                                  | ✅     | OpenCode + DeepSeek V4.1 Flash 1017 + skills |
| D9  | `AI_USAGE.md`: contoh prompt utama                                          | ✅     | 8 contoh prompt per fase |
| D10 | `AI_USAGE.md`: bagian kode hasil AI + bug/kekurangan yang diperbaiki manual | ✅     | 12 temuan + perbaikan |

---

## E. Struktur Repository (Checklist Pengumpulan)

| ID  | Item                                                        | Status | Catatan |
| --- | ----------------------------------------------------------- | ------ | ------- |
| E1  | `/backend` — source API & AI orchestration                   | ✅     | Webhook, triage, sync/retry, metrics, override — lengkap |
| E2  | `/frontend` — source dashboard React                         | ✅     | React 19 + Vite, responsif desktop & mobile |
| E3  | `/tests` — automated test cases                              | ✅     | e2e smoke `tests/e2e/smoke.mjs`; unit backend di `backend/tests` |
| E4  | `docker-compose.yml`                                         | ✅     | db + migrate + backend + frontend |
| E5  | `.env.example`                                               | ✅     | Root `.env.example` tersedia |
| E6  | `README.md` — instalasi, arsitektur, cara test               | ✅     | Quick start Docker, local dev, API, testing |
| E7  | `REVIEW_NOTES.md` — code review Bagian C                     | ✅     | 3 pertanyaan dijawab + checklist |
| E8  | `AI_USAGE.md` — dokumentasi penggunaan AI                    | ✅     | Tool, prompt, bug & perbaikan |

---

## F. Definition of Done (sebelum submit)

- [x] Fresh volume/clone + copy `.env.example` → `.env` → `docker compose up -d --build` berhasil tanpa error
- [x] Demo end-to-end berjalan: webhook → triage (LLM nyata, `fallback=false`) → sync High/Critical → dashboard
- [x] Override kategori dan retry sync dapat dilakukan dari dashboard
- [x] Semua automated test lulus (24 backend + e2e smoke)
- [x] Seluruh item A, B, C, D, E di atas tercentang ✅
- [x] `README.md` menjelaskan cara menjalankan + cara test + arsitektur singkat
- [x] `.env` asli tidak ikut ter-commit; hanya `.env.example`
- [x] Poin-poin live walkthrough disiapkan di `docs/WALKTHROUGH.md`

> Catatan: fresh test dilakukan dengan `docker compose down -v` lalu `up -d --build`
> (volume MySQL kosong), termasuk verifikasi migrasi awal, seed, grant shadow DB, dan e2e.

---

## G. Catatan & Gap Saat Ini

1. **Semua fase selesai (7/7)** — fitur A/B, Docker, test, REVIEW_NOTES Bagian C, AI_USAGE, dan walkthrough guide.
2. **Verifikasi akhir** — fresh volume: migrasi `init` diterapkan dari nol, seed 14 insiden, grant shadow DB aktif, semua service healthy; e2e smoke lulus dengan LLM nyata (`fallback=false`); 24 test backend lulus.
3. **API key DeepSeek** — aktif dan terverifikasi; tetap hanya di `.env`, tidak di-commit.
4. **Yang tersisa hanya submission** — push repo private ke GitHub/GitLab dan invite reviewer. Tidak ada gap teknis yang diketahui.
5. **Nama model DeepSeek** — `deepseek-chat` terverifikasi berfungsi; dapat diganti via `LLM_MODEL` bila akun menggunakan nama lain.
6. Dokumen ini adalah checklist final; jika ada perubahan fitur, perbarui status di sini.
