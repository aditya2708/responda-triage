import assert from 'node:assert/strict';

const BASE_URL = (process.env.BASE_URL ?? 'http://localhost:8080').replace(
  /\/$/,
  '',
);
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET ?? '';
const RUN_ID = `SMOKE-${Date.now()}`;

const payload = {
  message_id: RUN_ID,
  sender_phone: '+6281234567890',
  customer_name: 'E2E Smoke Test',
  message_text:
    'Aplikasi selalu force close saat saya klik tombol bayar. Mohon segera dicek.',
  timestamp: new Date().toISOString(),
};

async function request(path, options = {}) {
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers ?? {}),
  };

  if (WEBHOOK_SECRET) {
    headers['X-Webhook-Secret'] = WEBHOOK_SECRET;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });
  const text = await response.text();
  let body = null;

  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  return { response, body };
}

function expectStatus(response, status, label) {
  if (response.status !== status) {
    throw new Error(`${label}: expected HTTP ${status}, got ${response.status}`);
  }
}

async function waitFor(label, predicate, timeoutMs = 20_000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Timeout menunggu: ${label}`);
}

async function main() {
  console.log(`E2E smoke test → ${BASE_URL}`);

  const home = await fetch(BASE_URL);
  expectStatus(home, 200, 'GET /');
  const html = await home.text();
  assert.ok(html.includes('Sinyal'), 'HTML dashboard tidak berisi "Sinyal"');
  console.log('✓ frontend menyajikan dashboard');

  const health = await request('/api/health');
  expectStatus(health.response, 200, 'GET /api/health');
  assert.equal(health.body.status, 'ok');
  assert.equal(health.body.database, 'up');
  console.log('✓ health API & database terhubung');

  const webhook = await request('/api/webhooks/incoming-message', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  expectStatus(webhook.response, 202, 'POST /api/webhooks/incoming-message');
  assert.equal(webhook.body.status, 'accepted');
  console.log(`✓ webhook diterima (${RUN_ID})`);

  let incident;

  await waitFor('triage selesai', async () => {
    const list = await request(
      `/api/incidents?limit=5&search=${encodeURIComponent(RUN_ID)}`,
    );
    if (list.response.status !== 200) {
      return false;
    }
    incident = list.body.data?.[0];
    return Boolean(
      incident && incident.aiStatus === 'COMPLETED' && incident.category,
    );
  });

  console.log(
    `✓ triage selesai — ${incident.category} / ${incident.urgency} / fallback=${incident.aiIsFallback}`,
  );

  const metrics = await request('/api/metrics');
  expectStatus(metrics.response, 200, 'GET /api/metrics');
  assert.ok(metrics.body.totalMessages >= 1);
  assert.ok(typeof metrics.body.byCategory === 'object');
  console.log(
    `✓ metrics — total=${metrics.body.totalMessages}, high/critical=${metrics.body.highCriticalTickets}`,
  );

  const override = await request(`/api/incidents/${incident.id}/category`, {
    method: 'PATCH',
    body: JSON.stringify({ category: 'BILLING', urgency: 'MEDIUM' }),
  });
  expectStatus(
    override.response,
    200,
    `PATCH /api/incidents/${incident.id}/category`,
  );
  assert.equal(override.body.data.category, 'BILLING');
  assert.equal(override.body.data.isManualOverride, true);
  console.log('✓ manual override kategori tersimpan');

  const detail = await request(`/api/incidents/${incident.id}`);
  expectStatus(detail.response, 200, `GET /api/incidents/${incident.id}`);
  assert.equal(detail.body.data.messageId, RUN_ID);
  console.log('✓ detail insiden konsisten');

  console.log('\nE2E smoke test selesai tanpa error.');
  console.log(`Insiden test tersimpan dengan ID ${incident.id} (${RUN_ID}).`);
}

main().catch((error) => {
  console.error('\nE2E smoke test gagal:');
  console.error(error);
  process.exitCode = 1;
});
