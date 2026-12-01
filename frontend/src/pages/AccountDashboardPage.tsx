import React, { useCallback, useEffect, useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import { API_BASE_URL, supabase } from '../lib/supabase';
import { useToast } from '../lib/useToast';
import { useMetaSEO } from '../lib/useMetaSEO';

interface BookingRecord {
  id: string;
  reference_id: string;
  customer_name: string;
  phone: string;
  pickup_location: string;
  drop_location: string;
  truck_type: string | null;
  weight: string | null;
  status: string;
  quoted_amount_inr: number | null;
  payment_status: string;
  created_at: string;
}

interface VehicleRecord {
  id: string;
  reference_id: string;
  driver_name: string;
  phone: string;
  vehicle_number: string;
  vehicle_type: string;
  capacity: string | null;
  current_location: string | null;
  verification_status: string;
  is_available: boolean;
  rc_doc_url: string | null;
  dl_doc_url: string | null;
}

type DashboardTab = 'bookings' | 'vehicles' | 'profile' | 'admin';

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

  useMetaSEO({
    title: 'My Account & Dashboard | Shree Krishna Transport Network',
    description: 'View your truck bookings, manage fleet KYC documents, and update GST billing details.',
    canonicalPath: '/dashboard',
  });

  const [activeTab, setActiveTab] = useState<DashboardTab>('bookings');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [fetching, setFetching] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    company_name: '',
    gstin: '',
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
        role: profile.role === 'driver' ? 'driver' : 'customer',
      });
      if (profile.role === 'driver') {
        setActiveTab((prev) => (prev === 'bookings' ? 'vehicles' : prev));
      }
    }
  }, [profile]);

  const loadData = useCallback(async () => {
    if (!session || !supabase) return;
    setFetching(true);
    try {
      if (API_BASE_URL) {
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const [bRes, vRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/account/bookings`, { headers }),
          fetch(`${API_BASE_URL}/api/account/vehicles`, { headers }),
        ]);
        if (bRes.ok) {
          const bJson = await bRes.json();
          setBookings(bJson.data || []);
        }
        if (vRes.ok) {
          const vJson = await vRes.json();
          setVehicles(vJson.data || []);
        }
        return;
      }

      const [bQuery, vQuery] = await Promise.all([
        supabase.from('bookings').select('*').order('created_at', { ascending: false }),
        supabase.from('driver_vehicles').select('*').order('created_at', { ascending: false }),
      ]);
      if (bQuery.data) setBookings(bQuery.data as BookingRecord[]);
      if (vQuery.data) setVehicles(vQuery.data as VehicleRecord[]);
    } finally {
      setFetching(false);
    }
  }, [session]);

  useEffect(() => {
    if (user && session) {
      void loadData();
    }
  }, [user, session, loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const { error } = await updateProfile(profileForm);
    setSavingProfile(false);
    if (error) {
      toast.error(error, 'Update Failed');
      return;
    }
    toast.success('Profile updated & past matching records linked!', 'Saved');
    void loadData();
  };

  const handleKycUpload = async (
    vehicleId: string,
    docType: 'rc_doc_url' | 'dl_doc_url',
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

    setUploadingDoc(`${vehicleId}-${docType}`);
    try {
      const extMap: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'application/pdf': 'pdf',
      };
      const ext = extMap[file.type] || 'pdf';
      const path = `${user.id}/${vehicleId}-${docType}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('kyc-documents')
        .upload(path, file, { upsert: true });

      if (uploadError) {
        toast.error(uploadError.message, 'Upload Failed');
        return;
      }

      const { error: updateErr } = await supabase
        .from('driver_vehicles')
        .update({ [docType]: path, updated_at: new Date().toISOString() })
        .eq('id', vehicleId);

      if (updateErr) {
        toast.error(updateErr.message, 'Save Failed');
        return;
      }

      toast.success('Document uploaded securely!', 'KYC Updated');
      void loadData();
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleAdminStatusUpdate = async (
    bookingId: string,
    status: string,
    quotedAmount?: string
  ) => {
    if (!session) return;
    if (API_BASE_URL) {
      const res = await fetch(`${API_BASE_URL}/api/account/admin/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          status,
          ...(quotedAmount ? { quoted_amount_inr: Number(quotedAmount) } : {}),
        }),
      });
      if (res.ok) {
        toast.success('Booking updated.', 'Admin');
        void loadData();
        return;
      }
    }
    if (supabase) {
      await supabase.from('bookings').update({ status }).eq('id', bookingId);
      void loadData();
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
    <div className="min-h-screen bg-[#ECE6DD] py-8 md:py-12 px-4 md:px-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Account Header */}
        <div className="bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#EBF2F9] text-[#0B3A66] font-['Space_Mono'] text-[11px] font-bold uppercase">
              <span>{profile?.role || 'customer'} account</span>
            </div>
            <h1 className="font-['Archivo_Narrow'] text-2xl sm:text-3xl font-extrabold uppercase text-[#1a1f1b]">
              Welcome, {profile?.full_name || user.email || user.phone || 'Partner'}
            </h1>
            <p className="font-['Manrope'] text-xs text-[#4A554C]">
              {user.email || user.phone}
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

        {/* Claimed Guest Records Banner */}
        {claimedSummary &&
          claimedSummary.bookingsClaimed + claimedSummary.driversClaimed > 0 && (
            <div className="bg-[#EBF5EE] border border-[#0F6A37]/30 rounded-xl p-4 flex items-center gap-3 text-xs font-['Manrope'] text-[#0F6A37]">
              <CheckCircle2 size={18} className="shrink-0" />
              <span>
                We automatically linked{' '}
                <strong>{claimedSummary.bookingsClaimed} past booking(s)</strong> and{' '}
                <strong>{claimedSummary.driversClaimed} vehicle registration(s)</strong> matching
                your phone/email to your account.
              </span>
            </div>
          )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('bookings')}
            className={`px-4 py-2.5 rounded-xl font-['Manrope'] text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'bookings'
                ? 'bg-[#0B3A66] text-white shadow-sm'
                : 'bg-white border border-[#c5beb4] text-[#4A554C] hover:text-[#1a1f1b]'
            }`}
          >
            <Package size={15} />
            <span>My Bookings ({bookings.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('vehicles')}
            className={`px-4 py-2.5 rounded-xl font-['Manrope'] text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'vehicles'
                ? 'bg-[#0B3A66] text-white shadow-sm'
                : 'bg-white border border-[#c5beb4] text-[#4A554C] hover:text-[#1a1f1b]'
            }`}
          >
            <Truck size={15} />
            <span>My Vehicles &amp; KYC ({vehicles.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`px-4 py-2.5 rounded-xl font-['Manrope'] text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'profile'
                ? 'bg-[#0B3A66] text-white shadow-sm'
                : 'bg-white border border-[#c5beb4] text-[#4A554C] hover:text-[#1a1f1b]'
            }`}
          >
            <User size={15} />
            <span>Profile &amp; GST Billing</span>
          </button>

          {profile?.role === 'admin' && (
            <Link
              to="/admin"
              className="px-4 py-2.5 rounded-xl font-['Manrope'] text-xs font-bold flex items-center gap-2 bg-[#071F35] text-[#F5B51B] shadow-sm hover:bg-[#0B3A66] transition-all"
            >
              <Shield size={15} />
              <span>Open Master Admin Console</span>
            </Link>
          )}
        </div>

        {/* Tab Content */}
        {fetching ? (
          <div className="bg-white border border-[#c5beb4] rounded-2xl p-12 flex justify-center">
            <Loader2 className="animate-spin text-[#0B3A66]" size={28} />
          </div>
        ) : activeTab === 'bookings' ? (
          <div className="bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-4">
            <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
              Your Freight &amp; Parcel Bookings
            </h2>
            {bookings.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <p className="font-['Manrope'] text-sm text-[#4A554C]">
                  No bookings found yet. If you booked as a guest earlier, add your mobile number in{' '}
                  <strong>Profile &amp; GST Billing</strong> to link past requests.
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
                {bookings.map((b) => (
                  <div
                    key={b.id}
                    className="border border-[#e2dacd] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#fbf9f6]"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66]">
                          {b.reference_id}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-['Manrope'] text-[11px] font-bold uppercase">
                          {b.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-800 font-['Manrope'] text-[11px] font-bold uppercase">
                          {b.payment_status}
                        </span>
                      </div>
                      <p className="font-['Manrope'] font-bold text-sm text-[#1a1f1b]">
                        {b.pickup_location} → {b.drop_location}
                      </p>
                      <p className="font-['Manrope'] text-xs text-[#4A554C]">
                        {b.truck_type || 'Standard Truck'} • Weight: {b.weight || 'N/A'}
                        {b.quoted_amount_inr ? ` • Quote: ₹${b.quoted_amount_inr}` : ''}
                      </p>
                    </div>
                    <div className="text-xs font-['Space_Mono'] text-[#6b786d] flex items-center gap-1">
                      <Clock size={13} />
                      <span>{new Date(b.created_at).toLocaleDateString('en-IN')}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'vehicles' ? (
          <div className="bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
                Registered Vehicles &amp; KYC Documents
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
              <div className="space-y-3">
                {vehicles.map((v) => (
                  <div
                    key={v.id}
                    className="border border-[#e2dacd] rounded-xl p-4 bg-[#fbf9f6] space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66]">
                          {v.vehicle_number}
                        </span>
                        <h3 className="font-['Manrope'] font-bold text-sm text-[#1a1f1b]">
                          {v.vehicle_type} ({v.capacity || 'Standard'})
                        </h3>
                        <p className="font-['Manrope'] text-xs text-[#4A554C]">
                          Driver: {v.driver_name} • Base: {v.current_location || 'Jaipur'}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-['Manrope'] font-bold uppercase self-start ${
                          v.verification_status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {v.verification_status}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-1">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#c5beb4] bg-white text-xs font-['Manrope'] font-bold text-[#1a1f1b] cursor-pointer hover:border-[#0B3A66]">
                        <Upload size={13} />
                        <span>
                          {uploadingDoc === `${v.id}-rc_doc_url`
                            ? 'Uploading RC...'
                            : v.rc_doc_url
                              ? 'RC Uploaded (Replace)'
                              : 'Upload RC'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleKycUpload(v.id, 'rc_doc_url', f);
                          }}
                        />
                      </label>

                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#c5beb4] bg-white text-xs font-['Manrope'] font-bold text-[#1a1f1b] cursor-pointer hover:border-[#0B3A66]">
                        <Upload size={13} />
                        <span>
                          {uploadingDoc === `${v.id}-dl_doc_url`
                            ? 'Uploading DL...'
                            : v.dl_doc_url
                              ? 'DL Uploaded (Replace)'
                              : 'Upload DL'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleKycUpload(v.id, 'dl_doc_url', f);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'profile' ? (
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-4 max-w-2xl"
          >
            <div className="flex items-center gap-2">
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
                  Mobile Number (links past bookings)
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
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, company_name: e.target.value })
                  }
                  className="sk-input"
                />
              </div>

              <div>
                <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                  GSTIN (for Tax Invoices)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={profileForm.gstin}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, gstin: e.target.value.toUpperCase() })
                  }
                  placeholder="08KEYPK3684A1ZV"
                  className="sk-input uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                Primary Role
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

            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-3 rounded-xl bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        ) : (
          <div className="bg-white border border-[#c5beb4] rounded-2xl p-6 shadow-sm space-y-4">
            <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">
              Admin Dispatch Console
            </h2>
            <div className="space-y-3">
              {bookings.map((b) => (
                <div
                  key={b.id}
                  className="border border-[#e2dacd] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#fbf9f6]"
                >
                  <div>
                    <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66]">
                      {b.reference_id}
                    </span>
                    <p className="font-['Manrope'] font-bold text-sm text-[#1a1f1b]">
                      {b.customer_name} ({b.phone}) — {b.pickup_location} → {b.drop_location}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={b.status}
                      onChange={(e) => void handleAdminStatusUpdate(b.id, e.target.value)}
                      className="sk-input py-1.5 text-xs"
                    >
                      <option value="pending">Pending</option>
                      <option value="quoted">Quoted</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="in_transit">In Transit</option>
                      <option value="delivered">Delivered</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
