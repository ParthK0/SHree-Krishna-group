import React, { useState } from 'react';
import { IndianRupee, Loader2, X } from 'lucide-react';
import { apiPost } from '../../lib/apiClient';
import { useToast } from '../../lib/useToast';
import type { AdminBooking } from '../../types/admin.types';

interface AdminOfflinePaymentModalProps {
  booking: AdminBooking | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminOfflinePaymentModal: React.FC<AdminOfflinePaymentModalProps> = ({
  booking,
  onClose,
  onSuccess,
}) => {
  const toast = useToast();
  const [provider, setProvider] = useState<'upi_direct' | 'neft' | 'rtgs' | 'cash'>('upi_direct');
  const [paymentType, setPaymentType] = useState<'advance' | 'balance' | 'full'>('advance');
  const [amountInr, setAmountInr] = useState(() => {
    if (!booking) return '';
    const remaining = Math.max(0, Number(booking.quoted_amount_inr || 0) - Number(booking.advance_paid_inr || 0));
    if (booking.quote_breakdown?.advanceAmount && Number(booking.advance_paid_inr || 0) === 0) {
      return String(booking.quote_breakdown.advanceAmount);
    }
    return remaining > 0 ? String(remaining) : '';
  });
  const [utrReference, setUtrReference] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!booking) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountInr);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Invalid amount', 'Enter a payment amount greater than ₹0.');
      return;
    }

    setSubmitting(true);
    const res = await apiPost('/api/payments/offline', {
      bookingId: booking.id,
      provider,
      paymentType,
      amountInr: amt,
      utrReference: utrReference.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error('Payment failed', res.message || 'Could not record offline payment.');
      return;
    }

    toast.success('Payment recorded', `Recorded ₹${amt.toLocaleString('en-IN')} (${provider.toUpperCase()}).`);
    onSuccess();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071F35]/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-[#071F35]/15 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#071F35]/10 pb-3">
          <div>
            <p className="font-['JetBrains_Mono'] text-xs text-[#4A5568]">
              {booking.reference_id} • {booking.customer_name}
            </p>
            <h3 className="font-['Syne'] text-lg font-extrabold text-[#071F35]">
              Record Offline Payment
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-[#ECE6DD] text-[#071F35]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                Method
              </label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'upi_direct' | 'neft' | 'rtgs' | 'cash')}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
              >
                <option value="upi_direct">Direct UPI</option>
                <option value="neft">NEFT</option>
                <option value="rtgs">RTGS</option>
                <option value="cash">Cash</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                Settlement Type
              </label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as 'advance' | 'balance' | 'full')}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
              >
                <option value="advance">Advance</option>
                <option value="balance">Balance</option>
                <option value="full">Full Payment</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
              Amount Received (₹) *
            </label>
            <div className="relative">
              <IndianRupee className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                min={1}
                step="any"
                required
                value={amountInr}
                onChange={(e) => setAmountInr(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm font-bold text-[#071F35]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
              UTR / Transaction Ref
            </label>
            <input
              type="text"
              value={utrReference}
              onChange={(e) => setUtrReference(e.target.value)}
              placeholder="e.g. UTR 418902112345"
              className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Received at Jaipur desk"
              className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#071F35]/20 text-xs font-bold text-[#071F35]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#071F35] text-white text-xs font-bold hover:bg-[#0B3A66] disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

