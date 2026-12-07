import React, { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Loader2, Mail, Save, Search } from 'lucide-react';
import { apiGet, apiPatch } from '../../lib/apiClient';
import { useToast } from '../../lib/useToast';
import { StatusBadge } from '../ui/StatusBadge';
import type { AdminCustomer } from '../../types/admin.types';
import type { EmailTarget } from './AdminEmailModal';

interface AdminCustomersTabProps {
  onComposeEmail?: (target: EmailTarget) => void;
}

export const AdminCustomersTab: React.FC<AdminCustomersTabProps> = ({ onComposeEmail }) => {
  const toast = useToast();
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadCustomers = useCallback(async (q = '') => {
    setLoading(true);
    const query = q.trim() ? `?search=${encodeURIComponent(q.trim())}` : '';
    const res = await apiGet<AdminCustomer[]>(`/api/account/admin/customers${query}`);
    setLoading(false);
    if (!res.ok) {
      toast.error('Failed to load customers', res.message || 'Could not query CRM directory.');
      return;
    }
    const list = Array.isArray(res.data) ? res.data : [];
    setCustomers(list);
    const drafts: Record<string, string> = {};
    list.forEach((c) => {
      drafts[c.id] = c.admin_notes || '';
    });
    setNotesDraft(drafts);
  }, [toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCustomers(search);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, loadCustomers]);

  const handleSaveNotes = async (customerId: string) => {
    setSavingId(customerId);
    const res = await apiPatch<AdminCustomer>(`/api/account/admin/customers/${customerId}`, {
      admin_notes: notesDraft[customerId] ?? '',
    });
    setSavingId(null);
    if (!res.ok) {
      toast.error('Save failed', res.message || 'Could not update CRM note.');
      return;
    }
    toast.success('CRM note saved', 'Customer credit/account note updated.');
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId ? { ...c, admin_notes: notesDraft[customerId] ?? '' } : c
      )
    );
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="w-4 h-4 text-[#4A5568] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search registered customers, companies, phone numbers, emails or GSTINs..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-[#071F35]/10 text-sm text-[#071F35]"
        />
      </div>

      {loading && customers.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#071F35]/10 p-8 text-center text-sm text-[#4A5568]">
          Loading CRM directory...
        </div>
      ) : customers.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#071F35]/10 p-8 text-center text-sm text-[#4A5568]">
          No customer profiles found matching your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {customers.map((c) => (
            <div
              key={c.id}
              className="bg-white rounded-3xl border border-[#071F35]/10 p-5 shadow-sm flex flex-col lg:flex-row lg:items-start justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#071F35]" />
                  <h3 className="font-['Syne'] font-bold text-[#071F35] text-base">
                    {c.company_name || c.full_name || 'Unnamed Account'}
                  </h3>
                  <StatusBadge status={c.role} />
                  {c.is_phone_verified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" /> OTP Verified
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#4A5568]">
                  Contact: <strong className="text-[#071F35]">{c.full_name || 'N/A'}</strong> • Phone:{' '}
                  <span className="font-mono">{c.phone || 'N/A'}</span> • Email:{' '}
                  <span>{c.email || 'N/A'}</span>
                </p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#071F35] pt-1">
                  <span>
                    GSTIN: <strong className="font-mono">{c.gstin || 'Not provided'}</strong>
                  </span>
                  <span>
                    Bookings: <strong>{c.bookingsCount}</strong>
                  </span>
                  <span>
                    Quoted Value: <strong>₹{c.totalValueInr.toLocaleString('en-IN')}</strong>
                  </span>
                  <span className="text-emerald-700">
                    Paid: <strong>₹{c.totalPaidInr.toLocaleString('en-IN')}</strong>
                  </span>
                </div>
              </div>

              <div className="w-full lg:w-80 space-y-2 shrink-0">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#4A5568]">
                  Internal Credit / CRM Notes
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={notesDraft[c.id] ?? ''}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    placeholder="Payment terms, preferred trucks, etc."
                    className="flex-1 px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-xs text-[#071F35]"
                  />
                  <button
                    type="button"
                    disabled={savingId === c.id}
                    onClick={() => void handleSaveNotes(c.id)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#071F35] text-white text-xs font-bold hover:bg-[#0B3A66] disabled:opacity-50"
                  >
                    {savingId === c.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Save
                  </button>
                </div>
                {c.email && onComposeEmail && (
                  <button
                    type="button"
                    onClick={() =>
                      onComposeEmail({
                        to: c.email!,
                        name: c.full_name || c.company_name || undefined,
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#071F35]/15 bg-[#F3F0EA] hover:bg-[#E7E1D5] text-xs font-bold text-[#071F35]"
                  >
                    <Mail className="w-3.5 h-3.5" /> Send Branded Email
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

