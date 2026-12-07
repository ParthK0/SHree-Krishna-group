import React, { useMemo, useState } from 'react';
import { Loader2, MessageCircle, X } from 'lucide-react';
import { apiPost } from '../../lib/apiClient';
import { WHATSAPP_NUMBER } from '../../lib/constants';
import { useToast } from '../../lib/useToast';
import type { AdminBooking, GstModeOption } from '../../types/admin.types';

interface AdminQuoteModalProps {
  booking: AdminBooking | null;
  onClose: () => void;
  onSuccess: () => void;
}

function inferInitialBase(booking: AdminBooking): string {
  if (booking.quote_breakdown?.baseFreight) return String(booking.quote_breakdown.baseFreight);
  if (booking.quoted_amount_inr) return String(booking.quoted_amount_inr);
  if (booking.estimated_price) {
    const match = booking.estimated_price.replace(/,/g, '').match(/\d+/);
    if (match) return match[0];
  }
  return '';
}

export const AdminQuoteModal: React.FC<AdminQuoteModalProps> = ({
  booking,
  onClose,
  onSuccess,
}) => {
  const toast = useToast();
  const [baseFreight, setBaseFreight] = useState(() => (booking ? inferInitialBase(booking) : ''));
  const [loadingCharges, setLoadingCharges] = useState(() =>
    booking?.quote_breakdown?.loadingCharges ? String(booking.quote_breakdown.loadingCharges) : '0'
  );
  const [haltingCharges, setHaltingCharges] = useState(() =>
    booking?.quote_breakdown?.haltingCharges ? String(booking.quote_breakdown.haltingCharges) : '0'
  );
  const [gstMode, setGstMode] = useState<GstModeOption>(
    booking?.quote_breakdown?.gstMode || 'rcm_5'
  );
  const [advancePercent, setAdvancePercent] = useState(() =>
    String(booking?.quote_breakdown?.advancePercent ?? 20)
  );
  const [validHours, setValidHours] = useState('48');
  const [notes, setNotes] = useState(booking?.notes || '');
  const [submitting, setSubmitting] = useState(false);

  const preview = useMemo(() => {
    const base = Math.max(0, Number(baseFreight) || 0);
    const loading = Math.max(0, Number(loadingCharges) || 0);
    const halting = Math.max(0, Number(haltingCharges) || 0);
    const subtotal = Math.round((base + loading + halting) * 100) / 100;
    const taxTotal = gstMode === 'fcm_12' ? Math.round(subtotal * 0.12 * 100) / 100 : 0;
    const total = Math.round((subtotal + taxTotal) * 100) / 100;
    const pct = Math.min(100, Math.max(0, Number(advancePercent) || 0));
    const advanceAmount = Math.round(((total * pct) / 100) * 100) / 100;
    return { subtotal, taxTotal, total, advanceAmount };
  }, [baseFreight, loadingCharges, haltingCharges, gstMode, advancePercent]);

  if (!booking) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (preview.subtotal <= 0) {
      toast.error('Invalid quote', 'Base freight total must be greater than ₹0.');
      return;
    }

    setSubmitting(true);
    const res = await apiPost<AdminBooking>(`/api/account/admin/bookings/${booking.id}/quote`, {
      baseFreight: Number(baseFreight) || 0,
      loadingCharges: Number(loadingCharges) || 0,
      haltingCharges: Number(haltingCharges) || 0,
      gstMode,
      advancePercent: Number(advancePercent) || 20,
      validHours: Number(validHours) || 48,
      notes: notes.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error('Quote failed', res.message || 'Could not save structured quote.');
      return;
    }

    toast.success('Official quote issued', `Quoted ₹${preview.total.toLocaleString('en-IN')} for ${booking.reference_id}.`);
    onSuccess();
    onClose();
  };

  const customerWhatsappDigits = booking.phone.replace(/\D/g, '').slice(-10);
  const whatsappTarget = customerWhatsappDigits.length === 10 ? `91${customerWhatsappDigits}` : WHATSAPP_NUMBER;
  const whatsappMessage = encodeURIComponent(
    `Namaste ${booking.customer_name}, official quote for Booking ${booking.reference_id} (${booking.pickup_location} to ${booking.drop_location}):\n` +
      `Total Freight: ₹${preview.total.toLocaleString('en-IN')} (${gstMode === 'rcm_5' ? '5% RCM by Consignor/ee' : gstMode === 'fcm_12' ? 'Incl. 12% GST' : 'Unregistered'})\n` +
      `Token Advance (${advancePercent}%): ₹${preview.advanceAmount.toLocaleString('en-IN')}\n` +
      `Valid for ${validHours} hrs. Reply to confirm dispatch.`
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071F35]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-modal-title"
    >
      <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-7 border border-[#071F35]/15 shadow-2xl my-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#071F35]/10 pb-4">
          <div>
            <p className="font-['JetBrains_Mono'] text-xs text-[#4A5568]">
              {booking.reference_id} • {booking.customer_name}
            </p>
            <h3 id="quote-modal-title" className="font-['Syne'] text-xl font-extrabold text-[#071F35] mt-0.5">
              Issue Official Freight Quote
            </h3>
            <p className="text-xs text-[#4A5568] mt-1">
              {booking.pickup_location} → {booking.drop_location} ({booking.truck_type || 'Standard Truck'})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quote modal"
            className="p-2 rounded-full hover:bg-[#ECE6DD] text-[#071F35]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Base Freight (₹) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={baseFreight}
                onChange={(e) => setBaseFreight(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm font-semibold text-[#071F35]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Loading / Labour (₹)
              </label>
              <input
                type="number"
                min={0}
                value={loadingCharges}
                onChange={(e) => setLoadingCharges(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm font-semibold text-[#071F35]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Halting / Extra (₹)
              </label>
              <input
                type="number"
                min={0}
                value={haltingCharges}
                onChange={(e) => setHaltingCharges(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm font-semibold text-[#071F35]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                GTA GST Mode
              </label>
              <select
                value={gstMode}
                onChange={(e) => setGstMode(e.target.value as GstModeOption)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm text-[#071F35]"
              >
                <option value="rcm_5">5% RCM (Buyer pays GST)</option>
                <option value="fcm_12">12% FCM (Operator bills GST)</option>
                <option value="unregistered">Unregistered (0%)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Advance (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={advancePercent}
                onChange={(e) => setAdvancePercent(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm text-[#071F35]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Validity (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={720}
                value={validHours}
                onChange={(e) => setValidHours(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm text-[#071F35]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
              Dispatch Terms / Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Rate includes toll; free detention 6 hrs at loading & unloading."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm text-[#071F35]"
            />
          </div>

          <div className="rounded-2xl bg-[#071F35] text-white p-4 grid grid-cols-3 gap-2 text-xs">
            <div>
              <p className="text-white/65">Taxable Base</p>
              <p className="font-bold text-sm">₹{preview.subtotal.toLocaleString('en-IN')}</p>
            </div>
            <div>
              <p className="text-white/65">GST ({gstMode === 'fcm_12' ? '12%' : '0% invoiced'})</p>
              <p className="font-bold text-sm">₹{preview.taxTotal.toLocaleString('en-IN')}</p>
            </div>
            <div>
              <p className="text-[#F5B51B]">Total / {advancePercent}% Adv</p>
              <p className="font-bold text-sm">
                ₹{preview.total.toLocaleString('en-IN')} / ₹{preview.advanceAmount.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <a
              href={`https://wa.me/${whatsappTarget}?text=${whatsappMessage}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
            >
              <MessageCircle className="w-4 h-4" /> Send on WhatsApp
            </a>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-full border border-[#071F35]/20 text-xs font-bold text-[#071F35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5B51B] text-[#071F35] text-xs font-bold hover:bg-[#e5a610] disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Save & Notify Customer
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

