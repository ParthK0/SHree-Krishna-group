import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Zap,
  MapPin,
  Scale,
  Package,
  MessageSquareText,
  User,
  Phone,
  ArrowRight,
  CheckCircle2,
  Loader2,
  PhoneCall,
  MessageCircle,
  AlertCircle,
  Clock,
  ArrowLeft,
} from 'lucide-react';
import { sendAutomatedForm, getWhatsAppUrl, PHONE_DISPLAY } from '../lib/whatsapp';
import { PHONE_NUMBER } from '../lib/constants';
import { useToast } from '../lib/useToast';
import { useMetaSEO } from '../lib/useMetaSEO';
import { useBotProtection } from '../lib/botProtection';
import { BotCheck } from '../components/BotCheck';

const inputClass = 'sk-input';
const labelClass =
  "block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1.5";

const validatePhone = (phone: string) => /^[6-9]\d{9}$/.test(phone.trim());

export const QuickRequirementPage: React.FC = () => {
  const toast = useToast();
  const bot = useBotProtection();
  const [searchParams] = useSearchParams();

  useMetaSEO({
    title: 'SKT Quick Requirement | Urgent Truck & Freight Dispatch | Shree Krishna Transport Network',
    description:
      'Submit your urgent pickup, drop, weight, material, and special arrangement details in 30 seconds for priority truck dispatch.',
    canonicalPath: '/requirment-request',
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [refId, setRefId] = useState('');
  const [waUrl, setWaUrl] = useState('');

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (formData.name.trim().length < 2) {
      newErrors.name = 'Please enter your name';
    }
    if (!validatePhone(formData.phone)) {
      newErrors.phone = 'Enter a valid 10-digit mobile number (starting with 6-9)';
    }
    if (formData.pickup.trim().length < 2) {
      newErrors.pickup = 'Enter pickup location / city';
    }
    if (formData.drop.trim().length < 2) {
      newErrors.drop = 'Enter drop location / city';
    }
    if (!formData.weight.trim()) {
      newErrors.weight = 'Enter approximate weight (e.g. 5 Tons or 120 kg)';
    }
    if (formData.material.trim().length < 2) {
      newErrors.material = 'Enter material / goods details';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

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

    const generatedRefId =
      searchParams.get('ref') || 'SKT-REQ-' + Math.floor(10000 + Math.random() * 90000);
    setRefId(generatedRefId);

    const title = 'SHREE KRISHNA TRANSPORT — URGENT SKT REQUIREMENT';
    const payload: Record<string, string> = {
      'Reference ID': generatedRefId,
      'Customer Name': formData.name.trim(),
      'Mobile Number': formData.phone.trim(),
      'Pick Up Location': formData.pickup.trim(),
      'Drop Location': formData.drop.trim(),
      Weight: formData.weight.trim(),
      Material: formData.material.trim(),
      'Special Comment / Arrangement': formData.comments.trim() || 'None specified',
    };

    setWaUrl(getWhatsAppUrl(title, payload));

    try {
      const res = await sendAutomatedForm(title, payload);
      if (res.waUrl) setWaUrl(res.waUrl);

      if (res.success) {
        toast.success('Requirement sent to dispatch! We will contact you shortly.', 'SKT Requirement Received');
      } else {
        toast.warning(
          'Requirement logged! Tap "Send on WhatsApp" below for instant confirmation.',
          'Submitted'
        );
      }
    } catch (err) {
      console.error('Quick requirement submission error:', err);
      toast.error(
        'Could not send automatically. Please tap WhatsApp or Call Dispatch below.',
        'Dispatch Notice'
      );
    } finally {
      setIsSubmitting(false);
      setSubmitted(true);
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
    setSubmitted(false);
    setRefId('');
    setWaUrl('');
    bot.resetBotCheck();
  };

  return (
    <div className="min-h-screen bg-[#ECE6DD] py-6 md:py-10 px-4 md:px-12">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Top Back Link */}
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
          <div className="bg-white border border-[#c5beb4] rounded-3xl p-6 sm:p-10 shadow-lg text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-[#EBF5EE] border border-[#0F6A37]/30 flex items-center justify-center text-[#0F6A37] mx-auto">
              <CheckCircle2 size={36} />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#0B3A66]/10 border border-[#0B3A66]/30 text-[#0B3A66] font-['Space_Mono'] text-xs font-bold">
                <span>Ref ID: {refId}</span>
              </div>
              <h1 className="font-['Archivo_Narrow'] text-2xl sm:text-3xl font-bold uppercase text-[#1a1f1b]">
                SKT Requirement Submitted!
              </h1>
              <p className="font-['Manrope'] text-xs sm:text-sm text-[#4A554C] max-w-md mx-auto">
                Thank you, <strong className="text-[#1a1f1b]">{formData.name}</strong>. Our dispatch team has received your requirement and is arranging a vehicle on priority.
              </p>
            </div>

            {/* Summary */}
            <div className="bg-[#f9f6f2] border border-[#e2dad0] rounded-2xl p-5 text-left space-y-3 font-['Manrope'] text-xs text-[#3d4a3f]">
              <div className="font-['Archivo_Narrow'] text-xs font-bold text-[#1a1f1b] uppercase tracking-wider border-b border-[#e2dad0] pb-2">
                Submitted Requirement Summary
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-neutral-500 block text-[10px] uppercase">Pick Up Location</span>
                  <strong className="text-[#1a1f1b]">{formData.pickup}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px] uppercase">Drop Location</span>
                  <strong className="text-[#1a1f1b]">{formData.drop}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px] uppercase">Weight</span>
                  <strong className="text-[#1a1f1b]">{formData.weight}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px] uppercase">Material</span>
                  <strong className="text-[#1a1f1b]">{formData.material}</strong>
                </div>
                {formData.comments && (
                  <div className="sm:col-span-2">
                    <span className="text-neutral-500 block text-[10px] uppercase">
                      Special Comment / Arrangement
                    </span>
                    <strong className="text-[#1a1f1b]">{formData.comments}</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-[#EBF2F9] border border-[#0B3A66]/30 rounded-2xl p-4 flex items-center gap-3 text-left">
              <Clock size={22} className="text-[#0B3A66] shrink-0" />
              <p className="font-['Manrope'] text-xs text-[#071F35] leading-snug">
                <strong>Fast Priority Response:</strong> Need an immediate update? Tap below to send this requirement directly on WhatsApp or call our dispatch desk.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-[#0F6A37] hover:bg-[#0b522a] text-white font-['Manrope'] font-bold text-xs uppercase tracking-wider px-6 py-3.5 rounded-full shadow-md transition-all"
                >
                  <MessageCircle size={16} />
                  <span>Send on WhatsApp</span>
                </a>
              )}
              <a
                href={`tel:+91${PHONE_NUMBER}`}
                className="inline-flex items-center justify-center gap-2 bg-[#0B3A66] hover:bg-[#071F35] text-white font-['Manrope'] font-bold text-xs uppercase tracking-wider px-6 py-3.5 rounded-full shadow-md transition-all"
              >
                <PhoneCall size={16} />
                <span>Call {PHONE_DISPLAY}</span>
              </a>
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-['Manrope'] font-bold text-[#0B3A66] hover:underline cursor-pointer pt-2"
            >
              + Submit Another Requirement
            </button>
          </div>
        ) : (
          <div className="bg-white border border-[#c5beb4] rounded-3xl p-6 sm:p-8 shadow-lg space-y-6">
            {/* Header */}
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

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Contact Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="req-name" className={labelClass}>
                    <span className="inline-flex items-center gap-1">
                      <User size={11} /> Your Name <span className="text-[#0B3A66]">*</span>
                    </span>
                  </label>
                  <input
                    id="req-name"
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g. Rajesh Sharma"
                    required
                    className={`${inputClass} ${errors.name ? 'border-red-500 bg-red-50/40' : ''}`}
                  />
                  {errors.name && (
                    <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>{errors.name}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="req-phone" className={labelClass}>
                    <span className="inline-flex items-center gap-1">
                      <Phone size={11} /> Mobile Number <span className="text-[#0B3A66]">*</span>
                    </span>
                  </label>
                  <input
                    id="req-phone"
                    type="tel"
                    name="phone"
                    inputMode="numeric"
                    maxLength={10}
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="10-digit mobile number"
                    required
                    className={`${inputClass} ${errors.phone ? 'border-red-500 bg-red-50/40' : ''}`}
                  />
                  {errors.phone && (
                    <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>{errors.phone}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Pick Up & Drop */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="req-pickup" className={labelClass}>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={11} /> Pick Up Location <span className="text-[#0B3A66]">*</span>
                    </span>
                  </label>
                  <input
                    id="req-pickup"
                    type="text"
                    name="pickup"
                    value={formData.pickup}
                    onChange={handleChange}
                    placeholder="e.g. VKI Area, Jaipur"
                    required
                    className={`${inputClass} ${errors.pickup ? 'border-red-500 bg-red-50/40' : ''}`}
                  />
                  {errors.pickup && (
                    <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>{errors.pickup}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="req-drop" className={labelClass}>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={11} /> Drop Location <span className="text-[#0B3A66]">*</span>
                    </span>
                  </label>
                  <input
                    id="req-drop"
                    type="text"
                    name="drop"
                    value={formData.drop}
                    onChange={handleChange}
                    placeholder="e.g. Bhiwadi / Delhi"
                    required
                    className={`${inputClass} ${errors.drop ? 'border-red-500 bg-red-50/40' : ''}`}
                  />
                  {errors.drop && (
                    <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>{errors.drop}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Weight & Material */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="req-weight" className={labelClass}>
                    <span className="inline-flex items-center gap-1">
                      <Scale size={11} /> Weight <span className="text-[#0B3A66]">*</span>
                    </span>
                  </label>
                  <input
                    id="req-weight"
                    type="text"
                    name="weight"
                    value={formData.weight}
                    onChange={handleChange}
                    placeholder="e.g. 5 Tons or 120 kg"
                    required
                    className={`${inputClass} ${errors.weight ? 'border-red-500 bg-red-50/40' : ''}`}
                  />
                  {errors.weight && (
                    <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>{errors.weight}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="req-material" className={labelClass}>
                    <span className="inline-flex items-center gap-1">
                      <Package size={11} /> Material <span className="text-[#0B3A66]">*</span>
                    </span>
                  </label>
                  <input
                    id="req-material"
                    type="text"
                    name="material"
                    value={formData.material}
                    onChange={handleChange}
                    placeholder="e.g. Marble, Steel Pipes, Cartons"
                    required
                    className={`${inputClass} ${errors.material ? 'border-red-500 bg-red-50/40' : ''}`}
                  />
                  {errors.material && (
                    <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>{errors.material}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Special Comment / Arrangement */}
              <div>
                <label htmlFor="req-comments" className={labelClass}>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquareText size={11} /> Special Comment / Arrangement
                  </span>
                </label>
                <textarea
                  id="req-comments"
                  name="comments"
                  rows={3}
                  value={formData.comments}
                  onChange={handleChange}
                  placeholder="e.g. Urgent loading today by 5 PM, tarpaulin cover needed, crane/labour arrangement, open/container truck..."
                  className={`${inputClass} resize-y min-h-[84px]`}
                />
              </div>

              {/* Bot Check (Honeypot + Turnstile) */}
              <BotCheck
                honeypot={bot.honeypot}
                onHoneypotChange={bot.setHoneypot}
                onTokenChange={bot.setTurnstileToken}
                error={bot.botError}
              />

              {/* Submit Button */}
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
