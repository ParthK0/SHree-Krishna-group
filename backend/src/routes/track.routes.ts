import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { isMissingSchemaError } from '../utils/supabaseHelpers.js';

const router = Router();

/**
 * GET /api/track?ref=SKT-BK-...&phoneLast4=1234
 * Public non-PII shipment milestone tracker for unregistered or quick-lookup shippers.
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const ref = String(req.query.ref || '').trim().toUpperCase();
    const phoneLast4 = String(req.query.phoneLast4 || '').replace(/\D/g, '').slice(-4);

    if (!ref || phoneLast4.length !== 4) {
      res.status(400).json({
        success: false,
        message: 'Provide both your Booking Reference ID and the last 4 digits of your mobile number.',
      });
      return;
    }

    const db = getSupabaseAdmin();
    if (!db) {
      res.status(503).json({ success: false, message: 'Tracking service is currently unavailable.' });
      return;
    }

    const { data: booking, error } = await db
      .from('bookings')
      .select(
        'id, reference_id, phone, pickup_location, drop_location, truck_type, weight, load_type, status, payment_status, quoted_amount_inr, assigned_vehicle_number, assigned_driver_name, pickup_date, lr_number, created_at, updated_at'
      )
      .ilike('reference_id', ref)
      .maybeSingle();

    if (error && isMissingSchemaError(error)) {
      const legacy = await db
        .from('bookings')
        .select('id, reference_id, phone, pickup_location, drop_location, truck_type, weight, load_type, status, payment_status, quoted_amount_inr, pickup_date, created_at, updated_at')
        .ilike('reference_id', ref)
        .maybeSingle();

      if (!legacy.data) {
        res.status(404).json({ success: false, message: 'Booking not found.' });
        return;
      }

      const last4 = String(legacy.data.phone || '').replace(/\D/g, '').slice(-4);
      if (last4 !== phoneLast4) {
        res.status(404).json({ success: false, message: 'Booking not found or phone verification did not match.' });
        return;
      }

      const { phone: _p, ...safeData } = legacy.data;
      res.json({ success: true, data: { booking: safeData, events: [] } });
      return;
    }

    if (error || !booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }

    const storedLast4 = String(booking.phone || '').replace(/\D/g, '').slice(-4);
    if (storedLast4 !== phoneLast4) {
      res.status(404).json({
        success: false,
        message: 'Booking not found or mobile digits did not match.',
      });
      return;
    }

    let events: unknown[] = [];
    const { data: evData, error: evErr } = await db
      .from('booking_events')
      .select('id, event_type, title, description, location, created_at')
      .eq('booking_id', booking.id)
      .order('created_at', { ascending: true });

    if (!evErr && evData) {
      events = evData;
    }

    const { phone: _masked, ...safeBooking } = booking;
    res.json({
      success: true,
      data: {
        booking: safeBooking,
        events,
      },
    });
  })
);

export default router;

