# Rencana Teknis — Smart Customer Feedback & Incident Triage System

> Dokumen internal perencanaan. Dokumen ini **bukan** bagian dari checklist submission,
> tapi menjadi acuan kerja selama pengerjaan take-home test.
>
> - **Terakhir diperbarui:** 11 Desember 2026
> - **Referensi:** [`Technical Study Case.md`](../Technical%20Study%20Case.md)
> - **Deadline:** 48–72 jam (take-home) + live walkthrough 30–45 menit

---

## 1. Ringkasan

Membangun sistem otomatisasi keluhan pelanggan:

1. **Webhook receiver** menerima pesan (simulasi WhatsApp) → validasi → simpan ke MySQL.
2. **AI Triage** (DeepSeek API) menganalisis teks → `category`, `sentiment`, `urgency`, `summary`.
3. **Integrasi mock** Notion (tiket insiden) dan WhatsApp (auto-reply) untuk urgensi `High`/`Critical`,
   dengan retry & error handling.
4. **Dashboard React** untuk monitoring metrik, feed insiden, filter, manual override, dan retry sync.
5. **Code review Laravel** (tanpa coding) → `REVIEW_NOTES.md`.
6. **Quality**: automated test, Docker, dokumentasi AI usage.

**Kriteria sukses:**

- Seluruh deliverable Bagian A–D terpenuhi (lihat `REQUIREMENTS.md`).
- `docker compose up --build` dari fresh clone berjalan bersih.
- Demo end-to-end: webhook masuk → triage → sync → dashboard override/retry.
- Minimal 3 automated test lulus (target: 9 test).
- Arsitektur dapat dijelaskan dan dipertanggungjawabkan saat live walkthrough.

---

## 2. Keputusan Stack (Final)

| Komponen      | Pilihan                                              | Alasan                                                                 |
| ------------- | ---------------------------------------------------- | ---------------------------------------------------------------------- |
| Runtime       | Node.js 22 LTS                                        | I/O-bound, cepat dibangun, mudah dijelaskan                            |
| Backend       | Express 5 + TypeScript (strict)                       | Ringan, transparan, cocok untuk skala kecil                            |
| Database      | MySQL 8.4 LTS                                         | Sesuai pengalaman; didukung penuh Prisma                               |
| ORM           | Prisma 7.10.1 (stabil; v8 masih RC)                   | Migration otomatis, type-safe, schema jadi dokumentasi DB              |
| AI Provider   | DeepSeek API (OpenAI-compatible) via SDK `openai`     | Murah/cepat; base URL & model dari env → mudah diganti                 |
| Validasi      | Zod                                                   | Dipakai untuk payload webhook **dan** parsing output LLM               |
| Logging       | Pino (JSON structured)                                | Log rapi, mudah dibaca saat demo                                       |
| Testing       | Vitest + Supertest                                    | Ringan, cepat, terintegrasi dengan TS                                  |
| Frontend      | React 19 + Vite + TypeScript                          | Diminta React; Vite ringan untuk build Docker                          |
| Data fetching | TanStack Query                                        | Cache, refetch, loading/error state otomatis                           |
| Container     | Docker multi-stage + Docker Compose                   | Backend, frontend (nginx), MySQL                                       |

**Catatan DeepSeek:** API bersifat OpenAI-compatible (`baseURL: https://api.deepseek.com`).
Nama model **tidak di-hardcode** — gunakan env `LLM_MODEL` (contoh awal: `deepseek-chat`, sesuaikan
dengan yang tersedia di akun). Jika API key tidak tersedia/gagal, pipeline tetap selesai memakai
**keyword-based fallback** (lihat §4.3).

---

## 3. Arsitektur

```text
┌────────────┐   POST /api/webhooks/...   ┌────────────────────────────────┐
│  Upstream  │ ─────────────────────────► │  Express API                   │
│ (simulator │                            │  1. validasi Zod               │
│  WhatsApp) │ ◄──── 202 Accepted ─────── │  2. insert incident (PENDING)  │
└────────────┘                            │  3. sinyal ke worker           │
                                          └───────────────┬────────────────┘
                                                          │
                                                          ▼
                                          ┌────────────────────────────────┐
                                          │  Triage Worker (in-process)    │
                                          │  1. claim PENDING → PROCESSING │
                                          │  2. panggil DeepSeek           │
                                          │  3. safe-parse + fallback      │
                                          │  4. simpan hasil triage        │
                                          └───────┬────────────────┬───────┘
                                       urgency    │                │  lainnya
                                    HIGH/CRITICAL │                │
                                                  ▼                ▼
                                   ┌───────────────────────┐   ┌──────────┐
                                   │ Sync Notion (mock)    │   │  selesai │
                                   │ Sync WhatsApp (mock)  │   └──────────┘
                                   │ timeout + retry + log │
                                   └───────────────────────┘

┌────────────┐   GET/PATCH/POST    ┌─────────────────────────────┐
│  React     │ ──────────────────► │  Express API + MySQL        │
│  Dashboard │ ◄────────────────── │  (metrics, feed, override,  │
└────────────┘                     │   retry)                    │
                                   └─────────────────────────────┘
```

### 3.1 Alur webhook

1. Terima `POST /api/webhooks/incoming-message`.
2. Cek header `X-Webhook-Secret` (jika env diisi).
3. Validasi payload dengan Zod (format, tipe, ISO-8601 timestamp).
4. Insert `incidents` dengan status `PENDING`; `message_id` unik → duplikat dibalas `200 { duplicate: true }`.
5. Balas **202 Accepted** secepat mungkin (target < 200 ms), lalu worker memproses async.

### 3.2 Worker & durability

- Worker in-process berjalan di proses backend yang sama (tanpa Redis/BullMQ — hindari komponen ekstra).
- **DB-driven queue**: polling tiap 1 detik untuk baris `PENDING` (klaim atomik dengan
  `UPDATE ... WHERE ai_status = 'PENDING'`), ditambah sinyal langsung setelah insert agar latensi rendah.
- **Recovery saat boot**: baris `PENDING` diproses ulang; baris `PROCESSING` yang macet > 5 menit
  di-reset ke `PENDING`. Aman terhadap restart container.
- Untuk skala lebih besar, desain ini bisa ditingkatkan ke `SELECT ... FOR UPDATE SKIP LOCKED`
  multi-worker atau queue eksternal.

### 3.3 LLM safe parsing (3 lapis)

1. **Request JSON mode**: `response_format: { type: "json_object" }`, `temperature: 0.2`, timeout env.
2. **Parse aman**: ekstrak JSON dari kemungkinan code fence → validasi **Zod** (enum ketat).
   Jika gagal → satu kali **repair prompt** ("return valid JSON only"). Jika tetap gagal → lapis 3.
3. **Fallback deterministik**: keyword-based triage (mis. "bayar/billing" → Billing, "error/crash" →
   Bug/Technical Issue, kata "force close/gagal total" → High/Critical). Set `ai_is_fallback = true`
   sehingga dashboard tetap menampilkan hasil dan sistem tidak pernah macet.

### 3.4 Retry & integrasi eksternal

- Notion & WhatsApp diimplementasikan sebagai **mock service** dengan adapter interface
  (mudah diganti implementasi API asli).
- Timeout per request (env `HTTP_TIMEOUT_MS`, default 5000 ms).
- Retry maksimal 3 attempt dengan exponential backoff (default 500 ms, 1 s, 2 s; ada jitter).
- Retry hanya untuk timeout / HTTP 429 / 5xx.
- Setiap attempt dicatat di tabel `sync_logs` (channel, attempt, status, error, durasi).
- Status per channel: `SKIPPED` (urgensi rendah), `PENDING`, `SUCCESS`, `FAILED`.
- Failure deterministic untuk demo: env `MOCK_NOTION_FAIL_FIRST=2` / `MOCK_WHATSAPP_FAIL_FIRST=0`
  (N panggilan pertama gagal, setelah itu sukses).

### 3.5 Idempotency & override

- `message_id` unik di DB; webhook duplikat tidak membuat baris baru.
- Sync hanya dieksekusi sekali per channel per incident (dijaga status + transaksi).
- Manual override mengubah `category` (opsional `urgency`), menandai `is_manual_override = true`.
  Jika urgency diubah menjadi `HIGH`/`CRITICAL` dan sync belum pernah jalan → trigger sync.

### 3.6 Keamanan dasar

- Secret webhook via header (opsional, aktif jika env diisi).
- `helmet`, CORS terbatas origin frontend, rate limit endpoint webhook.
- API key & secret hanya dari env; tidak pernah di-log.
- Validasi input ketat di semua endpoint (Zod).

---

## 4. Kontrak API

Semua response error memakai bentuk konsisten:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] } }
```

| Method | Endpoint                             | Fungsi                                             | Sukses           |
| ------ | ------------------------------------ | -------------------------------------------------- | ---------------- |
| POST   | `/api/webhooks/incoming-message`     | Terima pesan, validasi, simpan, antrekan triage    | `202` / `200` dup |
| GET    | `/api/incidents`                     | Feed insiden + filter + pagination                 | `200`            |
| GET    | `/api/incidents/:id`                 | Detail satu insiden                                | `200`            |
| GET    | `/api/metrics`                       | Total pesan, distribusi kategori, High/Critical    | `200`            |
| PATCH  | `/api/incidents/:id/category`        | Manual override kategori (opsional urgency)        | `200`            |
| POST   | `/api/incidents/:id/retry-sync`      | Retry sync Notion/WhatsApp yang gagal              | `202`            |
| GET    | `/api/health`                        | Healthcheck (DB connectivity)                      | `200`            |

### 4.1 Webhook

Request (sesuai spesifikasi + header opsional):

```json
{
  "message_id": "MSG-2026-001",
  "sender_phone": "+6281234567890",
  "customer_name": "Budi Santoso",
  "message_text": "Aplikasi selalu force close saat saya klik tombol bayar!",
  "timestamp": "2026-11-30T10:00:00Z"
}
```

Response `202`:

```json
{ "incidentId": 1, "messageId": "MSG-2026-001", "status": "accepted" }
```

Validasi gagal → `422`; secret salah → `401`; duplikat → `200 { "duplicate": true, ... }`.

### 4.2 Feed insiden

`GET /api/incidents?page=1&limit=20&urgency=HIGH&category=BUG_TECHNICAL&aiStatus=&syncStatus=failed&search=budi`

- `urgency`: `LOW | MEDIUM | HIGH | CRITICAL`
- `category`: `BUG_TECHNICAL | BILLING | FEATURE_REQUEST | GENERAL_INQUIRY`
- `syncStatus`: `failed | success | skipped | pending`
- `search`: nama/phone/teks (LIKE)
- Response: `{ data: Incident[], meta: { page, limit, total, totalPages } }`

### 4.3 Metrics

```json
{
  "totalMessages": 120,
  "highCriticalTickets": 18,
  "byCategory": { "Bug/Technical Issue": 70, "Billing": 20, "Feature Request": 10, "General Inquiry": 20 },
  "byUrgency": { "Low": 60, "Medium": 42, "High": 15, "Critical": 3 },
  "syncFailures": { "notion": 3, "whatsapp": 2 }
}
```

### 4.4 Override & retry

- `PATCH /api/incidents/:id/category` body: `{ "category": "BILLING", "urgency": "HIGH" }`
  (`urgency` opsional). Response berisi incident terbaru.
- `POST /api/incidents/:id/retry-sync` body opsional: `{ "channels": ["NOTION", "WHATSAPP"] }`.
  Hanya channel berstatus `FAILED`/`PENDING` yang diproses ulang; response `202`.

---

## 5. Model Data (MySQL via Prisma)

### 5.1 `incidents`

| Kolom               | Tipe          | Null | Default   | Catatan                                   |
| ------------------- | ------------- | ---- | --------- | ----------------------------------------- |
| `id`                | BIGINT PK AI  | no   | –         |                                           |
| `message_id`        | VARCHAR(100)  | no   | –         | **UNIQUE**, idempotency                   |
| `sender_phone`      | VARCHAR(20)   | no   | –         |                                           |
| `customer_name`     | VARCHAR(100)  | no   | –         |                                           |
| `message_text`      | TEXT          | no   | –         |                                           |
| `received_at`       | DATETIME(3)   | no   | –         | dari payload `timestamp`                  |
| `category`          | ENUM          | yes  | NULL      | hasil triage / override                   |
| `sentiment`         | ENUM          | yes  | NULL      |                                           |
| `urgency`           | ENUM          | yes  | NULL      |                                           |
| `summary`           | VARCHAR(500)  | yes  | NULL      | maks 2 kalimat                            |
| `ai_status`         | ENUM          | no   | PENDING   | `PENDING/PROCESSING/COMPLETED/FAILED`     |
| `ai_is_fallback`    | BOOLEAN       | no   | false     | true jika memakai keyword fallback        |
| `notion_status`     | ENUM          | no   | SKIPPED   | `SKIPPED/PENDING/SUCCESS/FAILED`          |
| `whatsapp_status`   | ENUM          | no   | SKIPPED   | idem                                      |
| `notion_attempts`   | INT           | no   | 0         |                                           |
| `whatsapp_attempts` | INT           | no   | 0         |                                           |
| `last_error`        | TEXT          | yes  | NULL      | error terakhir (AI/sync)                  |
| `is_manual_override`| BOOLEAN       | no   | false     |                                           |
| `created_at`        | DATETIME(3)   | no   | now()     |                                           |
| `updated_at`        | DATETIME(3)   | no   | now()     |                                           |

Index untuk filter: `(urgency)`, `(category)`, `(ai_status)`, `(created_at)`.

**Enum codes** (label yang ditampilkan di API/dashboard mengikuti spesifikasi):

| Code            | Label tampilan        |
| --------------- | --------------------- |
| `BUG_TECHNICAL` | Bug/Technical Issue   |
| `BILLING`       | Billing               |
| `FEATURE_REQUEST` | Feature Request     |
| `GENERAL_INQUIRY` | General Inquiry     |

### 5.2 `sync_logs`

| Kolom           | Tipe        | Catatan                              |
| --------------- | ----------- | ------------------------------------ |
| `id`            | BIGINT PK   |                                      |
| `incident_id`   | BIGINT FK   | → `incidents.id`                     |
| `channel`       | ENUM        | `NOTION / WHATSAPP`                  |
| `attempt`       | INT         | 1..N                                 |
| `status`        | ENUM        | `SUCCESS / FAILED`                   |
| `error_message` | TEXT        | nullable                             |
| `duration_ms`   | INT         | nullable                             |
| `created_at`    | DATETIME(3) |                                      |

---

## 6. Struktur Repository

```text
/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   ├── src/
│   │   ├── config/          # env (Zod) + konstanta
│   │   ├── db/              # Prisma client
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/        # triage, notion, whatsapp, retry, metrics
│   │   ├── repositories/
│   │   ├── schemas/         # Zod: payload webhook, output LLM, query
│   │   ├── lib/             # llm client, retry helper, logger, errors
│   │   ├── app.ts           # express app (testable)
│   │   ├── server.ts        # bootstrap HTTP
│   │   └── worker.ts        # triage worker
│   ├── tests/               # unit & integration (Vitest + Supertest)
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── api/             # client + hooks (TanStack Query)
│   │   ├── components/
│   │   ├── pages/
│   │   └── lib/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.ts
├── tests/
│   └── e2e/                 # smoke test terhadap stack docker compose
├── docs/
│   ├── PLAN.md              # dokumen ini
│   ├── MILESTONES.md
│   └── REQUIREMENTS.md
├── docker-compose.yml
├── .env.example
├── README.md                # WAJIB submission
├── REVIEW_NOTES.md          # WAJIB submission (Bagian C)
└── AI_USAGE.md              # WAJIB submission (Bagian D)
```

**Catatan testing:** test unit/integration berada di `backend/tests/`; folder `/tests` di root berisi
e2e smoke test terhadap stack Docker (memenuhi checklist struktur repo).

---

## 7. Strategi Testing (target 9 test)

| #  | Skenario                                                              | Jenis       |
| -- | --------------------------------------------------------------------- | ----------- |
| 1  | Webhook payload valid → `202`, baris tersimpan dengan status PENDING   | integration |
| 2  | Webhook payload invalid (field hilang/tipe salah) → `422`             | integration |
| 3  | Webhook duplikat `message_id` → `200 duplicate`, tidak ada baris baru | integration |
| 4  | LLM output JSON valid → field triage tersimpan benar                  | unit        |
| 5  | LLM output rusak (bukan JSON / enum salah) → fallback dipakai, tidak crash | unit   |
| 6  | LLM timeout/5xx → fallback triage, `ai_is_fallback=true`              | unit        |
| 7  | Notion mock gagal 2x lalu sukses → 3 attempt tercatat, status SUCCESS | integration |
| 8  | Notion selalu gagal → status FAILED; endpoint retry memicu ulang      | integration |
| 9  | Urgensi Low → kedua sync `SKIPPED`; override kategori tersimpan       | integration |

Eksternal service di-mock lewat dependency injection / `vi.mock` — tidak ada panggilan jaringan nyata
saat test. Database test memakai MySQL container atau repository fake (diputuskan saat implementasi).

**E2E smoke (opsional, root `/tests/e2e`):** kirim webhook contoh ke stack Docker → cek metrik dan
feed lewat HTTP.

---

## 8. Docker & Environment

### 8.1 Services (docker-compose.yml)

| Service    | Image/Build            | Port host | Catatan                                              |
| ---------- | ---------------------- | --------- | ---------------------------------------------------- |
| `db`       | `mysql:8.4`            | `3307:3306` | volume persisten, healthcheck `mysqladmin ping`     |
| `backend`  | build `./backend`      | `3000:3000` | depends_on db healthy; entrypoint `prisma migrate deploy` lalu start |
| `frontend` | build `./frontend`     | `8080:80` | nginx serve static + proxy `/api` → `backend:3000`   |

### 8.2 Environment variables (`.env.example`)

```ini
# App
NODE_ENV=development
PORT=3000
CORS_ORIGIN=http://localhost:8080
WEBHOOK_SECRET=change-me

# Database (internal docker network)
DATABASE_URL=mysql://app:app@db:3306/triage

# LLM (DeepSeek — OpenAI compatible)
LLM_BASE_URL=https://api.deepseek.com
LLM_API_KEY=sk-xxxxxxxx
LLM_MODEL=deepseek-chat
LLM_TIMEOUT_MS=20000

# External integration mocks
MOCK_EXTERNAL=true
MOCK_NOTION_FAIL_FIRST=0
MOCK_WHATSAPP_FAIL_FIRST=0
HTTP_TIMEOUT_MS=5000
RETRY_MAX_ATTEMPTS=3
RETRY_BASE_DELAY_MS=500
```

---

## 9. Risiko & Mitigasi

| Risiko                                              | Dampak                          | Mitigasi                                                        |
| --------------------------------------------------- | ------------------------------- | --------------------------------------------------------------- |
| Nama model DeepSeek tidak valid / API key bermasalah | Triage gagal                    | Model dari env; fallback keyword; test tanpa API nyata          |
| LLM mengembalikan JSON tidak sesuai skema           | Data korup / worker crash       | JSON mode + Zod + repair prompt + fallback                      |
| Container MySQL lambat siap                         | Backend crash saat start        | Healthcheck + auto-retry koneksi Prisma                         |
| Worker restart kehilangan job                       | Pesan tidak pernah ditriage     | Queue di DB + recovery scan saat boot                           |
| Double WhatsApp reply                               | Pelanggan menerima pesan ganda  | Idempotency per channel + status guard                          |
| Demo gagal karena tidak ada API key saat review     | Nilai turun                     | Mock/fallback mode berjalan penuh tanpa key                     |
| Test bergantung jaringan eksternal                  | Test flaky                     | Inject fake service, tanpa panggilan nyata                      |
| Waktu habis sebelum polish                          | Deliverable tidak lengkap       | Urutan milestone: backend core → dashboard → Docker → dokumen   |

---

## 10. Rencana Eksekusi

Detail task per fase ada di [`MILESTONES.md`](./MILESTONES.md). Ringkasan:

| Fase | Fokus                                                    | Estimasi |
| ---- | -------------------------------------------------------- | -------- |
| 0    | Perencanaan & dokumen                        (SELESAI)    | 1 jam    |
| 1    | Fondasi backend (Express, env, Prisma, health)            | 4 jam    |
| 2    | Webhook + AI triage pipeline + fallback                   | 5 jam    |
| 3    | Mock Notion/WA, retry, sync log, endpoint dashboard       | 5 jam    |
| 4    | Frontend dashboard (metrics, tabel, filter, override)     | 6 jam    |
| 5    | Test suite, Docker, seed, README                          | 5 jam    |
| 6    | REVIEW_NOTES, AI_USAGE, smoke test, polish                | 4 jam    |

Total estimasi: **±30 jam kerja** — masih dalam deadline 48–72 jam.

---

## 11. Out of Scope

- Autentikasi/login dashboard (tidak diminta).
- Integrasi Notion/WhatsApp API asli (mock menjadi default; adapter disiapkan untuk implementasi nyata).
- Redis / message broker eksternal, multi-worker, horizontal scaling.
- CI/CD pipeline, deployment cloud.
- Desain UI tingkat produksi (cukup rapi, responsif, dan jelas).
