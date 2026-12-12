# Responda — Smart Customer Feedback & Incident Triage

Sistem untuk menerima feedback pelanggan lewat webhook (simulasi WhatsApp),
menganalisisnya dengan AI, menyinkronkan insiden High/Critical ke Notion dan
WhatsApp (mock), lalu menampilkannya di dashboard operasional React.

Dibuat untuk **Technical Study Case — Smart Customer Feedback & Incident Triage System**.

![Dashboard Responda](docs/screenshots/dashboard.png)

## Fitur Utama

- Webhook `POST /api/webhooks/incoming-message` dengan validasi payload dan idempotency
  berbasis `message_id`.
- Triage AI dengan DeepSeek API: kategori, sentimen, urgensi, dan ringkasan maksimal
  2 kalimat.
- Parsing berlapis: JSON mode → Zod → repair prompt sekali → fallback keyword.
- Notion dan WhatsApp mock untuk High/Critical, dengan timeout, retry backoff, dan
  audit log `sync_logs`.
- Dashboard: metrics, sebaran kategori, filter, pencarian, pagination, override kategori,
  dan retry sinkronisasi.
- Docker Compose untuk MySQL, migrasi/seed, backend, dan frontend.
- 25 test backend + e2e smoke test.

## Stack

| Lapisan | Teknologi |
| --- | --- |
| Backend | Node.js 22, Express 5, TypeScript strict |
| Database | MySQL 8.4, Prisma ORM 7.10.1 |
| AI | DeepSeek API via SDK `openai`, Zod, fallback deterministik |
| Frontend | React 19, Vite 8, TanStack Query |
| Testing | Vitest 5 + Supertest |
| Container | Docker multi-stage, nginx, Docker Compose |

## Arsitektur Singkat

```text
Webhook → validasi + idempotency → MySQL (PENDING)
→ worker DB-driven → DeepSeek/fallback → sync Notion + WhatsApp
→ REST API → React dashboard
```

- Worker membaca antrean dari database, jadi baris `PENDING` tetap diproses setelah
  container restart.
- Hanya urgensi High/Critical yang memicu sync otomatis. Setiap percobaan dicatat di
  `sync_logs`.
- Kalau LLM gagal atau formatnya rusak, triage selesai memakai fallback deterministik.

## Menjalankan dengan Docker

Prasyarat: Docker Desktop dengan WSL2, atau Docker Engine + Compose v2.

```bash
cp .env.example .env
# Windows PowerShell: Copy-Item .env.example .env

# opsional: isi LLM_API_KEY di .env
# tanpa key, triage tetap berjalan dengan fallback
docker compose up -d --build
```

Buka `http://localhost:8080`. Backend berjalan di `http://localhost:3000`.

Perintah lain:

```bash
docker compose ps
docker compose logs -f backend
docker compose down
```

## Menjalankan Test

Prasyarat: `.env` sudah dibuat, MySQL aktif, dan migrasi sudah diterapkan. Test memakai
`DATABASE_URL` dan membuat/menghapus data berprefix `TEST-*`.

```bash
# dari root repo
docker compose up -d db
cd backend
npm install
npm run prisma:generate
npm run prisma:deploy
npm test
```

**25 test** (Vitest + Supertest) mencakup validasi webhook, body JSON rusak, parsing/
fallback AI, retry sync, dan endpoint dashboard.

E2E smoke test setelah stack Docker berjalan:

```bash
node tests/e2e/smoke.mjs
```

## API Utama

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| POST | `/api/webhooks/incoming-message` | Terima pesan, validasi, simpan, antrekan triage |
| GET | `/api/incidents` | Daftar insiden + filter + pagination |
| GET | `/api/incidents/:id` | Detail insiden |
| GET | `/api/metrics` | Total pesan, High/Critical, kategori, sync failures |
| PATCH | `/api/incidents/:id/category` | Override kategori/urgency |
| POST | `/api/incidents/:id/retry-sync` | Retry sync yang gagal |
| GET | `/api/health` | Healthcheck API + database |

Filter feed:
`GET /api/incidents?page=1&limit=20&urgency=HIGH&syncStatus=failed&search=budi`

Error response memakai format:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Payload request tidak valid" } }
```

### Contoh Kirim Webhook

```bash
curl -X POST http://localhost:8080/api/webhooks/incoming-message \
  -H "Content-Type: application/json" \
  -d '{"message_id":"MSG-DEMO-001","sender_phone":"+6281234567890","customer_name":"Budi Santoso","message_text":"Aplikasi force close saat klik bayar!","timestamp":"2026-11-30T10:00:00Z"}'
```

Respons `202`:

```json
{ "incidentId": 15, "messageId": "MSG-DEMO-001", "status": "accepted" }
```

Jika `WEBHOOK_SECRET` diisi, tambahkan header `X-Webhook-Secret`.

## Struktur Singkat

```text
backend/        API, worker, Prisma schema, test
frontend/       Dashboard React
tests/e2e/      Smoke test Docker
docker/         Init MySQL
docs/           Screenshot
```

## Konfigurasi

Semua variabel ada di `.env.example`. Yang sering dipakai:

| Variable | Fungsi |
| --- | --- |
| `LLM_API_KEY` | Opsional; tanpa ini triage memakai fallback |
| `WEBHOOK_SECRET` | Opsional; jika diisi, header `X-Webhook-Secret` wajib |
| `MOCK_NOTION_FAIL_FIRST` / `MOCK_WHATSAPP_FAIL_FIRST` | Simulasi kegagalan |
| `HTTP_TIMEOUT_MS` / `RETRY_*` | Timeout dan retry integrasi |

## Batasan

- Notion dan WhatsApp masih mock; adapter disiapkan agar bisa diganti API asli.
- Sync `PENDING` yang tertinggal karena proses berhenti tidak pulih otomatis; gunakan
  tombol retry atau tambahkan outbox.

## Dokumen

- [`REVIEW_NOTES.md`](REVIEW_NOTES.md) — code review & analisis regresi Laravel (Bagian C)
- [`AI_USAGE.md`](AI_USAGE.md) — transparansi penggunaan AI (Bagian D)
