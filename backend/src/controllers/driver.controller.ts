import crypto from 'crypto';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../lib/supabase.js';

export interface DriverPayload {
  referenceId?: string;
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
}

export const registerDriver = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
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
      preferredRoutes
    }: DriverPayload = req.body;

    if (!driverName || !phone || !vehicleNumber || !vehicleType) {
      res.status(400).json({
        success: false,
        message: 'Missing required fields: driverName, phone, vehicleNumber, and vehicleType are required.'
      });
      return;
    }

    const driverId = `SKG-DRV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const timestamp = new Date().toISOString();

    if (supabaseAdmin) {
      const { error: dbError } = await supabaseAdmin.from('driver_vehicles').insert({
        reference_id: driverId,
        user_id: req.user?.id || null,
        driver_name: driverName.trim(),
        phone: phone.trim(),
        dl_number: dlNumber?.trim().toUpperCase() || 'PENDING',
        vehicle_number: vehicleNumber.trim().toUpperCase(),
        vehicle_type: vehicleType.trim(),
        capacity: capacity || 'Standard',
        current_location: currentLocation || 'Jaipur',
        is_owner: isOwner ?? true,
        owner_name: ownerName?.trim() || null,
        preferred_routes: preferredRoutes || 'All Rajasthan & North India',
      });
      if (dbError) {
        console.error('[DriverController Supabase Error]:', dbError.message);
        res.status(500).json({
          success: false,
          message: 'Failed to persist driver registration. Please try again or contact us via WhatsApp.',
        });
        return;
      }
    }

    console.log(`[Driver Registered] ID: ${driverId}, Vehicle: ${vehicleNumber} (${vehicleType})`);

    res.status(201).json({
      success: true,
      message: 'Driver registration submitted successfully',
      data: {
        driverId,
        timestamp,
        driver: {
          driverName,
          phone,
          vehicleNumber,
          vehicleType,
          capacity: capacity || 'Standard',
          currentLocation: currentLocation || 'Jaipur',
          preferredRoutes: preferredRoutes || 'All Rajasthan & North India'
        }
      }
    });
  } catch (error: any) {
    console.error('[DriverController Error]:', error);
    res.status(500).json({
      success: false,
      message: 'An unexpected internal error occurred while registering vehicle and driver.'
    });
  }
};
