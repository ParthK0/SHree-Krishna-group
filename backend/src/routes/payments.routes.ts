import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { isUuid, sanitizeText, timingSafeEqualHex } from '../utils/validation.js';
import {
  isMissingSchemaError,
  recordBookingEvent,
  sendSafeDbError,
  writeAuditLog,
} from '../utils/supabaseHelpers.js';
import { dispatchOperationalNotification } from '../services/notification.service.js';

const router = Router();

const OFFLINE_PROVIDERS = ['cash', 'upi_direct', 'neft', 'rtgs'] as const;
const PAYMENT_TYPES = ['advance', 'balance', 'full'] as const;

async function recalculateBookingPayments(bookingId: string) {
  const db = getSupabaseAdmin()!;
  const [{ data: booking }, { data: rows }] = await Promise.all([
    db.from('bookings').select('quoted_amount_inr').eq('id', bookingId).maybeSingle(),
    db.from('payments').select('amount_inr, payment_type, status').eq('booking_id', bookingId),
  ]);

  const capturedNet = (rows || []).reduce((sum, p) => {
    if (p.status === 'captured') {
      return p.payment_type === 'refund' ? sum - Number(p.amount_inr || 0) : sum + Number(p.amount_inr || 0);
    }
    return sum;
  }, 0);

  const safePaid = Math.max(0, Math.round(capturedNet * 100) / 100);
  const quoted = Number(booking?.quoted_amount_inr || 0);
  const paymentStatus =
    safePaid <= 0 ? 'unpaid' : quoted > 0 && safePaid >= quoted ? 'paid' : 'partial';

  await db
    .from('bookings')
    .update({
      advance_paid_inr: safePaid,
      payment_status: paymentStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', bookingId);

  return { advancePaidInr: safePaid, paymentStatus };
}

/**
 * GET /api/payments/booking/:bookingId
 */
router.get(
  '/booking/:bookingId',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const bookingId = String(req.params.bookingId || '');
    if (!isUuid(bookingId)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const { data: booking } = await db.from('bookings').select('user_id').eq('id', bookingId).maybeSingle();
    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }
    if (booking.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const { data, error } = await db
      .from('payments')
      .select('*')
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingSchemaError(error)) {
        res.json({ success: true, data: [], migrationPending: true });
        return;
      }
      sendSafeDbError(res, error, 'Could not load payment history.', 500, 'Payments GET');
      return;
    }
    res.json({ success: true, data: data || [] });
  })
);

/**
 * POST /api/payments/create-order
 * Server-side Razorpay order creation for advance or balance settlement.
 */
router.post(
  '/create-order',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (!keyId || !keySecret) {
      res.status(503).json({
        success: false,
        code: 'RAZORPAY_NOT_CONFIGURED',
        message: 'Online payment gateway is not configured yet. Please pay via UPI/NEFT and notify dispatch.',
      });
      return;
    }

    const { bookingId, paymentType = 'advance' } = req.body || {};
    if (!isUuid(String(bookingId || ''))) {
      res.status(400).json({ success: false, message: 'Valid booking ID is required.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const { data: booking } = await db.from('bookings').select('*').eq('id', bookingId).maybeSingle();
    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }
    if (booking.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }
    if (booking.status === 'cancelled') {
      res.status(400).json({ success: false, message: 'Cannot initiate payment for a cancelled booking.' });
      return;
    }

    const quoted = Number(booking.quoted_amount_inr || 0);
    const alreadyPaid = Number(booking.advance_paid_inr || 0);
    if (quoted <= 0) {
      res.status(422).json({ success: false, message: 'A confirmed quote amount is required before payment.' });
      return;
    }

    const remaining = Math.max(0, Math.round((quoted - alreadyPaid) * 100) / 100);
    if (remaining <= 0) {
      res.status(400).json({ success: false, message: 'This booking is already fully paid.' });
      return;
    }

    const suggestedAdvance = Number(booking.quote_breakdown?.advanceAmount || Math.round(quoted * 0.2));
    const amountInr =
      paymentType === 'advance' && alreadyPaid === 0
        ? Math.min(remaining, Math.max(100, suggestedAdvance))
        : remaining;

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(amountInr * 100),
        currency: 'INR',
        receipt: booking.reference_id,
        notes: { booking_id: booking.id, reference_id: booking.reference_id },
      }),
      signal: AbortSignal.timeout(8000),
    });

    const rzpOrder = (await rzpRes.json()) as { id?: string; amount?: number; currency?: string; error?: { description?: string } };
    if (!rzpRes.ok || !rzpOrder.id) {
      res.status(502).json({
        success: false,
        message: rzpOrder.error?.description || 'Failed to initiate Razorpay order.',
      });
      return;
    }

    await db.from('payments').insert({
      booking_id: booking.id,
      provider: 'razorpay',
      payment_type: PAYMENT_TYPES.includes(paymentType) ? paymentType : 'advance',
      amount_inr: amountInr,
      status: 'pending',
      razorpay_order_id: rzpOrder.id,
      recorded_by: req.user!.id,
    });

    res.json({
      success: true,
      data: {
        orderId: rzpOrder.id,
        amountPaise: rzpOrder.amount,
        amountInr,
        currency: rzpOrder.currency || 'INR',
        keyId,
        referenceId: booking.reference_id,
      },
    });
  })
);

/**
 * POST /api/payments/verify
 * Verifies Razorpay HMAC-SHA256 checkout signature and captures payment.
 */
router.post(
  '/verify',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) {
      res.status(503).json({ success: false, message: 'Razorpay is not configured.' });
      return;
    }

    const { bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!isUuid(String(bookingId || '')) || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({ success: false, message: 'Missing payment verification parameters.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (!timingSafeEqualHex(expectedSig, String(razorpay_signature))) {
      res.status(400).json({ success: false, message: 'Invalid payment signature.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const { data: booking } = await db
      .from('bookings')
      .select('id, user_id, reference_id, email, phone')
      .eq('id', bookingId)
      .maybeSingle();

    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }
    if (booking.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const { data: updated, error } = await db
      .from('payments')
      .update({ status: 'captured', razorpay_payment_id })
      .eq('booking_id', bookingId)
      .eq('razorpay_order_id', razorpay_order_id)
      .eq('status', 'pending')
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      res.status(404).json({ success: false, message: 'Pending payment order not found or already verified.' });
      return;
    }

    const summary = await recalculateBookingPayments(bookingId);
    await recordBookingEvent({
      bookingId,
      eventType: 'payment_recorded',
      title: `Online Payment Received: ₹${Number(updated.amount_inr).toLocaleString('en-IN')}`,
      description: `Razorpay ID: ${razorpay_payment_id}`,
      createdBy: req.user!.id,
    });

    void dispatchOperationalNotification({
      event: 'payment_received',
      title: `Payment Received (${booking.reference_id}): ₹${Number(updated.amount_inr).toLocaleString('en-IN')}`,
      message: `Online payment of ₹${Number(updated.amount_inr).toLocaleString('en-IN')} verified for booking ${booking.reference_id}. Payment status: ${summary.paymentStatus.toUpperCase()}.`,
      userId: booking.user_id,
      recipientEmail: booking.email,
      recipientPhone: booking.phone,
      metadata: {
        referenceId: booking.reference_id,
        razorpayPaymentId: String(razorpay_payment_id),
        totalPaidInr: summary.advancePaidInr,
      },
    });

    res.json({ success: true, data: { payment: updated, ...summary } });
  })
);

/**
 * POST /api/payments/webhook
 * Idempotent Razorpay webhook listener.
 */
router.post(
  '/webhook',
  asyncHandler(async (req: Request, res: Response) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

    if (!webhookSecret || typeof signature !== 'string' || !rawBody) {
      res.status(400).json({ success: false, message: 'Webhook verification unavailable.' });
      return;
    }

    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    if (!timingSafeEqualHex(expected, signature)) {
      res.status(401).json({ success: false, message: 'Invalid webhook signature.' });
      return;
    }

    const event = req.body?.event;
    const entity = req.body?.payload?.payment?.entity;
    const db = getSupabaseAdmin();
    if (db && entity?.order_id) {
      if (event === 'payment.captured') {
        const { data: row } = await db
          .from('payments')
          .update({ status: 'captured', razorpay_payment_id: entity.id })
          .eq('razorpay_order_id', entity.order_id)
          .eq('status', 'pending')
          .select('booking_id, amount_inr')
          .maybeSingle();
        if (row?.booking_id) {
          const summary = await recalculateBookingPayments(row.booking_id);
          const { data: booking } = await db
            .from('bookings')
            .select('user_id, reference_id, email, phone')
            .eq('id', row.booking_id)
            .maybeSingle();
          if (booking) {
            void dispatchOperationalNotification({
              event: 'payment_received',
              title: `Payment Captured (${booking.reference_id}): ₹${Number(row.amount_inr || 0).toLocaleString('en-IN')}`,
              message: `Razorpay webhook confirmed payment for ${booking.reference_id}. Status: ${summary.paymentStatus.toUpperCase()}.`,
              userId: booking.user_id,
              recipientEmail: booking.email,
              recipientPhone: booking.phone,
            });
          }
        }
      } else if (event === 'payment.failed') {
        await db
          .from('payments')
          .update({ status: 'failed' })
          .eq('razorpay_order_id', entity.order_id)
          .eq('status', 'pending');
      } else if (event === 'refund.processed') {
        const { data: row } = await db
          .from('payments')
          .update({ status: 'refunded' })
          .eq('razorpay_order_id', entity.order_id)
          .eq('status', 'captured')
          .select('booking_id')
          .maybeSingle();
        if (row?.booking_id) {
          await recalculateBookingPayments(row.booking_id);
        }
      }
    }

    res.json({ received: true });
  })
);

/**
 * POST /api/payments/offline
 * Admin-only ledger entry for Cash, Direct UPI, NEFT, or RTGS transfers.
 */
router.post(
  '/offline',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { bookingId, provider, paymentType = 'advance', amountInr, utrReference, notes } = req.body || {};

    if (!isUuid(String(bookingId || ''))) {
      res.status(400).json({ success: false, message: 'Valid booking ID is required.' });
      return;
    }
    if (!OFFLINE_PROVIDERS.includes(provider)) {
      res.status(422).json({ success: false, message: 'Provider must be cash, upi_direct, neft, or rtgs.' });
      return;
    }
    const amt = Number(amountInr);
    if (!Number.isFinite(amt) || amt <= 0) {
      res.status(422).json({ success: false, message: 'Payment amount must be greater than ₹0.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const { data: payment, error } = await db
      .from('payments')
      .insert({
        booking_id: bookingId,
        provider,
        payment_type: PAYMENT_TYPES.includes(paymentType) ? paymentType : 'advance',
        amount_inr: amt,
        status: 'captured',
        utr_reference: sanitizeText(utrReference, 80) || null,
        notes: sanitizeText(notes, 300) || null,
        recorded_by: req.user!.id,
      })
      .select('*')
      .single();

    if (error) {
      if (isMissingSchemaError(error)) {
        res.status(503).json({
          success: false,
          message: 'Payments ledger requires running migration 002_platform_upgrade.sql.',
        });
        return;
      }
      sendSafeDbError(res, error, 'Could not record offline payment.', 400, 'Payments Offline POST');
      return;
    }

    const summary = await recalculateBookingPayments(bookingId);
    await recordBookingEvent({
      bookingId,
      eventType: 'payment_recorded',
      title: `Offline Payment (${provider.toUpperCase()}): ₹${amt.toLocaleString('en-IN')}`,
      description: utrReference ? `UTR / Ref: ${utrReference}` : undefined,
      createdBy: req.user!.id,
    });

    const { data: booking } = await db
      .from('bookings')
      .select('user_id, reference_id, email, phone')
      .eq('id', bookingId)
      .maybeSingle();

    if (booking) {
      void dispatchOperationalNotification({
        event: 'payment_received',
        title: `Payment Recorded (${booking.reference_id}): ₹${amt.toLocaleString('en-IN')}`,
        message: `Offline ${provider.toUpperCase()} payment of ₹${amt.toLocaleString('en-IN')} recorded for ${booking.reference_id}. Status: ${summary.paymentStatus.toUpperCase()}.`,
        userId: booking.user_id,
        recipientEmail: booking.email,
        recipientPhone: booking.phone,
        metadata: {
          referenceId: booking.reference_id,
          utrReference: sanitizeText(utrReference, 80) || undefined,
          totalPaidInr: summary.advancePaidInr,
        },
      });
    }
    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'payment',
      entityId: payment.id,
      action: 'record_offline_payment',
      afterData: { bookingId, provider, amountInr: amt, utrReference },
    });

    res.status(201).json({ success: true, data: { payment, ...summary } });
  })
);

export default router;

