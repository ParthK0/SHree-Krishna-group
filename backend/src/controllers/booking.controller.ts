import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../lib/supabase.js';

export interface BookingPayload {
  referenceId?: string;
  name: string;
  phone: string;
  email?: string;
  companyName?: string;
  gstNumber?: string;
  pickup: string;
  drop: string;
  goodsType?: string;
  weight?: string;
  loadType?: string;
  truckType?: string;
  pickupDate?: string;
  estimatedPrice?: string;
  estimatedDistance?: string;
  comments?: string;
}

export const createBooking = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const {
      referenceId,
      name,
      phone,
      email,
      companyName,
      gstNumber,
      pickup,
      drop,
      goodsType,
      weight,
      loadType,
      truckType,
      pickupDate,
      estimatedPrice,
      estimatedDistance,
      comments
    }: BookingPayload = req.body;

    if (!name || !phone || !pickup || !drop) {
      res.status(400).json({
        success: false,
        message: 'Missing required booking fields: name, phone, pickup, and drop are required.'
      });
      return;
    }

    const bookingId = referenceId?.trim() || `SKG-BK-${Date.now().toString().slice(-6)}`;
    const timestamp = new Date().toISOString();

    if (supabaseAdmin) {
      const { error: dbError } = await supabaseAdmin.from('bookings').upsert(
        {
          reference_id: bookingId,
          user_id: req.user?.id || null,
          customer_name: name.trim(),
          phone: phone.trim(),
          email: email?.trim() || null,
          company_name: companyName?.trim() || null,
          gst_number: gstNumber?.trim().toUpperCase() || null,
          pickup_location: pickup.trim(),
          drop_location: drop.trim(),
          goods_type: goodsType || 'General Cargo',
          weight: weight || 'Standard',
          load_type: loadType || null,
          truck_type: truckType || 'Standard',
          pickup_date: pickupDate || null,
          estimated_price: estimatedPrice || null,
          estimated_distance: estimatedDistance || null,
          notes: comments || null,
        },
        { onConflict: 'reference_id' }
      );
      if (dbError) {
        console.error('[BookingController Supabase Error]:', dbError.message);
      }
    }

    console.log(`[Booking Received] ID: ${bookingId}, Customer: ${name}, Route: ${pickup} -> ${drop}, Phone: ${phone}`);

    res.status(201).json({
      success: true,
      message: 'Booking enquiry submitted successfully',
      data: {
        bookingId,
        timestamp,
        booking: {
          name,
          phone,
          pickup,
          drop,
          goodsType: goodsType || 'General Cargo',
          weight: weight || 'Standard',
          truckType: truckType || 'Standard',
          comments: comments || ''
        }
      }
    });
  } catch (error: any) {
    console.error('[BookingController Error]:', error);
    res.status(500).json({
      success: false,
      message: 'An unexpected internal error occurred while processing your booking.'
    });
  }
};
