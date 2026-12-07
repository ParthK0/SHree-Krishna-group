import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FileWarning,
  IndianRupee,
  MessageSquare,
  Package,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { AdminAnalytics, AdminTab } from '../../types/admin.types';

interface AdminOverviewTabProps {
  analytics: AdminAnalytics | null;
  loading: boolean;
  onNavigateTab: (tab: AdminTab) => void;
  onQuickQuoteBookingId: (bookingId: string) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  analytics,
  loading,
  onNavigateTab,
  onQuickQuoteBookingId,
}) => {
  if (loading && !analytics) {
    return (
      <div className="bg-white rounded-3xl border border-[#071F35]/10 p-10 text-center text-sm text-[#4A5568]">
        Loading live dispatch analytics...
      </div>
    );
  }

  const data = analytics || {
    totalBookings: 0,
    todayBookings: 0,
    pendingQuotes: 0,
    slaBreachRiskCount: 0,
    activeInTransit: 0,
    confirmedBookings: 0,
    deliveredBookings: 0,
    totalVehicles: 0,
    verifiedVehicles: 0,
    availableVerifiedVehicles: 0,
    pendingKycVehicles: 0,
    expiringDocsCount: 0,
    newEnquiries: 0,
    totalQuotedInr: 0,
    totalAdvanceInr: 0,
    slaAlerts: [],
  };

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('bookings')}
          className="text-left bg-white rounded-2xl border border-[#071F35]/10 p-5 shadow-sm hover:border-[#071F35]/30 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4A5568]">
              Bookings Today / Total
            </span>
            <Package className="w-5 h-5 text-[#071F35]" />
          </div>
          <p className="font-['Syne'] text-3xl font-extrabold text-[#071F35] mt-2">
            {data.todayBookings}{' '}
            <span className="text-base font-semibold text-[#4A5568]">/ {data.totalBookings}</span>
          </p>
          <p className="text-xs text-[#4A5568] mt-1">
            {data.confirmedBookings} confirmed • {data.activeInTransit} in transit • {data.deliveredBookings} delivered
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('bookings')}
          className={`text-left rounded-2xl border p-5 shadow-sm transition-all ${
            data.slaBreachRiskCount > 0
              ? 'bg-rose-50 border-rose-200 hover:border-rose-400'
              : 'bg-white border-[#071F35]/10 hover:border-[#071F35]/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4A5568]">
              Pending Quotes (60-Min SLA)
            </span>
            <Clock className={`w-5 h-5 ${data.slaBreachRiskCount > 0 ? 'text-rose-600' : 'text-amber-600'}`} />
          </div>
          <p className="font-['Syne'] text-3xl font-extrabold text-[#071F35] mt-2">
            {data.pendingQuotes}
          </p>
          <p className={`text-xs mt-1 font-semibold ${data.slaBreachRiskCount > 0 ? 'text-rose-700' : 'text-[#4A5568]'}`}>
            {data.slaBreachRiskCount > 0
              ? `${data.slaBreachRiskCount} quote(s) waiting 45+ mins — urgent action`
              : 'All open leads within target SLA window'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('bookings')}
          className="text-left bg-white rounded-2xl border border-[#071F35]/10 p-5 shadow-sm hover:border-[#071F35]/30 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4A5568]">
              Quoted GMV / Advances
            </span>
            <IndianRupee className="w-5 h-5 text-emerald-700" />
          </div>
          <p className="font-['Syne'] text-2xl sm:text-3xl font-extrabold text-[#071F35] mt-2">
            ₹{data.totalQuotedInr.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-emerald-700 font-semibold mt-1">
            ₹{data.totalAdvanceInr.toLocaleString('en-IN')} collected in advances/settlements
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('vehicles')}
          className="text-left bg-white rounded-2xl border border-[#071F35]/10 p-5 shadow-sm hover:border-[#071F35]/30 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4A5568]">
              Ready Verified Fleet
            </span>
            <Truck className="w-5 h-5 text-[#071F35]" />
          </div>
          <p className="font-['Syne'] text-3xl font-extrabold text-[#071F35] mt-2">
            {data.availableVerifiedVehicles}{' '}
            <span className="text-base font-semibold text-[#4A5568]">
              / {data.verifiedVehicles} verified
            </span>
          </p>
          <p className="text-xs text-[#4A5568] mt-1">Total registered fleet: {data.totalVehicles}</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('vehicles')}
          className={`text-left rounded-2xl border p-5 shadow-sm transition-all ${
            data.pendingKycVehicles > 0 || data.expiringDocsCount > 0
              ? 'bg-amber-50/70 border-amber-200 hover:border-amber-400'
              : 'bg-white border-[#071F35]/10 hover:border-[#071F35]/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4A5568]">
              KYC & Document Alerts
            </span>
            {data.expiringDocsCount > 0 ? (
              <FileWarning className="w-5 h-5 text-amber-700" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
            )}
          </div>
          <p className="font-['Syne'] text-3xl font-extrabold text-[#071F35] mt-2">
            {data.pendingKycVehicles}{' '}
            <span className="text-base font-semibold text-[#4A5568]">pending KYC</span>
          </p>
          <p className="text-xs text-amber-900 mt-1">
            {data.expiringDocsCount} truck(s) with docs expired/expiring within 30 days
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('enquiries')}
          className="text-left bg-white rounded-2xl border border-[#071F35]/10 p-5 shadow-sm hover:border-[#071F35]/30 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4A5568]">
              Open Contact Enquiries
            </span>
            <MessageSquare className="w-5 h-5 text-[#071F35]" />
          </div>
          <p className="font-['Syne'] text-3xl font-extrabold text-[#071F35] mt-2">
            {data.newEnquiries}
          </p>
          <p className="text-xs text-[#4A5568] mt-1">Unresolved shipper or corporate enquiries</p>
        </button>
      </div>

      {/* SLA Alert Queue */}
      <div className="bg-white rounded-3xl border border-[#071F35]/10 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            <h2 className="font-['Syne'] text-lg font-extrabold text-[#071F35]">
              60-Minute Quote SLA Priority Queue
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('bookings')}
            className="text-xs font-bold text-[#071F35] underline underline-offset-4 hover:text-[#F5B51B]"
          >
            View All Bookings
          </button>
        </div>

        {data.slaAlerts.length === 0 ? (
          <div className="rounded-2xl bg-[#F3F0EA] p-5 text-sm text-[#4A5568]">
            No unquoted bookings older than 25 minutes right now. Dispatch desk is on schedule.
          </div>
        ) : (
          <div className="space-y-3">
            {data.slaAlerts.map((alert) => {
              const urgent = alert.minutesElapsed >= 45;
              return (
                <div
                  key={alert.id}
                  className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                    urgent ? 'bg-rose-50 border-rose-200' : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-['JetBrains_Mono'] text-xs font-bold text-[#071F35]">
                        {alert.reference_id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          urgent
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-200 text-amber-950'
                        }`}
                      >
                        Waiting {alert.minutesElapsed}m
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#071F35] mt-1">
                      {alert.pickup_location} → {alert.drop_location}
                    </p>
                    <p className="text-xs text-[#4A5568]">Customer: {alert.customer_name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickQuoteBookingId(alert.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#071F35] text-white text-xs font-bold hover:bg-[#0B3A66] transition-all self-start sm:self-center"
                  >
                    Issue Quote <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Action Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('customers')}
          className="bg-[#F3F0EA] hover:bg-[#E7E1D5] rounded-2xl p-5 text-left border border-[#071F35]/10 transition-all"
        >
          <p className="font-['Syne'] font-bold text-[#071F35] text-base">Customer & B2B CRM</p>
          <p className="text-xs text-[#4A5568] mt-1">
            Inspect shipper order history, GSTIN verification & credit notes.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('corridors')}
          className="bg-[#F3F0EA] hover:bg-[#E7E1D5] rounded-2xl p-5 text-left border border-[#071F35]/10 transition-all"
        >
          <p className="font-['Syne'] font-bold text-[#071F35] text-base">Corridors & Rate CMS</p>
          <p className="text-xs text-[#4A5568] mt-1">
            Sync static corridors to PostgreSQL, edit SEO copy, and update indicative rates.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('audit')}
          className="bg-[#F3F0EA] hover:bg-[#E7E1D5] rounded-2xl p-5 text-left border border-[#071F35]/10 transition-all"
        >
          <p className="font-['Syne'] font-bold text-[#071F35] text-base">Admin Audit Trail</p>
          <p className="text-xs text-[#4A5568] mt-1">
            Review immutable log of quotes, truck assignments, KYC decisions & invoices.
          </p>
        </button>
      </div>
    </div>
  );
};

