import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { generateReferenceId, ReferencePrefix } from '../utils/referenceId.js';
import { isMissingSchemaError, recordBookingEvent } from '../utils/supabaseHelpers.js';
import { dispatchOperationalNotification } from '../services/notification.service.js';

const maskPhone = (p: string) => (p.length > 4 ? `${'*'.repeat(p.length - 4)}${p.slice(-4)}` : '****');

export interface BookingPayload {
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
  source?: 'booking_form' | 'route_page' | 'quick_requirement' | 'rebook';
}

export const createBooking = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({
      success: false,
      message: 'Database service is unavailable. Please try again or contact dispatch via WhatsApp.',
    });
    return;
  }

  const {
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
    comments,
    source,
  }: BookingPayload = req.body;

  if (!name || !phone || !pickup || !drop) {
    res.status(400).json({
      success: false,
      message: 'Missing required booking fields: name, phone, pickup, and drop are required.',
    });
    return;
  }

  const isParcel = typeof loadType === 'string' && loadType.toLowerCase().includes('parcel');
  const prefix: ReferencePrefix =
    source === 'quick_requirement' ? 'REQ' : isParcel ? 'PCL' : 'BK';
  const bookingId = generateReferenceId(prefix);
  const timestamp = new Date().toISOString();

  const baseRecord = {
    reference_id: bookingId,
    user_id: req.user?.id || null,
    customer_name: name.trim(),
    phone: phone.trim(),
    email: email?.trim() || null,
    company_name: companyName?.trim() || null,
    gst_number: gstNumber?.trim().toUpperCase() || null,
    pickup_location: pickup.trim(),
    drop_location: drop.trim(),
    goods_type: goodsType?.trim() || 'General Cargo',
    weight: weight?.trim() || 'Standard',
    load_type: loadType?.trim() || null,
    truck_type: truckType?.trim() || 'Standard',
    pickup_date: pickupDate?.trim() || null,
    estimated_price: estimatedPrice?.trim() || null,
    estimated_distance: estimatedDistance?.trim() || null,
    notes: comments?.trim() || null,
  };

  let insertedRow: { id: string } | null = null;
  let { data, error: dbError } = await db
    .from('bookings')
    .insert({ ...baseRecord, source: source || 'booking_form' })
    .select('id')
    .single();

  if (dbError && isMissingSchemaError(dbError)) {
    const fallback = await db.from('bookings').insert(baseRecord).select('id').single();
    data = fallback.data;
    dbError = fallback.error;
  }

  if (dbError) {
    console.error('[BookingController Supabase Error]:', dbError.message);
    res.status(500).json({
      success: false,
      message: 'Failed to persist booking record. Please try again or contact us via WhatsApp.',
    });
    return;
  }

  insertedRow = data;
  if (insertedRow?.id) {
    await recordBookingEvent({
      bookingId: insertedRow.id,
      eventType: 'created',
      title: 'Booking Request Submitted',
      description: `${baseRecord.pickup_location} -> ${baseRecord.drop_location} (${baseRecord.truck_type})`,
      location: baseRecord.pickup_location,
      createdBy: req.user?.id || null,
    });
  }

  console.log(`[Booking Received] ID: ${bookingId}, Route: ${pickup} -> ${drop}, Phone: ${maskPhone(phone)}`);

  void dispatchOperationalNotification({
    event: 'booking_created',
    title: `New Booking ${bookingId}: ${baseRecord.pickup_location} -> ${baseRecord.drop_location}`,
    message: `Customer ${baseRecord.customer_name} (${baseRecord.phone}) requested ${baseRecord.truck_type}.`,
    userId: req.user?.id || null,
    recipientEmail: baseRecord.email,
    recipientPhone: baseRecord.phone,
    metadata: {
      Reference: bookingId,
      Route: `${baseRecord.pickup_location} -> ${baseRecord.drop_location}`,
      Goods: baseRecord.goods_type,
      Weight: baseRecord.weight,
      Vehicle: baseRecord.truck_type,
    },
  });

  res.status(201).json({
    success: true,
    message: 'Booking enquiry submitted successfully',
    data: {
      id: insertedRow?.id,
      bookingId,
      referenceId: bookingId,
      timestamp,
      booking: {
        name: baseRecord.customer_name,
        phone: baseRecord.phone,
        pickup: baseRecord.pickup_location,
        drop: baseRecord.drop_location,
        goodsType: baseRecord.goods_type,
        weight: baseRecord.weight,
        truckType: baseRecord.truck_type,
        comments: baseRecord.notes || '',
      },
    },
  });
};
