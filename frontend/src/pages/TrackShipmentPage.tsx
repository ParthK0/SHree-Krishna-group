import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Truck,
  CheckCircle2,
  Clock,
  MapPin,
  Loader2,
  AlertCircle,
  PhoneCall,
} from 'lucide-react';
import { apiGet } from '../lib/apiClient';
import { useSEO } from '../lib/useSEO';
import { PHONE_DISPLAY, PHONE_NUMBER } from '../lib/constants';
import { StatusBadge } from '../components/ui/StatusBadge';

interface TrackBooking {
  id: string;
  reference_id: string;
  pickup_location: string;
  drop_location: string;
  truck_type: string | null;
  weight: string | null;
  load_type: string | null;
  status: string;
  payment_status: string;
  quoted_amount_inr: number | null;
  assigned_vehicle_number?: string | null;
  assigned_driver_name?: string | null;
  lr_number?: string | null;
  pickup_date: string | null;
  created_at: string;
}

interface TrackEvent {
  id: string;
  event_type: string;
  title: string;
  description?: string | null;
  location?: string | null;
  created_at: string;
}

const STEPS = [
  { key: 'pending', label: 'Requested' },
  { key: 'quoted', label: 'Quoted' },
  { key: 'confirmed', label: 'Truck Confirmed' },
  { key: 'in_transit', label: 'In Transit' },
  { key: 'delivered', label: 'Delivered' },
];

export const TrackShipmentPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [refId, setRefId] = useState(searchParams.get('ref') || '');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ booking: TrackBooking; events: TrackEvent[] } | null>(null);

  useSEO({
    title: 'Track Your Shipment & Consignment Status | Shree Krishna Transport Network',
    description:
      'Enter your Booking Reference ID (SKT-BK-...) and last 4 mobile digits for live truck assignment and delivery milestone updates.',
    canonicalPath: '/track',
    noIndex: true,
  });

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);

    if (!refId.trim() || phoneLast4.replace(/\D/g, '').length !== 4) {
      setError('Enter your Booking Reference ID and the last 4 digits of your mobile number.');
      return;
    }

    setLoading(true);
    const res = await apiGet<{ booking: TrackBooking; events: TrackEvent[] }>(
      `/api/track?ref=${encodeURIComponent(refId.trim())}&phoneLast4=${encodeURIComponent(
        phoneLast4.trim()
      )}`
    );
    setLoading(false);

    if (!res.ok || !res.data?.booking) {
      setError(res.message || 'No matching shipment found. Check your Reference ID and mobile digits.');
      return;
    }

    setResult(res.data);
  };

  const activeIdx = result
    ? STEPS.findIndex((s) => s.key === result.booking.status)
    : -1;

  return (
    <div className="min-h-screen bg-[#ECE6DD] py-6 sm:py-8 md:py-14 px-3.5 sm:px-4 md:px-10">
      <div className="max-w-3xl mx-auto space-y-5 sm:space-y-6">
        <div className="bg-white border border-[#c5beb4] rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-sm space-y-5">
          <div className="text-center space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF2F9] text-[#0B3A66] font-['Space_Mono'] text-[11px] font-bold uppercase">
              <Truck size={14} />
              Live Consignment Tracker
            </span>
            <h1 className="font-['Archivo_Narrow'] text-2xl sm:text-4xl font-extrabold uppercase text-[#1a1f1b]">
              Track Your Freight Shipment
            </h1>
            <p className="font-['Manrope'] text-xs sm:text-sm text-[#4A554C]">
              Check real-time quote status, truck assignment, LR number, and delivery milestones—no login required.
            </p>
          </div>

          <form onSubmit={handleTrack} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-6">
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                Booking Reference ID *
              </label>
              <input
                type="text"
                required
                value={refId}
                onChange={(e) => setRefId(e.target.value.toUpperCase())}
                placeholder="e.g. SKT-BK-202612-8F3A"
                className="sk-input uppercase"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                Last 4 Phone Digits *
              </label>
              <input
                type="text"
                required
                maxLength={4}
                inputMode="numeric"
                value={phoneLast4}
                onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, ''))}
                placeholder="0833"
                className="sk-input text-center font-['Space_Mono']"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl bg-[#0B3A66] hover:bg-[#071F35] text-white font-['Manrope'] font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                <span>Track Now</span>
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-['Manrope'] text-red-800 flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {result && (
          <div className="bg-white border border-[#c5beb4] rounded-3xl p-6 sm:p-8 shadow-md space-y-6 animate-fadeIn">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ece6dd] pb-4">
              <div>
                <span className="font-['Space_Mono'] text-xs font-bold text-[#0B3A66]">
                  {result.booking.reference_id}
                </span>
                <h2 className="font-['Archivo_Narrow'] text-2xl font-extrabold uppercase text-[#1a1f1b] flex items-center gap-2 mt-0.5">
                  <MapPin size={18} className="text-[#0B3A66]" />
                  <span>
                    {result.booking.pickup_location} → {result.booking.drop_location}
                  </span>
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={result.booking.status} />
                <StatusBadge status={result.booking.payment_status} />
              </div>
            </div>

            {/* 5-Step Progress Bar */}
            {result.booking.status !== 'cancelled' && (
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {STEPS.map((step, idx) => {
                  const done = activeIdx >= idx;
                  return (
                    <div key={step.key} className="text-center space-y-1.5">
                      <div
                        className={`h-2 rounded-full transition-colors ${
                          done ? 'bg-[#0B3A66]' : 'bg-[#e2dad0]'
                        }`}
                      />
                      <div
                        className={`text-[9px] sm:text-[10px] leading-tight font-['Manrope'] font-bold uppercase ${
                          done ? 'text-[#0B3A66]' : 'text-neutral-400'
                        }`}
                      >
                        {step.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#fbf9f6] border border-[#e2dad0] rounded-2xl p-4 text-xs font-['Manrope']">
              <div>
                <span className="text-neutral-500 block text-[10px] uppercase font-bold">Vehicle</span>
                <strong>{result.booking.assigned_vehicle_number || result.booking.truck_type || 'Standard'}</strong>
              </div>
              <div>
                <span className="text-neutral-500 block text-[10px] uppercase font-bold">Driver</span>
                <strong>{result.booking.assigned_driver_name || 'Assigning soon'}</strong>
              </div>
              <div>
                <span className="text-neutral-500 block text-[10px] uppercase font-bold">LR / Bilty No.</span>
                <strong className="font-['Space_Mono']">{result.booking.lr_number || 'Pending'}</strong>
              </div>
              <div>
                <span className="text-neutral-500 block text-[10px] uppercase font-bold">Agreed Quote</span>
                <strong className="font-['Space_Mono'] text-[#0B3A66]">
                  {result.booking.quoted_amount_inr
                    ? `₹${Number(result.booking.quoted_amount_inr).toLocaleString('en-IN')}`
                    : 'Awaiting Quote'}
                </strong>
              </div>
            </div>

            {/* Milestone Timeline */}
            <div className="space-y-3">
              <h3 className="font-['Archivo_Narrow'] text-base font-bold uppercase text-[#1a1f1b]">
                Milestone Updates
              </h3>
              {result.events.length === 0 ? (
                <div className="text-xs font-['Manrope'] text-[#4A554C] flex items-center gap-2">
                  <Clock size={14} className="text-[#0B3A66]" />
                  <span>
                    Booking logged on {new Date(result.booking.created_at).toLocaleString('en-IN')}.
                  </span>
                </div>
              ) : (
                <div className="space-y-3 border-l-2 border-[#0B3A66]/30 pl-4 ml-1">
                  {result.events.map((ev) => (
                    <div key={ev.id} className="relative">
                      <CheckCircle2
                        size={14}
                        className="absolute -left-[24px] top-0.5 bg-white text-[#0B3A66]"
                      />
                      <div className="font-['Manrope'] text-xs font-bold text-[#1a1f1b]">
                        {ev.title}
                      </div>
                      {ev.description && (
                        <div className="font-['Manrope'] text-xs text-[#4A554C]">{ev.description}</div>
                      )}
                      <div className="font-['Space_Mono'] text-[10px] text-neutral-400 mt-0.5">
                        {new Date(ev.created_at).toLocaleString('en-IN')}
                        {ev.location ? ` • ${ev.location}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[#ece6dd] flex flex-wrap items-center justify-between gap-3">
              <Link
                to="/login"
                className="text-xs font-['Manrope'] font-bold text-[#0B3A66] hover:underline"
              >
                Sign in to view invoices, POD &amp; full account →
              </Link>
              <a
                href={`tel:+91${PHONE_NUMBER}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B3A66] text-white text-xs font-bold uppercase"
              >
                <PhoneCall size={14} />
                <span>Helpline {PHONE_DISPLAY}</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

