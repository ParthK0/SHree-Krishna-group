import React, { useState } from 'react';
import { Loader2, Mail, Send, Sparkles, X } from 'lucide-react';
import { apiPost } from '../../lib/apiClient';
import { useToast } from '../../lib/useToast';

export interface EmailTarget {
  to: string;
  name?: string;
  referenceId?: string;
}

interface AdminEmailModalProps {
  target: EmailTarget | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const AdminEmailModal: React.FC<AdminEmailModalProps> = ({
  target,
  onClose,
  onSuccess,
}) => {
  const toast = useToast();
  const [to, setTo] = useState(target?.to || '');
  const [referenceId, setReferenceId] = useState(target?.referenceId || '');
  const [subject, setSubject] = useState(
    target?.referenceId
      ? `Update Regarding Booking ${target.referenceId}`
      : 'Update from Shree Krishna Transport Network'
  );
  const [message, setMessage] = useState(
    target?.name
      ? `Dear ${target.name},\n\n`
      : 'Dear Partner,\n\n'
  );
  const [ctaLabel, setCtaLabel] = useState(target?.referenceId ? 'View Booking Details' : 'Open Account Portal');
  const [ctaUrl, setCtaUrl] = useState('/dashboard');
  const [sending, setSending] = useState(false);

  if (!target) return null;

  const applyPreset = (preset: 'confirmed' | 'payment' | 'welcome' | 'notice') => {
    const greeting = target.name ? `Dear ${target.name},` : 'Dear Partner,';
    const refText = referenceId.trim() ? ` (${referenceId.trim()})` : '';
    if (preset === 'confirmed') {
      setSubject(`Booking Confirmed${refText} | Shree Krishna Transport`);
      setMessage(
        `${greeting}\n\nYour truck requirement${refText} is confirmed with Shree Krishna Transport Network. Our Jaipur dispatch team is finalizing your vehicle & driver details and will share the Lorry Receipt (LR) shortly.`
      );
      setCtaLabel('Track Shipment');
      setCtaUrl(referenceId.trim() ? `/track?ref=${encodeURIComponent(referenceId.trim())}` : '/dashboard');
    } else if (preset === 'payment') {
      setSubject(`Advance Payment Reminder${refText} | Shree Krishna Transport`);
      setMessage(
        `${greeting}\n\nTo confirm truck placement for your shipment${refText}, please complete the token advance payment from your Account Dashboard or share your UPI/NEFT UTR number on +91 97848 00833.`
      );
      setCtaLabel('Pay / View Invoice');
      setCtaUrl('/dashboard');
    } else if (preset === 'welcome') {
      setSubject('Welcome to Shree Krishna Transport Network');
      setMessage(
        `${greeting}\n\nWelcome aboard! Your account is ready across 53+ Pan-India freight corridors. Book FTL/PTL loads, track LR milestones live, and download GST invoices anytime from your Dashboard.`
      );
      setCtaLabel('Book a Truck');
      setCtaUrl('/book-truck');
    } else {
      setSubject('Important Dispatch Update | Shree Krishna Transport');
      setMessage(`${greeting}\n\n`);
      setCtaLabel('Open Dashboard');
      setCtaUrl('/dashboard');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    const res = await apiPost('/api/account/admin/send-email', {
      to: to.trim(),
      subject: subject.trim(),
      message: message.trim(),
      referenceId: referenceId.trim() || undefined,
      ctaLabel: ctaLabel.trim() || undefined,
      ctaUrl: ctaUrl.trim() || undefined,
    });
    setSending(false);

    if (!res.ok) {
      toast.error('Email failed', res.message || 'Could not send custom branded email.');
      return;
    }

    toast.success('Email delivered', `Branded email sent to ${to.trim()}.`);
    onSuccess?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071F35]/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full max-h-[92dvh] overflow-y-auto border border-[#071F35]/15 shadow-2xl">
        <div className="sticky top-0 z-10 bg-[#071F35] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F5B51B] text-[#071F35] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-['Syne'] text-base sm:text-lg font-extrabold truncate">
                Send Branded Email
              </h3>
              <p className="text-[11px] text-[#85B7EB] truncate">
                Includes Shree Krishna Transport logo &amp; GSTIN footer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close email composer"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSend} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#4A5568]">
              <Sparkles className="w-3 h-3 text-[#F5B51B]" /> Quick Templates
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'confirmed' as const, label: 'Booking Confirmed' },
                { id: 'payment' as const, label: 'Payment Reminder' },
                { id: 'welcome' as const, label: 'Welcome Email' },
                { id: 'notice' as const, label: 'Blank Notice' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyPreset(t.id)}
                  className="px-2.5 py-1 rounded-full bg-[#F3F0EA] hover:bg-[#E7E1D5] text-[#071F35] text-[11px] font-bold border border-[#071F35]/10"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Recipient Email *
              </label>
              <input
                type="email"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="customer@company.com"
                className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-base sm:text-sm text-[#071F35]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Reference ID (Optional)
              </label>
              <input
                type="text"
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value.toUpperCase())}
                placeholder="SKT-BK-..."
                className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-base sm:text-sm font-mono text-[#071F35]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
              Subject *
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-base sm:text-sm text-[#071F35]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
              Message Body *
            </label>
            <textarea
              rows={5}
              required
              minLength={10}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your personalized message..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-base sm:text-sm text-[#071F35]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Button Text
              </label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-xs text-[#071F35]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                Button Path / URL
              </label>
              <input
                type="text"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="/dashboard"
                className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-xs font-mono text-[#071F35]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#071F35]/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full border border-[#071F35]/20 text-xs font-bold text-[#071F35]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#F5B51B] hover:bg-[#e5a610] text-[#071F35] text-xs font-extrabold disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{sending ? 'Sending...' : 'Send Branded Email'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

