import { Router, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import {
  isUuid,
  isValidStorageObjectPath,
  parsePagination,
  sanitizeSearchQuery,
  sanitizeText,
} from '../utils/validation.js';
import {
  isMissingSchemaError,
  recordBookingEvent,
  sendSafeDbError,
  writeAuditLog,
} from '../utils/supabaseHelpers.js';
import { generateReferenceId } from '../utils/referenceId.js';
import { calculateFreightGst, GstMode } from '../services/invoice.service.js';
import {
  dispatchOperationalNotification,
  sendCustomBrandedEmail,
} from '../services/notification.service.js';
import { generateGstInvoicePdf } from '../services/pdf.service.js';

const router = Router();

const BOOKING_STATUSES = ['pending', 'quoted', 'confirmed', 'in_transit', 'delivered', 'cancelled'] as const;
const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid', 'refunded'] as const;
const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'] as const;
const ENQUIRY_STATUSES = ['new', 'in_progress', 'resolved'] as const;

router.use(requireAuth, requireRole('admin'));

/**
 * GET /api/account/admin/analytics
 * Operations KPI dashboard + 60-min Quote SLA alerts.
 */
router.get(
  '/analytics',
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const db = getSupabaseAdmin()!;

    const [bookingsRes, vehiclesRes, enquiriesRes] = await Promise.all([
      db.from('bookings').select('id, reference_id, customer_name, pickup_location, drop_location, status, payment_status, quoted_amount_inr, advance_paid_inr, created_at'),
      db.from('driver_vehicles').select('id, verification_status, is_available, insurance_expiry, permit_expiry, fitness_expiry'),
      db.from('enquiries').select('id, status, created_at'),
    ]);

    const bookings = bookingsRes.data || [];
    const vehicles = vehiclesRes.data || [];
    const enquiries = enquiriesRes.data || [];
    const now = Date.now();

    const pendingBookings = bookings.filter((b) => b.status === 'pending');
    const slaAlerts = pendingBookings
      .map((b) => ({
        ...b,
        minutesElapsed: Math.floor((now - new Date(b.created_at).getTime()) / 60000),
      }))
      .filter((b) => b.minutesElapsed >= 25)
      .sort((a, b) => b.minutesElapsed - a.minutesElapsed);

    const todayStr = new Date().toISOString().slice(0, 10);
    const expiringDocsCount = vehicles.filter((v) => {
      const dates = [v.insurance_expiry, v.permit_expiry, v.fitness_expiry].filter(Boolean) as string[];
      return dates.some((d) => {
        const diffDays = (new Date(d).getTime() - now) / 86400000;
        return diffDays <= 30;
      });
    }).length;

    const totalQuotedInr = bookings.reduce((s, b) => s + (Number(b.quoted_amount_inr) || 0), 0);
    const totalAdvanceInr = bookings.reduce((s, b) => s + (Number(b.advance_paid_inr) || 0), 0);

    res.json({
      success: true,
      data: {
        totalBookings: bookings.length,
        todayBookings: bookings.filter((b) => String(b.created_at).startsWith(todayStr)).length,
        pendingQuotes: pendingBookings.length,
        slaBreachRiskCount: slaAlerts.filter((b) => b.minutesElapsed >= 45).length,
        activeInTransit: bookings.filter((b) => b.status === 'in_transit').length,
        confirmedBookings: bookings.filter((b) => b.status === 'confirmed').length,
        deliveredBookings: bookings.filter((b) => b.status === 'delivered').length,
        totalVehicles: vehicles.length,
        verifiedVehicles: vehicles.filter((v) => v.verification_status === 'verified').length,
        availableVerifiedVehicles: vehicles.filter(
          (v) => v.verification_status === 'verified' && v.is_available
        ).length,
        pendingKycVehicles: vehicles.filter((v) => v.verification_status === 'pending').length,
        expiringDocsCount,
        newEnquiries: enquiries.filter((e) => e.status === 'new').length,
        totalQuotedInr,
        totalAdvanceInr,
        slaAlerts: slaAlerts.slice(0, 10),
      },
    });
  })
);

/**
 * GET /api/account/admin/customers
 * Customer & Business CRM directory aggregated from profiles + bookings.
 */
router.get(
  '/customers',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getSupabaseAdmin()!;
    const search = sanitizeSearchQuery(req.query.search, 80).toLowerCase();

    const [{ data: profiles, error }, { data: bookings }] = await Promise.all([
      db.from('profiles').select('*').order('created_at', { ascending: false }).limit(200),
      db.from('bookings').select('user_id, quoted_amount_inr, advance_paid_inr, status, created_at'),
    ]);

    if (error) {
      sendSafeDbError(res, error, 'Could not load customer directory.', 500, 'Admin Customers GET');
      return;
    }

    const statsByUser = new Map<
      string,
      { bookingsCount: number; totalValueInr: number; totalPaidInr: number; lastBookingAt: string | null }
    >();

    for (const b of bookings || []) {
      if (!b.user_id) continue;
      const cur = statsByUser.get(b.user_id) || {
        bookingsCount: 0,
        totalValueInr: 0,
        totalPaidInr: 0,
        lastBookingAt: null,
      };
      cur.bookingsCount += 1;
      cur.totalValueInr += Number(b.quoted_amount_inr) || 0;
      cur.totalPaidInr += Number(b.advance_paid_inr) || 0;
      if (!cur.lastBookingAt || b.created_at > cur.lastBookingAt) cur.lastBookingAt = b.created_at;
      statsByUser.set(b.user_id, cur);
    }

    const customers = (profiles || [])
      .filter((p) => {
        if (!search) return true;
        return [p.full_name, p.company_name, p.phone, p.email, p.gstin]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(search));
      })
      .map((p) => ({
        ...p,
        ...(statsByUser.get(p.id) || {
          bookingsCount: 0,
          totalValueInr: 0,
          totalPaidInr: 0,
          lastBookingAt: null,
        }),
      }));

    res.json({ success: true, data: customers });
  })
);

router.patch(
  '/customers/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid customer ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const adminNotes = sanitizeText(req.body?.admin_notes, 1000);

    const { data, error } = await db
      .from('profiles')
      .update({ admin_notes: adminNotes, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      if (isMissingSchemaError(error)) {
        res.status(503).json({
          success: false,
          message: 'Customer CRM notes require migration 002_platform_upgrade.sql.',
        });
        return;
      }
      sendSafeDbError(res, error, 'Could not save customer notes.', 400, 'Admin Customer PATCH');
      return;
    }

    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'profile',
      entityId: id,
      action: 'update_customer_notes',
      afterData: { admin_notes: adminNotes },
    });

    res.json({ success: true, data });
  })
);

/**
 * PATCH /api/account/admin/bookings/:id
 * Status updates with workflow guardrails + timeline event + audit log.
 */
router.patch(
  '/bookings/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID format.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const { data: existing, error: fetchErr } = await db
      .from('bookings')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !existing) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }

    const { status, quoted_amount_inr, payment_status, notes, lr_number, eway_bill_number, forceOverride } =
      req.body || {};

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (status !== undefined) {
      if (typeof status !== 'string' || !BOOKING_STATUSES.includes(status as (typeof BOOKING_STATUSES)[number])) {
        res.status(422).json({ success: false, message: 'Invalid booking status value.' });
        return;
      }

      // Workflow Guardrails
      const effectiveQuote =
        quoted_amount_inr !== undefined && quoted_amount_inr !== ''
          ? Number(quoted_amount_inr)
          : Number(existing.quoted_amount_inr);

      if (status === 'quoted' && (!Number.isFinite(effectiveQuote) || effectiveQuote <= 0)) {
        res.status(422).json({
          success: false,
          message: 'Enter a valid quote amount (₹) before marking booking as Quoted.',
        });
        return;
      }
      if (status === 'in_transit' && !existing.assigned_vehicle_id && !forceOverride) {
        res.status(422).json({
          success: false,
          message: 'Assign a verified truck & driver before marking booking In Transit.',
        });
        return;
      }
      if (status === 'delivered' && !existing.pod_doc_url && !forceOverride) {
        res.status(422).json({
          success: false,
          message: 'Upload Proof of Delivery (POD) before marking booking Delivered, or use force override.',
        });
        return;
      }

      updates.status = status;
      if (status === 'quoted' && !existing.quoted_at) updates.quoted_at = new Date().toISOString();
      if (status === 'in_transit' && !existing.dispatched_at) updates.dispatched_at = new Date().toISOString();
      if (status === 'delivered' && !existing.delivered_at) updates.delivered_at = new Date().toISOString();
    }

    if (payment_status !== undefined) {
      if (
        typeof payment_status !== 'string' ||
        !PAYMENT_STATUSES.includes(payment_status as (typeof PAYMENT_STATUSES)[number])
      ) {
        res.status(422).json({ success: false, message: 'Invalid payment status value.' });
        return;
      }
      updates.payment_status = payment_status;
    }

    if (quoted_amount_inr !== undefined && quoted_amount_inr !== null && quoted_amount_inr !== '') {
      const amount = Number(quoted_amount_inr);
      if (!Number.isFinite(amount) || amount < 0) {
        res.status(422).json({ success: false, message: 'Quoted amount must be a non-negative number.' });
        return;
      }
      updates.quoted_amount_inr = amount;
    }

    if (typeof notes === 'string') updates.notes = notes.trim();
    if (typeof lr_number === 'string') updates.lr_number = lr_number.trim().toUpperCase();
    if (typeof eway_bill_number === 'string') updates.eway_bill_number = eway_bill_number.trim();

    let { data, error } = await db.from('bookings').update(updates).eq('id', id).select('*').single();

    if (error && isMissingSchemaError(error)) {
      const safeBase: Record<string, unknown> = { updated_at: updates.updated_at };
      if (updates.status) safeBase.status = updates.status;
      if (updates.payment_status) safeBase.payment_status = updates.payment_status;
      if (updates.quoted_amount_inr !== undefined) safeBase.quoted_amount_inr = updates.quoted_amount_inr;
      if (updates.notes !== undefined) safeBase.notes = updates.notes;
      const fallback = await db.from('bookings').update(safeBase).eq('id', id).select('*').single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('[Admin PATCH booking]:', error.message);
      res.status(400).json({ success: false, message: 'Failed to update booking.' });
      return;
    }

    if (status && status !== existing.status) {
      await recordBookingEvent({
        bookingId: id,
        eventType: status,
        title: `Status updated to ${status.replace('_', ' ').toUpperCase()}${forceOverride ? ' (Admin Override)' : ''}`,
        description: updates.quoted_amount_inr ? `Quoted amount: ₹${updates.quoted_amount_inr}` : undefined,
        createdBy: req.user?.id,
      });

      if (status === 'delivered') {
        if (existing.assigned_vehicle_id) {
          await db
            .from('driver_vehicles')
            .update({ is_available: true, updated_at: new Date().toISOString() })
            .eq('id', existing.assigned_vehicle_id);
        }

        void dispatchOperationalNotification({
          event: 'delivered_pod',
          title: `Shipment Delivered: ${existing.reference_id}`,
          message: `Your consignment ${existing.reference_id} (${existing.pickup_location} -> ${existing.drop_location}) has been marked Delivered.`,
          userId: existing.user_id,
          recipientEmail: existing.email,
          recipientPhone: existing.phone,
          metadata: {
            referenceId: existing.reference_id,
            lrNumber: existing.lr_number || undefined,
          },
        });
      } else if (status === 'confirmed' || status === 'in_transit' || status === 'cancelled') {
        const statusEmailMap = {
          confirmed: {
            event: 'booking_confirmed',
            title: `Booking Confirmed: ${existing.reference_id}`,
            message: `Your booking ${existing.reference_id} (${existing.pickup_location} -> ${existing.drop_location}) is confirmed and queued for dispatch.`,
          },
          in_transit: {
            event: 'in_transit',
            title: `Shipment In Transit: ${existing.reference_id}`,
            message: `Your shipment ${existing.reference_id} (${existing.pickup_location} -> ${existing.drop_location}) is now in transit.`,
          },
          cancelled: {
            event: 'booking_cancelled',
            title: `Booking Cancelled: ${existing.reference_id}`,
            message: `Your booking ${existing.reference_id} (${existing.pickup_location} -> ${existing.drop_location}) has been marked cancelled.`,
          },
        } as const;
        const spec = statusEmailMap[status as 'confirmed' | 'in_transit' | 'cancelled'];
        void dispatchOperationalNotification({
          event: spec.event,
          title: spec.title,
          message: spec.message,
          userId: existing.user_id,
          recipientEmail: existing.email,
          recipientPhone: existing.phone,
          metadata: {
            referenceId: existing.reference_id,
            lrNumber: existing.lr_number || undefined,
          },
        });
      }
    }

    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'booking',
      entityId: id,
      action: 'update_booking',
      beforeData: { status: existing.status, payment_status: existing.payment_status, quoted_amount_inr: existing.quoted_amount_inr },
      afterData: updates,
    });

    res.json({ success: true, data });
  })
);

/**
 * POST /api/account/admin/bookings/:id/quote
 * Structured Quote Builder with GST breakdown and advance calculation.
 */
router.post(
  '/bookings/:id/quote',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID format.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const {
      baseFreight = 0,
      loadingCharges = 0,
      haltingCharges = 0,
      gstMode = 'rcm_5',
      advancePercent = 20,
      validHours = 48,
      notes,
    } = req.body || {};

    const base = Math.max(0, Number(baseFreight) || 0);
    const loading = Math.max(0, Number(loadingCharges) || 0);
    const halting = Math.max(0, Number(haltingCharges) || 0);
    const subtotal = Math.round((base + loading + halting) * 100) / 100;

    if (subtotal <= 0) {
      res.status(422).json({ success: false, message: 'Base freight total must be greater than ₹0.' });
      return;
    }

    const { data: existing } = await db.from('bookings').select('*').eq('id', id).maybeSingle();
    if (!existing) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }

    const gst = calculateFreightGst({
      taxableAmountInr: subtotal,
      gstMode: gstMode as GstMode,
      customerGstin: existing.gst_number,
    });

    const pct = Math.min(100, Math.max(0, Number(advancePercent) || 0));
    const advanceAmount = Math.round(((gst.totalInvoiceInr * pct) / 100) * 100) / 100;
    const validUntil = new Date(Date.now() + Math.max(1, Number(validHours) || 48) * 3600000).toISOString();

    const breakdown = {
      baseFreight: base,
      loadingCharges: loading,
      haltingCharges: halting,
      subtotal,
      gstMode: gst.gstMode,
      gstRatePct: gst.gstRatePct,
      cgstInr: gst.cgstInr,
      sgstInr: gst.sgstInr,
      igstInr: gst.igstInr,
      totalAmount: gst.totalInvoiceInr,
      advancePercent: pct,
      advanceAmount,
      validUntil,
    };

    const extendedUpdate = {
      status: 'quoted',
      quoted_amount_inr: gst.totalInvoiceInr,
      quote_breakdown: breakdown,
      quote_expires_at: validUntil,
      quoted_at: new Date().toISOString(),
      ...(typeof notes === 'string' && notes.trim() ? { notes: notes.trim() } : {}),
      updated_at: new Date().toISOString(),
    };

    let { data, error } = await db.from('bookings').update(extendedUpdate).eq('id', id).select('*').single();

    if (error && isMissingSchemaError(error)) {
      const fallback = await db
        .from('bookings')
        .update({
          status: 'quoted',
          quoted_amount_inr: gst.totalInvoiceInr,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      sendSafeDbError(res, error, 'Could not issue quote.', 400, 'Admin Quote POST');
      return;
    }

    await recordBookingEvent({
      bookingId: id,
      eventType: 'quoted',
      title: `Official Quote Issued: ₹${gst.totalInvoiceInr.toLocaleString('en-IN')}`,
      description: `Base ₹${base} + Extra ₹${loading + halting} (${gst.gstMode.toUpperCase()}). Token Advance: ₹${advanceAmount}`,
      createdBy: req.user?.id,
    });

    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'booking',
      entityId: id,
      action: 'issue_quote',
      afterData: breakdown,
    });

    void dispatchOperationalNotification({
      event: 'quote_ready',
      title: `Official Freight Quote Ready: ${existing.reference_id}`,
      message: `Quote of ₹${gst.totalInvoiceInr.toLocaleString('en-IN')} is ready for ${existing.pickup_location} -> ${existing.drop_location}. Required advance (${pct}%): ₹${advanceAmount.toLocaleString('en-IN')}.`,
      userId: existing.user_id,
      recipientEmail: existing.email,
      recipientPhone: existing.phone,
      metadata: {
        referenceId: existing.reference_id,
        totalInr: gst.totalInvoiceInr,
        advanceInr: advanceAmount,
        gstMode: gst.gstMode,
      },
    });

    res.json({ success: true, data, breakdown });
  })
);

/**
 * POST /api/account/admin/bookings/:id/assign-vehicle
 * Assigns a verified driver_vehicles row to a booking.
 */
router.post(
  '/bookings/:id/assign-vehicle',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const { vehicleId, lrNumber, ewayBillNumber, markVehicleBusy } = req.body || {};

    if (!isUuid(id) || !isUuid(String(vehicleId || ''))) {
      res.status(400).json({ success: false, message: 'Valid booking ID and vehicle ID are required.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const [{ data: booking }, { data: vehicle }] = await Promise.all([
      db.from('bookings').select('*').eq('id', id).maybeSingle(),
      db.from('driver_vehicles').select('*').eq('id', vehicleId).maybeSingle(),
    ]);

    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }
    if (!vehicle) {
      res.status(404).json({ success: false, message: 'Vehicle not found.' });
      return;
    }
    if (vehicle.verification_status !== 'verified') {
      res.status(422).json({
        success: false,
        message: 'Only KYC-verified vehicles can be assigned to a shipment.',
      });
      return;
    }

    const generatedLr = lrNumber?.trim().toUpperCase() || booking.lr_number || generateReferenceId('LR');
    const nextStatus = booking.status === 'pending' || booking.status === 'quoted' ? 'confirmed' : booking.status;

    const { data, error } = await db
      .from('bookings')
      .update({
        status: nextStatus,
        assigned_vehicle_id: vehicle.id,
        assigned_vehicle_number: vehicle.vehicle_number,
        assigned_driver_name: vehicle.driver_name,
        assigned_driver_phone: vehicle.phone,
        lr_number: generatedLr,
        eway_bill_number: ewayBillNumber?.trim() || booking.eway_bill_number || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      res.status(isMissingSchemaError(error) ? 503 : 400).json({
        success: false,
        message: isMissingSchemaError(error)
          ? 'Vehicle assignment requires running migration 002_platform_upgrade.sql.'
          : error.message,
      });
      return;
    }

    if (markVehicleBusy !== false) {
      await db.from('driver_vehicles').update({ is_available: false, updated_at: new Date().toISOString() }).eq('id', vehicle.id);
    }

    await recordBookingEvent({
      bookingId: id,
      eventType: 'vehicle_assigned',
      title: `Vehicle Assigned: ${vehicle.vehicle_number}`,
      description: `Driver: ${vehicle.driver_name} (${vehicle.phone}) • LR: ${generatedLr}`,
      location: booking.pickup_location,
      createdBy: req.user?.id,
    });

    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'booking',
      entityId: id,
      action: 'assign_vehicle',
      afterData: {
        vehicle_id: vehicle.id,
        vehicle_number: vehicle.vehicle_number,
        lr_number: generatedLr,
      },
    });

    void dispatchOperationalNotification({
      event: 'vehicle_assigned',
      title: `Truck Dispatched (${generatedLr}): ${booking.reference_id}`,
      message: `Verified truck ${vehicle.vehicle_number} (${vehicle.vehicle_type}) with driver ${vehicle.driver_name} (${vehicle.phone}) assigned to ${booking.pickup_location} -> ${booking.drop_location}.`,
      userId: booking.user_id,
      recipientEmail: booking.email,
      recipientPhone: booking.phone,
      metadata: {
        referenceId: booking.reference_id,
        lrNumber: generatedLr,
        vehicleNumber: vehicle.vehicle_number,
        driverPhone: vehicle.phone,
      },
    });

    res.json({ success: true, data });
  })
);

/**
 * PATCH /api/account/admin/vehicles/:id
 */
router.patch(
  '/vehicles/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid vehicle ID format.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const { verification_status, is_available, rejection_reason } = req.body || {};

    const baseUpdates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    const extendedUpdates: Record<string, unknown> = { ...baseUpdates };

    if (verification_status !== undefined) {
      if (
        typeof verification_status !== 'string' ||
        !VERIFICATION_STATUSES.includes(verification_status as (typeof VERIFICATION_STATUSES)[number])
      ) {
        res.status(422).json({ success: false, message: 'Invalid verification status.' });
        return;
      }
      if (verification_status === 'rejected' && (!rejection_reason || !String(rejection_reason).trim())) {
        res.status(422).json({
          success: false,
          message: 'Please provide a clear rejection reason so the driver knows what to fix.',
        });
        return;
      }
      baseUpdates.verification_status = verification_status;
      extendedUpdates.verification_status = verification_status;
      if (verification_status === 'verified') {
        extendedUpdates.verified_by = req.user?.id;
        extendedUpdates.verified_at = new Date().toISOString();
        extendedUpdates.rejection_reason = null;
      } else if (verification_status === 'rejected') {
        extendedUpdates.rejection_reason = sanitizeText(rejection_reason, 300);
      }
    }

    if (typeof is_available === 'boolean') {
      baseUpdates.is_available = is_available;
      extendedUpdates.is_available = is_available;
    }

    let { data, error } = await db
      .from('driver_vehicles')
      .update(extendedUpdates)
      .eq('id', id)
      .select('*')
      .single();

    if (error && isMissingSchemaError(error)) {
      const fallback = await db
        .from('driver_vehicles')
        .update(baseUpdates)
        .eq('id', id)
        .select('*')
        .single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('[Admin PATCH vehicle]:', error.message);
      res.status(400).json({ success: false, message: 'Failed to update vehicle.' });
      return;
    }

    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'vehicle',
      entityId: id,
      action: 'update_vehicle_kyc',
      afterData: extendedUpdates,
    });

    if (verification_status === 'verified' || verification_status === 'rejected') {
      let driverEmail: string | null = null;
      if (data?.user_id) {
        const { data: driverUser } = await db.auth.admin.getUserById(data.user_id).catch(() => ({ data: null }));
        driverEmail = driverUser?.user?.email || null;
      }
      if (driverEmail) {
        const isApproved = verification_status === 'verified';
        void dispatchOperationalNotification({
          event: isApproved ? 'vehicle_verified' : 'vehicle_rejected',
          title: isApproved
            ? `Vehicle KYC Approved: ${data.vehicle_number}`
            : `KYC Document Action Needed: ${data.vehicle_number}`,
          message: isApproved
            ? `Great news! Vehicle ${data.vehicle_number} (${data.vehicle_type}) is now KYC-verified and eligible for Pan-India load assignments.`
            : `KYC verification for vehicle ${data.vehicle_number} requires attention. Reason: ${String(
                extendedUpdates.rejection_reason || 'Please re-upload clear RC/DL/Insurance documents.'
              )}`,
          userId: data.user_id,
          recipientEmail: driverEmail,
          recipientPhone: data.phone,
          skipAdmin: true,
          ctaLabel: 'Open Fleet Dashboard',
          metadata: {
            vehicleNumber: data.vehicle_number,
            driverName: data.driver_name,
            status: isApproved ? 'Verified' : 'Rejected',
          },
        });
      }
    }

    res.json({ success: true, data });
  })
);

/**
 * PATCH /api/account/admin/enquiries/:id
 */
router.patch(
  '/enquiries/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid enquiry ID format.' });
      return;
    }

    const { status } = req.body || {};
    if (typeof status !== 'string' || !ENQUIRY_STATUSES.includes(status as (typeof ENQUIRY_STATUSES)[number])) {
      res.status(422).json({ success: false, message: 'Invalid enquiry status.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const { data, error } = await db
      .from('enquiries')
      .update({ status })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      console.error('[Admin PATCH enquiry]:', error.message);
      res.status(400).json({ success: false, message: 'Failed to update enquiry.' });
      return;
    }

    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'enquiry',
      entityId: id,
      action: 'update_enquiry_status',
      afterData: { status },
    });

    res.json({ success: true, data });
  })
);

/**
 * POST /api/account/admin/invoices/:bookingId
 * Generates and stores a GST Tax Invoice record (SAC 996511).
 */
router.post(
  '/invoices/:bookingId',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const bookingId = String(req.params.bookingId || '');
    if (!isUuid(bookingId)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const { data: booking } = await db.from('bookings').select('*').eq('id', bookingId).maybeSingle();
    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }

    const taxable = Number(req.body?.taxableAmountInr ?? booking.quoted_amount_inr);
    if (!Number.isFinite(taxable) || taxable <= 0) {
      res.status(422).json({ success: false, message: 'Booking must have a valid quoted amount before invoicing.' });
      return;
    }

    const gstMode = (req.body?.gstMode || booking.quote_breakdown?.gstMode || 'rcm_5') as GstMode;
    const calc = calculateFreightGst({
      taxableAmountInr: taxable,
      gstMode,
      customerGstin: booking.gst_number,
    });

    const invoiceNumber = generateReferenceId('INV');
    const { data: invoice, error } = await db
      .from('invoices')
      .insert({
        booking_id: bookingId,
        invoice_number: invoiceNumber,
        sac_code: '996511',
        taxable_amount_inr: calc.taxableAmountInr,
        cgst_inr: calc.cgstInr,
        sgst_inr: calc.sgstInr,
        igst_inr: calc.igstInr,
        total_inr: calc.totalInvoiceInr,
        gst_mode: calc.gstMode,
        customer_gstin: booking.gst_number || null,
      })
      .select('*')
      .single();

    if (error) {
      if (isMissingSchemaError(error)) {
        res.status(503).json({
          success: false,
          message: 'Invoices table requires running migration 002_platform_upgrade.sql.',
        });
        return;
      }
      sendSafeDbError(res, error, 'Could not generate GST invoice.', 400, 'Admin Invoice POST');
      return;
    }

    let pdfStoragePath: string | null = null;
    try {
      const pdfBuf = generateGstInvoicePdf({ booking, invoice });
      const targetPath = `${booking.user_id || 'admin'}/invoice-${invoiceNumber}.pdf`;
      const uploadRes = await db.storage
        .from('trip-documents')
        .upload(targetPath, pdfBuf, { contentType: 'application/pdf', upsert: true });
      if (!uploadRes.error) {
        pdfStoragePath = targetPath;
        await db.from('invoices').update({ pdf_storage_path: pdfStoragePath }).eq('id', invoice.id);
      }
    } catch (pdfErr) {
      console.warn('[Admin Invoice PDF storage warning]:', pdfErr);
    }

    await db
      .from('bookings')
      .update({
        invoice_number: invoiceNumber,
        ...(pdfStoragePath ? { invoice_doc_url: pdfStoragePath } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', bookingId);

    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'booking',
      entityId: bookingId,
      action: 'issue_gst_invoice',
      afterData: { invoiceNumber, total_inr: calc.totalInvoiceInr, gst_mode: calc.gstMode },
    });

    res.status(201).json({ success: true, data: { ...invoice, pdf_storage_path: pdfStoragePath } });
  })
);

/**
 * GET /api/account/admin/kyc-url?path=<storage_path>&bucket=kyc-documents
 */
router.get(
  '/kyc-url',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const docPath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    const bucket = req.query.bucket === 'trip-documents' ? 'trip-documents' : 'kyc-documents';
    if (!isValidStorageObjectPath(docPath)) {
      res.status(400).json({ success: false, message: 'Invalid document path.' });
      return;
    }

    const db = getSupabaseAdmin()!;
    const { data, error } = await db.storage.from(bucket).createSignedUrl(docPath, 60);

    if (error || !data?.signedUrl) {
      console.error('[Admin KYC URL]:', error?.message);
      res.status(404).json({ success: false, message: 'Document not found or inaccessible.' });
      return;
    }

    res.json({ success: true, url: data.signedUrl });
  })
);

/**
 * POST /api/account/admin/send-email
 * Sends a customized branded email with the company logo to any customer/driver email.
 */
router.post(
  '/send-email',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { to, subject, message, referenceId, ctaLabel, ctaUrl } = req.body || {};
    const cleanTo = typeof to === 'string' ? to.trim() : '';
    const cleanSubject = sanitizeText(subject, 160);
    const cleanMessage = typeof message === 'string' ? message.trim().slice(0, 4000) : '';
    const cleanRef = sanitizeText(referenceId, 60);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanTo)) {
      res.status(422).json({ success: false, message: 'Enter a valid recipient email address.' });
      return;
    }
    if (cleanSubject.length < 3) {
      res.status(422).json({ success: false, message: 'Email subject must be at least 3 characters.' });
      return;
    }
    if (cleanMessage.length < 10) {
      res.status(422).json({ success: false, message: 'Email message must be at least 10 characters.' });
      return;
    }

    const result = await sendCustomBrandedEmail({
      to: cleanTo,
      subject: cleanSubject,
      message: cleanMessage,
      referenceId: cleanRef || undefined,
      ctaLabel: sanitizeText(ctaLabel, 50) || undefined,
      ctaUrl: typeof ctaUrl === 'string' ? ctaUrl.trim().slice(0, 300) : undefined,
    });

    if (!result.ok) {
      res.status(502).json({
        success: false,
        message: result.error || 'Could not deliver custom email via Resend.',
      });
      return;
    }

    await writeAuditLog({
      adminId: req.user?.id,
      adminEmail: req.user?.email,
      entityType: 'email',
      entityId: cleanRef || cleanTo,
      action: 'send_custom_email',
      afterData: {
        to: cleanTo,
        subject: cleanSubject,
        referenceId: cleanRef || null,
      },
    });

    res.json({ success: true, message: `Branded email sent to ${cleanTo}.` });
  })
);

/**
 * GET /api/account/admin/audit-logs
 */
router.get(
  '/audit-logs',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getSupabaseAdmin()!;
    const { page, limit, from, to } = parsePagination(req.query.page, req.query.limit, 30, 100);
    const { data, count, error } = await db
      .from('admin_audit_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      if (isMissingSchemaError(error)) {
        res.json({ success: true, data: [], pagination: { page, limit, total: 0 } });
        return;
      }
      sendSafeDbError(res, error, 'Could not load audit logs.', 500, 'Admin Audit GET');
      return;
    }

    res.json({
      success: true,
      data: data || [],
      pagination: { page, limit, total: count ?? 0 },
    });
  })
);

export default router;

