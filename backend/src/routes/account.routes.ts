import { Router, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import {
  isIndianMobile,
  isUuid,
  isValidGSTIN,
  isValidPAN,
  isValidStorageObjectPath,
  parsePagination,
  sanitizeSearchQuery,
  sanitizeText,
} from '../utils/validation.js';
import { isMissingSchemaError, recordBookingEvent, sendSafeDbError } from '../utils/supabaseHelpers.js';
import { dispatchOperationalNotification, sendWelcomeEmailIfNewUser } from '../services/notification.service.js';
import { generateGstInvoicePdf, generateLorryReceiptPdf } from '../services/pdf.service.js';

const router = Router();

const ALLOWED_GST_MODES = ['rcm_5', 'fcm_12', 'unregistered'] as const;
const ALLOWED_ADDRESS_TYPES = ['pickup', 'drop', 'both'] as const;
const ALLOWED_VEHICLE_DOC_FIELDS = [
  'rc_doc_url',
  'dl_doc_url',
  'insurance_doc_url',
  'fitness_doc_url',
  'permit_doc_url',
  'puc_doc_url',
] as const;

async function listUserOrAdminTable(
  table: 'bookings' | 'driver_vehicles' | 'enquiries',
  req: AuthenticatedRequest
) {
  const db = getSupabaseAdmin()!;
  const user = req.user!;
  const { page, limit, from, to } = parsePagination(req.query.page, req.query.limit, 50, 200);
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const search = sanitizeSearchQuery(req.query.search, 80).toLowerCase();
  const fromDate =
    typeof req.query.fromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fromDate.trim())
      ? `${req.query.fromDate.trim()}T00:00:00.000Z`
      : '';
  const toDate =
    typeof req.query.toDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.toDate.trim())
      ? `${req.query.toDate.trim()}T23:59:59.999Z`
      : '';

  let query = db
    .from(table)
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (user.role !== 'admin') {
    query = query.eq('user_id', user.id);
  }
  if (fromDate) {
    query = query.gte('created_at', fromDate);
  }
  if (toDate) {
    query = query.lte('created_at', toDate);
  }
  if (statusFilter && statusFilter !== 'all') {
    if (table === 'driver_vehicles') {
      query = query.eq('verification_status', statusFilter);
    } else {
      query = query.eq('status', statusFilter);
    }
  }
  if (search) {
    if (table === 'bookings') {
      query = query.or(
        `reference_id.ilike.%${search}%,customer_name.ilike.%${search}%,phone.ilike.%${search}%,pickup_location.ilike.%${search}%,drop_location.ilike.%${search}%`
      );
    } else if (table === 'driver_vehicles') {
      query = query.or(
        `reference_id.ilike.%${search}%,driver_name.ilike.%${search}%,phone.ilike.%${search}%,vehicle_number.ilike.%${search}%,current_location.ilike.%${search}%`
      );
    } else {
      query = query.or(
        `reference_id.ilike.%${search}%,name.ilike.%${search}%,phone.ilike.%${search}%,message.ilike.%${search}%`
      );
    }
  }

  const { data, count, error } = await query;
  return { data: data || [], count: count ?? (data?.length || 0), page, limit, error };
}

/**
 * GET /api/account/me
 */
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getSupabaseAdmin()!;
    const user = req.user!;

    const { data: profile, error } = await db
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      console.error('[Account GET /me]:', error.message);
      res.status(500).json({ success: false, message: 'Failed to load profile.' });
      return;
    }

    let claimed = { bookingsClaimed: 0, driversClaimed: 0, enquiriesClaimed: 0 };
    const { data: claimResult } = await db.rpc('claim_guest_records', {
      p_user_id: user.id,
      p_phone: user.phone || null,
      p_email: user.email || null,
    });
    if (claimResult) claimed = claimResult;

    void sendWelcomeEmailIfNewUser({
      userId: user.id,
      email: user.email,
      fullName: profile?.full_name,
      role: profile?.role,
    });

    res.json({
      success: true,
      data: { profile, claimed },
    });
  })
);

/**
 * PATCH /api/account/me
 */
router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getSupabaseAdmin()!;
    const user = req.user!;
    const {
      full_name,
      phone,
      company_name,
      gstin,
      pan_number,
      billing_address,
      billing_city,
      billing_state,
      billing_pincode,
      default_gst_mode,
      whatsapp_opt_in,
      email_opt_in,
      role,
    } = req.body || {};

    const baseUpdates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof full_name === 'string') {
      const trimmed = full_name.trim();
      if (trimmed.length > 0 && trimmed.length < 2) {
        res.status(422).json({ success: false, message: 'Full name must be at least 2 characters.' });
        return;
      }
      baseUpdates.full_name = trimmed;
    }

    if (typeof phone === 'string') {
      const clean = phone.trim();
      if (clean && !isIndianMobile(clean)) {
        res.status(422).json({ success: false, message: 'Invalid 10-digit Indian mobile number.' });
        return;
      }
      baseUpdates.phone = clean;
    }

    if (typeof company_name === 'string') baseUpdates.company_name = sanitizeText(company_name, 120);

    if (typeof gstin === 'string') {
      const upper = gstin.trim().toUpperCase();
      if (upper && !isValidGSTIN(upper)) {
        res.status(422).json({ success: false, message: 'Invalid 15-character GSTIN format.' });
        return;
      }
      baseUpdates.gstin = upper;
    }

    // Never allow admins to demote themselves or anyone to elevate to admin
    if (user.role !== 'admin' && (role === 'customer' || role === 'driver')) {
      baseUpdates.role = role;
    }

    const extendedUpdates: Record<string, unknown> = { ...baseUpdates };

    if (typeof pan_number === 'string') {
      const upperPan = pan_number.trim().toUpperCase();
      if (upperPan && !isValidPAN(upperPan)) {
        res.status(422).json({ success: false, message: 'Invalid 10-character PAN format.' });
        return;
      }
      extendedUpdates.pan_number = upperPan || null;
    }
    if (typeof billing_address === 'string') extendedUpdates.billing_address = sanitizeText(billing_address, 300);
    if (typeof billing_city === 'string') extendedUpdates.billing_city = sanitizeText(billing_city, 80);
    if (typeof billing_state === 'string') extendedUpdates.billing_state = sanitizeText(billing_state, 80);
    if (typeof billing_pincode === 'string') {
      const pin = billing_pincode.trim();
      if (pin && !/^\d{6}$/.test(pin)) {
        res.status(422).json({ success: false, message: 'PIN code must be 6 digits.' });
        return;
      }
      extendedUpdates.billing_pincode = pin || null;
    }
    if (typeof default_gst_mode === 'string') {
      if (!ALLOWED_GST_MODES.includes(default_gst_mode as (typeof ALLOWED_GST_MODES)[number])) {
        res.status(422).json({ success: false, message: 'Invalid GST billing preference.' });
        return;
      }
      extendedUpdates.default_gst_mode = default_gst_mode;
    }
    if (typeof whatsapp_opt_in === 'boolean') extendedUpdates.whatsapp_opt_in = whatsapp_opt_in;
    if (typeof email_opt_in === 'boolean') extendedUpdates.email_opt_in = email_opt_in;

    // Reset verification flag whenever profile phone number changes manually
    if (typeof baseUpdates.phone === 'string') {
      const { data: currentProfile } = await db
        .from('profiles')
        .select('phone')
        .eq('id', user.id)
        .maybeSingle();
      if (currentProfile && currentProfile.phone !== baseUpdates.phone) {
        extendedUpdates.phone_verified = false;
      }
    }

    let { data: profile, error } = await db
      .from('profiles')
      .update(extendedUpdates)
      .eq('id', user.id)
      .select('*')
      .single();

    if (error && isMissingSchemaError(error)) {
      const fallback = await db
        .from('profiles')
        .update(baseUpdates)
        .eq('id', user.id)
        .select('*')
        .single();
      profile = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('[Account PATCH /me]:', error.message);
      res.status(400).json({ success: false, message: 'Unable to update profile.' });
      return;
    }

    const { data: claimed } = await db.rpc('claim_guest_records', {
      p_user_id: user.id,
      p_phone: user.phone || null,
      p_email: user.email || null,
    });

    res.json({ success: true, data: { profile, claimed } });
  })
);

/**
 * Saved Addresses Book CRUD
 */
router.get(
  '/addresses',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getSupabaseAdmin()!;
    const { data, error } = await db
      .from('saved_addresses')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingSchemaError(error)) {
        res.json({ success: true, data: [], migrationPending: true });
        return;
      }
      sendSafeDbError(res, error, 'Could not load saved addresses.', 500, 'Addresses GET');
      return;
    }
    res.json({ success: true, data: data || [] });
  })
);

router.post(
  '/addresses',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getSupabaseAdmin()!;
    const { label, address_type, address_line, city, state, pincode, contact_name, contact_phone } =
      req.body || {};

    if (!label || !address_line || !city || !state) {
      res.status(422).json({
        success: false,
        message: 'Label, address line, city, and state are required.',
      });
      return;
    }

    const typeVal = ALLOWED_ADDRESS_TYPES.includes(address_type) ? address_type : 'both';
    if (contact_phone && !isIndianMobile(String(contact_phone))) {
      res.status(422).json({ success: false, message: 'Invalid 10-digit contact mobile number.' });
      return;
    }

    const { data, error } = await db
      .from('saved_addresses')
      .insert({
        user_id: req.user!.id,
        label: sanitizeText(label, 80),
        address_type: typeVal,
        address_line: sanitizeText(address_line, 250),
        city: sanitizeText(city, 80),
        state: sanitizeText(state, 80),
        pincode: sanitizeText(pincode, 10) || null,
        contact_name: sanitizeText(contact_name, 80) || null,
        contact_phone: sanitizeText(contact_phone, 20) || null,
      })
      .select('*')
      .single();

    if (error) {
      if (isMissingSchemaError(error)) {
        res.status(503).json({
          success: false,
          message: 'Saved addresses require running migration 002_platform_upgrade.sql.',
        });
        return;
      }
      sendSafeDbError(res, error, 'Could not save address.', 400, 'Addresses POST');
      return;
    }

    res.status(201).json({ success: true, data });
  })
);

router.delete(
  '/addresses/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid address ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const { error } = await db
      .from('saved_addresses')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user!.id);

    if (error) {
      sendSafeDbError(res, error, 'Could not delete saved address.', 400, 'Addresses DELETE');
      return;
    }
    res.json({ success: true });
  })
);

/**
 * Bookings, Vehicles, Enquiries Lists
 */
router.get(
  '/bookings',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await listUserOrAdminTable('bookings', req);
    if (result.error) {
      sendSafeDbError(res, result.error, 'Could not load bookings.', 500, 'Bookings List');
      return;
    }
    res.json({
      success: true,
      data: result.data,
      pagination: { page: result.page, limit: result.limit, total: result.count },
    });
  })
);

router.get(
  '/bookings/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const user = req.user!;

    const { data: booking, error } = await db.from('bookings').select('*').eq('id', id).maybeSingle();
    if (error || !booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }

    if (user.role !== 'admin' && booking.user_id !== user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const [eventsRes, paymentsRes, invoicesRes] = await Promise.all([
      db.from('booking_events').select('*').eq('booking_id', id).order('created_at', { ascending: true }),
      db.from('payments').select('*').eq('booking_id', id).order('created_at', { ascending: false }),
      db.from('invoices').select('*').eq('booking_id', id).order('issued_at', { ascending: false }),
    ]);

    let podSignedUrl: string | null = null;
    let lrSignedUrl: string | null = null;
    if (booking.pod_doc_url) {
      const { data: signed } = await db.storage.from('trip-documents').createSignedUrl(booking.pod_doc_url, 120);
      podSignedUrl = signed?.signedUrl || null;
    }
    if (booking.lr_doc_url) {
      const { data: signed } = await db.storage.from('trip-documents').createSignedUrl(booking.lr_doc_url, 120);
      lrSignedUrl = signed?.signedUrl || null;
    }

    res.json({
      success: true,
      data: {
        booking,
        events: eventsRes.error ? [] : eventsRes.data || [],
        payments: paymentsRes.error ? [] : paymentsRes.data || [],
        invoices: invoicesRes.error ? [] : invoicesRes.data || [],
        signedDocs: { podSignedUrl, lrSignedUrl },
      },
    });
  })
);

router.post(
  '/bookings/:id/accept-quote',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const user = req.user!;

    const { data: existing } = await db.from('bookings').select('*').eq('id', id).maybeSingle();
    if (!existing) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }
    if (existing.user_id !== user.id && user.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }
    if (existing.status !== 'quoted') {
      res.status(400).json({ success: false, message: 'Only quoted bookings can be accepted.' });
      return;
    }

    const { data, error } = await db
      .from('bookings')
      .update({ status: 'confirmed', updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      sendSafeDbError(res, error, 'Could not accept quote.', 400, 'Booking Accept');
      return;
    }

    await recordBookingEvent({
      bookingId: id,
      eventType: 'quote_accepted',
      title: 'Customer Confirmed Quote',
      description: existing.quoted_amount_inr ? `Agreed quote: ₹${existing.quoted_amount_inr}` : undefined,
      createdBy: user.id,
    });

    void dispatchOperationalNotification({
      event: 'booking_confirmed',
      title: `Booking Confirmed: ${existing.reference_id}`,
      message: `Your freight quote has been confirmed for ${existing.pickup_location} -> ${existing.drop_location}. Our dispatch desk is assigning a verified vehicle and driver shortly.`,
      userId: existing.user_id,
      recipientEmail: existing.email,
      recipientPhone: existing.phone,
      metadata: {
        referenceId: existing.reference_id,
        quotedInr: existing.quoted_amount_inr ? `₹${Number(existing.quoted_amount_inr).toLocaleString('en-IN')}` : undefined,
      },
    });

    res.json({ success: true, data });
  })
);

router.post(
  '/bookings/:id/cancel',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const user = req.user!;
    const reason = sanitizeText(req.body?.reason, 300) || 'Cancelled by customer';

    const { data: existing } = await db.from('bookings').select('*').eq('id', id).maybeSingle();
    if (!existing) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }
    if (existing.user_id !== user.id && user.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }
    if (!['pending', 'quoted'].includes(existing.status)) {
      res.status(400).json({
        success: false,
        message: 'Bookings already confirmed or in transit must be cancelled through dispatch support.',
      });
      return;
    }

    const baseUpdate = { status: 'cancelled', updated_at: new Date().toISOString() };
    let { data, error } = await db
      .from('bookings')
      .update({ ...baseUpdate, cancellation_reason: reason })
      .eq('id', id)
      .select('*')
      .single();

    if (error && isMissingSchemaError(error)) {
      const fallback = await db.from('bookings').update(baseUpdate).eq('id', id).select('*').single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      sendSafeDbError(res, error, 'Could not cancel booking.', 400, 'Booking Cancel');
      return;
    }

    await recordBookingEvent({
      bookingId: id,
      eventType: 'cancelled',
      title: 'Booking Cancelled',
      description: reason,
      createdBy: user.id,
    });

    void dispatchOperationalNotification({
      event: 'booking_cancelled',
      title: `Booking Cancelled: ${existing.reference_id}`,
      message: `Your booking ${existing.reference_id} (${existing.pickup_location} -> ${existing.drop_location}) has been cancelled. Reason: ${reason}`,
      userId: existing.user_id,
      recipientEmail: existing.email,
      recipientPhone: existing.phone,
      metadata: {
        referenceId: existing.reference_id,
      },
    });

    res.json({ success: true, data });
  })
);

router.get(
  '/vehicles',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await listUserOrAdminTable('driver_vehicles', req);
    if (result.error) {
      sendSafeDbError(res, result.error, 'Could not load vehicles.', 500, 'Vehicles List');
      return;
    }
    res.json({
      success: true,
      data: result.data,
      pagination: { page: result.page, limit: result.limit, total: result.count },
    });
  })
);

router.patch(
  '/vehicles/:id/availability',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid vehicle ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const user = req.user!;

    const { data: existing } = await db.from('driver_vehicles').select('*').eq('id', id).maybeSingle();
    if (!existing) {
      res.status(404).json({ success: false, message: 'Vehicle not found.' });
      return;
    }
    if (existing.user_id !== user.id && user.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof req.body?.is_available === 'boolean') updates.is_available = req.body.is_available;
    if (typeof req.body?.current_location === 'string' && req.body.current_location.trim()) {
      updates.current_location = sanitizeText(req.body.current_location, 100);
    }
    if (typeof req.body?.preferred_routes === 'string') {
      updates.preferred_routes = sanitizeText(req.body.preferred_routes, 250);
    }

    const { data, error } = await db
      .from('driver_vehicles')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      sendSafeDbError(res, error, 'Could not update vehicle availability.', 400, 'Vehicle Availability');
      return;
    }
    res.json({ success: true, data });
  })
);

router.patch(
  '/vehicles/:id/docs',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid vehicle ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const user = req.user!;
    const { docField, storagePath, expiryDate } = req.body || {};

    if (!ALLOWED_VEHICLE_DOC_FIELDS.includes(docField)) {
      res.status(422).json({ success: false, message: 'Invalid KYC document field.' });
      return;
    }
    if (!isValidStorageObjectPath(storagePath, user.id)) {
      res.status(400).json({ success: false, message: 'Invalid document storage path.' });
      return;
    }

    const { data: existing } = await db.from('driver_vehicles').select('*').eq('id', id).maybeSingle();
    if (!existing) {
      res.status(404).json({ success: false, message: 'Vehicle not found.' });
      return;
    }
    if (existing.user_id !== user.id && user.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const prevPath = existing[docField as keyof typeof existing] as string | null;
    if (prevPath && prevPath !== storagePath) {
      await db.storage.from('kyc-documents').remove([prevPath]).catch(() => undefined);
    }

    const updates: Record<string, unknown> = {
      [docField]: storagePath,
      updated_at: new Date().toISOString(),
    };

    const expiryMap: Record<string, string> = {
      insurance_doc_url: 'insurance_expiry',
      fitness_doc_url: 'fitness_expiry',
      permit_doc_url: 'permit_expiry',
      puc_doc_url: 'puc_expiry',
    };
    const expiryCol = expiryMap[docField];
    if (expiryCol && typeof expiryDate === 'string' && expiryDate) {
      updates[expiryCol] = expiryDate;
    }

    const { data, error } = await db
      .from('driver_vehicles')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      sendSafeDbError(res, error, 'Could not update KYC document.', 400, 'Vehicle Docs PATCH');
      return;
    }
    res.json({ success: true, data });
  })
);

router.get(
  '/vehicles/:id/doc-url',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const docField = String(req.query.field || '');
    if (!isUuid(id) || !ALLOWED_VEHICLE_DOC_FIELDS.includes(docField as (typeof ALLOWED_VEHICLE_DOC_FIELDS)[number])) {
      res.status(400).json({ success: false, message: 'Invalid vehicle ID or document field.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const user = req.user!;

    const { data: existing } = await db.from('driver_vehicles').select('*').eq('id', id).maybeSingle();
    if (!existing) {
      res.status(404).json({ success: false, message: 'Vehicle not found.' });
      return;
    }
    if (existing.user_id !== user.id && user.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const docPath = existing[docField as keyof typeof existing] as string | null;
    if (!docPath) {
      res.status(404).json({ success: false, message: 'Document has not been uploaded yet.' });
      return;
    }

    const { data, error } = await db.storage.from('kyc-documents').createSignedUrl(docPath, 60);
    if (error || !data?.signedUrl) {
      res.status(404).json({ success: false, message: 'Could not open document.' });
      return;
    }

    res.json({ success: true, url: data.signedUrl });
  })
);

/**
 * Driver Assigned Trips + POD Milestone Update
 */
router.get(
  '/driver/trips',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getSupabaseAdmin()!;
    const { data: myVehicles } = await db
      .from('driver_vehicles')
      .select('id')
      .eq('user_id', req.user!.id);

    const vehicleIds = (myVehicles || []).map((v: { id: string }) => v.id);
    if (vehicleIds.length === 0) {
      res.json({ success: true, data: [] });
      return;
    }

    const { data, error } = await db
      .from('bookings')
      .select('*')
      .in('assigned_vehicle_id', vehicleIds)
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingSchemaError(error)) {
        res.json({ success: true, data: [] });
        return;
      }
      sendSafeDbError(res, error, 'Could not load assigned driver trips.', 500, 'Driver Trips GET');
      return;
    }

    res.json({ success: true, data: data || [] });
  })
);

router.post(
  '/driver/trips/:bookingId/milestone',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const bookingId = String(req.params.bookingId || '');
    if (!isUuid(bookingId)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const user = req.user!;
    const { status, location, podStoragePath, note } = req.body || {};

    const { data: booking } = await db.from('bookings').select('*').eq('id', bookingId).maybeSingle();
    if (!booking || !booking.assigned_vehicle_id) {
      res.status(404).json({ success: false, message: 'Assigned trip not found.' });
      return;
    }

    const { data: vehicle } = await db
      .from('driver_vehicles')
      .select('user_id')
      .eq('id', booking.assigned_vehicle_id)
      .maybeSingle();

    if (!vehicle || (vehicle.user_id !== user.id && user.role !== 'admin')) {
      res.status(403).json({ success: false, message: 'Only the assigned driver may update this trip.' });
      return;
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    let eventTitle = 'Trip Checkpoint Updated';
    let eventType = 'note';

    if (status === 'in_transit' && booking.status === 'confirmed') {
      updates.status = 'in_transit';
      updates.dispatched_at = new Date().toISOString();
      eventTitle = 'Vehicle Loaded & In Transit';
      eventType = 'in_transit';
    }
    if (isValidStorageObjectPath(podStoragePath, user.id)) {
      updates.pod_doc_url = podStoragePath;
      eventTitle = 'Proof of Delivery (POD) Uploaded';
      eventType = 'pod_uploaded';
      if (status === 'delivered') {
        updates.status = 'delivered';
        updates.delivered_at = new Date().toISOString();
      }
    } else if (podStoragePath !== undefined) {
      res.status(400).json({ success: false, message: 'Invalid POD document storage path.' });
      return;
    }

    const { data, error } = await db.from('bookings').update(updates).eq('id', bookingId).select('*').single();
    if (error) {
      sendSafeDbError(res, error, 'Could not update trip milestone.', 400, 'Driver Milestone POST');
      return;
    }

    await recordBookingEvent({
      bookingId,
      eventType,
      title: eventTitle,
      description: sanitizeText(note, 250) || undefined,
      location: sanitizeText(location, 100) || undefined,
      createdBy: user.id,
    });

    if (updates.status === 'in_transit') {
      void dispatchOperationalNotification({
        event: 'in_transit',
        title: `Shipment In Transit: ${booking.reference_id}`,
        message: `Your vehicle ${booking.assigned_vehicle_number || ''} has departed and is now in transit for ${booking.pickup_location} -> ${booking.drop_location}.`,
        userId: booking.user_id,
        recipientEmail: booking.email,
        recipientPhone: booking.phone,
        metadata: {
          referenceId: booking.reference_id,
          lrNumber: booking.lr_number || undefined,
          vehicleNumber: booking.assigned_vehicle_number || undefined,
          location: sanitizeText(location, 100) || undefined,
        },
      });
    }

    if (updates.status === 'delivered') {
      if (booking.assigned_vehicle_id) {
        await db
          .from('driver_vehicles')
          .update({ is_available: true, updated_at: new Date().toISOString() })
          .eq('id', booking.assigned_vehicle_id);
      }

      void dispatchOperationalNotification({
        event: 'delivered_pod',
        title: `Shipment Delivered (POD Uploaded): ${booking.reference_id}`,
        message: `Consignment ${booking.reference_id} (${booking.pickup_location} -> ${booking.drop_location}) has been delivered with Proof of Delivery.`,
        userId: booking.user_id,
        recipientEmail: booking.email,
        recipientPhone: booking.phone,
        metadata: {
          referenceId: booking.reference_id,
          lrNumber: booking.lr_number || undefined,
          vehicle: booking.assigned_vehicle_number || undefined,
        },
      });
    }

    res.json({ success: true, data });
  })
);

/**
 * GET /api/account/bookings/:id/pdf?type=invoice|lr
 */
router.get(
  '/bookings/:id/pdf',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const docType = req.query.type === 'lr' ? 'lr' : 'invoice';
    if (!isUuid(id)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID.' });
      return;
    }
    const db = getSupabaseAdmin()!;
    const user = req.user!;

    const { data: booking } = await db.from('bookings').select('*').eq('id', id).maybeSingle();
    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }
    if (booking.user_id !== user.id && user.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    let pdfBuffer: Buffer;
    let filename: string;

    if (docType === 'lr') {
      pdfBuffer = generateLorryReceiptPdf(booking);
      filename = `${booking.lr_number || `LR-${booking.reference_id}`}.pdf`;
    } else {
      const { data: existingInv } = await db
        .from('invoices')
        .select('*')
        .eq('booking_id', id)
        .order('issued_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const invoiceData = existingInv || {
        invoice_number: booking.invoice_number || `PROFORMA-${booking.reference_id}`,
        taxable_amount_inr: Number(booking.quoted_amount_inr || 0),
        cgst_inr: booking.quote_breakdown?.cgstInr || 0,
        sgst_inr: booking.quote_breakdown?.sgstInr || 0,
        igst_inr: booking.quote_breakdown?.igstInr || 0,
        total_inr: Number(booking.quoted_amount_inr || 0),
        gst_mode: booking.quote_breakdown?.gstMode || 'rcm_5',
        customer_gstin: booking.gst_number || null,
        issued_at: booking.created_at,
      };
      pdfBuffer = generateGstInvoicePdf({ booking, invoice: invoiceData });
      filename = `${invoiceData.invoice_number}.pdf`;
    }

    const safeFileName = String(filename).replace(/[^a-zA-Z0-9._-]/g, '-');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.status(200).send(pdfBuffer);
  })
);

router.get(
  '/enquiries',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await listUserOrAdminTable('enquiries', req);
    if (result.error) {
      sendSafeDbError(res, result.error, 'Could not load enquiries.', 500, 'Enquiries List');
      return;
    }
    res.json({
      success: true,
      data: result.data,
      pagination: { page: result.page, limit: result.limit, total: result.count },
    });
  })
);

export default router;
