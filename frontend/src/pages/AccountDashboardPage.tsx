import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Package,
  Truck,
  User,
  Shield,
  LogOut,
  Plus,
  Upload,
  CheckCircle2,
  Clock,
  Loader2,
  Building2,
  MessageSquare,
  MapPin,
  Trash2,
  ExternalLink,
  AlertTriangle,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../lib/useAuth';
import { supabase } from '../lib/supabase';
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/apiClient';
import { useToast } from '../lib/useToast';
import { useSEO } from '../lib/useSEO';
import { StatusBadge } from '../components/ui/StatusBadge';
import {
  BookingDetailModal,
  type DashboardBooking,
} from '../components/BookingDetailModal';
import { isIndianMobile, isValidGSTIN, isValidPAN } from '../lib/validation';

interface VehicleRecord {
  id: string;
  reference_id: string;
  driver_name: string;
  phone: string;
  vehicle_number: string;
  vehicle_type: string;
  capacity: string | null;
  current_location: string | null;
  preferred_routes?: string | null;
  verification_status: string;
  rejection_reason?: string | null;
  is_available: boolean;
  rc_doc_url: string | null;
  dl_doc_url: string | null;
  insurance_doc_url?: string | null;
  fitness_doc_url?: string | null;
  permit_doc_url?: string | null;
  insurance_expiry?: string | null;
  fitness_expiry?: string | null;
  permit_expiry?: string | null;
}

interface EnquiryRecord {
  id: string;
  reference_id: string;
  enquiry_type: string | null;
  preferred_contact: string | null;
  message: string;
  status: string;
  created_at: string;
}

interface SavedAddressRecord {
  id: string;
  label: string;
  address_type: 'pickup' | 'drop' | 'both';
  address_line: string;
  city: string;
  state: string;
  pincode?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
}

type DashboardTab = 'bookings' | 'enquiries' | 'vehicles' | 'profile';

const KYC_DOCS: Array<{
  field: 'rc_doc_url' | 'dl_doc_url' | 'insurance_doc_url' | 'fitness_doc_url' | 'permit_doc_url';
  label: string;
  expiryField?: 'insurance_expiry' | 'fitness_expiry' | 'permit_expiry';
}> = [
  { field: 'rc_doc_url', label: 'RC Book' },
  { field: 'dl_doc_url', label: 'Driving Licence' },
  { field: 'insurance_doc_url', label: 'Insurance', expiryField: 'insurance_expiry' },
  { field: 'fitness_doc_url', label: 'Fitness Cert', expiryField: 'fitness_expiry' },
  { field: 'permit_doc_url', label: 'National/State Permit', expiryField: 'permit_expiry' },
];

function getExpiryBadge(dateStr?: string | null) {
  if (!dateStr) return null;
  const days = Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86400000);
  if (days < 0) {
    return { label: `Expired (${dateStr})`, cls: 'bg-rose-100 text-rose-800' };
  }
  if (days <= 30) {
    return { label: `Expiring in ${days}d`, cls: 'bg-amber-100 text-amber-900' };
  }
  return { label: `Valid till ${dateStr}`, cls: 'bg-emerald-50 text-emerald-800' };
}

export const AccountDashboardPage: React.FC = () => {
  const {
    user,
    session,
    profile,
    loading,
    claimedSummary,
    updateProfile,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  useSEO({
    title: 'My Account & Dashboard | Shree Krishna Transport Network',
    description:
      'Manage your truck bookings, assigned fleet trips, KYC compliance documents, saved addresses, and GST billing profile.',
    canonicalPath: '/dashboard',
    noIndex: true,
  });

  const [activeTab, setActiveTab] = useState<DashboardTab>('bookings');
  const [bookingFilter, setBookingFilter] = useState<string>('all');
  const [selectedBooking, setSelectedBooking] = useState<DashboardBooking | null>(null);

  const [bookings, setBookings] = useState<DashboardBooking[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [driverTrips, setDriverTrips] = useState<DashboardBooking[]>([]);
  const [addresses, setAddresses] = useState<SavedAddressRecord[]>([]);

  const [fetching, setFetching] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [locationDrafts, setLocationDrafts] = useState<Record<string, string>>({});

  // Saved address form
  const [addrForm, setAddrForm] = useState({
    label: '',
    address_type: 'both' as 'pickup' | 'drop' | 'both',
    address_line: '',
    city: '',
    state: 'Rajasthan',
    pincode: '',
    contact_name: '',
    contact_phone: '',
  });
  const [savingAddr, setSavingAddr] = useState(false);

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    company_name: '',
    gstin: '',
    pan_number: '',
    billing_address: '',
    billing_city: '',
    billing_state: 'Rajasthan',
    billing_pincode: '',
    default_gst_mode: 'rcm_5' as 'rcm_5' | 'fcm_12' | 'unregistered',
    whatsapp_opt_in: true,
    email_opt_in: true,
    role: 'customer' as 'customer' | 'driver',
  });

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true });
    }
  }, [loading, user, navigate]);

  useEffect(() => {
    if (profile) {
      setProfileForm({
        full_name: profile.full_name || '',
        phone: profile.phone || '',
        company_name: profile.company_name || '',
        gstin: profile.gstin || '',
        pan_number: profile.pan_number || '',
        billing_address: profile.billing_address || '',
        billing_city: profile.billing_city || '',
        billing_state: profile.billing_state || 'Rajasthan',
        billing_pincode: profile.billing_pincode || '',
        default_gst_mode: profile.default_gst_mode || 'rcm_5',
        whatsapp_opt_in: profile.whatsapp_opt_in !== false,
        email_opt_in: profile.email_opt_in !== false,
        role: profile.role === 'driver' ? 'driver' : 'customer',
      });
      if (profile.role === 'driver') {
        setActiveTab((prev) => (prev === 'bookings' ? 'vehicles' : prev));
      }
    }
  }, [profile]);

  const loadData = useCallback(async () => {
    if (!session) return;
    setFetching(true);
    try {
      const [bRes, eRes, vRes, tRes, aRes] = await Promise.all([
        apiGet<DashboardBooking[]>('/api/account/bookings'),
        apiGet<EnquiryRecord[]>('/api/account/enquiries'),
        apiGet<VehicleRecord[]>('/api/account/vehicles'),
        apiGet<DashboardBooking[]>('/api/account/driver/trips'),
        apiGet<SavedAddressRecord[]>('/api/account/addresses'),
      ]);

      if (bRes.ok && Array.isArray(bRes.data)) setBookings(bRes.data);
      if (eRes.ok && Array.isArray(eRes.data)) setEnquiries(eRes.data);
      if (vRes.ok && Array.isArray(vRes.data)) setVehicles(vRes.data);
      if (tRes.ok && Array.isArray(tRes.data)) setDriverTrips(tRes.data);
      if (aRes.ok && Array.isArray(aRes.data)) setAddresses(aRes.data);
    } finally {
      setFetching(false);
    }
  }, [session]);

  useEffect(() => {
    if (user && session) {
      void loadData();
    }
  }, [user, session, loadData]);

  const filteredBookings = useMemo(
    () =>
      bookings.filter((b) =>
        bookingFilter === 'all'
          ? true
          : bookingFilter === 'active'
            ? ['confirmed', 'in_transit'].includes(b.status)
            : b.status === bookingFilter
      ),
    [bookings, bookingFilter]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileForm.phone && !isIndianMobile(profileForm.phone)) {
      toast.warning('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (profileForm.gstin && !isValidGSTIN(profileForm.gstin)) {
      toast.warning('Invalid 15-character GSTIN format.');
      return;
    }
    if (profileForm.pan_number && !isValidPAN(profileForm.pan_number)) {
      toast.warning('Invalid 10-character PAN format.');
      return;
    }

    setSavingProfile(true);
    const payload = {
      ...profileForm,
      ...(profile?.role === 'admin' ? { role: undefined } : {}),
    };
    const { error } = await updateProfile(payload);
    setSavingProfile(false);
    if (error) {
      toast.error(error, 'Update Failed');
      return;
    }
    toast.success('Billing profile & preferences saved!', 'Saved');
    void loadData();
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrForm.label.trim() || !addrForm.address_line.trim() || !addrForm.city.trim()) {
      toast.warning('Label, street address, and city are required.');
      return;
    }
    setSavingAddr(true);
    const res = await apiPost<SavedAddressRecord>('/api/account/addresses', addrForm);
    setSavingAddr(false);
    if (!res.ok) {
      toast.error(res.message || 'Could not save address.');
      return;
    }
    toast.success('Address added to your quick-fill book!', 'Address Saved');
    setAddrForm({
      label: '',
      address_type: 'both',
      address_line: '',
      city: '',
      state: 'Rajasthan',
      pincode: '',
      contact_name: '',
      contact_phone: '',
    });
    void loadData();
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await apiDelete(`/api/account/addresses/${id}`);
    if (res.ok) {
      toast.success('Address removed.');
      void loadData();
    }
  };

  const handleKycUpload = async (
    vehicleId: string,
    docField: 'rc_doc_url' | 'dl_doc_url' | 'insurance_doc_url' | 'fitness_doc_url' | 'permit_doc_url',
    file: File
  ) => {
    if (!supabase || !user) return;
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedMimeTypes.includes(file.type)) {
      toast.error('Only JPEG, PNG, WebP, or PDF files are allowed.', 'Invalid File Type');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be 5 MB or less.', 'File Too Large');
      return;
    }

    setUploadingDoc(`${vehicleId}-${docField}`);
    try {
      const extMap: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'application/pdf': 'pdf',
      };
      const ext = extMap[file.type] || 'pdf';
      const path = `${user.id}/${vehicleId}-${docField}-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('kyc-documents')
        .upload(path, file, { upsert: true });

      if (uploadError) {
        toast.error(uploadError.message, 'Upload Failed');
        return;
      }

      const saveRes = await apiPatch(`/api/account/vehicles/${vehicleId}/docs`, {
        docField,
        storagePath: path,
      });

      if (!saveRes.ok) {
        toast.error(saveRes.message || 'Could not link document to vehicle.');
        return;
      }

      toast.success('Document uploaded securely!', 'KYC Updated');
      void loadData();
    } finally {
      setUploadingDoc(null);
    }
  };

  const handlePreviewOwnDoc = async (
    vehicleId: string,
    field: 'rc_doc_url' | 'dl_doc_url' | 'insurance_doc_url' | 'fitness_doc_url' | 'permit_doc_url'
  ) => {
    const res = await apiGet<{ url?: string }>(
      `/api/account/vehicles/${vehicleId}/doc-url?field=${field}`
    );
    const url = res.raw?.url as string | undefined;
    if (res.ok && url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      toast.error(res.message || 'Could not open document preview.');
    }
  };

  const handleToggleAvailability = async (v: VehicleRecord) => {
    const nextAvail = !v.is_available;
    const loc = locationDrafts[v.id];
    const res = await apiPatch(`/api/account/vehicles/${v.id}/availability`, {
      is_available: nextAvail,
      ...(loc ? { current_location: loc } : {}),
    });
    if (res.ok) {
      toast.success(nextAvail ? 'Vehicle marked Available for loads!' : 'Vehicle marked Busy.');
      void loadData();
    } else {
      toast.error(res.message || 'Could not update availability.');
    }
  };

  const handlePodUpload = async (bookingId: string, file: File) => {
    if (!supabase || !user) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('POD file must be 5 MB or less.');
      return;
    }
    const ext = file.type === 'application/pdf' ? 'pdf' : 'jpg';
    const path = `${user.id}/pod-${bookingId}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('trip-documents').upload(path, file, { upsert: true });
    if (error) {
      toast.error(error.message, 'POD Upload Failed');
      return;
    }
    const res = await apiPost(`/api/account/driver/trips/${bookingId}/milestone`, {
      status: 'delivered',
      podStoragePath: path,
      note: 'POD uploaded by assigned driver',
    });
    if (res.ok) {
      toast.success('POD uploaded & trip marked Delivered!', 'Trip Completed');
      void loadData();
    } else {
      toast.error(res.message || 'Could not save POD.');
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-[#ECE6DD]">
        <Loader2 className="animate-spin text-[#0B3A66]" size={32} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#ECE6DD] py-6 sm:py-8 md:py-12 px-3.5 sm:px-6 md:px-10">
      <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">
        {/* Top Account Header */}
        <div className="bg-white border border-[#c5beb4] rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EBF2F9] text-[#0B3A66] font-['Space_Mono'] text-[11px] font-bold uppercase">
                {profile?.role || 'customer'} account
              </span>
              {profile?.phone_verified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                  <CheckCircle2 size={11} /> Mobile Verified
                </span>
              )}
            </div>
            <h1 className="font-['Archivo_Narrow'] text-2xl sm:text-3xl font-extrabold uppercase text-[#1a1f1b]">
              Welcome, {profile?.full_name || user.email || user.phone || 'Partner'}
            </h1>
            <p className="font-['Manrope'] text-xs text-[#4A554C]">
              {user.email || user.phone}
              {profile?.company_name ? ` • ${profile.company_name}` : ''}
              {profile?.gstin ? ` • GSTIN: ${profile.gstin}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/book-truck"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase tracking-wider transition-all"
            >
              <Plus size={15} />
              <span>Book Truck</span>
            </Link>
            {profile?.role === 'admin' && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#071F35] text-[#F5B51B] hover:bg-[#0B3A66] font-['Manrope'] font-bold text-xs uppercase tracking-wider"
              >
                <Shield size={15} />
                <span>Admin Console</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => void signOut().then(() => navigate('/'))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#c5beb4] hover:border-red-400 text-[#1a1f1b] hover:text-red-700 font-['Manrope'] font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
            >
              <LogOut size={15} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Overview KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Total Bookings', val: bookings.length },
            {
              label: 'Pending / Quoted',
              val: bookings.filter((b) => ['pending', 'quoted'].includes(b.status)).length,
            },
            { label: 'My Vehicles', val: vehicles.length },
            { label: 'Enquiries Logged', val: enquiries.length },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-[#c5beb4] rounded-2xl p-4 shadow-xs">
              <div className="font-['Space_Mono'] text-2xl font-extrabold text-[#0B3A66]">{k.val}</div>
              <div className="font-['Manrope'] text-[11px] font-bold uppercase text-[#4A554C]">
                {k.label}
              </div>
            </div>
          ))}
        </div>

        {claimedSummary &&
          claimedSummary.bookingsClaimed +
            claimedSummary.driversClaimed +
            claimedSummary.enquiriesClaimed >
            0 && (
            <div className="bg-[#EBF5EE] border border-[#0F6A37]/30 rounded-xl p-4 flex items-center gap-3 text-xs font-['Manrope'] text-[#0F6A37]">
              <CheckCircle2 size={18} className="shrink-0" />
              <span>
                We automatically linked <strong>{claimedSummary.bookingsClaimed} booking(s)</strong>,{' '}
                <strong>{claimedSummary.driversClaimed} vehicle(s)</strong>, and{' '}
                <strong>{claimedSummary.enquiriesClaimed} enquiry(s)</strong> matching your verified phone/email.
              </span>
            </div>
          )}

        {/* Navigation Tabs */}
        <div className="flex overflow-x-auto sm:flex-wrap gap-2 pb-1 no-scrollbar">
          {[
            { id: 'bookings' as const, label: `My Bookings (${bookings.length})`, Icon: Package },
            { id: 'enquiries' as const, label: `My Enquiries (${enquiries.length})`, Icon: MessageSquare },
            { id: 'vehicles' as const, label: `Fleet, KYC & Trips (${vehicles.length})`, Icon: Truck },
            { id: 'profile' as const, label: 'Profile, GST Billing & Addresses', Icon: User },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3.5 sm:px-4 py-2.5 rounded-xl font-['Manrope'] text-xs font-bold flex items-center gap-2 cursor-pointer transition-all shrink-0 whitespace-nowrap ${
                activeTab === id
                  ? 'bg-[#0B3A66] text-white shadow-sm'
                  : 'bg-white border border-[#c5beb4] text-[#4A554C] hover:text-[#1a1f1b]'
              }`}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {fetching ? (
          <div className="bg-white border border-[#c5beb4] rounded-2xl p-12 flex justify-center">
            <Loader2 className="animate-spin text-[#0B3A66]" size={28} />
          </div>
        ) : activeTab === 'bookings' ? (
          <div className="bg-white border border-[#c5beb4] rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
                Your Freight &amp; Parcel Bookings
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'quoted', label: 'Quoted' },
                  { id: 'active', label: 'Active' },
                  { id: 'delivered', label: 'Delivered' },
                  { id: 'cancelled', label: 'Cancelled' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBookingFilter(f.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer ${
                      bookingFilter === f.id
                        ? 'bg-[#0B3A66] text-white'
                        : 'bg-[#f4f0ea] text-[#4A554C] hover:bg-[#e5ded3]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <p className="font-['Manrope'] text-sm text-[#4A554C]">
                  No bookings found in this view. If you booked as a guest earlier, verify your mobile number in{' '}
                  <strong>Profile, GST Billing &amp; Addresses</strong>.
                </p>
                <Link
                  to="/book-truck"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B3A66] text-white font-['Manrope'] font-bold text-xs uppercase"
                >
                  Book Your First Truck
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredBookings.map((b) => (
                  <div
                    key={b.id}
                    className="border border-[#e2dacd] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#fbf9f6]"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66]">
                          {b.reference_id}
                        </span>
                        <StatusBadge status={b.status} />
                        <StatusBadge status={b.payment_status} />
                      </div>
                      <p className="font-['Manrope'] font-bold text-sm text-[#1a1f1b]">
                        {b.pickup_location} → {b.drop_location}
                      </p>
                      <p className="font-['Manrope'] text-xs text-[#4A554C]">
                        {b.truck_type || 'Standard Truck'} • Weight: {b.weight || 'N/A'}
                        {b.quoted_amount_inr ? ` • Quote: ₹${Number(b.quoted_amount_inr).toLocaleString('en-IN')}` : ''}
                        {b.assigned_vehicle_number ? ` • Truck: ${b.assigned_vehicle_number}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-['Space_Mono'] text-[#6b786d] flex items-center gap-1 mr-1">
                        <Clock size={12} />
                        {new Date(b.created_at).toLocaleDateString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(b)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B3A66] text-white text-xs font-bold cursor-pointer hover:bg-[#071F35]"
                      >
                        <Eye size={13} />
                        <span>Details &amp; Docs</span>
                      </button>
                      <Link
                        to={`/book-truck?rebook=1&from=${encodeURIComponent(b.pickup_location)}&to=${encodeURIComponent(b.drop_location)}&goods=${encodeURIComponent(b.goods_type || '')}&weight=${encodeURIComponent(b.weight || '')}&vehicle=${encodeURIComponent(b.truck_type || '')}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#c5beb4] bg-white text-xs font-bold text-[#1a1f1b] hover:border-[#0B3A66]"
                      >
                        <RotateCcw size={13} />
                        <span>Rebook</span>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'enquiries' ? (
          <div className="bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
                Your Enquiries &amp; Support Requests
              </h2>
              <Link
                to="/contact#enquiry"
                className="px-4 py-2 rounded-xl bg-[#0B3A66] text-white font-['Manrope'] font-bold text-xs uppercase"
              >
                + New Enquiry
              </Link>
            </div>
            {enquiries.length === 0 ? (
              <p className="font-['Manrope'] text-sm text-[#4A554C] py-8 text-center">
                No enquiries submitted under this account yet.
              </p>
            ) : (
              <div className="space-y-3">
                {enquiries.map((eq) => (
                  <div
                    key={eq.id}
                    className="border border-[#e2dacd] rounded-xl p-4 bg-[#fbf9f6] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66]">
                          {eq.reference_id}
                        </span>
                        <StatusBadge status={eq.status} />
                      </div>
                      <span className="font-['Space_Mono'] text-[11px] text-[#6b786d]">
                        {new Date(eq.created_at).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <div className="font-['Manrope'] text-xs font-bold text-[#1a1f1b]">
                      {eq.enquiry_type || 'General Enquiry'} • Preferred: {eq.preferred_contact || 'WhatsApp'}
                    </div>
                    <p className="font-['Manrope'] text-xs text-[#4A554C]">{eq.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'vehicles' ? (
          <div className="space-y-6">
            {/* Assigned Trips Section for Drivers */}
            {driverTrips.length > 0 && (
              <div className="bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-4">
                <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
                  Assigned Loads &amp; Active Trips ({driverTrips.length})
                </h2>
                <div className="space-y-3">
                  {driverTrips.map((trip) => (
                    <div
                      key={trip.id}
                      className="border border-[#e2dacd] rounded-xl p-4 bg-[#fbf9f6] flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 text-xs font-['Manrope']">
                        <div className="flex items-center gap-2">
                          <span className="font-['Space_Mono'] font-bold text-[#0B3A66]">
                            {trip.reference_id}
                          </span>
                          <StatusBadge status={trip.status} />
                          {trip.assigned_vehicle_number && (
                            <span className="font-['Space_Mono'] font-bold">{trip.assigned_vehicle_number}</span>
                          )}
                        </div>
                        <div className="font-bold text-sm text-[#1a1f1b]">
                          {trip.pickup_location} → {trip.drop_location}
                        </div>
                        <div className="text-[#4A554C]">
                          Goods: {trip.goods_type || 'Commercial'} ({trip.weight || 'N/A'}) • Customer: {trip.customer_name} ({trip.phone})
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {trip.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await apiPost(`/api/account/driver/trips/${trip.id}/milestone`, {
                                status: 'in_transit',
                                location: trip.pickup_location,
                              });
                              if (r.ok) {
                                toast.success('Trip started & marked In Transit!');
                                void loadData();
                              }
                            }}
                            className="px-3.5 py-2 rounded-lg bg-[#0B3A66] text-white text-xs font-bold uppercase cursor-pointer"
                          >
                            Start Trip (In Transit)
                          </button>
                        )}
                        {['confirmed', 'in_transit'].includes(trip.status) && (
                          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F6A37] text-white text-xs font-bold uppercase cursor-pointer">
                            <Upload size={13} />
                            <span>Upload POD &amp; Complete</span>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handlePodUpload(trip.id, f);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Registered Vehicles & 5-Document KYC Vault */}
            <div className="bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
                  Registered Vehicles &amp; KYC Vault
                </h2>
                <Link
                  to="/register-truck"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B3A66] text-white font-['Manrope'] font-bold text-xs uppercase"
                >
                  <Plus size={14} />
                  <span>Add Vehicle</span>
                </Link>
              </div>

              {vehicles.length === 0 ? (
                <p className="font-['Manrope'] text-sm text-[#4A554C] py-8 text-center">
                  No vehicles registered under your account yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {vehicles.map((v) => (
                    <div
                      key={v.id}
                      className="border border-[#e2dacd] rounded-xl p-4 bg-[#fbf9f6] space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66]">
                              {v.vehicle_number}
                            </span>
                            <StatusBadge status={v.verification_status} />
                          </div>
                          <h3 className="font-['Manrope'] font-bold text-sm text-[#1a1f1b] mt-0.5">
                            {v.vehicle_type} ({v.capacity || 'Standard'})
                          </h3>
                          <p className="font-['Manrope'] text-xs text-[#4A554C]">
                            Driver: {v.driver_name} • Current Base: {v.current_location || 'Jaipur'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            placeholder="Update city..."
                            value={locationDrafts[v.id] ?? v.current_location ?? ''}
                            onChange={(e) =>
                              setLocationDrafts((prev) => ({ ...prev, [v.id]: e.target.value }))
                            }
                            className="sk-input py-1.5 px-2.5 text-xs w-36 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => void handleToggleAvailability(v)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase cursor-pointer ${
                              v.is_available
                                ? 'bg-emerald-600 text-white'
                                : 'bg-neutral-300 text-neutral-800'
                            }`}
                          >
                            {v.is_available ? 'Available for Load' : 'Busy / On Trip'}
                          </button>
                        </div>
                      </div>

                      {v.verification_status === 'rejected' && v.rejection_reason && (
                        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-['Manrope'] text-rose-900 flex items-start gap-2">
                          <AlertTriangle size={15} className="shrink-0 mt-0.5 text-rose-700" />
                          <span>
                            <strong>Admin Feedback:</strong> {v.rejection_reason}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                        {KYC_DOCS.map((doc) => {
                          const hasDoc = Boolean(v[doc.field]);
                          const exp = doc.expiryField ? getExpiryBadge(v[doc.expiryField]) : null;
                          const isUp = uploadingDoc === `${v.id}-${doc.field}`;
                          return (
                            <div
                              key={doc.field}
                              className="p-2.5 rounded-lg border border-[#d8d0c3] bg-white flex flex-col justify-between gap-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#1a1f1b]">{doc.label}</span>
                                {exp && (
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${exp.cls}`}>
                                    {exp.label}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EBF2F9] text-[#0B3A66] text-[11px] font-bold cursor-pointer hover:bg-[#0B3A66] hover:text-white transition-colors">
                                  <Upload size={12} />
                                  <span>{isUp ? 'Uploading...' : hasDoc ? 'Replace' : 'Upload'}</span>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) void handleKycUpload(v.id, doc.field, f);
                                    }}
                                  />
                                </label>
                                {hasDoc && (
                                  <button
                                    type="button"
                                    onClick={() => void handlePreviewOwnDoc(v.id, doc.field)}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B3A66] hover:underline cursor-pointer"
                                  >
                                    <span>View</span>
                                    <ExternalLink size={11} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* PROFILE, GST BILLING & SAVED ADDRESS BOOK */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-7 bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-5"
            >
              <div className="flex items-center gap-2 border-b border-[#ece6dd] pb-3">
                <Building2 size={18} className="text-[#0B3A66]" />
                <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
                  Profile &amp; GST Billing Details
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={profileForm.full_name}
                    onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                    className="sk-input"
                  />
                </div>
                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    Contact Mobile
                  </label>
                  <input
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    placeholder="9876543210"
                    className="sk-input"
                  />
                </div>
                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    Company / Firm Name
                  </label>
                  <input
                    type="text"
                    value={profileForm.company_name}
                    onChange={(e) => setProfileForm({ ...profileForm, company_name: e.target.value })}
                    className="sk-input"
                  />
                </div>
                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    GSTIN (15-Char)
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={profileForm.gstin}
                    onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value.toUpperCase() })}
                    placeholder="08KEYPK3684A1ZV"
                    className="sk-input uppercase"
                  />
                </div>
                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    PAN Number (10-Char)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={profileForm.pan_number}
                    onChange={(e) => setProfileForm({ ...profileForm, pan_number: e.target.value.toUpperCase() })}
                    placeholder="ABCDE1234F"
                    className="sk-input uppercase"
                  />
                </div>
                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    Default GST Billing Mode
                  </label>
                  <select
                    value={profileForm.default_gst_mode}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        default_gst_mode: e.target.value as 'rcm_5' | 'fcm_12' | 'unregistered',
                      })
                    }
                    className="sk-input"
                  >
                    <option value="rcm_5">5% RCM (Reverse Charge)</option>
                    <option value="fcm_12">12% FCM (Full ITC)</option>
                    <option value="unregistered">Unregistered / Non-GST</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#ece6dd]">
                <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest">
                  Registered Billing Address
                </label>
                <input
                  type="text"
                  placeholder="Plot / Street / Industrial Area"
                  value={profileForm.billing_address}
                  onChange={(e) => setProfileForm({ ...profileForm, billing_address: e.target.value })}
                  className="sk-input"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="City"
                    value={profileForm.billing_city}
                    onChange={(e) => setProfileForm({ ...profileForm, billing_city: e.target.value })}
                    className="sk-input"
                  />
                  <input
                    type="text"
                    placeholder="State"
                    value={profileForm.billing_state}
                    onChange={(e) => setProfileForm({ ...profileForm, billing_state: e.target.value })}
                    className="sk-input"
                  />
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="PIN Code"
                    value={profileForm.billing_pincode}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, billing_pincode: e.target.value.replace(/\D/g, '') })
                    }
                    className="sk-input"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-xs font-['Manrope']">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.whatsapp_opt_in}
                    onChange={(e) => setProfileForm({ ...profileForm, whatsapp_opt_in: e.target.checked })}
                  />
                  <span>Receive WhatsApp Quote &amp; Trip Updates</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.email_opt_in}
                    onChange={(e) => setProfileForm({ ...profileForm, email_opt_in: e.target.checked })}
                  />
                  <span>Receive Email Invoices &amp; LR Receipts</span>
                </label>
              </div>

              {profile?.role !== 'admin' && (
                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    Primary Account Mode
                  </label>
                  <select
                    value={profileForm.role}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        role: e.target.value === 'driver' ? 'driver' : 'customer',
                      })
                    }
                    className="sk-input max-w-xs"
                  >
                    <option value="customer">Cargo Shipper / Customer</option>
                    <option value="driver">Truck Driver / Fleet Owner</option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-3 rounded-xl bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Saving...' : 'Save Billing Profile'}
              </button>
            </form>

            {/* Saved Pickup & Drop Address Book */}
            <div className="lg:col-span-5 bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-[#ece6dd] pb-3">
                <MapPin size={18} className="text-[#0B3A66]" />
                <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
                  Saved Pickup &amp; Drop Book
                </h2>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {addresses.length === 0 ? (
                  <p className="text-xs font-['Manrope'] text-[#4A554C]">
                    Save your frequent factories, warehouses, or client drop addresses for 1-click filling during truck booking.
                  </p>
                ) : (
                  addresses.map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl bg-[#fbf9f6] border border-[#e2dacd] flex items-start justify-between gap-2 text-xs font-['Manrope']"
                    >
                      <div>
                        <div className="font-bold text-[#1a1f1b]">
                          {a.label}{' '}
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#EBF2F9] text-[#0B3A66] ml-1">
                            {a.address_type}
                          </span>
                        </div>
                        <div className="text-[#4A554C]">
                          {a.address_line}, {a.city}, {a.state} {a.pincode || ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(a.id)}
                        className="text-neutral-400 hover:text-rose-600 p-1 cursor-pointer"
                        aria-label={`Delete ${a.label}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddAddress} className="space-y-2.5 pt-3 border-t border-[#ece6dd]">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Label (e.g. VKI Factory)"
                    value={addrForm.label}
                    onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                    className="sk-input py-2 text-xs"
                  />
                  <select
                    value={addrForm.address_type}
                    onChange={(e) =>
                      setAddrForm({
                        ...addrForm,
                        address_type: e.target.value as 'pickup' | 'drop' | 'both',
                      })
                    }
                    className="sk-input py-2 text-xs"
                  >
                    <option value="both">Pickup &amp; Drop</option>
                    <option value="pickup">Pickup Only</option>
                    <option value="drop">Drop Only</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Address line / Plot No."
                  value={addrForm.address_line}
                  onChange={(e) => setAddrForm({ ...addrForm, address_line: e.target.value })}
                  className="sk-input py-2 text-xs"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="City"
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    className="sk-input py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="State"
                    value={addrForm.state}
                    onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                    className="sk-input py-2 text-xs"
                  />
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="PIN"
                    value={addrForm.pincode}
                    onChange={(e) =>
                      setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '') })
                    }
                    className="sk-input py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingAddr}
                  className="w-full py-2.5 rounded-xl bg-[#0B3A66] hover:bg-[#071F35] text-white font-['Manrope'] font-bold text-xs uppercase cursor-pointer disabled:opacity-60"
                >
                  {savingAddr ? 'Saving...' : '+ Add Saved Address'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {selectedBooking && (
        <BookingDetailModal
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
          onUpdated={() => void loadData()}
        />
      )}
    </div>
  );
};
