import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { generateReferenceId } from '../utils/referenceId.js';
import { isMissingSchemaError } from '../utils/supabaseHelpers.js';
import { dispatchOperationalNotification } from '../services/notification.service.js';

export interface DriverPayload {
  driverName: string;
  phone: string;
  dlNumber?: string;
  vehicleNumber: string;
  vehicleType: string;
  capacity?: string;
  currentLocation?: string;
  isOwner?: boolean;
  ownerName?: string;
  preferredRoutes?: string;
  permitExpiry?: string;
  fitnessExpiry?: string;
  insuranceExpiry?: string;
  pucExpiry?: string;
  emergencyContact?: string;
}

export const registerDriver = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({
      success: false,
      message: 'Database service is unavailable. Please try again or contact dispatch via WhatsApp.',
    });
    return;
  }

  const {
    driverName,
    phone,
    dlNumber,
    vehicleNumber,
    vehicleType,
    capacity,
    currentLocation,
    isOwner,
    ownerName,
    preferredRoutes,
    permitExpiry,
    fitnessExpiry,
    insuranceExpiry,
    pucExpiry,
    emergencyContact,
  }: DriverPayload = req.body;

  if (!driverName || !phone || !vehicleNumber || !vehicleType) {
    res.status(400).json({
      success: false,
      message: 'Missing required fields: driverName, phone, vehicleNumber, and vehicleType are required.',
    });
    return;
  }

  const driverId = generateReferenceId('DRV');
  const timestamp = new Date().toISOString();

  const baseRecord = {
    reference_id: driverId,
    user_id: req.user?.id || null,
    driver_name: driverName.trim(),
    phone: phone.trim(),
    dl_number: dlNumber?.trim().toUpperCase() || 'PENDING',
    vehicle_number: vehicleNumber.trim().toUpperCase().replace(/\s+/g, ''),
    vehicle_type: vehicleType.trim(),
    capacity: capacity?.trim() || 'Standard',
    current_location: currentLocation?.trim() || 'Jaipur',
    is_owner: isOwner ?? true,
    owner_name: ownerName?.trim() || null,
    preferred_routes: preferredRoutes?.trim() || 'All Rajasthan & North India',
  };

  const extendedRecord = {
    ...baseRecord,
    permit_expiry: permitExpiry || null,
    fitness_expiry: fitnessExpiry || null,
    insurance_expiry: insuranceExpiry || null,
    puc_expiry: pucExpiry || null,
    emergency_contact: emergencyContact?.trim() || null,
  };

  let { data, error: dbError } = await db
    .from('driver_vehicles')
    .insert(extendedRecord)
    .select('id')
    .single();

  if (dbError && isMissingSchemaError(dbError)) {
    const fallback = await db.from('driver_vehicles').insert(baseRecord).select('id').single();
    data = fallback.data;
    dbError = fallback.error;
  }

  if (dbError) {
    console.error('[DriverController Supabase Error]:', dbError.message);
    res.status(500).json({
      success: false,
      message: 'Failed to persist driver registration. Please try again or contact us via WhatsApp.',
    });
    return;
  }

  console.log(`[Driver Registered] ID: ${driverId}, Vehicle: ${baseRecord.vehicle_number} (${vehicleType})`);

  void dispatchOperationalNotification({
    event: 'driver_registered',
    title: `New Fleet Partner ${driverId}: ${baseRecord.vehicle_number}`,
    message: `Driver ${baseRecord.driver_name} (${baseRecord.phone}) registered ${baseRecord.vehicle_type} at ${baseRecord.current_location}.`,
    recipientPhone: baseRecord.phone,
    metadata: {
      Reference: driverId,
      Vehicle: `${baseRecord.vehicle_number} (${baseRecord.vehicle_type})`,
      Capacity: baseRecord.capacity,
      Location: baseRecord.current_location,
    },
  });

  res.status(201).json({
    success: true,
    message: 'Driver registration submitted successfully',
    data: {
      id: data?.id,
      driverId,
      referenceId: driverId,
      timestamp,
      driver: {
        driverName: baseRecord.driver_name,
        phone: baseRecord.phone,
        vehicleNumber: baseRecord.vehicle_number,
        vehicleType: baseRecord.vehicle_type,
        capacity: baseRecord.capacity,
        currentLocation: baseRecord.current_location,
        preferredRoutes: baseRecord.preferred_routes,
      },
    },
  });
};
