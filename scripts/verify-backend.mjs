/**
 * Automated Backend Security, Secret Shield, Rate-Limiter & SEO Verification Script
 * Run against a running Next.js server: node scripts/verify-backend.mjs
 */

import dotenv from 'dotenv';
import { MongoClient } from 'mongodb';

dotenv.config({ path: '.env.local' });

const BASE_URL = process.env.VERIFY_BASE_URL || 'http://localhost:3000';
const MONGODB_URI = process.env.MONGODB_URI;

let passed = 0;
let failed = 0;

function assert(condition, label, details = '') {
  if (condition) {
    console.log(`✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${label}${details ? ` — ${details}` : ''}`);
    failed++;
  }
}

async function run() {
  console.log(`\n🔍 Verifying Backend at ${BASE_URL}...\n`);

  // 1. Secret Shield on Public /api/config
  const pubCfgRes = await fetch(`${BASE_URL}/api/config`);
  const pubCfgJson = await pubCfgRes.json();
  assert(pubCfgRes.status === 200 && pubCfgJson.success === true, 'GET /api/config returns 200');
  const pubTracking = pubCfgJson.data?.tracking || {};
  assert(
    !('metaCapiToken' in pubTracking) && !('tiktokEventsApiToken' in pubTracking),
    'Public /api/config strips metaCapiToken & tiktokEventsApiToken'
  );
  assert(
    !pubCfgJson.data?.courier?.steadfast?.secretKey && !pubCfgJson.data?.payment?.sslCommerz?.storePass,
    'Public /api/config strips courier & payment secrets'
  );

  // 2. Strict Auth Enforcement on /api/config?admin=true & PUT /api/config
  const unauthAdminCfg = await fetch(`${BASE_URL}/api/config?admin=true`);
  assert(
    unauthAdminCfg.status === 401,
    'Unauthenticated GET /api/config?admin=true returns 401 UNAUTHORIZED',
    `got ${unauthAdminCfg.status}`
  );

  const unauthPutCfg = await fetch(`${BASE_URL}/api/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert(
    unauthPutCfg.status === 401,
    'Unauthenticated PUT /api/config returns 401 UNAUTHORIZED',
    `got ${unauthPutCfg.status}`
  );

  // 3. Better Auth Admin Sign-In + Authorized /api/config?admin=true
  const loginRes = await fetch(`${BASE_URL}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@aurem.com',
      password: 'AdminPassword123!',
    }),
  });
  const setCookie = loginRes.headers.get('set-cookie') || '';
  if (loginRes.ok && setCookie) {
    const cookieHeader = setCookie
      .split(',')
      .map((c) => c.split(';')[0].trim())
      .join('; ');
    const authAdminCfg = await fetch(`${BASE_URL}/api/config?admin=true`, {
      headers: { Cookie: cookieHeader },
    });
    assert(
      authAdminCfg.status === 200,
      'Authenticated SUPER_ADMIN GET /api/config?admin=true returns 200',
      `got ${authAdminCfg.status}`
    );
  } else {
    console.warn('⚠️ Skipping authenticated test (admin@aurem.com login failed or not seeded).');
  }

  // 4. Rate Limiter Test on /api/coupons/validate (limit: 15 / 300s)
  let hit429 = false;
  for (let i = 0; i < 17; i++) {
    const res = await fetch(`${BASE_URL}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.77' },
      body: JSON.stringify({ code: 'NONEXISTENT', subtotal: 1000 }),
    });
    if (res.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert(hit429, 'Rate limiter blocks burst requests with 429 RATE_LIMITED');

  // Cleanup test RateLimit key in MongoDB
  if (MONGODB_URI) {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    await client.db().collection('ratelimits').deleteOne({ key: 'coupon:ip:198.51.100.77' });
    await client.close();
  }

  // 5. Steadfast Webhook Validation
  const sfRes = await fetch(`${BASE_URL}/api/webhooks/steadfast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert(
    sfRes.status === 400,
    'POST /api/webhooks/steadfast validates missing consignment_id/invoice (400)',
    `got ${sfRes.status}`
  );

  // 6. SEO Routes (/robots.txt & /sitemap.xml)
  const robotsRes = await fetch(`${BASE_URL}/robots.txt`);
  const robotsText = await robotsRes.text();
  assert(
    robotsRes.status === 200 && robotsText.includes('Disallow: /admin/'),
    'GET /robots.txt returns 200 and disallows /admin/'
  );

  const sitemapRes = await fetch(`${BASE_URL}/sitemap.xml`);
  const sitemapText = await sitemapRes.text();
  assert(
    sitemapRes.status === 200 && sitemapText.includes('<urlset'),
    'GET /sitemap.xml returns 200 valid XML'
  );

  console.log(`\n📊 Summary: ${passed} passed, ${failed} failed.\n`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Verification script error:', err);
  process.exit(1);
});
