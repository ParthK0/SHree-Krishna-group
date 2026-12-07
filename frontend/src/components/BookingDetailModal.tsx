import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  Truck,
  PhoneCall,
  FileText,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  CreditCard,
  RotateCcw,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { apiDownloadFile, apiGet, apiPost } from '../lib/apiClient';
import { useToast } from '../lib/useToast';
import { StatusBadge } from './ui/StatusBadge';
import {
  openPrintableInvoice,
  openPrintableLorryReceipt,
  type PrintableBookingData,
  type PrintableInvoiceData,
} from '../lib/invoicePrint';

export interface DashboardBooking extends PrintableBookingData {
  id: string;
  goods_type: string | null;
  weight: string | null;
  load_type: string | null;
  truck_type: string | null;
  pickup_date: string | null;
  estimated_price: string | null;
  estimated_distance: string | null;
  status: string;
  payment_status: string;
  quoted_amount_inr: number | null;
  advance_paid_inr?: number;
  notes: string | null;
  quote_breakdown?: {
    baseFreight?: number;
    loadingCharges?: number;
    haltingCharges?: number;
    gstMode?: string;
    gstRatePct?: number;
    cgstInr?: number;
    sgstInr?: number;
    igstInr?: number;
    totalAmount?: number;
    advancePercent?: number;
    advanceAmount?: number;
    validUntil?: string;
  } | null;
  assigned_driver_phone?: string | null;
  pod_doc_url?: string | null;
  lr_doc_url?: string | null;
}

interface BookingEvent {
  id: string;
  event_type: string;
  title: string;
  description?: string | null;
  location?: string | null;
  created_at: string;
}

interface PaymentRow {
  id: string;
  provider: string;
  payment_type: string;
  amount_inr: number;
  status: string;
  utr_reference?: string | null;
  razorpay_payment_id?: string | null;
  created_at: string;
}

interface BookingDetailModalProps {
  booking: DashboardBooking;
  onClose: () => void;
  onUpdated: () => void;
}

export const BookingDetailModal: React.FC<BookingDetailModalProps> = ({
  booking,
  onClose,
  onUpdated,
}) => {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<DashboardBooking>(booking);
  const [events, setEvents] = useState<BookingEvent[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [invoices, setInvoices] = useState<PrintableInvoiceData[]>([]);
  const [signedDocs, setSignedDocs] = useState<{ podSignedUrl?: string | null; lrSignedUrl?: string | null }>({});
  const [acting, setActing] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    const res = await apiGet<{
      booking: DashboardBooking;
      events: BookingEvent[];
      payments: PaymentRow[];
      invoices: PrintableInvoiceData[];
      signedDocs: { podSignedUrl?: string | null; lrSignedUrl?: string | null };
    }>(`/api/account/bookings/${booking.id}`);
    setLoading(false);
    if (res.ok && res.data) {
      setDetail(res.data.booking);
      setEvents(res.data.events || []);
      setPayments(res.data.payments || []);
      setInvoices(res.data.invoices || []);
      setSignedDocs(res.data.signedDocs || {});
    }
  }, [booking.id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleAcceptQuote = async () => {
    setActing(true);
    const res = await apiPost<DashboardBooking>(`/api/account/bookings/${detail.id}/accept-quote`, {});
    setActing(false);
    if (!res.ok) {
      toast.error(res.message || 'Could not confirm quote.');
      return;
    }
    toast.success('Quote confirmed! Dispatch will now assign your truck.', 'Confirmed');
    onUpdated();
    void loadDetail();
  };

  const handleCancel = async () => {
    setActing(true);
    const res = await apiPost<DashboardBooking>(`/api/account/bookings/${detail.id}/cancel`, {
      reason: cancelReason || 'Cancelled by shipper',
    });
    setActing(false);
    if (!res.ok) {
      toast.error(res.message || 'Could not cancel booking.');
      return;
    }
    toast.success('Booking cancelled.', 'Cancelled');
    setShowCancelBox(false);
    onUpdated();
    void loadDetail();
  };

  const handleOnlinePay = async () => {
    setActing(true);
    const res = await apiPost<{
      orderId: string;
      amountPaise: number;
      amountInr: number;
      currency: string;
      keyId: string;
      referenceId: string;
    }>('/api/payments/create-order', {
      bookingId: detail.id,
      paymentType: Number(detail.advance_paid_inr || 0) > 0 ? 'balance' : 'advance',
    });
    setActing(false);

    if (!res.ok || !res.data) {
      toast.info(
        res.message || 'Pay via UPI/NEFT and share UTR with our dispatch team.',
        'Payment Gateway'
      );
      return;
    }

    const rzpWin = window as unknown as {
      Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
    };
    if (!rzpWin.Razorpay) {
      toast.info(
        `Order ${res.data.orderId} created for ₹${res.data.amountInr}. Razorpay checkout script not loaded yet.`,
        'Order Ready'
      );
      return;
    }

    const rzp = new rzpWin.Razorpay({
      key: res.data.keyId,
      amount: res.data.amountPaise,
      currency: res.data.currency,
      name: 'Shree Krishna Transport Network',
      description: `Freight Booking ${res.data.referenceId}`,
      order_id: res.data.orderId,
      handler: async (resp: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        const verifyRes = await apiPost('/api/payments/verify', {
          bookingId: detail.id,
          ...resp,
        });
        if (verifyRes.ok) {
          toast.success('Payment verified & recorded!', 'Payment Success');
          onUpdated();
          void loadDetail();
        } else {
          toast.error(verifyRes.message || 'Signature verification failed.');
        }
      },
    });
    rzp.open();
  };

  const rebookUrl = `/book-truck?rebook=1&from=${encodeURIComponent(
    detail.pickup_location
  )}&to=${encodeURIComponent(detail.drop_location)}&goods=${encodeURIComponent(
    detail.goods_type || ''
  )}&weight=${encodeURIComponent(detail.weight || '')}&vehicle=${encodeURIComponent(
    detail.truck_type || ''
  )}`;

  const totalQuoted = Number(detail.quoted_amount_inr || 0);
  const advancePaid = Number(detail.advance_paid_inr || 0);
  const balanceDue = Math.max(0, totalQuoted - advancePaid);

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white border border-[#c5beb4] rounded-2xl sm:rounded-3xl max-w-3xl w-full max-h-[92dvh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#071F35] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 rounded-t-2xl sm:rounded-t-3xl">
          <div className="min-w-0">
            <span className="font-['Space_Mono'] text-[11px] sm:text-xs text-[#F5B51B] font-bold">
              {detail.reference_id}
            </span>
            <h3 className="font-['Archivo_Narrow'] text-lg sm:text-xl font-extrabold uppercase truncate">
              {detail.pickup_location} → {detail.drop_location}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking details"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* Status Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#ece6dd]">
            <div className="flex items-center gap-2 flex-wrap">
              <StatusBadge status={detail.status} />
              <StatusBadge status={detail.payment_status} />
              {detail.lr_number && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#EBF2F9] text-[#0B3A66] font-['Space_Mono'] text-[11px] font-bold">
                  LR: {detail.lr_number}
                </span>
              )}
            </div>
            <Link
              to={rebookUrl}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase"
            >
              <RotateCcw size={13} />
              <span>Rebook This Route</span>
            </Link>
          </div>

          {loading ? (
            <div className="py-10 flex justify-center">
              <Loader2 size={28} className="animate-spin text-[#0B3A66]" />
            </div>
          ) : (
            <>
              {/* Specs Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#fbf9f6] border border-[#e2dad0] rounded-2xl p-4 text-xs font-['Manrope']">
                <div>
                  <span className="text-neutral-500 block text-[10px] uppercase font-bold">Cargo</span>
                  <strong>{detail.goods_type || 'General'}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px] uppercase font-bold">Weight / Mode</span>
                  <strong>{detail.weight || 'N/A'} • {detail.load_type || 'FTL'}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px] uppercase font-bold">Requested Truck</span>
                  <strong>{detail.truck_type || 'Standard'}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px] uppercase font-bold">Pickup Date</span>
                  <strong>{detail.pickup_date || 'ASAP'}</strong>
                </div>
              </div>

              {/* Quote Breakdown & Payment Card */}
              {totalQuoted > 0 && (
                <div className="border border-[#85B7EB]/50 bg-[#EBF2F9]/50 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-['Space_Mono'] font-bold uppercase text-[#0B3A66] block">
                        Official Freight Quotation
                      </span>
                      <div className="font-['Space_Mono'] text-2xl font-extrabold text-[#071F35]">
                        ₹{totalQuoted.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="text-right text-xs font-['Manrope']">
                      <div>Paid: <strong className="text-emerald-700">₹{advancePaid.toLocaleString('en-IN')}</strong></div>
                      <div>Balance: <strong className="text-[#0B3A66]">₹{balanceDue.toLocaleString('en-IN')}</strong></div>
                    </div>
                  </div>

                  {detail.quote_breakdown && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#85B7EB]/30 text-[11px] font-['Manrope'] text-[#3d4a3f]">
                      <div>Base: ₹{(detail.quote_breakdown.baseFreight || 0).toLocaleString('en-IN')}</div>
                      <div>Loading: ₹{(detail.quote_breakdown.loadingCharges || 0).toLocaleString('en-IN')}</div>
                      <div>Halting: ₹{(detail.quote_breakdown.haltingCharges || 0).toLocaleString('en-IN')}</div>
                      <div>GST: {String(detail.quote_breakdown.gstMode || 'RCM 5%').toUpperCase()}</div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {detail.status === 'quoted' && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={handleAcceptQuote}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F6A37] hover:bg-[#0b522a] text-white font-['Manrope'] font-bold text-xs uppercase cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 size={14} />
                        <span>Accept &amp; Confirm Quote</span>
                      </button>
                    )}

                    {balanceDue > 0 && detail.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={handleOnlinePay}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B3A66] hover:bg-[#071F35] text-white font-['Manrope'] font-bold text-xs uppercase cursor-pointer disabled:opacity-60"
                      >
                        <CreditCard size={14} />
                        <span>
                          {advancePaid === 0 ? 'Pay Advance Online' : 'Pay Balance Online'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Assigned Truck & Driver Card */}
              {detail.assigned_vehicle_number && (
                <div className="border border-emerald-200 bg-emerald-50/70 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Truck size={20} />
                    </div>
                    <div className="text-xs font-['Manrope']">
                      <span className="text-[10px] font-bold uppercase text-emerald-800 block">
                        Assigned Fleet Partner
                      </span>
                      <strong className="text-sm font-['Space_Mono'] text-[#1a1f1b]">
                        {detail.assigned_vehicle_number}
                      </strong>
                      <div className="text-[#3d4a3f]">
                        Driver: {detail.assigned_driver_name || 'Assigned'}{' '}
                        {detail.assigned_driver_phone ? `• ${detail.assigned_driver_phone}` : ''}
                      </div>
                    </div>
                  </div>
                  {detail.assigned_driver_phone && (
                    <a
                      href={`tel:${detail.assigned_driver_phone}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold uppercase"
                    >
                      <PhoneCall size={14} />
                      <span>Call Driver</span>
                    </a>
                  )}
                </div>
              )}

              {/* Printable Docs & POD Vault */}
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => openPrintableLorryReceipt(detail)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#c5beb4] hover:border-[#0B3A66] text-xs font-bold text-[#1a1f1b] cursor-pointer"
                >
                  <FileText size={14} className="text-[#0B3A66]" />
                  <span>Print Lorry Receipt (LR)</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const dl = await apiDownloadFile(
                      `/api/account/bookings/${detail.id}/pdf?type=lr`,
                      `${detail.lr_number || detail.reference_id}-LR.pdf`
                    );
                    if (!dl.ok) toast.error(dl.message || 'Could not download LR PDF.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#c5beb4] hover:border-[#0B3A66] text-xs font-bold text-[#1a1f1b] cursor-pointer"
                >
                  <Download size={14} className="text-[#0B3A66]" />
                  <span>Download LR PDF</span>
                </button>

                {(totalQuoted > 0 || invoices.length > 0) && (
                  <>
                    <button
                      type="button"
                      onClick={() => openPrintableInvoice(detail, invoices[0] || null)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#c5beb4] hover:border-[#0B3A66] text-xs font-bold text-[#1a1f1b] cursor-pointer"
                    >
                      <FileText size={14} className="text-[#0B3A66]" />
                      <span>
                        {invoices[0]
                          ? `Print Tax Invoice (${invoices[0].invoice_number})`
                          : 'Print Proforma Invoice'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const dl = await apiDownloadFile(
                          `/api/account/bookings/${detail.id}/pdf?type=invoice`,
                          `${invoices[0]?.invoice_number || detail.reference_id}-Invoice.pdf`
                        );
                        if (!dl.ok) toast.error(dl.message || 'Could not download Invoice PDF.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#c5beb4] hover:border-[#0B3A66] text-xs font-bold text-[#1a1f1b] cursor-pointer"
                    >
                      <Download size={14} className="text-[#0B3A66]" />
                      <span>Download Invoice PDF</span>
                    </button>
                  </>
                )}

                {signedDocs.podSignedUrl && (
                  <a
                    href={signedDocs.podSignedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold"
                  >
                    <ExternalLink size={14} />
                    <span>View Proof of Delivery (POD)</span>
                  </a>
                )}
              </div>

              {/* Payment History */}
              {payments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-['Archivo_Narrow'] text-sm font-bold uppercase text-[#1a1f1b]">
                    Payment Ledger
                  </h4>
                  <div className="space-y-1.5">
                    {payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-[#fbf9f6] border border-[#e2dad0] text-xs font-['Manrope']"
                      >
                        <div>
                          <strong className="uppercase">{p.provider.replace('_', ' ')}</strong> ({p.payment_type})
                          {(p.utr_reference || p.razorpay_payment_id) && (
                            <span className="ml-2 font-['Space_Mono'] text-[11px] text-neutral-500">
                              Ref: {p.utr_reference || p.razorpay_payment_id}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-['Space_Mono'] font-bold">
                            ₹{Number(p.amount_inr).toLocaleString('en-IN')}
                          </span>
                          <StatusBadge status={p.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Milestone Timeline */}
              <div className="space-y-2">
                <h4 className="font-['Archivo_Narrow'] text-sm font-bold uppercase text-[#1a1f1b]">
                  Shipment Timeline
                </h4>
                {events.length === 0 ? (
                  <div className="text-xs font-['Manrope'] text-[#4A554C] flex items-center gap-2">
                    <Clock size={14} className="text-[#0B3A66]" />
                    <span>Submitted on {new Date(detail.created_at).toLocaleString('en-IN')}</span>
                  </div>
                ) : (
                  <div className="space-y-2.5 border-l-2 border-[#0B3A66]/25 pl-4 ml-1">
                    {events.map((ev) => (
                      <div key={ev.id} className="relative text-xs font-['Manrope']">
                        <CheckCircle2 size={13} className="absolute -left-[23px] top-0.5 bg-white text-[#0B3A66]" />
                        <div className="font-bold text-[#1a1f1b]">{ev.title}</div>
                        {ev.description && <div className="text-[#4A554C]">{ev.description}</div>}
                        <div className="font-['Space_Mono'] text-[10px] text-neutral-400">
                          {new Date(ev.created_at).toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Cancel Section (pending or quoted only) */}
              {['pending', 'quoted'].includes(detail.status) && (
                <div className="pt-3 border-t border-[#ece6dd]">
                  {!showCancelBox ? (
                    <button
                      type="button"
                      onClick={() => setShowCancelBox(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                    >
                      <XCircle size={14} />
                      <span>Cancel This Booking</span>
                    </button>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                      <label className="block text-xs font-bold text-rose-900">
                        Reason for cancellation (optional):
                      </label>
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="e.g. Shipment postponed"
                        className="sk-input bg-white text-xs py-2"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={acting}
                          onClick={handleCancel}
                          className="px-3.5 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCancelBox(false)}
                          className="px-3.5 py-1.5 rounded-lg bg-white border border-neutral-300 text-xs font-bold cursor-pointer"
                        >
                          Keep Booking
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

