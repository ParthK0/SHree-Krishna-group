import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  History,
  IndianRupee,
  Loader2,
  Lock,
  Mail,
  Map as MapIcon,
  MessageSquare,
  Package,
  Printer,
  RefreshCw,
  Search,
  Shield,
  Truck,
  XCircle,
} from 'lucide-react';
import { AdminAuditTab } from '../components/admin/AdminAuditTab';
import { AdminAssignVehicleModal } from '../components/admin/AdminAssignVehicleModal';
import { AdminCorridorsTab } from '../components/admin/AdminCorridorsTab';
import { AdminCustomersTab } from '../components/admin/AdminCustomersTab';
import { AdminEmailModal, type EmailTarget } from '../components/admin/AdminEmailModal';
import { AdminOfflinePaymentModal } from '../components/admin/AdminOfflinePaymentModal';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminQuoteModal } from '../components/admin/AdminQuoteModal';
import { StatusBadge } from '../components/ui/StatusBadge';
import { apiDownloadFile, apiGet, apiPatch, apiPost } from '../lib/apiClient';
import {
  openPrintableInvoice,
  openPrintableLorryReceipt,
  type PrintableInvoiceData,
} from '../lib/invoicePrint';
import { useAuth } from '../lib/useAuth';
import { useSEO } from '../lib/useSEO';
import { useToast } from '../lib/useToast';
import {
  getDocExpiryState,
  type AdminAnalytics,
  type AdminBooking,
  type AdminEnquiry,
  type AdminTab,
  type AdminVehicle,
} from '../types/admin.types';

const PAGE_SIZE = 25;

export const AdminPage: React.FC = () => {
  const { user, profile, loading } = useAuth();
  const toast = useToast();

  useSEO({
    title: 'Admin Dispatch Console | Shree Krishna Transport Network',
    description:
      'Administrative operations console for bookings, structured freight quotes, driver KYC, GST billing, and corridor CMS.',
    canonicalPath: '/admin',
    noIndex: true,
  });

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [fetching, setFetching] = useState(false);

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [bookingsTotal, setBookingsTotal] = useState(0);
  const [vehicles, setVehicles] = useState<AdminVehicle[]>([]);
  const [enquiries, setEnquiries] = useState<AdminEnquiry[]>([]);
  const [enquiriesTotal, setEnquiriesTotal] = useState(0);

  // Active modals
  const [quoteBooking, setQuoteBooking] = useState<AdminBooking | null>(null);
  const [assignBooking, setAssignBooking] = useState<AdminBooking | null>(null);
  const [paymentBooking, setPaymentBooking] = useState<AdminBooking | null>(null);
  const [rejectVehicle, setRejectVehicle] = useState<AdminVehicle | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [invoicingId, setInvoicingId] = useState<string | null>(null);
  const [emailTarget, setEmailTarget] = useState<EmailTarget | null>(null);

  const isAdmin = profile?.role === 'admin';

  const loadAnalytics = useCallback(async () => {
    const res = await apiGet<AdminAnalytics>('/api/account/admin/analytics');
    if (res.ok && res.data) {
      setAnalytics(res.data);
    }
  }, []);

  const loadBookings = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
    });
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);

    const res = await apiGet<AdminBooking[]>(`/api/account/bookings?${params.toString()}`);
    if (res.ok && Array.isArray(res.data)) {
      setBookings(res.data);
      setBookingsTotal(res.pagination?.total ?? res.data.length);
    }
  }, [page, statusFilter, searchQuery, fromDate, toDate]);

  const loadVehicles = useCallback(async () => {
    const params = new URLSearchParams({ page: '1', limit: '100' });
    if (statusFilter !== 'all' && activeTab === 'vehicles') params.set('status', statusFilter);
    if (searchQuery.trim() && activeTab === 'vehicles') params.set('search', searchQuery.trim());
    if (fromDate && activeTab === 'vehicles') params.set('fromDate', fromDate);
    if (toDate && activeTab === 'vehicles') params.set('toDate', toDate);

    const res = await apiGet<AdminVehicle[]>(`/api/account/vehicles?${params.toString()}`);
    if (res.ok && Array.isArray(res.data)) {
      setVehicles(res.data);
    }
  }, [statusFilter, searchQuery, activeTab, fromDate, toDate]);

  const loadEnquiries = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (statusFilter !== 'all' && activeTab === 'enquiries') params.set('status', statusFilter);
    if (searchQuery.trim() && activeTab === 'enquiries') params.set('search', searchQuery.trim());
    if (fromDate && activeTab === 'enquiries') params.set('fromDate', fromDate);
    if (toDate && activeTab === 'enquiries') params.set('toDate', toDate);

    const res = await apiGet<AdminEnquiry[]>(`/api/account/enquiries?${params.toString()}`);
    if (res.ok && Array.isArray(res.data)) {
      setEnquiries(res.data);
      setEnquiriesTotal(res.pagination?.total ?? res.data.length);
    }
  }, [page, statusFilter, searchQuery, activeTab, fromDate, toDate]);

  const refreshAll = useCallback(async () => {
    if (!user || !isAdmin) return;
    setFetching(true);
    await Promise.all([loadAnalytics(), loadBookings(), loadVehicles(), loadEnquiries()]);
    setFetching(false);
  }, [user, isAdmin, loadAnalytics, loadBookings, loadVehicles, loadEnquiries]);

  useEffect(() => {
    if (!loading && isAdmin) {
      const timer = window.setTimeout(() => {
        void refreshAll();
      }, 200);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [loading, isAdmin, refreshAll]);

  const handleTabChange = (tab: AdminTab) => {
    setActiveTab(tab);
    setStatusFilter('all');
    setSearchQuery('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const handleQuickQuoteFromOverview = async (bookingId: string) => {
    setActiveTab('bookings');
    const local = bookings.find((b) => b.id === bookingId);
    if (local) {
      setQuoteBooking(local);
      return;
    }
    const res = await apiGet<AdminBooking>(`/api/account/bookings/${bookingId}`);
    if (res.ok && res.data) {
      setQuoteBooking(res.data);
    } else {
      toast.info('Switched to Bookings tab', 'Locate the lead in Bookings to issue its quote.');
    }
  };

  const handleStatusChange = async (booking: AdminBooking, nextStatus: string, forceOverride = false) => {
    const res = await apiPatch<AdminBooking>(`/api/account/admin/bookings/${booking.id}`, {
      status: nextStatus,
      forceOverride,
    });

    if (!res.ok) {
      if (
        res.status === 422 &&
        !forceOverride &&
        window.confirm(`${res.message}\n\nDo you want to force-override this status transition?`)
      ) {
        await handleStatusChange(booking, nextStatus, true);
        return;
      }
      toast.error('Status update failed', res.message || 'Could not update booking status.');
      return;
    }

    toast.success('Booking updated', `${booking.reference_id} moved to ${nextStatus.replace(/_/g, ' ')}.`);
    await refreshAll();
  };

  const handleIssueInvoice = async (booking: AdminBooking) => {
    if (booking.invoice_number) {
      openPrintableInvoice(booking);
      return;
    }
    setInvoicingId(booking.id);
    const res = await apiPost<PrintableInvoiceData>(
      `/api/account/admin/invoices/${booking.id}`,
      {
        taxableAmountInr: booking.quoted_amount_inr || 0,
        gstMode: booking.quote_breakdown?.gstMode || 'rcm_5',
      }
    );
    setInvoicingId(null);

    if (!res.ok || !res.data) {
      toast.error('Invoice error', res.message || 'Ensure booking has a quoted freight amount first.');
      return;
    }

    toast.success('GST Invoice generated', `Issued ${res.data.invoice_number}.`);
    openPrintableInvoice(booking, res.data);
    await refreshAll();
  };

  const openSignedDoc = async (path: string | null | undefined, bucket: 'kyc-documents' | 'trip-documents') => {
    if (!path) return;
    if (path.startsWith('http://') || path.startsWith('https://')) {
      window.open(path, '_blank', 'noopener,noreferrer');
      return;
    }
    const res = await apiGet<{ url: string }>(
      `/api/account/admin/kyc-url?path=${encodeURIComponent(path)}&bucket=${bucket}`
    );
    const signedUrl = (res.raw?.url as string) || '';
    if (!res.ok || !signedUrl) {
      toast.error('Document error', res.message || 'Could not generate secure preview URL.');
      return;
    }
    window.open(signedUrl, '_blank', 'noopener,noreferrer');
  };

  const handleApproveVehicle = async (vehicle: AdminVehicle) => {
    const res = await apiPatch<AdminVehicle>(`/api/account/admin/vehicles/${vehicle.id}`, {
      verification_status: 'verified',
    });
    if (!res.ok) {
      toast.error('Approval failed', res.message || 'Could not verify vehicle.');
      return;
    }
    toast.success('Vehicle verified', `${vehicle.vehicle_number} approved for dispatch.`);
    await refreshAll();
  };

  const handleRejectVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectVehicle) return;
    if (!rejectReason.trim()) {
      toast.error('Reason required', 'Specify why KYC documents were rejected.');
      return;
    }
    const res = await apiPatch<AdminVehicle>(`/api/account/admin/vehicles/${rejectVehicle.id}`, {
      verification_status: 'rejected',
      rejection_reason: rejectReason.trim(),
    });
    if (!res.ok) {
      toast.error('Rejection failed', res.message || 'Could not reject KYC.');
      return;
    }
    toast.success('KYC rejected', `${rejectVehicle.vehicle_number} marked rejected with feedback.`);
    setRejectVehicle(null);
    setRejectReason('');
    await refreshAll();
  };

  const handleToggleVehicleAvailability = async (vehicle: AdminVehicle) => {
    const res = await apiPatch<AdminVehicle>(`/api/account/admin/vehicles/${vehicle.id}`, {
      is_available: !vehicle.is_available,
    });
    if (!res.ok) {
      toast.error('Update failed', res.message || 'Could not toggle availability.');
      return;
    }
    toast.success('Fleet updated', `${vehicle.vehicle_number} marked ${!vehicle.is_available ? 'Ready' : 'Busy'}.`);
    await refreshAll();
  };

  const handleUpdateEnquiryStatus = async (enquiry: AdminEnquiry, status: string) => {
    const res = await apiPatch<AdminEnquiry>(`/api/account/admin/enquiries/${enquiry.id}`, { status });
    if (!res.ok) {
      toast.error('Update failed', res.message || 'Could not update enquiry.');
      return;
    }
    toast.success('Enquiry updated', `${enquiry.reference_id} marked ${status}.`);
    await refreshAll();
  };

  const downloadCsv = (filenamePrefix: string, headers: string[], rows: string[][]) => {
    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCurrentCsv = () => {
    if (activeTab === 'bookings') {
      downloadCsv(
        'skt-bookings',
        [
          'Reference ID',
          'Date',
          'Customer',
          'Company',
          'Phone',
          'Pickup',
          'Drop',
          'Truck Type',
          'Status',
          'Quoted INR',
          'Advance Paid INR',
          'Payment Status',
          'LR Number',
          'Vehicle Number',
        ],
        bookings.map((b) => [
          b.reference_id,
          new Date(b.created_at).toISOString().slice(0, 10),
          b.customer_name,
          b.company_name || '',
          b.phone,
          b.pickup_location,
          b.drop_location,
          b.truck_type || '',
          b.status,
          String(b.quoted_amount_inr || 0),
          String(b.advance_paid_inr || 0),
          b.payment_status,
          b.lr_number || '',
          b.assigned_vehicle_number || '',
        ])
      );
      return;
    }

    if (activeTab === 'vehicles') {
      downloadCsv(
        'skt-vehicles',
        [
          'Reference ID',
          'Vehicle No',
          'Driver Name',
          'Phone',
          'DL Number',
          'Type',
          'Base City',
          'KYC Status',
          'Available',
          'Created Date',
        ],
        vehicles.map((v) => [
          v.reference_id,
          v.vehicle_number,
          v.driver_name,
          v.phone,
          v.dl_number,
          v.vehicle_type,
          v.current_location || '',
          v.verification_status,
          v.is_available ? 'Ready' : 'Busy',
          new Date(v.created_at).toISOString().slice(0, 10),
        ])
      );
      return;
    }

    downloadCsv(
      'skt-enquiries',
      ['Reference ID', 'Name', 'Company', 'Phone', 'Email', 'Type', 'Status', 'Message', 'Date'],
      enquiries.map((eq) => [
        eq.reference_id,
        eq.name,
        eq.company || '',
        eq.phone,
        eq.email || '',
        eq.enquiry_type || '',
        eq.status,
        eq.message,
        new Date(eq.created_at).toISOString().slice(0, 10),
      ])
    );
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center bg-[#ECE6DD]">
        <Loader2 className="w-8 h-8 animate-spin text-[#071F35]" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-[75vh] bg-[#ECE6DD] flex items-center justify-center px-4 py-20">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center border border-[#071F35]/10 shadow-xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#071F35]/10 flex items-center justify-center mb-4">
            <Lock className="w-7 h-7 text-[#071F35]" />
          </div>
          <h1 className="font-['Syne'] text-2xl font-extrabold text-[#071F35]">
            Admin Access Required
          </h1>
          <p className="font-['Manrope'] text-sm text-[#4A5568] mt-2">
            This dispatch console is restricted to authorized Shree Krishna Transport administrators.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to={user ? '/dashboard' : '/login'}
              className="px-6 py-3 rounded-full bg-[#071F35] text-white text-sm font-bold"
            >
              {user ? 'Go to Dashboard' : 'Sign In'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const bookingTotalPages = Math.max(1, Math.ceil(bookingsTotal / PAGE_SIZE));
  const enquiryTotalPages = Math.max(1, Math.ceil(enquiriesTotal / PAGE_SIZE));

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview & SLA', icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'bookings',
      label: 'Bookings & Dispatch',
      icon: <Package className="w-4 h-4" />,
      badge: analytics?.pendingQuotes,
    },
    {
      id: 'vehicles',
      label: 'Drivers & KYC',
      icon: <Truck className="w-4 h-4" />,
      badge: analytics?.pendingKycVehicles,
    },
    {
      id: 'enquiries',
      label: 'Enquiries',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: analytics?.newEnquiries,
    },
    { id: 'customers', label: 'Customers CRM', icon: <Building2 className="w-4 h-4" /> },
    { id: 'corridors', label: 'Corridors CMS', icon: <MapIcon className="w-4 h-4" /> },
    { id: 'audit', label: 'Audit Logs', icon: <History className="w-4 h-4" /> },
  ];

  return (
    <div className="w-full min-h-screen bg-[#ECE6DD] py-6 sm:py-8 md:py-12 px-3.5 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6">
        {/* Header Bar */}
        <div className="bg-[#071F35] text-white rounded-2xl sm:rounded-3xl p-5 sm:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-lg">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F5B51B]/20 text-[#F5B51B] text-[11px] font-bold uppercase tracking-wider mb-2">
              <Shield className="w-3.5 h-3.5" /> Operations Control Center
            </div>
            <h1 className="font-['Syne'] text-2xl sm:text-3xl font-extrabold">
              Admin Dispatch &amp; Fleet Console
            </h1>
            <p className="text-xs sm:text-sm text-white/75 mt-1">
              Signed in as {profile?.full_name || user.email} • Manage 60-min SLA quotes, truck assignments, KYC &amp; GST billing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEmailTarget({ to: '' })}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all"
            >
              <Mail className="w-4 h-4 text-[#F5B51B]" />
              Send Email
            </button>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={fetching}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all"
            >
              <RefreshCw className={`w-4 h-4 ${fetching ? 'animate-spin' : ''}`} />
              Refresh Data
            </button>
            <Link
              to="/dashboard"
              className="px-4 py-2.5 rounded-full bg-[#F5B51B] text-[#071F35] text-xs font-bold hover:bg-[#e5a610]"
            >
              My Account
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex overflow-x-auto sm:flex-wrap gap-2 pb-1 no-scrollbar">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition-all border shrink-0 whitespace-nowrap ${
                  active
                    ? 'bg-[#071F35] text-white border-[#071F35] shadow-sm'
                    : 'bg-white text-[#071F35] border-[#071F35]/10 hover:bg-[#F3F0EA]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#F5B51B] text-[#071F35] text-[10px] font-extrabold">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <AdminOverviewTab
            analytics={analytics}
            loading={fetching}
            onNavigateTab={handleTabChange}
            onQuickQuoteBookingId={handleQuickQuoteFromOverview}
          />
        )}

        {(activeTab === 'bookings' || activeTab === 'vehicles' || activeTab === 'enquiries') && (
          <div className="bg-white rounded-2xl border border-[#071F35]/10 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#4A5568] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  activeTab === 'bookings'
                    ? 'Search reference ID, customer, phone, LR no, or city...'
                    : activeTab === 'vehicles'
                      ? 'Search vehicle number, driver name, phone, or DL...'
                      : 'Search reference ID, company, contact name, or message...'
                }
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/10 text-sm text-[#071F35]"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/10 text-xs font-bold text-[#071F35]"
              >
                <option value="all">All Statuses</option>
                {activeTab === 'bookings' && (
                  <>
                    <option value="pending">Pending</option>
                    <option value="quoted">Quoted</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="in_transit">In Transit</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </>
                )}
                {activeTab === 'vehicles' && (
                  <>
                    <option value="pending">Pending KYC</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                  </>
                )}
                {activeTab === 'enquiries' && (
                  <>
                    <option value="new">New</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </>
                )}
              </select>

              <input
                type="date"
                value={fromDate}
                aria-label="Filter from date"
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/10 text-xs font-semibold text-[#071F35]"
              />
              <input
                type="date"
                value={toDate}
                aria-label="Filter to date"
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/10 text-xs font-semibold text-[#071F35]"
              />

              <button
                type="button"
                onClick={handleExportCurrentCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#071F35]/15 bg-[#F3F0EA] text-xs font-bold text-[#071F35] hover:bg-[#E7E1D5]"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
          </div>
        )}

        {/* BOOKINGS TAB */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            {bookings.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#071F35]/10 p-10 text-center text-sm text-[#4A5568]">
                No bookings match the current filter.
              </div>
            ) : (
              bookings.map((b) => (
                <div
                  key={b.id}
                  className="bg-white rounded-3xl border border-[#071F35]/10 p-5 sm:p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-['JetBrains_Mono'] text-xs font-bold text-[#071F35] bg-[#F3F0EA] px-2.5 py-1 rounded-lg">
                          {b.reference_id}
                        </span>
                        <StatusBadge status={b.status} />
                        <StatusBadge status={b.payment_status || 'unpaid'} />
                        {b.lr_number && (
                          <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#071F35] text-white">
                            LR: {b.lr_number}
                          </span>
                        )}
                        {b.invoice_number && (
                          <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                            INV: {b.invoice_number}
                          </span>
                        )}
                      </div>

                      <h3 className="font-['Syne'] text-lg font-extrabold text-[#071F35] pt-1">
                        {b.pickup_location} → {b.drop_location}
                      </h3>

                      <p className="text-xs text-[#4A5568]">
                        Customer: <strong className="text-[#071F35]">{b.customer_name}</strong>
                        {b.company_name ? ` (${b.company_name})` : ''} • Phone:{' '}
                        <a href={`tel:${b.phone}`} className="font-mono underline text-[#071F35]">
                          {b.phone}
                        </a>
                        {b.gst_number ? ` • GSTIN: ${b.gst_number}` : ''}
                      </p>

                      <p className="text-xs text-[#4A5568]">
                        Load: <strong>{b.load_type || 'FTL'}</strong> • Truck:{' '}
                        <strong>{b.truck_type || 'Standard'}</strong> • Goods:{' '}
                        <strong>{b.goods_type || 'Commercial'}</strong> ({b.weight || 'Std'}) • Date:{' '}
                        <strong>{b.pickup_date || 'Immediate'}</strong>
                      </p>

                      {b.assigned_vehicle_number && (
                        <p className="text-xs text-indigo-900 font-semibold">
                          Assigned Fleet: <span className="font-mono">{b.assigned_vehicle_number}</span> •
                          Driver: {b.assigned_driver_name} ({b.assigned_driver_phone})
                        </p>
                      )}

                      {b.notes && (
                        <p className="text-xs italic text-[#4A5568] bg-[#F3F0EA]/70 px-3 py-1.5 rounded-xl">
                          Notes: {b.notes}
                        </p>
                      )}
                    </div>

                    <div className="text-left lg:text-right shrink-0 space-y-1">
                      <p className="text-[11px] font-bold uppercase text-[#4A5568]">
                        Quoted / Estimate
                      </p>
                      <p className="font-['Syne'] text-2xl font-extrabold text-[#071F35]">
                        {b.quoted_amount_inr
                          ? `₹${Number(b.quoted_amount_inr).toLocaleString('en-IN')}`
                          : b.estimated_price || 'Pending Quote'}
                      </p>
                      <p className="text-xs text-emerald-700 font-semibold">
                        Paid: ₹{Number(b.advance_paid_inr || 0).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-[#4A5568]">
                        Created: {new Date(b.created_at).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Dispatch Action Strip */}
                  <div className="pt-3 border-t border-[#071F35]/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQuoteBooking(b)}
                        className="px-3.5 py-2 rounded-full bg-[#F5B51B] text-[#071F35] text-xs font-bold hover:bg-[#e5a610]"
                      >
                        {b.quoted_amount_inr ? 'Edit Quote' : 'Issue Quote'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setAssignBooking(b)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#071F35] text-white text-xs font-bold hover:bg-[#0B3A66]"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        {b.assigned_vehicle_number ? 'Reassign Truck' : 'Assign Truck'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentBooking(b)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#071F35]/20 bg-[#F3F0EA] text-[#071F35] text-xs font-bold hover:bg-[#E7E1D5]"
                      >
                        <IndianRupee className="w-3.5 h-3.5" /> Record Payment
                      </button>

                      <button
                        type="button"
                        disabled={invoicingId === b.id}
                        onClick={() => void handleIssueInvoice(b)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#071F35]/20 bg-white text-[#071F35] text-xs font-bold hover:bg-[#F3F0EA] disabled:opacity-50"
                      >
                        {invoicingId === b.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileText className="w-3.5 h-3.5" />
                        )}
                        {b.invoice_number ? 'Print GST Invoice' : 'Generate GST Invoice'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openPrintableLorryReceipt(b)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#071F35]/20 bg-white text-[#071F35] text-xs font-bold hover:bg-[#F3F0EA]"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print LR
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const dl = await apiDownloadFile(
                            `/api/account/bookings/${b.id}/pdf?type=lr`,
                            `${b.lr_number || b.reference_id}-LR.pdf`
                          );
                          if (!dl.ok) toast.error('Download failed', dl.message || 'Could not download LR PDF.');
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#071F35]/20 bg-white text-[#071F35] text-xs font-bold hover:bg-[#F3F0EA]"
                      >
                        <Download className="w-3.5 h-3.5" /> LR PDF
                      </button>

                      {(b.invoice_number || Number(b.quoted_amount_inr || 0) > 0) && (
                        <button
                          type="button"
                          onClick={async () => {
                            const dl = await apiDownloadFile(
                              `/api/account/bookings/${b.id}/pdf?type=invoice`,
                              `${b.invoice_number || b.reference_id}-Invoice.pdf`
                            );
                            if (!dl.ok) toast.error('Download failed', dl.message || 'Could not download Invoice PDF.');
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#071F35]/20 bg-white text-[#071F35] text-xs font-bold hover:bg-[#F3F0EA]"
                        >
                          <Download className="w-3.5 h-3.5" /> Invoice PDF
                        </button>
                      )}

                      {b.pod_doc_url && (
                        <button
                          type="button"
                          onClick={() => void openSignedDoc(b.pod_doc_url, 'trip-documents')}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-emerald-100 text-emerald-950 text-xs font-bold hover:bg-emerald-200"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> View POD
                        </button>
                      )}

                      {b.email && (
                        <button
                          type="button"
                          onClick={() =>
                            setEmailTarget({
                              to: b.email!,
                              name: b.customer_name,
                              referenceId: b.reference_id,
                            })
                          }
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#071F35]/20 bg-[#F3F0EA] text-[#071F35] text-xs font-bold hover:bg-[#E7E1D5]"
                        >
                          <Mail className="w-3.5 h-3.5" /> Email Customer
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase text-[#4A5568]">Stage:</span>
                      <select
                        value={b.status}
                        onChange={(e) => void handleStatusChange(b, e.target.value)}
                        className="px-3 py-1.5 rounded-full bg-[#F3F0EA] border border-[#071F35]/15 text-xs font-bold text-[#071F35]"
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
                </div>
              ))
            )}

            {bookingTotalPages > 1 && (
              <div className="flex items-center justify-between bg-white rounded-2xl border border-[#071F35]/10 px-4 py-3 text-xs">
                <span className="text-[#4A5568]">
                  Page {page} of {bookingTotalPages} ({bookingsTotal} total)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-[#071F35]/15 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= bookingTotalPages}
                    onClick={() => setPage((p) => Math.min(bookingTotalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-[#071F35]/15 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VEHICLES & KYC TAB */}
        {activeTab === 'vehicles' && (
          <div className="space-y-4">
            {vehicles.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#071F35]/10 p-10 text-center text-sm text-[#4A5568]">
                No registered fleet vehicles match your filter.
              </div>
            ) : (
              vehicles.map((v) => {
                const docEntries: { label: string; url?: string | null; expiry?: string | null }[] = [
                  { label: 'RC Document', url: v.rc_doc_url },
                  { label: 'Driving License', url: v.dl_doc_url },
                  { label: 'Insurance Policy', url: v.insurance_doc_url, expiry: v.insurance_expiry },
                  { label: 'Fitness Certificate', url: v.fitness_doc_url, expiry: v.fitness_expiry },
                  { label: 'National Permit', url: v.permit_doc_url, expiry: v.permit_expiry },
                ];

                return (
                  <div
                    key={v.id}
                    className="bg-white rounded-3xl border border-[#071F35]/10 p-5 sm:p-6 shadow-sm space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-['JetBrains_Mono'] text-xs font-bold bg-[#F3F0EA] px-2.5 py-1 rounded-lg text-[#071F35]">
                            {v.vehicle_number}
                          </span>
                          <StatusBadge status={v.verification_status} />
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                              v.is_available
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {v.is_available ? 'Ready' : 'Busy'}
                          </span>
                        </div>
                        <h3 className="font-['Syne'] text-lg font-extrabold text-[#071F35] mt-2">
                          {v.driver_name} • {v.vehicle_type}
                        </h3>
                        <p className="text-xs text-[#4A5568] mt-0.5">
                          Ref: <span className="font-mono">{v.reference_id}</span> • Phone:{' '}
                          <a href={`tel:${v.phone}`} className="underline font-mono text-[#071F35]">
                            {v.phone}
                          </a>{' '}
                          • DL: <span className="font-mono">{v.dl_number}</span>
                        </p>
                        <p className="text-xs text-[#4A5568]">
                          Base City: <strong>{v.current_location || 'N/A'}</strong> • Routes:{' '}
                          {v.preferred_routes || 'All India'}
                        </p>
                        {v.verification_status === 'rejected' && v.rejection_reason && (
                          <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5 mt-2">
                            Rejection reason: {v.rejection_reason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleVehicleAvailability(v)}
                          className="px-3.5 py-2 rounded-full border border-[#071F35]/20 bg-[#F3F0EA] text-xs font-bold text-[#071F35]"
                        >
                          Mark {v.is_available ? 'Busy' : 'Ready'}
                        </button>
                        {v.verification_status !== 'verified' && (
                          <button
                            type="button"
                            onClick={() => void handleApproveVehicle(v)}
                            className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve KYC
                          </button>
                        )}
                        {v.verification_status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRejectVehicle(v);
                              setRejectReason(v.rejection_reason || '');
                            }}
                            className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 5-Doc KYC Vault Strip */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-[#071F35]/10">
                      {docEntries.map((doc) => {
                        const expiryState = getDocExpiryState(doc.expiry);
                        return (
                          <div
                            key={doc.label}
                            className="rounded-xl bg-[#F3F0EA]/60 border border-[#071F35]/10 p-2.5 flex flex-col justify-between gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-[#071F35]">
                                {doc.label}
                              </span>
                              {(expiryState === 'expired' || expiryState === 'expiring') && (
                                <AlertTriangle
                                  className={`w-3.5 h-3.5 ${
                                    expiryState === 'expired' ? 'text-rose-600' : 'text-amber-600'
                                  }`}
                                />
                              )}
                            </div>
                            {doc.expiry && (
                              <span className="text-[10px] font-mono text-[#4A5568]">
                                Exp: {doc.expiry}
                              </span>
                            )}
                            {doc.url ? (
                              <button
                                type="button"
                                onClick={() => void openSignedDoc(doc.url, 'kyc-documents')}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B3A66] hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" /> Open Document
                              </button>
                            ) : (
                              <span className="text-[10px] text-[#4A5568]">Not uploaded</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ENQUIRIES TAB */}
        {activeTab === 'enquiries' && (
          <div className="space-y-4">
            {enquiries.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#071F35]/10 p-10 text-center text-sm text-[#4A5568]">
                No enquiries found.
              </div>
            ) : (
              enquiries.map((eq) => (
                <div
                  key={eq.id}
                  className="bg-white rounded-3xl border border-[#071F35]/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-['JetBrains_Mono'] text-xs font-bold bg-[#F3F0EA] px-2.5 py-0.5 rounded-lg text-[#071F35]">
                        {eq.reference_id}
                      </span>
                      <StatusBadge status={eq.status} />
                      {eq.enquiry_type && (
                        <span className="text-[11px] font-semibold text-[#4A5568] uppercase">
                          {eq.enquiry_type}
                        </span>
                      )}
                    </div>
                    <h3 className="font-['Syne'] font-bold text-base text-[#071F35] pt-1">
                      {eq.name} {eq.company ? `— ${eq.company}` : ''}
                    </h3>
                    <p className="text-xs text-[#4A5568]">
                      Phone:{' '}
                      <a href={`tel:${eq.phone}`} className="underline font-mono text-[#071F35]">
                        {eq.phone}
                      </a>
                      {eq.email ? ` • ${eq.email}` : ''} • Prefers: {eq.preferred_contact || 'Phone'}
                    </p>
                    <p className="text-sm text-[#071F35] bg-[#F3F0EA]/60 p-3 rounded-xl mt-2">
                      {eq.message}
                    </p>
                  </div>

                  <div className="shrink-0 flex flex-col items-start md:items-end gap-2">
                    <span className="text-[11px] text-[#4A5568]">
                      {new Date(eq.created_at).toLocaleString('en-IN')}
                    </span>
                    <select
                      value={eq.status}
                      onChange={(e) => void handleUpdateEnquiryStatus(eq, e.target.value)}
                      className="px-3.5 py-2 rounded-full bg-[#F3F0EA] border border-[#071F35]/15 text-xs font-bold text-[#071F35]"
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                </div>
              ))
            )}

            {enquiryTotalPages > 1 && (
              <div className="flex items-center justify-between bg-white rounded-2xl border border-[#071F35]/10 px-4 py-3 text-xs">
                <span className="text-[#4A5568]">
                  Page {page} of {enquiryTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-[#071F35]/15 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= enquiryTotalPages}
                    onClick={() => setPage((p) => Math.min(enquiryTotalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-[#071F35]/15 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'customers' && <AdminCustomersTab onComposeEmail={(t) => setEmailTarget(t)} />}
        {activeTab === 'corridors' && <AdminCorridorsTab />}
        {activeTab === 'audit' && <AdminAuditTab />}
      </div>

      {/* Dispatch Modals (keyed by ID so state initializes cleanly per record) */}
      <AdminEmailModal
        key={emailTarget ? `${emailTarget.to}-${emailTarget.referenceId || 'general'}` : 'email-closed'}
        target={emailTarget}
        onClose={() => setEmailTarget(null)}
        onSuccess={() => void refreshAll()}
      />
      <AdminQuoteModal
        key={quoteBooking?.id || 'quote-closed'}
        booking={quoteBooking}
        onClose={() => setQuoteBooking(null)}
        onSuccess={() => void refreshAll()}
      />
      <AdminAssignVehicleModal
        key={assignBooking?.id || 'assign-closed'}
        booking={assignBooking}
        vehicles={vehicles}
        onClose={() => setAssignBooking(null)}
        onSuccess={() => void refreshAll()}
      />
      <AdminOfflinePaymentModal
        key={paymentBooking?.id || 'pay-closed'}
        booking={paymentBooking}
        onClose={() => setPaymentBooking(null)}
        onSuccess={() => void refreshAll()}
      />

      {/* Reject Vehicle KYC Modal */}
      {rejectVehicle && (
        <div
          className="fixed inset-0 z-50 bg-[#071F35]/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-[#071F35]/15 shadow-2xl">
            <h3 className="font-['Syne'] text-lg font-extrabold text-[#071F35]">
              Reject Vehicle KYC ({rejectVehicle.vehicle_number})
            </h3>
            <p className="text-xs text-[#4A5568] mt-1">
              Provide a clear reason so the driver/owner knows which document to re-upload.
            </p>
            <form onSubmit={handleRejectVehicleSubmit} className="mt-4 space-y-4">
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Insurance policy document is expired / RC photo is blurry."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectVehicle(null)}
                  className="px-4 py-2 rounded-full border border-[#071F35]/20 text-xs font-bold text-[#071F35]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
