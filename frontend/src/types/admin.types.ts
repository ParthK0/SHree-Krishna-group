export type AdminTab =
  | 'overview'
  | 'bookings'
  | 'vehicles'
  | 'enquiries'
  | 'customers'
  | 'corridors'
  | 'audit';

export type GstModeOption = 'rcm_5' | 'fcm_12' | 'unregistered';

export interface QuoteBreakdown {
  baseFreight: number;
  loadingCharges: number;
  haltingCharges: number;
  subtotal: number;
  gstMode: GstModeOption;
  gstRatePct: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalAmount: number;
  advancePercent: number;
  advanceAmount: number;
  validUntil: string;
}

export interface AdminBooking {
  id: string;
  reference_id: string;
  user_id?: string | null;
  customer_name: string;
  phone: string;
  email: string | null;
  company_name: string | null;
  gst_number: string | null;
  pickup_location: string;
  drop_location: string;
  goods_type: string | null;
  weight: string | null;
  load_type: string | null;
  truck_type: string | null;
  pickup_date: string | null;
  estimated_price: string | null;
  estimated_distance: string | null;
  status: string;
  quoted_amount_inr: number | null;
  quote_breakdown?: QuoteBreakdown | null;
  quote_expires_at?: string | null;
  advance_paid_inr: number;
  payment_status: string;
  assigned_vehicle_id?: string | null;
  assigned_vehicle_number?: string | null;
  assigned_driver_name?: string | null;
  assigned_driver_phone?: string | null;
  lr_number?: string | null;
  eway_bill_number?: string | null;
  pod_doc_url?: string | null;
  invoice_number?: string | null;
  notes: string | null;
  created_at: string;
}

export interface AdminVehicle {
  id: string;
  reference_id: string;
  driver_name: string;
  phone: string;
  dl_number: string;
  vehicle_number: string;
  vehicle_type: string;
  capacity: string | null;
  current_location: string | null;
  is_owner: boolean;
  owner_name: string | null;
  preferred_routes: string | null;
  rc_doc_url: string | null;
  dl_doc_url: string | null;
  insurance_doc_url: string | null;
  fitness_doc_url?: string | null;
  permit_doc_url?: string | null;
  insurance_expiry?: string | null;
  permit_expiry?: string | null;
  fitness_expiry?: string | null;
  verification_status: string;
  rejection_reason?: string | null;
  is_available: boolean;
  created_at: string;
}

export interface AdminEnquiry {
  id: string;
  reference_id: string;
  name: string;
  company: string | null;
  phone: string;
  email: string | null;
  enquiry_type: string | null;
  preferred_contact: string | null;
  message: string;
  status: string;
  created_at: string;
}

export interface AdminCustomer {
  id: string;
  full_name: string | null;
  company_name: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  pan_number?: string | null;
  role: string;
  is_phone_verified?: boolean;
  admin_notes?: string | null;
  bookingsCount: number;
  totalValueInr: number;
  totalPaidInr: number;
  lastBookingAt: string | null;
  created_at: string;
}

export interface SlaAlertItem {
  id: string;
  reference_id: string;
  customer_name: string;
  pickup_location: string;
  drop_location: string;
  created_at: string;
  minutesElapsed: number;
}

export interface AdminAnalytics {
  totalBookings: number;
  todayBookings: number;
  pendingQuotes: number;
  slaBreachRiskCount: number;
  activeInTransit: number;
  confirmedBookings: number;
  deliveredBookings: number;
  totalVehicles: number;
  verifiedVehicles: number;
  availableVerifiedVehicles: number;
  pendingKycVehicles: number;
  expiringDocsCount: number;
  newEnquiries: number;
  totalQuotedInr: number;
  totalAdvanceInr: number;
  slaAlerts: SlaAlertItem[];
}

export interface AuditLogEntry {
  id: string;
  admin_id: string | null;
  admin_email: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  after_data: Record<string, unknown> | null;
  created_at: string;
}

export function getDocExpiryState(dateStr?: string | null): 'expired' | 'expiring' | 'ok' | null {
  if (!dateStr) return null;
  const ts = new Date(dateStr).getTime();
  if (Number.isNaN(ts)) return null;
  const days = (ts - Date.now()) / 86400000;
  if (days < 0) return 'expired';
  if (days <= 30) return 'expiring';
  return 'ok';
}

