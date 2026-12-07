import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Zap, ArrowRight, Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import { sendAutomatedForm, getWhatsAppUrl } from '../lib/whatsapp';
import { useToast } from '../lib/useToast';
import { useSEO } from '../lib/useSEO';
import { useBotProtection } from '../lib/botProtection';
import { saveBookingToAccount } from '../lib/leadSync';
import { isIndianMobile, isValidLocation, isValidName } from '../lib/validation';
import { BotCheck } from '../components/BotCheck';
import { FormField, inputClass } from '../components/ui/FormField';
import { FormSuccessCard } from '../components/ui/FormSuccessCard';

export const QuickRequirementPage: React.FC = () => {
  const toast = useToast();
  const bot = useBotProtection();
  const [searchParams] = useSearchParams();

  useSEO({
    title: 'SKT Quick Requirement | Urgent Truck & Freight Dispatch | Shree Krishna Transport Network',
    description:
      'Submit your urgent pickup, drop, weight, material, and special arrangement details in 30 seconds for priority truck dispatch.',
    canonicalPath: '/requirement-request',
  });

  const [formData, setFormData] = useState({
    name: searchParams.get('name') || '',
    phone: searchParams.get('phone') || '',
    pickup: searchParams.get('pickup') || '',
    drop: searchParams.get('drop') || '',
    weight: searchParams.get('weight') || '',
    material: searchParams.get('material') || '',
    comments: searchParams.get('comments') || '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [refId, setRefId] = useState('');
  const [waUrl, setWaUrl] = useState('');

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!isValidName(formData.name)) newErrors.name = 'Please enter your name (min 3 letters)';
    if (!isIndianMobile(formData.phone)) {
      newErrors.phone = 'Enter a valid 10-digit mobile number (starting with 6-9)';
    }
    if (!isValidLocation(formData.pickup)) newErrors.pickup = 'Enter pickup location / city';
    if (!isValidLocation(formData.drop)) newErrors.drop = 'Enter drop location / city';
    if (!formData.weight.trim()) newErrors.weight = 'Enter approximate weight (e.g. 5 Tons or 120 kg)';
    if (formData.material.trim().length < 2) newErrors.material = 'Enter material / goods details';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!validate()) {
      toast.warning('Please fill in the highlighted required fields.', 'Incomplete Details');
      return;
    }

    const botCheck = await bot.verifySubmission();
    if (!botCheck.ok) {
      toast.warning(botCheck.message || 'Verification required.', 'Bot Check');
      return;
    }

    setIsSubmitting(true);

    try {
      const syncResult = await saveBookingToAccount({
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        pickup: formData.pickup.trim(),
        drop: formData.drop.trim(),
        goodsType: formData.material.trim(),
        weight: formData.weight.trim(),
        loadType: 'Urgent / Quick Requirement',
        comments: formData.comments.trim() || undefined,
        source: 'quick_requirement',
        botSignals: bot.getBotSignals(),
      });

      if (!syncResult.ok || !syncResult.referenceId) {
        const msg = syncResult.error || 'Could not save quick requirement. Please retry or call dispatch.';
        setSubmitError(msg);
        toast.error(msg, 'Submission Failed');
        return;
      }

      const confirmedId = syncResult.referenceId;
      setRefId(confirmedId);

      const title = `SHREE KRISHNA TRANSPORT — URGENT SKT REQUIREMENT (${confirmedId})`;
      const payload: Record<string, string> = {
        'Reference ID': confirmedId,
        'Customer Name': formData.name.trim(),
        'Mobile Number': formData.phone.trim(),
        'Pick Up Location': formData.pickup.trim(),
        'Drop Location': formData.drop.trim(),
        Weight: formData.weight.trim(),
        Material: formData.material.trim(),
        'Special Comment / Arrangement': formData.comments.trim() || 'None specified',
      };

      setWaUrl(getWhatsAppUrl(title, payload));
      await sendAutomatedForm(title, payload);
      toast.success(`Requirement ${confirmedId} sent to priority dispatch!`, 'SKT Requirement Received');
      setSubmitted(true);
    } catch (err) {
      console.error('Quick requirement submission error:', err);
      const msg = 'Network error sending requirement. Please tap Call Dispatch or retry.';
      setSubmitError(msg);
      toast.error(msg, 'Dispatch Notice');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setFormData({
      name: '',
      phone: '',
      pickup: '',
      drop: '',
      weight: '',
      material: '',
      comments: '',
    });
    setErrors({});
    setSubmitError('');
    setSubmitted(false);
    setRefId('');
    setWaUrl('');
    bot.resetBotCheck();
  };

  return (
    <div className="min-h-screen bg-[#ECE6DD] py-6 md:py-10 px-4 md:px-12">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-['Manrope'] text-xs font-bold text-[#0B3A66] hover:text-[#071F35] uppercase tracking-wider transition-colors"
          >
            <ArrowLeft size={16} />
            <span>Back to Home</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5B51B]/20 border border-[#F5B51B]/50 text-[#071F35] font-['Space_Mono'] text-[11px] font-bold">
            <Zap size={12} className="text-[#0B3A66]" />
            PRIORITY DISPATCH
          </span>
        </div>

        {submitted ? (
          <FormSuccessCard
            refId={refId}
            title="SKT Requirement Submitted!"
            subtitle={
              <>
                Thank you, <strong className="text-[#1a1f1b]">{formData.name}</strong>. Your priority
                requirement is saved in our dispatch console.
              </>
            }
            summaryTitle="Submitted Requirement Summary"
            summaryFields={[
              { label: 'Pick Up Location', value: formData.pickup },
              { label: 'Drop Location', value: formData.drop },
              { label: 'Weight', value: formData.weight },
              { label: 'Material', value: formData.material },
            ]}
            extraFooter={
              formData.comments ? (
                <div className="pt-2 border-t border-[#e2dad0] text-xs">
                  <span className="text-neutral-500 block text-[10px] uppercase">Special Arrangement</span>
                  <strong className="text-[#1a1f1b]">{formData.comments}</strong>
                </div>
              ) : undefined
            }
            promiseTitle="Fast Priority Response:"
            promiseText="Need an immediate vehicle assignment? Tap below to share directly on WhatsApp or call our dispatch desk."
            waUrl={waUrl}
            resetLabel="Submit Another Requirement"
            onReset={handleReset}
            secondaryLink={{ label: 'Track Status', to: `/track?ref=${encodeURIComponent(refId)}` }}
          />
        ) : (
          <div className="bg-white border border-[#c5beb4] rounded-3xl p-6 sm:p-8 shadow-lg space-y-6">
            <div className="border-b border-[#e2dad0] pb-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B3A66]/10 text-[#0B3A66] font-['Manrope'] text-[10px] font-extrabold uppercase tracking-widest mb-2">
                <span>SKT Requirement</span>
              </div>
              <h1 className="font-['Archivo_Narrow'] text-2xl sm:text-3xl font-bold uppercase text-[#1a1f1b]">
                Quick Transport Requirement
              </h1>
              <p className="font-['Manrope'] text-xs sm:text-sm text-[#4A554C] mt-1">
                Fill in these quick details so our dispatch desk can arrange your truck &amp; share rates early.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  label="Your Name"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Rajesh Sharma"
                  required
                  error={errors.name}
                />
                <FormField
                  label="Mobile Number"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="10-digit mobile number"
                  required
                  error={errors.phone}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  label="Pick Up Location"
                  name="pickup"
                  value={formData.pickup}
                  onChange={handleChange}
                  placeholder="e.g. VKI Area, Jaipur"
                  required
                  error={errors.pickup}
                />
                <FormField
                  label="Drop Location"
                  name="drop"
                  value={formData.drop}
                  onChange={handleChange}
                  placeholder="e.g. Bhiwadi / Delhi"
                  required
                  error={errors.drop}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  label="Weight"
                  name="weight"
                  value={formData.weight}
                  onChange={handleChange}
                  placeholder="e.g. 5 Tons or 120 kg"
                  required
                  error={errors.weight}
                />
                <FormField
                  label="Material"
                  name="material"
                  value={formData.material}
                  onChange={handleChange}
                  placeholder="e.g. Marble, Steel Pipes, Cartons"
                  required
                  error={errors.material}
                />
              </div>

              <FormField label="Special Comment / Arrangement" name="comments">
                <textarea
                  id="comments"
                  name="comments"
                  rows={3}
                  value={formData.comments}
                  onChange={handleChange}
                  placeholder="e.g. Urgent loading today by 5 PM, tarpaulin cover needed, crane/labour arrangement..."
                  className={`${inputClass} resize-y min-h-[84px]`}
                />
              </FormField>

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
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#F5B51B] hover:bg-[#E0A212] disabled:opacity-60 text-[#071F35] font-['Manrope'] font-extrabold text-xs sm:text-sm uppercase tracking-wider py-4 px-6 rounded-full shadow-md hover:shadow-lg transition-all cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Sending to Dispatch...</span>
                  </>
                ) : (
                  <>
                    <span>Submit SKT Requirement</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
