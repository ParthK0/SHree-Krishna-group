import React, { useState } from 'react';
import { MessageSquare, Loader2, AlertCircle, Send } from 'lucide-react';
import { sendAutomatedForm, getWhatsAppUrl } from '../lib/whatsapp';
import { useToast } from '../lib/useToast';
import { useBotProtection } from '../lib/botProtection';
import { saveEnquiryToAccount } from '../lib/leadSync';
import { isIndianMobile, isValidEmail, isValidName } from '../lib/validation';
import { PHONE_DISPLAY } from '../lib/constants';
import { BotCheck } from './BotCheck';
import { FormField, inputClass, labelClass } from './ui/FormField';
import { FormSuccessCard } from './ui/FormSuccessCard';

type LoadingStep = 'idle' | 'preparing' | 'done';

const ENQUIRY_TYPES = [
  'General Enquiry',
  'Book a Parcel / Courier (0–150 kg)',
  'Bulk & Corporate Booking',
  'Route/Service Availability',
  'Vendor/Partnership',
  'Feedback or Complaint',
  'Media & Press',
  'Other',
];

export const EnquiryForm: React.FC = () => {
  const toast = useToast();
  const bot = useBotProtection();
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    phone: '',
    email: '',
    enquiryType: 'General Enquiry',
    message: '',
    preferredContact: 'WhatsApp',
    consent: false,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [loadingStep, setLoadingStep] = useState<LoadingStep>('idle');
  const [refId, setRefId] = useState('');
  const [waUrl, setWaUrl] = useState('');

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!isValidName(formData.name)) {
      newErrors.name = 'Please enter a valid full name (at least 3 letters)';
    }
    if (!isIndianMobile(formData.phone)) {
      newErrors.phone = 'Please enter a valid 10-digit mobile number starting with 6-9';
    }
    if (formData.email && !isValidEmail(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }
    if (!formData.message.trim() || formData.message.trim().length < 10) {
      newErrors.message = 'Please describe your enquiry details (at least 10 characters)';
    }
    if (!formData.consent) {
      newErrors.consent = 'You must agree to the consent terms before submitting';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate()) return;

    const botCheck = await bot.verifySubmission();
    if (!botCheck.ok) {
      toast.warning(botCheck.message || 'Verification required.', 'Bot Check');
      return;
    }

    setLoadingStep('preparing');

    try {
      const syncResult = await saveEnquiryToAccount({
        name: formData.name,
        company: formData.company,
        phone: formData.phone,
        email: formData.email,
        enquiryType: formData.enquiryType,
        preferredContact: formData.preferredContact,
        message: formData.message,
        botSignals: bot.getBotSignals(),
      });

      if (!syncResult.ok || !syncResult.referenceId) {
        const msg = syncResult.error || 'Unable to submit enquiry right now. Please retry.';
        setSubmitError(msg);
        setLoadingStep('idle');
        toast.error(msg, 'Submission Failed');
        return;
      }

      const confirmedId = syncResult.referenceId;
      setRefId(confirmedId);

      const notifyPayload: Record<string, string> = {
        'Reference ID': confirmedId,
        'Full Name': formData.name,
        'Company/Organization': formData.company || 'Individual / Not Provided',
        'Phone / WhatsApp': formData.phone,
        Email: formData.email || 'N/A',
        'Enquiry Type': formData.enquiryType,
        'Preferred Contact Method': formData.preferredContact,
        'Message Details': formData.message,
      };

      const title = `SHREE KRISHNA TRANSPORT — GENERAL ENQUIRY (${confirmedId})`;
      setWaUrl(getWhatsAppUrl(title, notifyPayload));
      await sendAutomatedForm(title, notifyPayload);
      toast.success(`Enquiry ${confirmedId} received!`, 'Enquiry Submitted');
      setLoadingStep('done');
    } catch (err) {
      console.error('Enquiry dispatch error:', err);
      const msg = 'Unable to send enquiry automatically. Please call or WhatsApp dispatch.';
      setSubmitError(msg);
      setLoadingStep('idle');
      toast.error(msg, 'Submission Notice');
    }
  };

  const handleReset = () => {
    setFormData({
      name: '',
      company: '',
      phone: '',
      email: '',
      enquiryType: 'General Enquiry',
      message: '',
      preferredContact: 'WhatsApp',
      consent: false,
    });
    setErrors({});
    setSubmitError('');
    setLoadingStep('idle');
    setRefId('');
    setWaUrl('');
    bot.resetBotCheck();
  };

  if (loadingStep === 'done') {
    return (
      <div className="w-full max-w-4xl mx-auto">
        <FormSuccessCard
          refId={refId}
          title="Enquiry Submitted Successfully!"
          subtitle={
            <>
              Thank you, <strong className="text-[#1a1f1b]">{formData.name}</strong>. Your enquiry
              has been logged and routed to our support desk.
            </>
          }
          summaryTitle="Enquiry Details Summary"
          summaryFields={[
            { label: 'Category', value: formData.enquiryType },
            { label: 'Preferred Contact', value: formData.preferredContact },
            { label: 'Mobile Number', value: formData.phone, mono: true },
            { label: 'Email', value: formData.email || 'N/A' },
          ]}
          promiseTitle="1-Hour Response:"
          promiseText={
            <>
              Our dispatch desk reviews every enquiry and reaches out via{' '}
              <strong>{formData.preferredContact}</strong> within 60 minutes. Urgent helpline:{' '}
              <span className="font-['Space_Mono'] font-bold">{PHONE_DISPLAY}</span>.
            </>
          }
          waUrl={waUrl}
          resetLabel="Submit Another Enquiry"
          onReset={handleReset}
        />
      </div>
    );
  }

  const isLoading = loadingStep === 'preparing';

  return (
    <div className="w-full max-w-4xl mx-auto bg-white border border-[#c5beB4] rounded-2xl p-6 sm:p-10 shadow-lg">
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 rounded-lg bg-[#EBF2F9] flex items-center justify-center text-[#0B3A66]">
          <MessageSquare size={18} />
        </div>
        <p className="font-['Manrope'] text-[10px] font-bold text-[#6b786d] uppercase tracking-widest">
          Get In Touch
        </p>
      </div>

      <h2 className="font-['Archivo_Narrow'] text-2xl md:text-3xl font-bold mb-2 uppercase text-[#1a1f1b]">
        General Enquiry &amp; Support
      </h2>
      <p className="font-['Manrope'] text-xs md:text-sm text-[#4A554C] mb-8">
        Have a question about routes, corporate load specs, partnerships, or billing? Fill out the form below for an immediate response.
      </p>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <FormField
            label="Full Name"
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="E.G. RAMESH SHARMA"
            required
            error={errors.name}
          />
          <FormField
            label="Company / Organization"
            name="company"
            value={formData.company}
            onChange={handleChange}
            placeholder="E.G. SHREE KRISHNA TRADERS"
            hint="(optional — signals B2B vs individual)"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <FormField
            label="Phone / WhatsApp Number"
            name="phone"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={formData.phone}
            onChange={handleChange}
            placeholder="10-DIGIT MOBILE NUMBER"
            required
            error={errors.phone}
          />
          <FormField
            label="Email Address"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="NAME@COMPANY.COM"
            hint="(optional)"
            error={errors.email}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <FormField label="Enquiry Type" name="enquiryType" required>
            <select
              id="enquiryType"
              name="enquiryType"
              value={formData.enquiryType}
              onChange={handleChange}
              className={inputClass}
            >
              {ENQUIRY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </FormField>

          <div>
            <label className={labelClass}>Preferred Contact Method</label>
            <div className="grid grid-cols-3 gap-2 mt-1">
              {['WhatsApp', 'Call', 'Email'].map((method) => (
                <label
                  key={method}
                  className={`flex items-center justify-center gap-1.5 p-2.5 rounded-lg border text-xs font-['Manrope'] font-bold cursor-pointer transition-all ${
                    formData.preferredContact === method
                      ? 'border-[#0B3A66] bg-[#EBF2F9] text-[#0B3A66]'
                      : 'border-[#C5BEB4] bg-[#F7F5F0] text-[#4A554C] hover:bg-[#e2dad0]'
                  }`}
                >
                  <input
                    type="radio"
                    name="preferredContact"
                    value={method}
                    checked={formData.preferredContact === method}
                    onChange={handleChange}
                    className="sr-only"
                  />
                  <span>{method}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <FormField label="Message / Details" name="message" required error={errors.message}>
          <textarea
            id="message"
            name="message"
            rows={4}
            value={formData.message}
            onChange={handleChange}
            placeholder="PLEASE SHARE SPECIFIC DETAILS REGARDING YOUR FREIGHT REQUIREMENT, ROUTE, TENDER SPECS, OR QUESTIONS..."
            className={`${inputClass} font-['Manrope'] ${errors.message ? 'border-red-500 bg-red-50/40' : ''}`}
          />
        </FormField>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
          <div className="rounded-lg border border-[#C5BEB4] bg-[#F7F5F0] px-3.5 py-2.5 text-xs font-['Manrope'] text-[#4A554C] flex items-center">
            <span>
              Have tender PDFs, packing lists, or rate sheets? Submit this enquiry first, then share documents directly on our WhatsApp desk.
            </span>
          </div>

          <div className="flex flex-col justify-end">
            <label className="flex items-start gap-2.5 cursor-pointer p-3 rounded-xl border border-[#e2dad0] bg-[#f9f6f2] hover:border-[#0B3A66] transition-colors">
              <input
                type="checkbox"
                name="consent"
                checked={formData.consent}
                onChange={handleChange}
                className="mt-0.5 rounded border-[#C5BEB4] text-[#0B3A66] focus:ring-[#0B3A66] h-4 w-4 shrink-0"
              />
              <span className="font-['Manrope'] text-xs text-[#3d4a3f] leading-relaxed">
                I confirm that the information provided is accurate and agree to the{' '}
                <a href="/terms-and-conditions" target="_blank" rel="noopener noreferrer" className="text-[#0B3A66] underline font-bold">
                  Terms &amp; Conditions
                </a>{' '}
                and{' '}
                <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="text-[#0B3A66] underline font-bold">
                  Privacy Policy
                </a>
                .
              </span>
            </label>
            {errors.consent && (
              <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
                <AlertCircle size={12} className="shrink-0" />
                <span>{errors.consent}</span>
              </p>
            )}
          </div>
        </div>

        <BotCheck
          honeypot={bot.honeypot}
          onHoneypotChange={bot.setHoneypot}
          onTokenChange={bot.setTurnstileToken}
          error={bot.botError}
          resetKey={bot.resetNonce}
        />

        {submitError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-['Manrope'] text-red-800 flex items-start gap-2">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" />
            <span>{submitError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="btn-brand w-full justify-center py-4 text-sm uppercase tracking-wider disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {isLoading ? <Loader2 size={16} className="spinner" /> : <Send size={16} />}
          {isLoading ? 'Sending Enquiry...' : 'Submit General Enquiry'}
        </button>

        <p className="font-['Inter'] text-xs text-[#6b786d] text-center">
          Guaranteed response within 1 hour. Saved directly to our operations desk.
        </p>
      </form>
    </div>
  );
};
