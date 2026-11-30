import { Router, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  AuthenticatedRequest,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { supabaseAdmin } from '../lib/supabase.js';

const router = Router();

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
      res.status(500).json({ success: false, message: error.message });
      return;
    }

    let claimed = { bookingsClaimed: 0, driversClaimed: 0, enquiriesClaimed: 0 };
    const { data: claimResult } = await supabaseAdmin!.rpc('claim_guest_records', {
      p_user_id: user.id,
      p_phone: profile?.phone || user.phone || null,
      p_email: profile?.email || user.email || null,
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
 * Updates profile fields and re-runs guest record claiming if phone/email changed.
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

    if (typeof full_name === 'string') updates.full_name = full_name.trim();
    if (typeof phone === 'string') updates.phone = phone.trim();
    if (typeof company_name === 'string') updates.company_name = company_name.trim();
    if (typeof gstin === 'string') updates.gstin = gstin.trim().toUpperCase();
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
      res.status(400).json({ success: false, message: error.message });
      return;
    }

    const { data: claimed } = await supabaseAdmin!.rpc('claim_guest_records', {
      p_user_id: user.id,
      p_phone: profile?.phone || user.phone || null,
      p_email: profile?.email || user.email || null,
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
 * Admin-only endpoint to update booking status, quote amount, or notes.
 */
router.patch(
  '/admin/bookings/:id',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { status, quoted_amount_inr, notes } = req.body || {};

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof status === 'string') updates.status = status;
    if (quoted_amount_inr !== undefined) updates.quoted_amount_inr = quoted_amount_inr;
    if (typeof notes === 'string') updates.notes = notes;

    const { data, error } = await supabaseAdmin!
      .from('bookings')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      res.status(400).json({ success: false, message: error.message });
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
    const { id } = req.params;
    const { verification_status, is_available } = req.body || {};

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof verification_status === 'string') {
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
      res.status(400).json({ success: false, message: error.message });
      return;
    }

    res.json({ success: true, data });
  })
);

export default router;
