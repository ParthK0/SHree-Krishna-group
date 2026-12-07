import { apiPost } from './apiClient';
import type { BotSignals } from './botProtection';

export interface LeadSyncResult {
  ok: boolean;
  referenceId?: string;
  error?: string;
}

export async function saveBookingToAccount(payload: {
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
  botSignals?: BotSignals;
}): Promise<LeadSyncResult> {
  const { botSignals, ...rest } = payload;
  const res = await apiPost<{ bookingId?: string; referenceId?: string }>('/api/bookings', {
    ...rest,
    ...(botSignals || {}),
  });

  if (!res.ok) {
    return { ok: false, error: res.message || 'Failed to save booking.' };
  }

  return {
    ok: true,
    referenceId: res.data?.referenceId || res.data?.bookingId,
  };
}

export async function saveDriverToAccount(payload: {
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
  botSignals?: BotSignals;
}): Promise<LeadSyncResult> {
  const { botSignals, ...rest } = payload;
  const res = await apiPost<{ driverId?: string; referenceId?: string }>('/api/drivers', {
    ...rest,
    ...(botSignals || {}),
  });

  if (!res.ok) {
    return { ok: false, error: res.message || 'Failed to save vehicle registration.' };
  }

  return {
    ok: true,
    referenceId: res.data?.referenceId || res.data?.driverId,
  };
}

export async function saveEnquiryToAccount(payload: {
  name: string;
  company?: string;
  phone: string;
  email?: string;
  enquiryType?: string;
  preferredContact?: string;
  message: string;
  botSignals?: BotSignals;
}): Promise<LeadSyncResult> {
  const { botSignals, ...rest } = payload;
  const res = await apiPost<{ enquiryId?: string; referenceId?: string }>('/api/enquiries', {
    ...rest,
    ...(botSignals || {}),
  });

  if (!res.ok) {
    return { ok: false, error: res.message || 'Failed to save enquiry.' };
  }

  return {
    ok: true,
    referenceId: res.data?.referenceId || res.data?.enquiryId,
  };
}
