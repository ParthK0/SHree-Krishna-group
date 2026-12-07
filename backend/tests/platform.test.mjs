import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';

const backendRoot = path.resolve(import.meta.dirname, '..');
process.chdir(backendRoot);

await import(pathToFileURL(path.join(backendRoot, 'node_modules/dotenv/config.js')).href);

const validationMod = await import(pathToFileURL(path.join(backendRoot, 'dist/utils/validation.js')).href);
const invoiceMod = await import(pathToFileURL(path.join(backendRoot, 'dist/services/invoice.service.js')).href);
const pdfMod = await import(pathToFileURL(path.join(backendRoot, 'dist/services/pdf.service.js')).href);
const notifyMod = await import(pathToFileURL(path.join(backendRoot, 'dist/services/notification.service.js')).href);
const appMod = await import(pathToFileURL(path.join(backendRoot, 'dist/app.js')).href);

const {
  isIndianMobile,
  isValidGSTIN,
  isValidPAN,
  isValidVehicleNumber,
  isValidDrivingLicence,
  isValidSlug,
  sanitizeSearchQuery,
  isValidStorageObjectPath,
  timingSafeEqualHex,
} = validationMod;
const { calculateFreightGst } = invoiceMod;
const { generateGstInvoicePdf, generateLorryReceiptPdf } = pdfMod;
const { buildBrandedEmailHtml } = notifyMod;
const app = appMod.default?.default || appMod.default;

let server;
let baseUrl;

before(async () => {
  server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('security validators block PostgREST filter injection and path traversal', () => {
  assert.equal(isIndianMobile('+91 97848 00833'), true);
  assert.equal(isIndianMobile('5123456789'), false);

  assert.equal(isValidGSTIN('08KEYPK3684A1ZV'), true);
  assert.equal(isValidGSTIN('INVALID123'), false);

  assert.equal(isValidPAN('ABCDE1234F'), true);
  assert.equal(isValidPAN('ABC'), false);

  assert.equal(isValidVehicleNumber('RJ-14-GC-1234'), true);
  assert.equal(isValidDrivingLicence('RJ14 20190012345'), true);

  assert.equal(isValidSlug('jaipur-to-delhi-transport'), true);
  assert.equal(isValidSlug('bad,slug.eq.x'), false);
  assert.equal(isValidSlug('../etc/passwd'), false);

  const cleaned = sanitizeSearchQuery('jaipur),user_id.neq.null;drop%');
  assert.equal(cleaned.includes(','), false);
  assert.equal(cleaned.includes('('), false);
  assert.equal(cleaned.includes(')'), false);
  assert.equal(cleaned.includes('%'), false);
  assert.equal(cleaned.includes(';'), false);

  const uid = '11111111-1111-1111-1111-111111111111';
  assert.equal(isValidStorageObjectPath(`${uid}/rc-123.pdf`, uid), true);
  assert.equal(isValidStorageObjectPath(`${uid}/../../secret.pdf`, uid), false);
  assert.equal(isValidStorageObjectPath(`other-user/rc.pdf`, uid), false);
  assert.equal(isValidStorageObjectPath(`https://evil.test/x.pdf`), false);

  const hex = crypto.createHash('sha256').update('sample').digest('hex');
  assert.equal(timingSafeEqualHex(hex, hex), true);
  assert.equal(timingSafeEqualHex(hex, hex.slice(0, -1) + (hex.endsWith('0') ? '1' : '0')), false);
  assert.equal(timingSafeEqualHex(hex, 'short'), false);
});

test('GST freight calculator splits CGST/SGST intra-state vs IGST inter-state accurately', () => {
  const rcm = calculateFreightGst({ taxableAmountInr: 25000, gstMode: 'rcm_5', customerGstin: '27AAAAA0000A1Z5' });
  assert.equal(rcm.gstRatePct, 5);
  assert.equal(rcm.totalInvoiceInr, 25000);
  assert.equal(rcm.taxPayableByOperatorInr, 0);

  const intra = calculateFreightGst({ taxableAmountInr: 10000, gstMode: 'fcm_12', customerGstin: '08KEYPK3684A1ZV' });
  assert.equal(intra.isInterState, false);
  assert.equal(intra.cgstInr, 600);
  assert.equal(intra.sgstInr, 600);
  assert.equal(intra.igstInr, 0);
  assert.equal(intra.totalInvoiceInr, 11200);

  const inter = calculateFreightGst({ taxableAmountInr: 10000, gstMode: 'fcm_12', customerGstin: '27AAAAA0000A1Z5' });
  assert.equal(inter.isInterState, true);
  assert.equal(inter.cgstInr, 0);
  assert.equal(inter.sgstInr, 0);
  assert.equal(inter.igstInr, 1200);
  assert.equal(inter.totalInvoiceInr, 11200);

  const unreg = calculateFreightGst({ taxableAmountInr: 10000, gstMode: 'unregistered' });
  assert.equal(unreg.gstRatePct, 0);
  assert.equal(unreg.totalInvoiceInr, 10000);
});

test('PDF generator emits valid PDF 1.4 Invoice and Lorry Receipt buffers', () => {
  const booking = {
    reference_id: 'SKT-BK-202612-ABCD',
    customer_name: 'Ramesh Agarwal',
    company_name: 'Agarwal Steel Traders',
    phone: '+91 9876543210',
    pickup_location: 'Jaipur',
    drop_location: 'Mumbai',
    goods_type: 'TMT Steel Bars',
    weight: '15 Tons',
    truck_type: '32ft Container',
    lr_number: 'LR-261204-X1Y2',
    assigned_vehicle_number: 'RJ14GC1234',
    assigned_driver_name: 'Vikram Singh',
    quoted_amount_inr: 42000,
    advance_paid_inr: 10000,
    created_at: '2026-12-04T10:00:00Z',
  };
  const invoice = {
    invoice_number: 'INV-261204-Z999',
    taxable_amount_inr: 42000,
    cgst_inr: 0,
    sgst_inr: 0,
    igst_inr: 0,
    total_inr: 42000,
    gst_mode: 'rcm_5',
    customer_gstin: '08KEYPK3684A1ZV',
    issued_at: '2026-12-04T12:00:00Z',
  };

  const invPdf = generateGstInvoicePdf({ booking, invoice }).toString('utf8');
  assert.ok(invPdf.startsWith('%PDF-1.4\n'));
  assert.ok(invPdf.trim().endsWith('%%EOF'));
  assert.ok(invPdf.includes('INV-261204-Z999'));
  assert.ok(invPdf.includes('08KEYPK3684A1ZV'));

  const lrPdf = generateLorryReceiptPdf(booking).toString('utf8');
  assert.ok(lrPdf.startsWith('%PDF-1.4\n'));
  assert.ok(lrPdf.trim().endsWith('%%EOF'));
  assert.ok(lrPdf.includes('LR-261204-X1Y2'));
  assert.ok(lrPdf.includes('RJ14GC1234'));
});

test('branded HTML email builder includes company logo, escapes XSS, and separates customer/admin CTAs', () => {
  const customerHtml = buildBrandedEmailHtml({
    audience: 'customer',
    event: 'quote_ready',
    title: 'Quote Ready <script>alert(1)</script>',
    message: 'Jaipur to Delhi freight quote ready.',
    metadata: { referenceId: 'SKT-BK-202612-AA11', totalInr: 18500 },
  });
  assert.ok(customerHtml.includes('/images/logo.png'));
  assert.ok(customerHtml.includes('08KEYPK3684A1ZV'));
  assert.ok(customerHtml.includes('Track Shipment'));
  assert.equal(customerHtml.includes('<script>'), false);
  assert.equal(customerHtml.includes('Open Admin Console'), false);

  const adminHtml = buildBrandedEmailHtml({
    audience: 'admin',
    event: 'booking_created',
    title: 'New Booking',
    message: 'Check new lead.',
    recipientPhone: '9784800833',
    recipientEmail: 'shipper@example.com',
  });
  assert.ok(adminHtml.includes('Open Admin Console'));
  assert.ok(adminHtml.includes('shipper@example.com'));

  const welcomeHtml = buildBrandedEmailHtml({
    audience: 'customer',
    event: 'welcome',
    title: 'Welcome to Shree Krishna Transport Network!',
    message: 'Line 1\nLine 2',
    ctaLabel: 'Book a Truck',
    ctaUrl: 'https://www.shree-krishna-transport.org/book-truck',
  });
  assert.ok(welcomeHtml.includes('WELCOME ABOARD'));
  assert.ok(welcomeHtml.includes('Book a Truck'));
  assert.ok(welcomeHtml.includes('Line 1<br />Line 2'));
});

test('API security boundaries enforce auth, CORS, slug checks, bot defense, and webhook HMAC', async () => {
  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);

  const routes = await fetch(`${baseUrl}/api/routes`);
  assert.equal(routes.status, 200);

  const badSlug = await fetch(`${baseUrl}/api/routes/bad,slug.eq.1`);
  assert.equal(badSlug.status, 400);

  const sitemap = await fetch(`${baseUrl}/api/routes/sitemap.xml`);
  assert.equal(sitemap.status, 200);
  const xml = await sitemap.text();
  assert.ok(xml.includes('<urlset'));
  assert.ok(xml.includes('/track</loc>'));
  assert.ok(xml.includes('/requirement-request</loc>'));

  const protectedGets = [
    '/api/account/me',
    '/api/account/admin/analytics',
    '/api/account/bookings/11111111-1111-1111-1111-111111111111/pdf',
  ];
  for (const endpoint of protectedGets) {
    const r = await fetch(`${baseUrl}${endpoint}`);
    assert.equal(r.status, 401, `Expected 401 for unauthenticated GET ${endpoint}`);
  }

  for (const endpoint of ['/api/payments/create-order', '/api/payments/verify', '/api/payments/offline']) {
    const r = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(r.status, 401, `Expected 401 for unauthenticated POST ${endpoint}`);
  }

  const honeypotRes = await fetch(`${baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ _hp_website: 'http://spam.example' }),
  });
  assert.equal(honeypotRes.status, 400);
  const honeypotJson = await honeypotRes.json();
  assert.equal(honeypotJson.error?.code, 'BOT_HONEYPOT_TRIGGERED');

  const fastBotRes = await fetch(`${baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ _formStartedAt: Date.now() }),
  });
  assert.equal(fastBotRes.status, 400);
  const fastBotJson = await fastBotRes.json();
  assert.equal(fastBotJson.error?.code, 'BOT_TIMING_TOO_FAST');

  const invalidBooking = await fetch(`${baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ _formStartedAt: Date.now() - 10000 }),
  });
  if (process.env.TURNSTILE_SECRET_KEY?.trim()) {
    assert.equal(invalidBooking.status, 403);
    const invalidJson = await invalidBooking.json();
    assert.equal(invalidJson.error?.code, 'TURNSTILE_TOKEN_MISSING');
  } else {
    assert.equal(invalidBooking.status, 422);
  }

  const trackMissing = await fetch(`${baseUrl}/api/track`);
  assert.equal(trackMissing.status, 400);

  const trackUnknown = await fetch(`${baseUrl}/api/track?ref=SKT-NONEXISTENT&phoneLast4=9999`);
  assert.equal(trackUnknown.status, 404);

  const corsBad = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://evil-untrusted-origin.example' },
  });
  assert.equal(corsBad.status, 403);

  const webhookInvalid = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': 'deadbeef',
    },
    body: JSON.stringify({ event: 'payment.captured' }),
  });
  assert.ok(webhookInvalid.status === 400 || webhookInvalid.status === 401);
});

