import { Router, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  AuthenticatedRequest,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { supabaseAdmin } from '../lib/supabase.js';

const router = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const BOOKING_STATUSES = ['pending', 'quoted', 'confirmed', 'in_transit', 'delivered', 'cancelled'] as const;
const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid', 'refunded'] as const;
const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'] as const;
const ENQUIRY_STATUSES = ['new', 'in_progress', 'resolved'] as const;

/**
 * GET /api/account/me
 * Returns current user profile and automatically claims any past guest submissions
 * matching the user's verified phone or email.
 */
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const { data: profile, error } = await supabaseAdmin!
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
    const { data: claimResult } = await supabaseAdmin!.rpc('claim_guest_records', {
      p_user_id: user.id,
      p_phone: user.phone || null,
      p_email: user.email || null,
    });

    if (claimResult) {
      claimed = claimResult;
    }

    res.json({
      success: true,
      data: {
        profile,
        claimed,
      },
    });
  })
);

/**
 * PATCH /api/account/me
 * Updates profile fields and re-runs guest record claiming using verified auth credentials.
 */
router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const { full_name, phone, company_name, gstin, role } = req.body || {};

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof full_name === 'string') {
      const trimmed = full_name.trim();
      if (trimmed.length > 0 && trimmed.length < 2) {
        res.status(422).json({ success: false, message: 'Full name must be at least 2 characters.' });
        return;
      }
      updates.full_name = trimmed;
    }
    if (typeof phone === 'string') {
      const cleanPhone = phone.trim().replace(/[\s+-]/g, '');
      if (cleanPhone && !/^(?:91)?[6-9]\d{9}$/.test(cleanPhone)) {
        res.status(422).json({ success: false, message: 'Invalid 10-digit Indian mobile number.' });
        return;
      }
      updates.phone = phone.trim();
    }
    if (typeof company_name === 'string') updates.company_name = company_name.trim();
    if (typeof gstin === 'string') {
      const upperGstin = gstin.trim().toUpperCase();
      if (upperGstin && !GSTIN_REGEX.test(upperGstin)) {
        res.status(422).json({ success: false, message: 'Invalid 15-character GSTIN format.' });
        return;
      }
      updates.gstin = upperGstin;
    }
    // Never allow self-assignment to admin
    if (role === 'customer' || role === 'driver') {
      updates.role = role;
    }

    const { data: profile, error } = await supabaseAdmin!
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select('*')
      .single();

    if (error) {
      console.error('[Account PATCH /me]:', error.message);
      res.status(400).json({ success: false, message: 'Unable to update profile.' });
      return;
    }

    const { data: claimed } = await supabaseAdmin!.rpc('claim_guest_records', {
      p_user_id: user.id,
      p_phone: user.phone || null,
      p_email: user.email || null,
    });

    res.json({
      success: true,
      data: { profile, claimed },
    });
  })
);

/**
 * GET /api/account/bookings
 * Lists bookings for the signed-in user (or all bookings for admin).
 */
router.get(
  '/bookings',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    let query = supabaseAdmin!
      .from('bookings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (user.role !== 'admin') {
      query = query.eq('user_id', user.id);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ success: false, message: error.message });
      return;
    }

    res.json({ success: true, data: data || [] });
  })
);

/**
 * GET /api/account/vehicles
 * Lists registered vehicles for the signed-in driver (or all vehicles for admin).
 */
router.get(
  '/vehicles',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    let query = supabaseAdmin!
      .from('driver_vehicles')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (user.role !== 'admin') {
      query = query.eq('user_id', user.id);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ success: false, message: error.message });
      return;
    }

    res.json({ success: true, data: data || [] });
  })
);

/**
 * GET /api/account/enquiries
 * Lists enquiries for the signed-in user (or all enquiries for admin).
 */
router.get(
  '/enquiries',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    let query = supabaseAdmin!
      .from('enquiries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (user.role !== 'admin') {
      query = query.eq('user_id', user.id);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ success: false, message: error.message });
      return;
    }

    res.json({ success: true, data: data || [] });
  })
);

/**
 * PATCH /api/account/admin/bookings/:id
 * Admin-only endpoint to update booking status, quote amount, payment status, or notes.
 */
router.patch(
  '/admin/bookings/:id',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID format.' });
      return;
    }

    const { status, quoted_amount_inr, payment_status, notes } = req.body || {};

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (status !== undefined) {
      if (typeof status !== 'string' || !BOOKING_STATUSES.includes(status as (typeof BOOKING_STATUSES)[number])) {
        res.status(422).json({ success: false, message: 'Invalid booking status value.' });
        return;
      }
      updates.status = status;
    }
    if (payment_status !== undefined) {
      if (typeof payment_status !== 'string' || !PAYMENT_STATUSES.includes(payment_status as (typeof PAYMENT_STATUSES)[number])) {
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

    const { data, error } = await supabaseAdmin!
      .from('bookings')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      console.error('[Admin PATCH booking]:', error.message);
      res.status(400).json({ success: false, message: 'Failed to update booking.' });
      return;
    }

    res.json({ success: true, data });
  })
);

/**
 * PATCH /api/account/admin/vehicles/:id
 * Admin-only endpoint to verify or reject a driver vehicle.
 */
router.patch(
  '/admin/vehicles/:id',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ success: false, message: 'Invalid vehicle ID format.' });
      return;
    }

    const { verification_status, is_available } = req.body || {};

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (verification_status !== undefined) {
      if (
        typeof verification_status !== 'string' ||
        !VERIFICATION_STATUSES.includes(verification_status as (typeof VERIFICATION_STATUSES)[number])
      ) {
        res.status(422).json({ success: false, message: 'Invalid verification status.' });
        return;
      }
      updates.verification_status = verification_status;
    }
    if (typeof is_available === 'boolean') {
      updates.is_available = is_available;
    }

    const { data, error } = await supabaseAdmin!
      .from('driver_vehicles')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      console.error('[Admin PATCH vehicle]:', error.message);
      res.status(400).json({ success: false, message: 'Failed to update vehicle.' });
      return;
    }

    res.json({ success: true, data });
  })
);

/**
 * PATCH /api/account/admin/enquiries/:id
 * Admin-only endpoint to update enquiry status.
 */
router.patch(
  '/admin/enquiries/:id',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ success: false, message: 'Invalid enquiry ID format.' });
      return;
    }

    const { status } = req.body || {};
    if (typeof status !== 'string' || !ENQUIRY_STATUSES.includes(status as (typeof ENQUIRY_STATUSES)[number])) {
      res.status(422).json({ success: false, message: 'Invalid enquiry status.' });
      return;
    }

    const { data, error } = await supabaseAdmin!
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

    res.json({ success: true, data });
  })
);

/**
 * GET /api/account/admin/kyc-url?path=<storage_path>
 * Admin-only endpoint to generate a short-lived signed URL for viewing driver KYC documents.
 */
router.get(
  '/admin/kyc-url',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const docPath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    if (!docPath || docPath.includes('..')) {
      res.status(400).json({ success: false, message: 'Invalid document path.' });
      return;
    }

    const { data, error } = await supabaseAdmin!.storage
      .from('kyc-documents')
      .createSignedUrl(docPath, 60);

    if (error || !data?.signedUrl) {
      console.error('[Admin KYC URL]:', error?.message);
      res.status(404).json({ success: false, message: 'Document not found or inaccessible.' });
      return;
    }

    res.json({ success: true, url: data.signedUrl });
  })
);

export default router;
