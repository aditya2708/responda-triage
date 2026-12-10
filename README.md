# Sinyal — Smart Customer Feedback & Incident Triage

Sistem otomatisasi untuk menerima keluhan pelanggan dari webhook (simulasi WhatsApp),
menganalisisnya dengan AI, menyinkronkan insiden ke Notion/WhatsApp (mock), dan memantau
semuanya dari dashboard operasional React.

Proyek ini dibuat untuk **Technical Study Case — Smart Customer Feedback & Incident Triage System**.

![Dashboard Sinyal](docs/screenshots/dashboard.png)

## Fitur

- **Webhook receiver** `POST /api/webhooks/incoming-message` dengan validasi payload dan
  idempotency berbasis `message_id`.
- **AI triage** memakai DeepSeek API (OpenAI-compatible) untuk menghasilkan kategori,
  sentimen, urgensi, dan ringkasan maksimal 2 kalimat.
- **Safe parsing 3 lapis**: JSON mode → validasi Zod → repair prompt sekali → fallback
  keyword deterministik. Pipeline tidak pernah macet karena format LLM rusak.
- **Sinkronisasi otomatis** Notion (tiket) dan WhatsApp (auto-reply) untuk urgensi
  `HIGH`/`CRITICAL`, lengkap dengan timeout, retry exponential backoff, dan audit log
  per attempt (`sync_logs`).
- **Dashboard operasional** dengan metrik, sebaran kategori, filter prioritas/kategori/status
  sync, pencarian, pagination, manual override kategori, dan retry sinkronisasi.
- **Responsif** — tabel di desktop, kartu di mobile.
- **Docker Compose** satu perintah untuk MySQL + migrasi + seed + backend + frontend.
- **24 automated test** backend + **e2e smoke test** untuk stack Docker.

| Desktop | Mobile |
| --- | --- |
| ![Dashboard desktop](docs/screenshots/dashboard.png) | ![Dashboard mobile](docs/screenshots/dashboard-mobile.png) |

| Override kategori | Filter prioritas |
| --- | --- |
| ![Dialog override](docs/screenshots/override-dialog.png) | ![Filter kritis](docs/screenshots/filter-critical.png) |

## Stack

| Lapisan | Teknologi |
| --- | --- |
| Backend | Node.js 22, Express 5, TypeScript strict |
| Database | MySQL 8.4, Prisma ORM 7.10.1 (stabil; v8 masih RC) |
| AI | DeepSeek API via SDK `openai`, Zod, fallback deterministik |
| Frontend | React 19, Vite 8, TanStack Query, Sora + Newsreader |
| Testing | Vitest 5 + Supertest |
| Container | Docker multi-stage, nginx, Docker Compose |

## Quick Start — Docker

Prasyarat: **Docker Desktop** (Windows/macOS) dengan WSL2 aktif, atau Docker Engine + Compose v2.

```bash
# 1. Siapkan environment
cp .env.example .env

# Windows PowerShell:
# Copy-Item .env.example .env

# 2. (Opsional) isi DeepSeek API key di .env
#    LLM_API_KEY=sk-...
#    Tanpa key, triage tetap berjalan memakai fallback deterministik.

# 3. Jalankan seluruh stack
docker compose up -d --build

# 4. Buka dashboard
#    http://localhost:8080
```

Saat `docker compose up`:

1. **db** — MySQL 8.4 start dan menunggu healthcheck.
2. **migrate** — menjalankan `prisma migrate deploy` lalu seed 14 insiden demo.
3. **backend** — REST API di port host `3000` (healthcheck `/api/health`).
4. **frontend** — build React statis disajikan nginx di port host `8080`, proxy `/api` ke backend.

Perintah operasional:

```bash
docker compose ps                 # status service
docker compose logs -f backend    # log API
docker compose logs -f migrate    # log migrasi + seed
docker compose down               # stop (data tetap)
docker compose down -v            # stop + hapus volume (reset database)
```

> Port host bisa diubah lewat `.env`: `BACKEND_PORT`, `FRONTEND_PORT`, `MYSQL_PORT`.

## Demo Cepat

### Kirim webhook

```bash
curl -X POST http://localhost:8080/api/webhooks/incoming-message \
  -H "Content-Type: application/json" \
  -d '{
    "message_id": "MSG-DEMO-001",
    "sender_phone": "+6281234567890",
    "customer_name": "Budi Santoso",
    "message_text": "Aplikasi selalu force close saat saya klik tombol bayar!",
    "timestamp": "2026-11-30T10:00:00Z"
  }'
```

Respons `202 Accepted`:

```json
{ "incidentId": 15, "messageId": "MSG-DEMO-001", "status": "accepted" }
```

Worker akan memproses pesan dalam ±1 detik. Refresh dashboard untuk melihat hasil triage.

### Simulasi retry Notion

```bash
# .env
MOCK_NOTION_FAIL_FIRST=2
```

Recreate backend agar env terbaca:

```bash
docker compose up -d --force-recreate backend
```

Kirim webhook dengan urgensi tinggi/kritis, lalu cek audit log:

```bash
docker compose exec db mysql -utriage -ptriagepass triage -e \
  "SELECT i.message_id, i.notion_status, i.notion_attempts, sl.attempt, sl.status
   FROM incidents i JOIN sync_logs sl ON sl.incident_id = i.id
   WHERE i.message_id = 'MSG-DEMO-001' ORDER BY sl.attempt;"
```

Hasil yang diharapkan: attempt 1–2 `FAILED`, attempt 3 `SUCCESS`, `notion_attempts = 3`.
Selain lewat webhook, retry juga bisa dipicu dari tombol **Sinkron ulang** pada baris insiden
yang status sync-nya gagal.

## Local Development

Prasyarat: Node.js 22+, npm, dan Docker (untuk MySQL).

```bash
# 1. Jalankan MySQL saja
docker compose up -d db

# 2. Backend
cd backend
npm install
npm run prisma:generate
npm run prisma:deploy     # aman tanpa shadow database
npm run seed              # 14 insiden demo
npm run dev               # http://localhost:3000

# 3. Frontend (terminal terpisah)
cd frontend
npm install
npm run dev               # http://localhost:5173 (proxy /api → :3000)
```

Catatan `prisma migrate dev`: perintah ini membutuhkan izin membuat shadow database.
Pada volume MySQL baru, script `docker/mysql/init/01-dev-grants.sh` sudah memberi izin
tersebut ke user dev. Jika volume sudah terlanjur dibuat:

```bash
docker compose exec db mysql -uroot -prootpass -e \
  "GRANT ALL PRIVILEGES ON *.* TO 'triage'@'%'; FLUSH PRIVILEGES;"
```

## API

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| POST | `/api/webhooks/incoming-message` | Terima pesan, validasi, simpan, antrekan triage |
| GET | `/api/incidents` | Feed insiden + filter + pagination |
| GET | `/api/incidents/:id` | Detail insiden |
| GET | `/api/metrics` | Total pesan, High/Critical, distribusi, sync failures |
| PATCH | `/api/incidents/:id/category` | Manual override kategori/urgency |
| POST | `/api/incidents/:id/retry-sync` | Retry channel sync yang gagal |
| GET | `/api/health` | Healthcheck API + database |

Query filter feed:

```text
GET /api/incidents?page=1&limit=20&urgency=HIGH&category=BILLING
    &syncStatus=failed&search=budi
```

Error response konsisten:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Payload request tidak valid",
    "details": []
  }
}
```

Webhook secret bersifat opsional. Jika `WEBHOOK_SECRET` diisi di `.env`, kirim header
`X-Webhook-Secret` dengan nilai yang sama.

## Testing

```bash
cd backend
npm test
```

**24 test** (Vitest + Supertest) mencakup:

- Webhook valid → `202` + baris `PENDING`
- Payload invalid dan timestamp invalid → `422`
- Duplikat `message_id` → `200 duplicate`, tidak ada baris ganda
- Parsing output LLM valid, code fence, normalisasi label, batas 2 kalimat
- Repair prompt saat format LLM rusak
- Fallback saat LLM error/timeout
- Persistensi hasil triage ke database
- Retry Notion 2x gagal → sukses di attempt ke-3
- Gagal total setelah 3 attempt → retry manual sukses
- Urgensi LOW tidak memicu sync
- Filter/pagination/detail/metrics endpoint
- Override kategori + flag manual
- Retry endpoint untuk channel FAILED

E2E smoke test terhadap stack Docker (backend + frontend + nginx proxy):

```bash
# pastikan `docker compose up -d --build` sudah berjalan
node tests/e2e/smoke.mjs
```

Script akan mengirim webhook unik, menunggu triage selesai, memeriksa metrics,
melakukan override kategori, lalu mencetak hasil. Base URL bisa diubah:
`BASE_URL=http://localhost:8080 node tests/e2e/smoke.mjs`.

## Struktur Repository

```text
/
├── backend/
│   ├── prisma/              # schema, migrations, seed
│   ├── src/
│   │   ├── config/          # env validation
│   │   ├── controllers/
│   │   ├── db/              # Prisma client + adapter
│   │   ├── lib/             # logger, errors, retry, DTO, label
│   │   ├── middleware/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── schemas/         # Zod payload + output LLM
│   │   └── services/        # triage, LLM, sync, metrics, worker
│   ├── tests/               # 24 unit/integration tests
│   └── Dockerfile
├── frontend/
│   ├── src/                 # React dashboard
│   ├── nginx.conf
│   └── Dockerfile
├── tests/e2e/smoke.mjs      # smoke test stack Docker
├── docker/mysql/init/       # grant shadow DB untuk development
├── docs/                    # plan, milestone, requirement, screenshots
├── docker-compose.yml
├── .env.example
├── REVIEW_NOTES.md          # analisis code review Laravel (Bagian C)
├── AI_USAGE.md              # dokumentasi penggunaan AI (Bagian D)
└── README.md
```

## Environment Variables

| Variable | Default | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | `development` | Mode runtime |
| `PORT` | `3000` | Port internal backend |
| `BACKEND_PORT` | `3000` | Port host backend (Docker) |
| `FRONTEND_PORT` | `8080` | Port host dashboard (Docker) |
| `CORS_ORIGIN` | `http://localhost:8080` | Origin frontend |
| `WEBHOOK_SECRET` | kosong | Jika diisi, header `X-Webhook-Secret` wajib |
| `DATABASE_URL` | — | Koneksi MySQL untuk lokal |
| `MYSQL_*` | dev values | User/database/password/port MySQL |
| `LLM_BASE_URL` | `https://api.deepseek.com` | Base URL OpenAI-compatible |
| `LLM_API_KEY` | kosong/placeholder | API key DeepSeek |
| `LLM_MODEL` | `deepseek-chat` | Nama model (sesuaikan akun) |
| `LLM_TIMEOUT_MS` | `20000` | Timeout request LLM |
| `MOCK_EXTERNAL` | `true` | Gunakan mock integrasi |
| `MOCK_NOTION_FAIL_FIRST` | `0` | N call pertama Notion dibuat gagal |
| `MOCK_WHATSAPP_FAIL_FIRST` | `0` | N call pertama WhatsApp dibuat gagal |
| `HTTP_TIMEOUT_MS` | `5000` | Timeout per request integrasi |
| `RETRY_MAX_ATTEMPTS` | `3` | Jumlah attempt maksimal |
| `RETRY_BASE_DELAY_MS` | `500` | Base delay exponential backoff |

`.env` tidak di-commit. Selalu gunakan `.env.example` sebagai template.

## Keputusan Teknis

- **Worker DB-driven, bukan in-memory queue** — job tetap aman jika container restart;
  baris `PENDING` diproses ulang saat boot, baris `PROCESSING` yang macet di-reset.
- **Idempotency** — unique index `message_id`; webhook duplikat mengembalikan
  `200 { duplicate: true }` tanpa membuat data baru.
- **Safe LLM parsing** — `response_format: json_object`, ekstraksi code fence, validasi Zod,
  satu repair prompt, lalu fallback keyword. Flag `ai_is_fallback` terlihat di dashboard.
- **Retry terukur** — hanya untuk timeout/429/5xx, exponential backoff + jitter, setiap attempt
  masuk `sync_logs`, status per channel disimpan di database.
- **Manual override** — perubahan ditandai `is_manual_override`; jika urgensi dinaikkan ke
  High/Critical dan belum pernah sync, sinkronisasi dipicu otomatis.
- **Prisma 7.10.1** dipilih karena Prisma 8 masih release candidate saat proyek dibuat.
- **Design dashboard** memakai arah “meja sinyal operasional”: command bar navy, rail prioritas,
  instrument strip, dan dispatch log — bukan template kartu SaaS generik.

## Keterbatasan & Catatan

- Autentikasi/RBAC dashboard tidak termasuk scope study case.
- Integrasi Notion/WhatsApp masih **mock**; adapter disiapkan agar implementasi API asli
  bisa ditukar tanpa mengubah alur.
- Worker berjalan in-process, cocok untuk skala kecil. Untuk multi-instance, gunakan klaim
  `SELECT ... FOR UPDATE SKIP LOCKED` atau queue eksternal.
- Dependency `effect` yang dibawa transitif oleh Prisma CLI sebelumnya memiliki advisory
  **high** (ReDoS pada parser schema). Di-pin lewat `npm overrides` ke **3.22.1** yang sudah
  dipatch; `npm audit --omit=dev` sekarang menghasilkan **0 vulnerabilities**. Override ini
  perlu ditinjau ulang saat Prisma di-upgrade.
- Model DeepSeek dapat berbeda antar akun; sesuaikan `LLM_MODEL` tanpa mengubah kode.

## Dokumen Tambahan

- [`REVIEW_NOTES.md`](REVIEW_NOTES.md) — analisis code review & regresi Laravel (Bagian C)
- [`AI_USAGE.md`](AI_USAGE.md) — transparansi penggunaan AI Coding Assistant (Bagian D)
- [`docs/WALKTHROUGH.md`](docs/WALKTHROUGH.md) — panduan demo & tanya jawab
- [`docs/PLAN.md`](docs/PLAN.md) — rencana teknis & arsitektur
- [`docs/MILESTONES.md`](docs/MILESTONES.md) — progres pengerjaan
- [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) — checklist deliverable
