import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  // Booking statuses
  pending: 'bg-amber-100 text-amber-900 border-amber-200',
  quoted: 'bg-sky-100 text-sky-900 border-sky-200',
  confirmed: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  in_transit: 'bg-purple-100 text-purple-900 border-purple-200',
  delivered: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  cancelled: 'bg-rose-100 text-rose-900 border-rose-200',
  // Payment statuses
  unpaid: 'bg-neutral-200 text-neutral-800 border-neutral-300',
  partial: 'bg-amber-100 text-amber-900 border-amber-200',
  paid: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  refunded: 'bg-slate-200 text-slate-800 border-slate-300',
  // KYC & Vehicle statuses
  verified: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  rejected: 'bg-rose-100 text-rose-900 border-rose-200',
  // Enquiries
  new: 'bg-amber-100 text-amber-900 border-amber-200',
  in_progress: 'bg-sky-100 text-sky-900 border-sky-200',
  resolved: 'bg-emerald-100 text-emerald-900 border-emerald-200',
};

interface StatusBadgeProps {
  status: string;
  label?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label }) => {
  const key = status.toLowerCase();
  const cls = STATUS_STYLES[key] || 'bg-neutral-100 text-neutral-800 border-neutral-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-['Manrope'] text-[11px] font-bold uppercase tracking-wide ${cls}`}
    >
      {label || status.replace(/_/g, ' ')}
    </span>
  );
};

