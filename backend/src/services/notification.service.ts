import { getSupabaseAdmin } from '../lib/supabase.js';

export interface NotificationPayload {
  event: string;
  title: string;
  message: string;
  userId?: string | null;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  metadata?: Record<string, string | number | undefined>;
  ctaLabel?: string;
  ctaUrl?: string;
  skipAdmin?: boolean;
}

const SITE_ORIGIN = (process.env.SITE_URL?.trim() || 'https://www.shree-krishna-transport.org').replace(/\/$/, '');
const LOGO_URL = `${SITE_ORIGIN}/images/logo.png`;
const BRAND_NAME = 'Shree Krishna Transport Network';
const BRAND_GSTIN = '08KEYPK3684A1ZV';
const BRAND_PHONE = '+91 97848 00833';
const BRAND_ADDRESS = '1D, Lalita Colony, Nahari Ka Naka, Shastri Nagar, Jaipur, RJ 302016';

const EVENT_BADGES: Record<string, string> = {
  welcome: 'WELCOME ABOARD',
  booking_created: 'BOOKING RECEIVED',
  booking_confirmed: 'BOOKING CONFIRMED',
  in_transit: 'IN TRANSIT',
  booking_cancelled: 'BOOKING CANCELLED',
  driver_registered: 'FLEET REGISTRATION',
  vehicle_verified: 'KYC VERIFIED',
  vehicle_rejected: 'KYC ACTION NEEDED',
  enquiry_created: 'NEW ENQUIRY',
  quote_ready: 'OFFICIAL QUOTE READY',
  vehicle_assigned: 'TRUCK DISPATCHED',
  payment_received: 'PAYMENT CONFIRMED',
  delivered_pod: 'SHIPMENT DELIVERED',
  custom_email: 'DISPATCH NOTICE',
};

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildBrandedEmailHtml(params: {
  audience: 'customer' | 'admin';
  event: string;
  title: string;
  message: string;
  recipientPhone?: string | null;
  recipientEmail?: string | null;
  metadata?: Record<string, string | number | undefined>;
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const badge = EVENT_BADGES[params.event] || 'DISPATCH UPDATE';
  const metaRows = Object.entries(params.metadata || {}).filter(([, v]) => v !== undefined && v !== '');
  const refValue = String(
    params.metadata?.referenceId || params.metadata?.Reference || ''
  ).trim();
  const trackUrl = refValue
    ? `${SITE_ORIGIN}/track?ref=${encodeURIComponent(refValue)}`
    : `${SITE_ORIGIN}/track`;
  const primaryUrl =
    params.audience === 'admin'
      ? `${SITE_ORIGIN}/admin`
      : params.ctaUrl?.trim() || `${SITE_ORIGIN}/dashboard`;
  const primaryLabel =
    params.audience === 'admin'
      ? 'Open Admin Console'
      : params.ctaLabel?.trim() || 'View in Dashboard';
  const messageHtml = esc(params.message).replace(/\r?\n/g, '<br />');

  const contactBlock =
    params.audience === 'admin' && (params.recipientPhone || params.recipientEmail)
      ? `<tr>
           <td style="padding:8px 12px;border-bottom:1px solid #e6dfd3;font-size:12px;color:#4a5568;width:38%;">Customer Contact</td>
           <td style="padding:8px 12px;border-bottom:1px solid #e6dfd3;font-size:13px;font-weight:700;color:#071F35;">${esc(
             [params.recipientPhone, params.recipientEmail].filter(Boolean).join(' • ')
           )}</td>
         </tr>`
      : '';

  const rowsHtml = metaRows
    .map(
      ([k, v]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e6dfd3;font-size:12px;color:#4a5568;width:38%;text-transform:capitalize;">${esc(
            k.replace(/([A-Z])/g, ' $1')
          )}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e6dfd3;font-size:13px;font-weight:700;color:#071F35;">${esc(
            v
          )}</td>
        </tr>`
    )
    .join('');

  return `<!doctype html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#ECE6DD;font-family:Arial,Helvetica,sans-serif;color:#1a1f1b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#ECE6DD;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d8d0c3;">
          <tr>
            <td style="background-color:#071F35;padding:22px 26px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <img src="${esc(LOGO_URL)}" alt="${esc(BRAND_NAME)}" width="44" height="44" style="display:inline-block;vertical-align:middle;border-radius:8px;background:#ffffff;padding:3px;object-fit:contain;" />
                    <span style="display:inline-block;vertical-align:middle;margin-left:10px;color:#ffffff;font-size:16px;font-weight:800;letter-spacing:0.3px;">${esc(
                      BRAND_NAME
                    )}</span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;background-color:#F5B51B;color:#071F35;font-size:10px;font-weight:800;letter-spacing:0.8px;padding:5px 10px;border-radius:999px;">${esc(
                      badge
                    )}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;color:#071F35;">${esc(params.title)}</h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#374151;">${messageHtml}</p>
              ${
                rowsHtml || contactBlock
                  ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F5F0;border:1px solid #e6dfd3;border-radius:10px;border-collapse:collapse;margin-bottom:20px;">
                       ${contactBlock}
                       ${rowsHtml}
                     </table>`
                  : ''
              }
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding-right:10px;">
                    <a href="${esc(primaryUrl)}" style="display:inline-block;background-color:#F5B51B;color:#071F35;text-decoration:none;font-size:13px;font-weight:800;padding:11px 20px;border-radius:999px;">${esc(
                      primaryLabel
                    )}</a>
                  </td>
                  ${
                    refValue && params.audience === 'customer'
                      ? `<td>
                           <a href="${esc(trackUrl)}" style="display:inline-block;background-color:#071F35;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:11px 20px;border-radius:999px;">Track Shipment</a>
                         </td>`
                      : ''
                  }
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#F3F0EA;padding:16px 26px;border-top:1px solid #e6dfd3;font-size:11px;line-height:1.6;color:#5a6577;">
              <div><strong>${esc(BRAND_NAME)}</strong> &bull; Helpline: ${esc(BRAND_PHONE)} &bull; GSTIN: ${esc(BRAND_GSTIN)}</div>
              <div>${esc(BRAND_ADDRESS)}</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendResendEmail(params: {
  apiKey: string;
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
}): Promise<boolean> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.from,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch (err) {
    console.warn('[NotificationService Resend warning]:', err);
    return false;
  }
}

/**
 * Branded server-side notification dispatcher (Resend HTML emails + Webhook).
 * Sends Customer and Admin emails separately so admin contact addresses stay private.
 */
export async function dispatchOperationalNotification(
  payload: NotificationPayload
): Promise<{ sent: boolean; channel?: string }> {
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'dispatch@shree-krishna-transport.org';
  const webhookUrl = process.env.NOTIFY_WEBHOOK_URL?.trim();

  const metaText = Object.entries(payload.metadata || {})
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
  const plainBody = `${payload.message}${metaText ? `\n\n${metaText}` : ''}\n\n${BRAND_NAME} | ${BRAND_PHONE}`;

  let sentChannel: string | undefined;

  if (resendKey) {
    let customerOptedIn = true;
    const recipient = payload.recipientEmail?.trim();

    if (recipient && payload.userId) {
      const db = getSupabaseAdmin();
      if (db) {
        const { data: pref } = await db
          .from('profiles')
          .select('email_opt_in')
          .eq('id', payload.userId)
          .maybeSingle();
        if (pref && pref.email_opt_in === false) {
          customerOptedIn = false;
        }
      }
    }

    if (recipient && customerOptedIn) {
      const ok = await sendResendEmail({
        apiKey: resendKey,
        from: `${BRAND_NAME} <${fromEmail}>`,
        to: [recipient],
        subject: payload.title,
        text: plainBody,
        html: buildBrandedEmailHtml({
          audience: 'customer',
          event: payload.event,
          title: payload.title,
          message: payload.message,
          metadata: payload.metadata,
          ctaLabel: payload.ctaLabel,
          ctaUrl: payload.ctaUrl,
        }),
      });
      if (ok) sentChannel = 'resend';
    }

    if (!payload.skipAdmin && adminEmail && adminEmail.toLowerCase() !== recipient?.toLowerCase()) {
      const ok = await sendResendEmail({
        apiKey: resendKey,
        from: `SKT Dispatch Desk <${fromEmail}>`,
        to: [adminEmail],
        subject: `[Dispatch] ${payload.title}`,
        text: plainBody,
        html: buildBrandedEmailHtml({
          audience: 'admin',
          event: payload.event,
          title: payload.title,
          message: payload.message,
          recipientPhone: payload.recipientPhone,
          recipientEmail: payload.recipientEmail,
          metadata: payload.metadata,
        }),
      });
      if (ok) sentChannel = 'resend';
    }
  }

  if (webhookUrl && /^https:\/\//i.test(webhookUrl)) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: payload.event,
          title: payload.title,
          message: payload.message,
          recipientPhone: payload.recipientPhone || undefined,
          recipientEmail: payload.recipientEmail || undefined,
          metadata: payload.metadata || {},
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        sentChannel = sentChannel ? `${sentChannel}+webhook` : 'webhook';
      }
    } catch (err) {
      console.warn('[NotificationService Webhook warning]:', err);
    }
  }

  return sentChannel ? { sent: true, channel: sentChannel } : { sent: false };
}

/**
 * Sends a one-time branded Welcome Email with the company logo on a user's
 * first authenticated profile sync, guarded by auth.app_metadata.welcome_email_sent_at.
 */
export async function sendWelcomeEmailIfNewUser(params: {
  userId: string;
  email?: string | null;
  fullName?: string | null;
  role?: string | null;
}): Promise<void> {
  const email = params.email?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!email || !resendKey) return;

  const db = getSupabaseAdmin();
  if (!db) return;

  try {
    const { data: userLookup, error: lookupErr } = await db.auth.admin.getUserById(params.userId);
    if (lookupErr || !userLookup?.user) return;

    const appMeta = (userLookup.user.app_metadata || {}) as Record<string, unknown>;
    if (appMeta.welcome_email_sent_at) return;

    const isDriver = params.role === 'driver';
    const greetingName = params.fullName?.trim() || 'Partner';
    const message = isDriver
      ? `Welcome to ${BRAND_NAME}, ${greetingName}!\n\nYour Fleet & Driver partner account is now active. Upload your RC, Driving License, Insurance, Fitness, and Permit documents inside your Dashboard to get KYC-verified and start receiving Pan-India load assignments.`
      : `Welcome to ${BRAND_NAME}, ${greetingName}!\n\nYour Shipper account is ready. You can request 60-minute freight quotes across 53+ Pan-India corridors, save pickup/delivery addresses, pay token advances online, and download GST Invoices & Lorry Receipts (LR) anytime from your Dashboard.`;

    const result = await dispatchOperationalNotification({
      event: 'welcome',
      title: `Welcome to ${BRAND_NAME}!`,
      message,
      userId: params.userId,
      recipientEmail: email,
      skipAdmin: true,
      ctaLabel: isDriver ? 'Complete Fleet KYC' : 'Book a Truck',
      ctaUrl: isDriver ? `${SITE_ORIGIN}/dashboard` : `${SITE_ORIGIN}/book-truck`,
      metadata: {
        accountType: isDriver ? 'Driver / Fleet Partner' : 'Shipper / Customer',
        supportHelpline: BRAND_PHONE,
        gstin: BRAND_GSTIN,
      },
    });

    if (result.sent) {
      await db.auth.admin.updateUserById(params.userId, {
        app_metadata: {
          ...appMeta,
          welcome_email_sent_at: new Date().toISOString(),
        },
      });
    }
  } catch (err) {
    console.warn('[WelcomeEmail warning]:', err);
  }
}

/**
 * Sends a custom branded email authored by an administrator using the company logo template.
 */
export async function sendCustomBrandedEmail(params: {
  to: string;
  subject: string;
  message: string;
  referenceId?: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'dispatch@shree-krishna-transport.org';
  if (!resendKey) {
    return { ok: false, error: 'RESEND_API_KEY is not configured on the server.' };
  }

  const resolvedCtaUrl =
    params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl.trim())
      ? params.ctaUrl.trim()
      : params.ctaUrl && params.ctaUrl.trim().startsWith('/')
        ? `${SITE_ORIGIN}${params.ctaUrl.trim()}`
        : `${SITE_ORIGIN}/dashboard`;

  const metadata: Record<string, string | undefined> = params.referenceId
    ? { referenceId: params.referenceId }
    : {};
  const text = `${params.message}${params.referenceId ? `\n\nReference ID: ${params.referenceId}` : ''}\n\n${BRAND_NAME} | ${BRAND_PHONE}`;

  const ok = await sendResendEmail({
    apiKey: resendKey,
    from: `${BRAND_NAME} <${fromEmail}>`,
    to: [params.to.trim()],
    subject: params.subject.trim(),
    text,
    html: buildBrandedEmailHtml({
      audience: 'customer',
      event: 'custom_email',
      title: params.subject.trim(),
      message: params.message.trim(),
      metadata,
      ctaLabel: params.ctaLabel?.trim() || 'Open Account Portal',
      ctaUrl: resolvedCtaUrl,
    }),
  });

  return ok ? { ok: true } : { ok: false, error: 'Resend API rejected the email request.' };
}
