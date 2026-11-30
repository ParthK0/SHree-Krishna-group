import { API_BASE_URL, supabase } from './supabase';

/**
 * Persists a booking, driver registration, or enquiry to the backend API (and/or Supabase)
 * in addition to EmailJS/WhatsApp dispatch so records are saved for customer & admin dashboards.
 */
async function getAuthHeader(): Promise<Record<string, string>> {
  if (!supabase) return {};
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function saveBookingToAccount(payload: {
  referenceId: string;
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
}): Promise<void> {
  try {
    if (API_BASE_URL) {
      const headers = await getAuthHeader();
      await fetch(`${API_BASE_URL}/api/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(payload),
      });
      return;
    }

    if (supabase) {
      const { data } = await supabase.auth.getSession();
      await supabase.from('bookings').insert({
        reference_id: payload.referenceId,
        user_id: data.session?.user?.id || null,
        customer_name: payload.name,
        phone: payload.phone,
        email: payload.email || null,
        company_name: payload.companyName || null,
        gst_number: payload.gstNumber || null,
        pickup_location: payload.pickup,
        drop_location: payload.drop,
        goods_type: payload.goodsType || 'General Cargo',
        weight: payload.weight || 'Standard',
        load_type: payload.loadType || null,
        truck_type: payload.truckType || 'Standard',
        pickup_date: payload.pickupDate || null,
        estimated_price: payload.estimatedPrice || null,
        estimated_distance: payload.estimatedDistance || null,
        notes: payload.comments || null,
      });
    }
  } catch (err) {
    console.warn('saveBookingToAccount skipped:', err);
  }
}

export async function saveDriverToAccount(payload: {
  referenceId: string;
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
}): Promise<void> {
  try {
    if (API_BASE_URL) {
      const headers = await getAuthHeader();
      await fetch(`${API_BASE_URL}/api/drivers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(payload),
      });
      return;
    }

    if (supabase) {
      const { data } = await supabase.auth.getSession();
      await supabase.from('driver_vehicles').insert({
        reference_id: payload.referenceId,
        user_id: data.session?.user?.id || null,
        driver_name: payload.driverName,
        phone: payload.phone,
        dl_number: payload.dlNumber || 'PENDING',
        vehicle_number: payload.vehicleNumber.toUpperCase(),
        vehicle_type: payload.vehicleType,
        capacity: payload.capacity || 'Standard',
        current_location: payload.currentLocation || 'Jaipur',
        is_owner: payload.isOwner ?? true,
        owner_name: payload.ownerName || null,
        preferred_routes: payload.preferredRoutes || null,
      });
    }
  } catch (err) {
    console.warn('saveDriverToAccount skipped:', err);
  }
}

export async function saveEnquiryToAccount(payload: {
  referenceId: string;
  name: string;
  company?: string;
  phone: string;
  email?: string;
  enquiryType?: string;
  preferredContact?: string;
  message: string;
}): Promise<void> {
  try {
    if (API_BASE_URL) {
      const headers = await getAuthHeader();
      await fetch(`${API_BASE_URL}/api/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(payload),
      });
      return;
    }

    if (supabase) {
      const { data } = await supabase.auth.getSession();
      await supabase.from('enquiries').insert({
        reference_id: payload.referenceId,
        user_id: data.session?.user?.id || null,
        name: payload.name,
        company: payload.company || null,
        phone: payload.phone,
        email: payload.email || null,
        enquiry_type: payload.enquiryType || 'General Enquiry',
        preferred_contact: payload.preferredContact || 'WhatsApp',
        message: payload.message,
      });
    }
  } catch (err) {
    console.warn('saveEnquiryToAccount skipped:', err);
  }
}
