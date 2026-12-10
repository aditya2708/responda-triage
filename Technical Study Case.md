# Technical Study Case

# 🚀 Technical Study Case: Smart Customer Feedback & Incident Triage System

> **Panduan Singkat untuk Kandidat:**
Dokumen ini berisi instruksi pengerjaan *technical study case*. Anda diperbolehkan dan didorong untuk menggunakan AI Coding Assistant (Cursor, Claude Code, OpenCode, ChatGPT, dll.) untuk mempercepat proses *development*, namun Anda bertanggung jawab penuh atas arsitektur, kualitas kode, keamanan, serta pemahaman terhadap setiap baris kode yang dikumpulkan.
> 

## 📋 Informasi Pengerjaan

- **Estimasi Waktu:** 48 – 72 Jam (Take-Home Assignment)
- **Sesi Lanjutan:** Live Code Walkthrough & Technical Review (30 – 45 Menit)
- **Format Pengumpulan:** Link GitHub/GitLab Repository (Private atau invite reviewer) + Dokumentasi lengkap di `README.md`

## 🎯 1. Latar Belakang & Tujuan Bisnis

Perusahaan sedang mengembangkan sistem otomatisasi untuk menangani keluhan dan masukan pelanggan yang masuk melalui kanal komunikasi (simulasi WhatsApp/Webhook) dan menyinkronkannya ke dalam *workspace* operasional (simulasi Notion/Database).

Selain membangun fitur baru (*greenfield*) menggunakan stack modern (React, Node.js/Python, dan AI), Anda juga diminta melakukan **tinjauan kode (*code review*) dan analisis dampak regresi (*regression check*)** pada cuplikan perubahan kode di aplikasi utama perusahaan (berbasis **Laravel**) sebelum dirilis ke *production*.

## 🛠️ 2. Spesifikasi Tugas (Deliverables)

### Bagian A: Backend & AI Orchestration Service (Python / Node.js)

Bangun layanan REST API menggunakan **Python (FastAPI/Flask)** atau **Node.js (NestJS/Express)** dengan spesifikasi berikut:

1. **Webhook Receiver (`POST /api/webhooks/incoming-message`)**
    - Menerima payload JSON dengan struktur minimal:
        
        ```json
        {
          "message_id": "MSG-2026-001",
          "sender_phone": "+6281234567890",
          "customer_name": "Budi Santoso",
          "message_text": "Aplikasi selalu force close saat saya klik tombol bayar!",
          "timestamp": "2026-11-30T10:00:00Z"
        }
        ```
        
    - Melakukan validasi payload dan menyimpan data mentah ke database (**PostgreSQL** atau **MySQL**).
2. **AI Triage & NLP Pipeline**
    - Integrasikan LLM API (OpenAI / Gemini / OpenRouter / atau *structured mock* jika tidak memiliki API key) untuk menganalisis `message_text` dan menghasilkan *structured output* (JSON) berupa:
        - **Category:** `Bug/Technical Issue` | `Billing` | `Feature Request` | `General Inquiry`
        - **Sentiment:** `Positive` | `Neutral` | `Negative`
        - **Urgency:** `Low` | `Medium` | `High` | `Critical`
        - **Summary:** Ringkasan tindakan (*actionable summary*) maksimal 2 kalimat.
    - *Catatan:* Pastikan parsing respons AI aman jika LLM mengembalikan format yang tidak sesuai harapan.
3. **Third-Party Integration (Simulation / Mock)**
    - Jika tingkat urgensi bernilai `High` atau `Critical`, sistem harus otomatis memicu:
        - **Notion Sync (Mock/API):** Membuat tiket insiden baru.
        - **WhatsApp Auto-Reply (Mock/API):** Mengirim balasan otomatis ke `sender_phone`.
    - Terapkan mekanisme *error handling* atau *retry* apabila layanan eksternal mengalami *timeout* atau gagal (misal: HTTP `429` atau `500`).

### Bagian B: Operational Monitoring Dashboard (React JS)

Bangun antarmuka web sederhana menggunakan **React JS (ES6+)** yang terhubung ke layanan backend di atas:

1. **Metrics Overview:** Menampilkan ringkasan total pesan masuk, distribusi kategori, dan jumlah tiket dengan urgensi `High`/`Critical`.
2. **Incident Feed Table:** Menampilkan daftar pesan hasil analisis AI lengkap dengan *badge* kategori, tingkat urgensi, status sinkronisasi (Notion & WhatsApp), serta fitur filter berdasarkan urgensi.
3. **Manual Override & Re-trigger:** Menyediakan aksi bagi tim operasional untuk mengubah kategori secara manual atau memicu ulang (*retry*) proses sinkronisasi yang gagal.

### Bagian C: Existing System Code Review & Regression Check (Laravel / PHP)

> **Catatan untuk Kandidat (No Coding Required):**
Anda **tidak perlu** membangun server Laravel atau menulis ulang fitur di Laravel. Bagian ini bertujuan mengevaluasi kemampuan Anda dalam membaca alur logika kode *existing* dan memvalidasi potensi dampak perubahan sebelum dirilis ke *production*.
> 

Perusahaan memiliki aplikasi utama berbasis Laravel yang menangani status pesanan dan notifikasi pelanggan. Tim developer Laravel mengajukan perubahan kode berikut (*Pull Request*) untuk menghubungkan aplikasi utama dengan layanan **AI Triage** yang Anda bangun di Bagian A:

```php
<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Services\NotificationService;
use App\Services\AiTriageClient;
use Illuminate\Http\Request;

class OrderStatusController extends Controller
{
    protected $notificationService;
    protected $aiTriageClient;

    public function __construct(NotificationService $notificationService, AiTriageClient $aiTriageClient)
    {
        $this->notificationService = $notificationService;
        $this->aiTriageClient = $aiTriageClient;
    }

    public function updateStatus(Request $request, $orderId)
    {
        $order = Order::findOrFail($orderId);
        $oldStatus = $order->status;

        $order->status = $request->input('status');
        $order->save();

        if ($order->status === 'delayed' && $oldStatus !== 'delayed') {
            $this->notificationService->sendWhatsApp(
                $order->customer_phone,
                "Halo{$order->customer_name}, pesanan #{$order->id} mengalami keterlambatan."
            );
        }

        $this->aiTriageClient->notifyIncident([
            'order_id' => $order->id,
            'customer_phone' => $order->customer_phone,
            'status' => $order->status,
        ]);

        return response()->json([
            'message' => 'Order status updated successfully',
            'data' => $order
        ]);
    }
}
```

**Pertanyaan Tinjauan (Tuliskan jawaban Anda di dalam file `REVIEW_NOTES.md`):**

1. **Validasi Alur Logika & Risiko Production:** Jika perubahan baru (`$this->aiTriageClient->notifyIncident(...)`) langsung dirilis ke *production* seperti di atas, risiko teknis apa yang dapat mengganggu fitur utama `updateStatus` (misalnya saat layanan AI Triage sedang lambat atau *down*)?
2. **Dampak Regresi & Pengalaman Pelanggan:** Potensi konflik atau regresi apa yang dapat terjadi pada sistem notifikasi WhatsApp *existing* apabila layanan AI Triage juga memicu balasan otomatis ke nomor pelanggan yang sama?
3. **Checklist Validasi Pre-Release:** Tanpa harus menulis kode implementasi penuh, poin pemeriksaan (*checklist*) dan saran perbaikan arsitektur apa saja yang akan Anda berikan kepada developer Laravel sebelum *Pull Request* ini disetujui untuk dirilis ke *production*?

### Bagian D: Quality Engineering, Docker & AI Workflow

1. **Automated Testing:**
    - Sertakan minimal **3 automated test** (menggunakan `Pytest`, `Jest`, atau framework testing lain yang relevan) yang menguji:
        1. Validasi payload webhook (sukses & gagal).
        2. Parsing output dari AI Triage.
        3. Skenario *fallback/error handling* saat API eksternal gagal.
2. **Containerization:**
    - Sediakan `Dockerfile` dan `docker-compose.yml` sehingga seluruh komponen aplikasi (Backend, Frontend, Database) dapat dijalankan secara lokal dengan mudah.
3. **Transparansi Penggunaan AI (`AI_USAGE.md`):**
    - Buat file `AI_USAGE.md` yang mendokumentasikan:
        - AI Coding Assistant apa yang Anda gunakan.
        - Contoh *prompt* utama yang Anda gunakan selama pengembangan.
        - Bagian kode atau logika mana yang dihasilkan oleh AI, serta *bug* atau kekurangan kode AI yang Anda temukan dan perbaiki secara manual.

## 📦 3. Checklist Pengumpulan (Repository Structure)

Pastikan repository Anda memiliki struktur yang rapi dan mencakup file berikut sebelum dikirimkan:

- [ ]  `/backend` — Source code layanan API & AI Orchestration
- [ ]  `/frontend` — Source code dashboard React JS
- [ ]  `/tests` — Automated test cases
- [ ]  `docker-compose.yml` & `.env.example` — Konfigurasi environment & container
- [ ]  `README.md` — Panduan instalasi, arsitektur sistem singkat, dan cara menjalankan test
- [ ]  `REVIEW_NOTES.md` — Catatan hasil *code review* & analisis regresi Laravel (Bagian C)
- [ ]  `AI_USAGE.md` — Dokumentasi kolaborasi dengan AI Coding Assistant (Bagian D)