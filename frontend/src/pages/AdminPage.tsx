import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield,
  Package,
  Truck,
  MessageSquare,
  Search,
  RefreshCw,
  ExternalLink,
  Loader2,
  Lock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import { API_BASE_URL, supabase } from '../lib/supabase';
import { useToast } from '../lib/useToast';
import { useMetaSEO } from '../lib/useMetaSEO';

interface AdminBooking {
  id: string;
  reference_id: string;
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
  advance_paid_inr: number;
  payment_status: string;
  notes: string | null;
  created_at: string;
}

interface AdminVehicle {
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
  verification_status: string;
  is_available: boolean;
  created_at: string;
}

interface AdminEnquiry {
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

type AdminTab = 'bookings' | 'vehicles' | 'enquiries';

export const AdminPage: React.FC = () => {
  const { user, session, profile, loading } = useAuth();
  const toast = useToast();

  useMetaSEO({
    title: 'Admin Dispatch Console | Shree Krishna Transport Network',
    description: 'Administrative console for managing bookings, driver KYC verification, and enquiries.',
    canonicalPath: '/admin',
  });

  const [activeTab, setActiveTab] = useState<AdminTab>('bookings');
  const [searchQuery, setSearchQuery] = useState('');
  const [fetching, setFetching] = useState(false);

  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [vehicles, setVehicles] = useState<AdminVehicle[]>([]);
  const [enquiries, setEnquiries] = useState<AdminEnquiry[]>([]);
  const [quoteDrafts, setQuoteDrafts] = useState<Record<string, string>>({});

  const isAdmin = profile?.role === 'admin';

  const loadAllData = useCallback(async () => {
    if (!session || !isAdmin) return;
    setFetching(true);
    try {
      if (API_BASE_URL) {
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const [bRes, vRes, eRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/account/bookings`, { headers }),
          fetch(`${API_BASE_URL}/api/account/vehicles`, { headers }),
          fetch(`${API_BASE_URL}/api/account/enquiries`, { headers }),
        ]);
        if (bRes.ok) setBookings((await bRes.json()).data || []);
        if (vRes.ok) setVehicles((await vRes.json()).data || []);
        if (eRes.ok) setEnquiries((await eRes.json()).data || []);
        return;
      }

      if (supabase) {
        const [bQ, vQ, eQ] = await Promise.all([
          supabase.from('bookings').select('*').order('created_at', { ascending: false }).limit(200),
          supabase.from('driver_vehicles').select('*').order('created_at', { ascending: false }).limit(200),
          supabase.from('enquiries').select('*').order('created_at', { ascending: false }).limit(200),
        ]);
        if (bQ.data) setBookings(bQ.data as AdminBooking[]);
        if (vQ.data) setVehicles(vQ.data as AdminVehicle[]);
        if (eQ.data) setEnquiries(eQ.data as AdminEnquiry[]);
      }
    } finally {
      setFetching(false);
    }
  }, [session, isAdmin]);

  useEffect(() => {
    if (isAdmin && session) {
      void loadAllData();
    }
  }, [isAdmin, session, loadAllData]);

  const updateBooking = async (
    id: string,
    payload: { status?: string; payment_status?: string; quoted_amount_inr?: number }
  ) => {
    if (!session) return;
    if (API_BASE_URL) {
      const res = await fetch(`${API_BASE_URL}/api/account/admin/bookings/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        toast.error('Failed to update booking.', 'Admin Error');
        return;
      }
    } else if (supabase) {
      const { error } = await supabase.from('bookings').update(payload).eq('id', id);
      if (error) {
        toast.error(error.message, 'Admin Error');
        return;
      }
    }
    toast.success('Booking updated.', 'Saved');
    void loadAllData();
  };

  const updateVehicle = async (
    id: string,
    payload: { verification_status?: string; is_available?: boolean }
  ) => {
    if (!session) return;
    if (API_BASE_URL) {
      const res = await fetch(`${API_BASE_URL}/api/account/admin/vehicles/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        toast.error('Failed to update vehicle.', 'Admin Error');
        return;
      }
    } else if (supabase) {
      const { error } = await supabase.from('driver_vehicles').update(payload).eq('id', id);
      if (error) {
        toast.error(error.message, 'Admin Error');
        return;
      }
    }
    toast.success('Vehicle updated.', 'Saved');
    void loadAllData();
  };

  const updateEnquiryStatus = async (id: string, status: string) => {
    if (!session) return;
    if (API_BASE_URL) {
      const res = await fetch(`${API_BASE_URL}/api/account/admin/enquiries/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        toast.error('Failed to update enquiry.', 'Admin Error');
        return;
      }
    } else if (supabase) {
      const { error } = await supabase.from('enquiries').update({ status }).eq('id', id);
      if (error) {
        toast.error(error.message, 'Admin Error');
        return;
      }
    }
    toast.success('Enquiry status updated.', 'Saved');
    void loadAllData();
  };

  const openKycDoc = async (docPath: string) => {
    if (!session) return;
    if (API_BASE_URL) {
      const res = await fetch(
        `${API_BASE_URL}/api/account/admin/kyc-url?path=${encodeURIComponent(docPath)}`,
        { headers: { Authorization: `Bearer ${session.access_token}` } }
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.url) {
        window.open(json.url, '_blank', 'noopener,noreferrer');
        return;
      }
    }
    if (supabase) {
      const { data, error } = await supabase.storage.from('kyc-documents').createSignedUrl(docPath, 60);
      if (!error && data?.signedUrl) {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
        return;
      }
    }
    toast.error('Could not generate secure link for this document.', 'KYC Error');
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          !q ||
          [b.reference_id, b.customer_name, b.phone, b.pickup_location, b.drop_location, b.company_name]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(q))
      ),
    [bookings, q]
  );

  const filteredVehicles = useMemo(
    () =>
      vehicles.filter(
        (v) =>
          !q ||
          [v.reference_id, v.driver_name, v.phone, v.vehicle_number, v.vehicle_type, v.current_location]
            .filter(Boolean)
            .some((val) => val!.toLowerCase().includes(q))
      ),
    [vehicles, q]
  );

  const filteredEnquiries = useMemo(
    () =>
      enquiries.filter(
        (e) =>
          !q ||
          [e.reference_id, e.name, e.phone, e.email, e.company, e.message]
            .filter(Boolean)
            .some((val) => val!.toLowerCase().includes(q))
      ),
    [enquiries, q]
  );

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-[#ECE6DD]">
        <Loader2 className="animate-spin text-[#0B3A66]" size={32} />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center bg-[#ECE6DD] px-4 py-12">
        <div className="max-w-md w-full bg-white border border-[#c5beb4] rounded-2xl p-8 text-center space-y-4 shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-[#0B3A66]/10 text-[#0B3A66] flex items-center justify-center mx-auto">
            <Lock size={28} />
          </div>
          <h1 className="font-['Archivo_Narrow'] text-2xl font-extrabold uppercase text-[#1a1f1b]">
            Admin Access Required
          </h1>
          <p className="font-['Manrope'] text-xs text-[#4A554C]">
            {!user
              ? 'Please sign in with an administrator account to view all form submissions and fleet records.'
              : 'Your current account does not have administrator privileges.'}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to={!user ? '/login' : '/dashboard'}
              className="px-5 py-2.5 rounded-xl bg-[#0B3A66] text-white font-['Manrope'] font-bold text-xs uppercase"
            >
              {!user ? 'Sign In' : 'Go to Dashboard'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#ECE6DD] py-8 md:py-12 px-4 md:px-10">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-[#071F35] text-white rounded-2xl p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#F5B51B]/20 text-[#F5B51B] font-['Space_Mono'] text-[11px] font-bold uppercase">
              <Shield size={13} />
              <span>SKT Master Admin Console</span>
            </div>
            <h1 className="font-['Archivo_Narrow'] text-2xl sm:text-3xl font-extrabold uppercase">
              All Form Submissions &amp; Dispatch Records
            </h1>
            <p className="font-['Manrope'] text-xs text-[#D9E4EE]/80">
              Signed in as {profile.email || user.email}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAllData()}
              disabled={fetching}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase cursor-pointer"
            >
              <RefreshCw size={14} className={fetching ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <Link
              to="/dashboard"
              className="px-4 py-2.5 rounded-xl border border-white/25 text-white hover:bg-white/10 font-['Manrope'] font-bold text-xs uppercase"
            >
              User View
            </Link>
          </div>
        </div>

        {/* Tabs + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              className={`px-4 py-2.5 rounded-xl font-['Manrope'] text-xs font-bold flex items-center gap-2 cursor-pointer ${
                activeTab === 'bookings'
                  ? 'bg-[#0B3A66] text-white'
                  : 'bg-white border border-[#c5beb4] text-[#4A554C]'
              }`}
            >
              <Package size={15} />
              <span>Bookings ({bookings.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vehicles')}
              className={`px-4 py-2.5 rounded-xl font-['Manrope'] text-xs font-bold flex items-center gap-2 cursor-pointer ${
                activeTab === 'vehicles'
                  ? 'bg-[#0B3A66] text-white'
                  : 'bg-white border border-[#c5beb4] text-[#4A554C]'
              }`}
            >
              <Truck size={15} />
              <span>Drivers &amp; Fleet ({vehicles.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`px-4 py-2.5 rounded-xl font-['Manrope'] text-xs font-bold flex items-center gap-2 cursor-pointer ${
                activeTab === 'enquiries'
                  ? 'bg-[#0B3A66] text-white'
                  : 'bg-white border border-[#c5beb4] text-[#4A554C]'
              }`}
            >
              <MessageSquare size={15} />
              <span>Enquiries ({enquiries.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6b786d]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, ref ID..."
              className="sk-input pl-9 py-2 text-xs"
            />
          </div>
        </div>

        {/* Content */}
        {fetching ? (
          <div className="bg-white border border-[#c5beb4] rounded-2xl p-12 flex justify-center">
            <Loader2 className="animate-spin text-[#0B3A66]" size={28} />
          </div>
        ) : activeTab === 'bookings' ? (
          <div className="space-y-4">
            {filteredBookings.length === 0 ? (
              <div className="bg-white border border-[#c5beb4] rounded-2xl p-10 text-center text-sm text-[#4A554C]">
                No booking records match your filter.
              </div>
            ) : (
              filteredBookings.map((b) => (
                <div
                  key={b.id}
                  className="bg-white border border-[#c5beb4] rounded-2xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece6dd] pb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66] bg-[#EBF2F9] px-2.5 py-1 rounded">
                        {b.reference_id}
                      </span>
                      <span className="font-['Space_Mono'] text-[11px] text-[#6b786d]">
                        {new Date(b.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Booking status for ${b.reference_id}`}
                        value={b.status}
                        onChange={(e) => void updateBooking(b.id, { status: e.target.value })}
                        className="sk-input py-1.5 px-2.5 text-xs w-auto"
                      >
                        <option value="pending">Pending</option>
                        <option value="quoted">Quoted</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="in_transit">In Transit</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                      <select
                        aria-label={`Payment status for ${b.reference_id}`}
                        value={b.payment_status}
                        onChange={(e) => void updateBooking(b.id, { payment_status: e.target.value })}
                        className="sk-input py-1.5 px-2.5 text-xs w-auto"
                      >
                        <option value="unpaid">Unpaid</option>
                        <option value="partial">Partial</option>
                        <option value="paid">Paid</option>
                        <option value="refunded">Refunded</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          placeholder={b.quoted_amount_inr ? `₹${b.quoted_amount_inr}` : 'Quote ₹'}
                          value={quoteDrafts[b.id] ?? ''}
                          onChange={(e) =>
                            setQuoteDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                          }
                          className="sk-input py-1.5 px-2 text-xs w-28"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = Number(quoteDrafts[b.id]);
                            if (Number.isFinite(val) && val >= 0) {
                              void updateBooking(b.id, { quoted_amount_inr: val, status: 'quoted' });
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#0B3A66] text-white text-xs font-bold cursor-pointer"
                        >
                          Save Quote
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-['Manrope']">
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Customer</span>
                      <strong>{b.customer_name}</strong> ({b.phone})
                      {b.email && <div className="text-[#4A554C]">{b.email}</div>}
                    </div>
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Company / GST</span>
                      <strong>{b.company_name || 'Individual'}</strong>
                      {b.gst_number && <div className="font-['Space_Mono']">{b.gst_number}</div>}
                    </div>
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Route &amp; Date</span>
                      <strong>
                        {b.pickup_location} → {b.drop_location}
                      </strong>
                      <div>
                        Pickup: {b.pickup_date || 'ASAP'} • {b.estimated_distance || 'N/A'}
                      </div>
                    </div>
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Cargo &amp; Vehicle</span>
                      <strong>
                        {b.goods_type || 'General'} ({b.weight || 'Standard'})
                      </strong>
                      <div>
                        {b.load_type || 'FTL'} • {b.truck_type || 'Standard'}
                      </div>
                      {b.estimated_price && <div className="text-[#0F6A37] font-bold">Est: {b.estimated_price}</div>}
                    </div>
                  </div>

                  {b.notes && (
                    <div className="bg-[#fbf9f6] border border-[#ece6dd] rounded-lg p-2.5 text-xs font-['Manrope'] text-[#3d4a3f]">
                      <strong>Notes:</strong> {b.notes}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        ) : activeTab === 'vehicles' ? (
          <div className="space-y-4">
            {filteredVehicles.length === 0 ? (
              <div className="bg-white border border-[#c5beb4] rounded-2xl p-10 text-center text-sm text-[#4A554C]">
                No driver/vehicle records match your filter.
              </div>
            ) : (
              filteredVehicles.map((v) => (
                <div
                  key={v.id}
                  className="bg-white border border-[#c5beb4] rounded-2xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece6dd] pb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66] bg-[#EBF2F9] px-2.5 py-1 rounded">
                        {v.reference_id}
                      </span>
                      <span className="font-['Space_Mono'] text-xs font-bold uppercase text-[#1a1f1b]">
                        {v.vehicle_number}
                      </span>
                      <span className="font-['Space_Mono'] text-[11px] text-[#6b786d]">
                        {new Date(v.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void updateVehicle(v.id, { verification_status: 'verified' })}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          v.verification_status === 'verified'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        <CheckCircle2 size={13} />
                        <span>Verify</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void updateVehicle(v.id, { verification_status: 'rejected' })}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          v.verification_status === 'rejected'
                            ? 'bg-red-600 text-white'
                            : 'bg-red-50 text-red-800 border border-red-200'
                        }`}
                      >
                        <XCircle size={13} />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void updateVehicle(v.id, { is_available: !v.is_available })}
                        className="px-3 py-1.5 rounded-lg border border-[#c5beb4] text-xs font-bold cursor-pointer"
                      >
                        {v.is_available ? 'Available' : 'Busy'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-['Manrope']">
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Driver</span>
                      <strong>{v.driver_name}</strong> ({v.phone})
                      <div className="font-['Space_Mono']">DL: {v.dl_number}</div>
                    </div>
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Vehicle &amp; Capacity</span>
                      <strong>{v.vehicle_type}</strong>
                      <div>Capacity: {v.capacity || 'Standard'}</div>
                    </div>
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Owner &amp; Base</span>
                      <strong>{v.is_owner ? 'Owner-Driver' : `Owner: ${v.owner_name || 'N/A'}`}</strong>
                      <div>Location: {v.current_location || 'Jaipur'}</div>
                    </div>
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Preferred Routes &amp; KYC</span>
                      <div>{v.preferred_routes || 'All India'}</div>
                      <div className="flex flex-wrap gap-2 mt-1.5">
                        {v.rc_doc_url && (
                          <button
                            type="button"
                            onClick={() => void openKycDoc(v.rc_doc_url!)}
                            className="inline-flex items-center gap-1 text-[#0B3A66] font-bold underline cursor-pointer"
                          >
                            <span>View RC</span>
                            <ExternalLink size={11} />
                          </button>
                        )}
                        {v.dl_doc_url && (
                          <button
                            type="button"
                            onClick={() => void openKycDoc(v.dl_doc_url!)}
                            className="inline-flex items-center gap-1 text-[#0B3A66] font-bold underline cursor-pointer"
                          >
                            <span>View DL</span>
                            <ExternalLink size={11} />
                          </button>
                        )}
                        {v.insurance_doc_url && (
                          <button
                            type="button"
                            onClick={() => void openKycDoc(v.insurance_doc_url!)}
                            className="inline-flex items-center gap-1 text-[#0B3A66] font-bold underline cursor-pointer"
                          >
                            <span>View Insurance</span>
                            <ExternalLink size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredEnquiries.length === 0 ? (
              <div className="bg-white border border-[#c5beb4] rounded-2xl p-10 text-center text-sm text-[#4A554C]">
                No enquiry records match your filter.
              </div>
            ) : (
              filteredEnquiries.map((eq) => (
                <div
                  key={eq.id}
                  className="bg-white border border-[#c5beb4] rounded-2xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece6dd] pb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66] bg-[#EBF2F9] px-2.5 py-1 rounded">
                        {eq.reference_id}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-neutral-100 text-xs font-bold">
                        {eq.enquiry_type || 'General Enquiry'}
                      </span>
                      <span className="font-['Space_Mono'] text-[11px] text-[#6b786d]">
                        {new Date(eq.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>

                    <select
                      aria-label={`Enquiry status for ${eq.reference_id}`}
                      value={eq.status}
                      onChange={(e) => void updateEnquiryStatus(eq.id, e.target.value)}
                      className="sk-input py-1.5 px-2.5 text-xs w-auto"
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-['Manrope']">
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Contact</span>
                      <strong>{eq.name}</strong> ({eq.phone})
                      {eq.email && <div className="text-[#4A554C]">{eq.email}</div>}
                    </div>
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Company / Preference</span>
                      <strong>{eq.company || 'Individual'}</strong>
                      <div>Preferred: {eq.preferred_contact || 'WhatsApp'}</div>
                    </div>
                    <div>
                      <span className="text-[#6b786d] block text-[10px] uppercase font-bold">Message</span>
                      <p className="text-[#1a1f1b] whitespace-pre-wrap">{eq.message}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
