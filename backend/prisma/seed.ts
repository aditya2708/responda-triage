import { prisma } from '../src/db/prisma.js';

interface SeedIncident {
  messageId: string;
  senderPhone: string;
  customerName: string;
  messageText: string;
  hoursAgo: number;
  category:
    | 'BUG_TECHNICAL'
    | 'BILLING'
    | 'FEATURE_REQUEST'
    | 'GENERAL_INQUIRY'
    | null;
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | null;
  urgency: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | null;
  summary: string | null;
  aiStatus: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  aiIsFallback?: boolean;
  notionStatus: 'SKIPPED' | 'PENDING' | 'SUCCESS' | 'FAILED';
  whatsappStatus: 'SKIPPED' | 'PENDING' | 'SUCCESS' | 'FAILED';
  notionAttempts?: number;
  whatsappAttempts?: number;
  lastError?: string | null;
  isManualOverride?: boolean;
}

const seedIncidents: SeedIncident[] = [
  {
    messageId: 'DEMO-2026-001',
    senderPhone: '+6281234567890',
    customerName: 'Budi Santoso',
    messageText:
      'Aplikasi selalu force close saat saya klik tombol bayar. Sudah coba 3 kali tetap keluar sendiri.',
    hoursAgo: 0.4,
    category: 'BUG_TECHNICAL',
    sentiment: 'NEGATIVE',
    urgency: 'CRITICAL',
    summary:
      'Aplikasi crash saat pengguna menekan tombol bayar. Blokir alur pembayaran perlu segera diperiksa tim teknis.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SUCCESS',
    whatsappStatus: 'SUCCESS',
    notionAttempts: 3,
    whatsappAttempts: 1,
    aiIsFallback: true,
  },
  {
    messageId: 'DEMO-2026-002',
    senderPhone: '+6281299887766',
    customerName: 'Siti Rahmawati',
    messageText:
      'Saya sudah transfer Rp450.000 tapi status pesanan masih pending sejak kemarin. Mohon dicek.',
    hoursAgo: 1.2,
    category: 'BILLING',
    sentiment: 'NEGATIVE',
    urgency: 'HIGH',
    summary:
      'Pembayaran sudah dilakukan tetapi status pesanan belum berubah. Perlu verifikasi manual ke penyedia pembayaran.',
    aiStatus: 'COMPLETED',
    notionStatus: 'FAILED',
    whatsappStatus: 'SUCCESS',
    notionAttempts: 3,
    whatsappAttempts: 1,
    lastError: 'NOTION: Simulasi Notion gagal membuat tiket (HTTP 500)',
  },
  {
    messageId: 'DEMO-2026-003',
    senderPhone: '+6285712345678',
    customerName: 'Andi Pratama',
    messageText:
      'Data pesanan saya hilang semua setelah update aplikasi tadi pagi. Ini sangat merugikan.',
    hoursAgo: 2.3,
    category: 'BUG_TECHNICAL',
    sentiment: 'NEGATIVE',
    urgency: 'CRITICAL',
    summary:
      'Riwayat pesanan pengguna hilang setelah pembaruan aplikasi. Eskalasi ke tim data dan engineering.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SUCCESS',
    whatsappStatus: 'FAILED',
    notionAttempts: 1,
    whatsappAttempts: 3,
    lastError: 'WHATSAPP: Simulasi WhatsApp gagal mengirim balasan (HTTP 500)',
  },
  {
    messageId: 'DEMO-2026-004',
    senderPhone: '+6281355566677',
    customerName: 'Dewi Lestari',
    messageText:
      'Login gagal terus, kode OTP tidak pernah masuk ke nomor saya. Sudah coba kirim ulang berkali-kali.',
    hoursAgo: 3.1,
    category: 'BUG_TECHNICAL',
    sentiment: 'NEGATIVE',
    urgency: 'HIGH',
    summary:
      'Pengguna tidak menerima OTP sehingga tidak bisa login. Periksa layanan pengiriman SMS dan rate limit OTP.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SUCCESS',
    whatsappStatus: 'SUCCESS',
    notionAttempts: 2,
    whatsappAttempts: 1,
  },
  {
    messageId: 'DEMO-2026-005',
    senderPhone: '+6287811122233',
    customerName: 'Rizky Hidayat',
    messageText:
      'Tagihan bulan ini terpotong dua kali. Mohon bantu cek dan kembalikan kelebihan pembayarannya.',
    hoursAgo: 4.5,
    category: 'BILLING',
    sentiment: 'NEGATIVE',
    urgency: 'HIGH',
    summary:
      'Terdapat indikasi double charge pada tagihan bulanan. Perlu rekonsiliasi dan refund ke pelanggan.',
    aiStatus: 'COMPLETED',
    notionStatus: 'PENDING',
    whatsappStatus: 'PENDING',
  },
  {
    messageId: 'DEMO-2026-006',
    senderPhone: '+6281999001122',
    customerName: 'Maya Kusuma',
    messageText:
      'Mohon tambahkan mode gelap di aplikasi, nyaman dipakai malam hari.',
    hoursAgo: 6.2,
    category: 'FEATURE_REQUEST',
    sentiment: 'NEUTRAL',
    urgency: 'LOW',
    summary:
      'Permintaan fitur mode gelap untuk kenyamanan penggunaan malam. Masukkan ke backlog produk.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
  },
  {
    messageId: 'DEMO-2026-007',
    senderPhone: '+6281255667788',
    customerName: 'Fajar Nugroho',
    messageText:
      'Aplikasi terasa lambat saat membuka riwayat transaksi yang sudah banyak. Mohon dioptimalkan.',
    hoursAgo: 8.7,
    category: 'BUG_TECHNICAL',
    sentiment: 'NEUTRAL',
    urgency: 'MEDIUM',
    summary:
      'Riwayat transaksi memuat lambat seiring bertambahnya data. Perlu evaluasi pagination dan query.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
  },
  {
    messageId: 'DEMO-2026-008',
    senderPhone: '+6281388899900',
    customerName: 'Nadia Putri',
    messageText:
      'Refund saya belum masuk setelah 7 hari sejak pengajuan. Sudah dihubungi CS tapi belum ada kabar.',
    hoursAgo: 11.3,
    category: 'BILLING',
    sentiment: 'NEGATIVE',
    urgency: 'HIGH',
    summary:
      'Refund melewati batas 7 hari dan belum ada tindak lanjut. Eskalasi ke tim finance untuk penyelesaian.',
    aiStatus: 'COMPLETED',
    notionStatus: 'FAILED',
    whatsappStatus: 'FAILED',
    notionAttempts: 3,
    whatsappAttempts: 3,
    lastError:
      'NOTION: Simulasi Notion gagal membuat tiket (HTTP 500); WHATSAPP: Simulasi WhatsApp gagal mengirim balasan (HTTP 500)',
  },
  {
    messageId: 'DEMO-2026-009',
    senderPhone: '+6281700011122',
    customerName: 'Agus Setiawan',
    messageText:
      'Terima kasih, pengiriman pesanan saya cepat dan paketnya lengkap. Pelayanan bagus.',
    hoursAgo: 14.6,
    category: 'GENERAL_INQUIRY',
    sentiment: 'POSITIVE',
    urgency: 'LOW',
    summary:
      'Pelanggan puas dengan kecepatan pengiriman dan kelengkapan paket. Tidak ada tindakan lanjutan.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
  },
  {
    messageId: 'DEMO-2026-010',
    senderPhone: '+6281266677788',
    customerName: 'Rina Marlina',
    messageText:
      'Bagaimana cara mengubah alamat pengiriman setelah pesanan dibuat?',
    hoursAgo: 18.2,
    category: 'GENERAL_INQUIRY',
    sentiment: 'NEUTRAL',
    urgency: 'LOW',
    summary:
      'Pengguna menanyakan cara mengubah alamat pengiriman. Arahkan ke menu detail pesanan sebelum status dikemas.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
  },
  {
    messageId: 'DEMO-2026-011',
    senderPhone: '+6281455544433',
    customerName: 'Bayu Firmansyah',
    messageText:
      'Force close saat upload foto profil ukuran besar. Sudah beberapa kali dicoba.',
    hoursAgo: 22.8,
    category: 'BUG_TECHNICAL',
    sentiment: 'NEGATIVE',
    urgency: 'HIGH',
    summary:
      'Unggah foto profil ukuran besar menyebabkan aplikasi tertutup. Periksa validasi ukuran dan penanganan memori.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SUCCESS',
    whatsappStatus: 'SUCCESS',
    notionAttempts: 1,
    whatsappAttempts: 1,
    isManualOverride: true,
  },
  {
    messageId: 'DEMO-2026-012',
    senderPhone: '+6281522233344',
    customerName: 'Intan Permata',
    messageText:
      'Saran: tambahkan filter tanggal dan status di halaman riwayat agar lebih mudah mencari transaksi lama.',
    hoursAgo: 27.5,
    category: 'FEATURE_REQUEST',
    sentiment: 'NEUTRAL',
    urgency: 'LOW',
    summary:
      'Permintaan filter tanggal dan status pada riwayat transaksi. Kandidat peningkatan UX berikutnya.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
  },
  {
    messageId: 'DEMO-2026-013',
    senderPhone: '+6281844455566',
    customerName: 'Hendra Wijaya',
    messageText:
      'Aplikasi tidak bisa dibuka sama sekali sejak semalam. Sudah restart HP tetap sama.',
    hoursAgo: 31.4,
    category: null,
    sentiment: null,
    urgency: null,
    summary: null,
    aiStatus: 'FAILED',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
    lastError: 'LLM timeout setelah 20000ms',
  },
  {
    messageId: 'DEMO-2026-014',
    senderPhone: '+6281133322211',
    customerName: 'Larasati',
    messageText:
      'Fitur export laporan ke Excel sangat membantu pekerjaan saya. Terima kasih!',
    hoursAgo: 36.8,
    category: 'FEATURE_REQUEST',
    sentiment: 'POSITIVE',
    urgency: 'LOW',
    summary:
      'Pelanggan memberikan apresiasi untuk fitur export Excel. Tidak ada tindakan lanjutan.',
    aiStatus: 'COMPLETED',
    notionStatus: 'SKIPPED',
    whatsappStatus: 'SKIPPED',
  },
];

async function main(): Promise<void> {
  // Bersihkan data demo lama dari verifikasi E2E agar dashboard seed tetap rapi.
  await prisma.incident.deleteMany({
    where: { messageId: { startsWith: 'DEMO-E2E-' } },
  });

  // Hapus audit log lama untuk data demo agar seed idempotent dan bersih.
  await prisma.syncLog.deleteMany({
    where: {
      incident: { messageId: { startsWith: 'DEMO-2026-' } },
    },
  });

  for (const incident of seedIncidents) {
    const receivedAt = new Date(
      Date.now() - incident.hoursAgo * 60 * 60 * 1000,
    );

    const data = {
      senderPhone: incident.senderPhone,
      customerName: incident.customerName,
      messageText: incident.messageText,
      receivedAt,
      createdAt: receivedAt,
      category: incident.category,
      sentiment: incident.sentiment,
      urgency: incident.urgency,
      summary: incident.summary,
      aiStatus: incident.aiStatus,
      aiIsFallback: incident.aiIsFallback ?? false,
      notionStatus: incident.notionStatus,
      whatsappStatus: incident.whatsappStatus,
      notionAttempts: incident.notionAttempts ?? 0,
      whatsappAttempts: incident.whatsappAttempts ?? 0,
      lastError: incident.lastError ?? null,
      isManualOverride: incident.isManualOverride ?? false,
    };

    await prisma.incident.upsert({
      where: { messageId: incident.messageId },
      update: data,
      create: { messageId: incident.messageId, ...data },
    });
  }

  const total = await prisma.incident.count();
  console.log(`Seed selesai. Total incident di database: ${total}`);
}

main()
  .catch((error: unknown) => {
    console.error('Seed gagal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
