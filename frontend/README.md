# Frontend — Feedback Triage Dashboard

Dashboard operasional React untuk **Smart Customer Feedback & Incident Triage System**.

## Menjalankan

```bash
npm install
npm run dev
# http://localhost:5173
# Vite mem-proxy /api ke http://localhost:3000
```

Backend harus berjalan di port `3000` (lihat README root).

## Build produksi

```bash
npm run build
npm run preview
```

Build statis disajikan oleh nginx di Docker; lihat `Dockerfile` dan `nginx.conf`.

## Struktur

```text
src/
├── api/          # client fetch + tipe + hooks TanStack Query
├── components/   # metric strip, rail prioritas, feed, dialog, toast
├── hooks/        # useDebouncedValue
├── lib/          # konstanta label/warna + formatter
├── App.tsx       # state filter, query, handler aksi
├── main.tsx      # QueryClientProvider + font + styles
└── styles.css    # design tokens & seluruh styling responsif
```

## Catatan desain

- Arah visual: “meja triase operasional” — command bar navy, rail prioritas,
  instrument strip, dan dispatch log.
- Tipografi: Sora (UI) + Newsreader (angka/heading), dibundel lewat Fontsource.
- Desktop memakai tabel; layar ≤900px memakai kartu agar badge, status sync, dan aksi
  tetap terlihat tanpa scroll horizontal.

Dokumentasi lengkap ada di [`../README.md`](../README.md).
