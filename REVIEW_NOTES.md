# REVIEW_NOTES — Code Review & Regression Analysis (Bagian C)

> **Bagian C — Existing System Code Review & Regression Check (Laravel / PHP)**
> Tidak ada kode Laravel yang ditulis/diubah. Dokumen ini adalah review sebelum PR
> dinaikkan ke production.
>
> **Verdict: Request changes — belum aman dirilis apa adanya.**
> Aman dirilis setelah blocking items di §5 terpenuhi.

## 1. Konteks PR

Aplikasi Laravel existing menangani status pesanan dan notifikasi pelanggan.
PR menambahkan pemanggilan `AiTriageClient::notifyIncident()` di akhir
`OrderStatusController::updateStatus()`:

```php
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
```

Alur saat ini:

1. Ambil order.
2. Simpan status baru ke database.
3. Kirim WhatsApp jika transisi ke `delayed`.
4. Panggil AI Triage secara **sinkron**.
5. Baru kembalikan response sukses.

Masalah utamanya bukan pada fitur AI-nya, tapi pada **cara memanggil layanan eksternal di
jalur utama** dan **kepemilikan notifikasi WhatsApp yang menjadi ganda**.

---

## 2. Jawaban Q1 — Risiko production jika `notifyIncident()` lambat/down

### 2.1 Titik paling berbahaya: efek samping setelah `save()`

`$order->save()` sudah commit sebelum `notifyIncident()` dipanggil. Jika panggilan AI
timeout/error, request berakhir `500` — tetapi **status order sudah berubah di database**.
Ini adalah *dual-write problem*: dua sistem (MySQL dan AI Triage) tidak berada dalam satu
transaksi, sehingga bisa terjadi **partial success**.

Dampak nyata:

- Pelanggan/admin melihat response gagal, padahal status sudah berubah.
- Klien melakukan retry → berpotensi membuat tiket/insiden ganda.
- Data di aplikasi utama dan data di AI Triage tidak konsisten.
- Tim support bingung karena status di UI berbeda dengan response error.

### 2.2 Skenario kegagalan

| Skenario | Dampak |
| --- | --- |
| AI Triage lambat 5–30 detik | Request `updateStatus` ikut lambat; worker PHP-FPM tertahan; antrean menumpuk; gateway timeout |
| AI Triage down / DNS error | Request `updateStatus` gagal setelah order tersimpan |
| AI mengembalikan 429/500 | Tidak ada retry/backoff; insiden tidak terkirim, tetapi response utama error |
| AI hang tanpa timeout | Worker tertahan lebih lama; pada traffic tinggi bisa menghabiskan seluruh worker pool |
| Client retry karena timeout | `notifyIncident` dipanggil ulang; tiket/insiden duplikat jika AI tidak idempotent |
| Dua request update bersamaan | Keduanya membaca `oldStatus` yang sama; notifikasi dan insiden bisa dobel |
| Traffic spike | Kegagalan satu layanan eksternal merambat ke endpoint utama (cascading failure) |
| Deploy/rollback | Rilis Laravel menjadi bergantung pada ketersediaan layanan AI |

### 2.3 Safeguard yang belum ada di PR

- Tidak ada `try/catch` — exception AI langsung menggagalkan request utama.
- Tidak ada timeout eksplisit.
- Tidak ada queue/job — panggilan jaringan terjadi di request lifecycle.
- Tidak ada retry + backoff + circuit breaker.
- Tidak ada idempotency key untuk `notifyIncident`.
- Tidak ada validasi nilai `status` (`Rule::in`).
- Tidak ada pemisahan antara “order berhasil diubah” dan “sinkronisasi AI berhasil”.
- Tidak ada metrik/log korelasi untuk mengukur latency dan failure rate integrasi.
- Tidak ada feature flag / mekanisme rollback cepat.

### 2.4 Dampak bisnis & severity

**Severity: High.** Endpoint `updateStatus` adalah alur operasional inti. Gangguan pada
layanan AI tidak boleh mengubah status pesanan menjadi “gagal” dari sudut pandang pengguna.
Satu insiden eksternal bisa terlihat seperti aplikasi utama down.

### 2.5 Rekomendasi arsitektur

Pisahkan “ubah status” dari “sinkronisasi AI”:

```text
Request updateStatus
  → validasi input
  → DB transaction + save
  → commit
  → dispatch domain event (afterCommit)
  → return 200/202

Queue worker (terpisah)
  → consume event
  → panggil AI Triage (timeout + retry + circuit breaker)
  → catat status sinkronisasi (pending/success/failed)
  → dead-letter + alert jika gagal permanen
```

Poin kunci:

1. **Jangan panggil layanan eksternal secara sinkron di request utama.** Gunakan
   `ShouldQueue` job/listener Laravel.
2. Dispatch setelah commit (`->afterCommit()` atau `DB::afterCommit`) agar job tidak
   membaca data yang belum tersimpan.
3. Beri **timeout**, **retry dengan backoff**, dan **circuit breaker** pada HTTP client.
4. Gunakan **idempotency key** (mis. `order_id + status transition + event_id`) agar retry
   tidak membuat tiket ganda.
5. Pertimbangkan **outbox pattern** jika kehilangan event tidak boleh terjadi: simpan event
   di tabel outbox dalam transaksi yang sama, lalu worker mengirimkannya.
6. Tambahkan **feature flag** agar integrasi bisa dimatikan tanpa rollback aplikasi.
7. Tambahkan **monitoring**: latency, error rate, jumlah job gagal, jumlah tiket duplikat.

Dengan desain ini, kegagalan AI hanya memengaruhi sinkronisasi (bisa di-retry), bukan
perubahan status order atau pengalaman pengguna.

---

## 3. Jawaban Q2 — Dampak regresi pada notifikasi WhatsApp existing

### 3.1 Perilaku existing

Saat status berubah menjadi `delayed`, `NotificationService::sendWhatsApp()` mengirim satu
pesan ke pelanggan. Ini adalah **satu-satunya pemilik pesan** untuk event tersebut saat ini.

### 3.2 Perilaku baru dari AI Triage

`notifyIncident()` mengirim `status` ke layanan AI. Jika layanan menganggapnya
`High`/`Critical`, layanan tersebut juga mengirim **auto-reply WhatsApp** ke nomor pelanggan
yang sama.

Artinya, satu perubahan status berpotensi memicu **dua pengirim pesan berbeda**:

```text
updateStatus(delayed)
  ├─ NotificationService → "Halo..., pesanan #123 terlambat."
  └─ AI Triage          → "Halo..., terima kasih atas laporannya..." (jika High/Critical)
```

### 3.3 Risiko regresi

| Risiko | Penjelasan |
| --- | --- |
| Double message | Pelanggan menerima dua pesan dalam beberapa detik untuk satu event yang sama |
| Duplicate saat retry | Jika request/queue di-retry, AI bisa mengirim ulang auto-reply |
| Out-of-order | Pesan AI bisa datang sebelum/sesudah template delay, membingungkan pelanggan |
| Isi tidak konsisten | Template delay dan auto-reply AI bisa berbeda nada/konteks |
| Loop | Jika auto-reply masuk kembali ke webhook (shared number/echo), bisa memicu triage baru |
| Rate limit / ban | Pengiriman ganda meningkatkan risiko limit provider WhatsApp |
| Kebijakan WhatsApp | Auto-reply di luar customer-service window bisa gagal atau butuh template |
| Beban support | Pelanggan membalas dua pesan; tim support menangani duplikasi |
| Audit sulit | Tidak ada satu log yang menunjukkan pesan mana yang dikirim oleh sistem mana |

### 3.4 Rekomendasi

1. **Satu pemilik komunikasi pelanggan.** Buat `CustomerNotificationOrchestrator` yang
   memutuskan pesan apa yang layak dikirim untuk satu event. `NotificationService` dan AI
   Triage tidak boleh mengirim langsung secara independen.
2. **Bedakan sumber event.** Auto-reply AI hanya untuk pesan **inbound dari pelanggan**.
   Untuk event sistem seperti perubahan status order, gunakan template resmi existing.
3. **Idempotency per pesan.** Kunci unik: `order_id + status + recipient + template_id`.
   Simpan log pengiriman; tolak pengiriman kedua.
4. **Dedupe & rate limit.** Terapkan cooldown per nomor dan batas harian.
5. **Audit log.** Catat channel, provider message ID, status, dan alasan pengiriman.
6. **Feature flag.** Nyalakan auto-reply AI per kanal/segmen, bukan global.
7. **Uji skenario duplikasi** di staging dengan nomor uji, bukan nomor pelanggan asli.

### 3.5 Skenario test yang wajib ada

- Transisi ke `delayed` sekali → tepat **1** pesan.
- Retry request yang sama → **0** pesan tambahan.
- `delayed → processing → delayed` (legit) → pesan hanya pada transisi yang disepakati.
- AI High/Critical + existing delay → hanya 1 pesan, atau 2 pesan dengan konten berbeda yang
  memang disengaja dan diuji.
- AI Triage down → notifikasi existing tetap terkirim.
- Worker retry → tidak ada pesan ganda.

---

## 4. Temuan tambahan pada snippet

Hal-hal kecil yang tetap relevan untuk review:

1. **String WhatsApp kurang spasi**: `"Halo{$order->customer_name}"` menghasilkan
   `"HaloBudi Santoso"`. Perbaiki menjadi `"Halo {$order->customer_name}"`.
2. **Tidak ada validasi `status`**: nilai arbitrer bisa masuk ke database. Gunakan
   `Rule::in([...])` / enum.
3. **Tidak ada otorisasi di snippet**: pastikan middleware/permission untuk endpoint ini
   sudah ada; jangan mengandalkan UI.
4. **`oldStatus` dibaca sebelum transaksi**: dua request bersamaan bisa sama-sama menganggap
   dirinya transisi. Gunakan row lock/transaksi atau bandingkan di level DB.
5. **`notifyIncident` tidak mengirim event ID**: sulit membuat idempotensi di sisi AI.
6. **Tidak ada timeout** pada `sendWhatsApp` existing maupun `notifyIncident` baru.
7. **Response sukses tidak membedakan** status order vs status sinkronisasi. Pertimbangkan
   field `sync_status` agar UI tidak menyesatkan.

---

## 5. Jawaban Q3 — Checklist pre-release & saran arsitektur

### 5.1 Blocking — wajib sebelum production

- [ ] **Validasi input** `status` (enum/`Rule::in`) dan otorisasi endpoint.
- [ ] **Pindahkan `notifyIncident` ke queue/job** (`ShouldQueue`), dispatch setelah commit.
- [ ] **Timeout + retry/backoff + circuit breaker** untuk semua panggilan eksternal.
- [ ] **`try/catch` di job** agar kegagalan integrasi tidak menggagalkan request utama.
- [ ] **Idempotency key** untuk AI Triage dan notifikasi WhatsApp.
- [ ] **Dedupe WhatsApp**: satu pemilik pesan, log pengiriman, cooldown per nomor.
- [ ] **Feature flag** untuk mengaktifkan/mematikan integrasi AI.
- [ ] **Monitoring & alert**: latency, error rate, job gagal, duplikasi tiket/pesan.
- [ ] **Test staging**: AI lambat, AI down, 429, 500, timeout, retry, duplicate request.
- [ ] **Rollback plan** yang tidak membutuhkan deploy ulang aplikasi utama.
- [ ] **Contract test** payload `notifyIncident` dengan tim AI (schema/versioning).

### 5.2 Should-have — sebelum atau segera setelah rilis

- [ ] Outbox pattern atau jaminan event tidak hilang.
- [ ] Correlation/request ID yang diteruskan ke AI Triage dan log notifikasi.
- [ ] Rate limit dan batas biaya LLM per tenant/kanal.
- [ ] Template WhatsApp yang disetujui + penanganan 24-hour window.
- [ ] Masking PII di log (nomor telepon, isi pesan).
- [ ] Dashboard operasional untuk status sinkronisasi (success/failed/retry).
- [ ] Dead-letter queue + runbook untuk job gagal permanen.
- [ ] Load test endpoint `updateStatus` saat layanan AI lambat.
- [ ] Dokumentasi kontrak API dan versi payload.

### 5.3 Saran implementasi (ilustrasi, bukan kode production)

```php
// Controller: jangan panggil AI di sini.
$validated = $request->validate([
    'status' => ['required', Rule::in(['processing', 'shipped', 'delayed', 'done'])],
]);

DB::transaction(function () use ($orderId, $validated) {
    $order = Order::whereKey($orderId)->lockForUpdate()->firstOrFail();
    $oldStatus = $order->status;
    $order->status = $validated['status'];
    $order->save();
});

OrderStatusUpdated::dispatch($order, $oldStatus)->afterCommit();

return response()->json([
    'message' => 'Order status updated successfully',
    'data' => $order,
]);
```

```php
final class SyncOrderStatusToAiTriage implements ShouldQueue
{
    use InteractsWithQueue, Queueable;

    public int $tries = 3;
    public int $timeout = 10;
    public array $backoff = [5, 30, 120];

    public function handle(AiTriageClient $client): void
    {
        $client->notifyIncident([
            'event_id' => $this->eventId,
            'order_id' => $this->orderId,
            'customer_phone' => $this->phone,
            'status' => $this->status,
        ]);
    }
}
```

Catatan: kode di atas hanya ilustrasi arah perbaikan; implementasi final tetap tanggung
jawab tim Laravel dan harus mengikuti pola queue/event yang sudah ada di aplikasi mereka.

### 5.4 Rencana rollout

1. Deploy dengan feature flag **off**.
2. Jalankan migrasi/queue worker; pastikan observability siap.
3. Aktifkan untuk sebagian kecil order (canary).
4. Pantau: error rate `updateStatus`, latency, jumlah job gagal, jumlah pesan ganda,
   jumlah tiket duplikat.
5. Naikkan persentase bertahap.
6. Siapkan rollback: matikan flag, hentikan consumer, bersihkan job yang belum diproses.

---

## 6. Kesimpulan

**PR ini belum layak dirilis apa adanya** karena:

1. Pemanggilan AI Triage bersifat sinkron dan tidak terlindungi di jalur utama setelah
   database commit — berisiko partial success, timeout, dan cascading failure.
2. Ada dua sumber notifikasi WhatsApp yang bisa menyebabkan pesan ganda/loop.
3. Belum ada validasi, idempotency, observability, feature flag, dan rencana rollback.

**Keputusan review: Request changes.** Setelah blocking checklist §5.1 terpenuhi dan diuji
di staging, arsitekturnya menjadi aman: perubahan status tetap cepat dan andal, sementara
sinkronisasi AI berjalan asinkron, idempotent, dan bisa di-retry tanpa mengganggu pelanggan.

### Pertanyaan untuk developer Laravel

1. Apakah `AiTriageClient` sudah idempotent terhadap `order_id + status`?
2. Apakah auto-reply WhatsApp untuk event sistem memang diinginkan, atau hanya untuk pesan
   masuk pelanggan?
3. Queue driver apa yang dipakai di production, dan apakah ada worker supervisor?
4. Berapa SLA latency endpoint `updateStatus`, dan berapa timeout AI yang disepakati?
5. Siapa yang memiliki template WhatsApp dan bagaimana proses approval-nya?
6. Apakah ada mekanisme dedupe pesan per nomor di level provider?
