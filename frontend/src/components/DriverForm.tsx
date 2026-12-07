import React, { useState } from 'react';
import { Navigation, ArrowRight, ArrowLeft, AlertCircle, Loader2 } from 'lucide-react';
import { sendAutomatedForm, getWhatsAppUrl } from '../lib/whatsapp';
import { useToast } from '../lib/useToast';
import { useBotProtection } from '../lib/botProtection';
import { saveDriverToAccount } from '../lib/leadSync';
import { useAuth } from '../lib/useAuth';
import {
  isIndianMobile,
  isValidCapacity,
  isValidDrivingLicence,
  isValidLocation,
  isValidName,
  isValidVehicleNumber,
} from '../lib/validation';
import { BotCheck } from './BotCheck';
import { FormField, inputClass } from './ui/FormField';
import { FormSuccessCard } from './ui/FormSuccessCard';

export const DriverForm: React.FC = () => {
  const toast = useToast();
  const bot = useBotProtection();
  const { user } = useAuth();
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    dlNumber: '',
    vehicleNumber: '',
    vehicleType: '',
    customVehicleType: '',
    capacity: '',
    location: '',
    isOwner: true,
    ownerName: '',
    routes: '',
    permitExpiry: '',
    fitnessExpiry: '',
    insuranceExpiry: '',
    pucExpiry: '',
    emergencyContact: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [declared, setDeclared] = useState(false);
  const [refId, setRefId] = useState('');
  const [waUrl, setWaUrl] = useState('');

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validateStep1 = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!isValidName(formData.name)) {
      newErrors.name = 'Enter a valid full name (at least 3 letters)';
    }
    if (!isIndianMobile(formData.phone)) {
      newErrors.phone = 'Enter a valid 10-digit mobile number starting with 6-9';
    }
    if (!isValidDrivingLicence(formData.dlNumber)) {
      newErrors.dlNumber = 'Enter a valid Indian DL Number (e.g. RJ1420210000123)';
    }
    if (!isValidVehicleNumber(formData.vehicleNumber)) {
      newErrors.vehicleNumber = 'Enter a valid Vehicle Registration No. (e.g. RJ14GB1234)';
    }
    if (!formData.vehicleType) {
      newErrors.vehicleType = 'Please select a Vehicle Type';
    }
    if (
      formData.vehicleType === 'Other' &&
      (!formData.customVehicleType || formData.customVehicleType.trim().length < 2)
    ) {
      newErrors.customVehicleType = 'Please specify your custom vehicle type';
    }
    if (!isValidCapacity(formData.capacity)) {
      newErrors.capacity = 'Enter a valid capacity (e.g. 5 Ton or 20 Ton)';
    }
    if (!isValidLocation(formData.location)) {
      newErrors.location = 'Enter a valid current location (e.g. Jaipur)';
    }
    if (!formData.isOwner && !isValidName(formData.ownerName)) {
      newErrors.ownerName = 'Enter a valid owner full name';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep2 = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (formData.emergencyContact && !isIndianMobile(formData.emergencyContact)) {
      newErrors.emergencyContact = 'Enter a valid 10-digit mobile number starting with 6-9';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!validateStep1()) {
      setCurrentStep(1);
      return;
    }
    if (!validateStep2()) return;

    const botCheck = await bot.verifySubmission();
    if (!botCheck.ok) {
      toast.warning(botCheck.message || 'Verification required.', 'Bot Check');
      return;
    }

    setIsSubmitting(true);
    const vehicleTypeFinal =
      formData.vehicleType === 'Other'
        ? formData.customVehicleType || 'Other'
        : formData.vehicleType;

    try {
      const syncResult = await saveDriverToAccount({
        driverName: formData.name,
        phone: formData.phone,
        dlNumber: formData.dlNumber,
        vehicleNumber: formData.vehicleNumber,
        vehicleType: vehicleTypeFinal,
        capacity: formData.capacity,
        currentLocation: formData.location,
        isOwner: formData.isOwner,
        ownerName: formData.ownerName,
        preferredRoutes: formData.routes,
        permitExpiry: formData.permitExpiry || undefined,
        fitnessExpiry: formData.fitnessExpiry || undefined,
        insuranceExpiry: formData.insuranceExpiry || undefined,
        pucExpiry: formData.pucExpiry || undefined,
        emergencyContact: formData.emergencyContact || undefined,
        botSignals: bot.getBotSignals(),
      });

      if (!syncResult.ok || !syncResult.referenceId) {
        const msg = syncResult.error || 'Could not register vehicle right now. Please try again.';
        setSubmitError(msg);
        toast.error(msg, 'Registration Failed');
        return;
      }

      const confirmedId = syncResult.referenceId;
      setRefId(confirmedId);

      const notifyPayload: Record<string, string> = {
        'Reference ID': confirmedId,
        'Full Name': formData.name,
        'Mobile Number': formData.phone,
        'Driving Licence No': formData.dlNumber,
        'Vehicle Number': formData.vehicleNumber.toUpperCase(),
        'Vehicle Type': vehicleTypeFinal,
        Capacity: formData.capacity,
        'Current Location': formData.location,
        'Driver is Owner': formData.isOwner ? 'Yes' : 'No',
        ...(!formData.isOwner && formData.ownerName
          ? { 'Vehicle Owner Name': formData.ownerName }
          : {}),
        ...(formData.routes ? { 'Preferred Routes': formData.routes } : {}),
      };

      const title = `SHREE KRISHNA TRANSPORT — DRIVER REGISTRATION (${confirmedId})`;
      setWaUrl(getWhatsAppUrl(title, notifyPayload));
      await sendAutomatedForm(title, notifyPayload);
      toast.success(`Vehicle ${confirmedId} registered!`, 'Registered Successfully');
      setSubmitted(true);
    } catch (err) {
      console.error('Driver registration error:', err);
      const msg = 'Network error while registering vehicle. Please retry or call dispatch.';
      setSubmitError(msg);
      toast.error(msg, 'Submission Notice');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setFormData({
      name: '',
      phone: '',
      dlNumber: '',
      vehicleNumber: '',
      vehicleType: '',
      customVehicleType: '',
      capacity: '',
      location: '',
      isOwner: true,
      ownerName: '',
      routes: '',
      permitExpiry: '',
      fitnessExpiry: '',
      insuranceExpiry: '',
      pucExpiry: '',
      emergencyContact: '',
    });
    setCurrentStep(1);
    setSubmitted(false);
    setDeclared(false);
    setSubmitError('');
    setRefId('');
    setWaUrl('');
    bot.resetBotCheck();
  };

  if (submitted) {
    return (
      <FormSuccessCard
        refId={refId}
        title="Vehicle Registration Submitted!"
        subtitle={
          <>
            Thank you, <strong className="text-[#1a1f1b]">{formData.name}</strong>. Your vehicle
            is logged in our fleet directory and ready for KYC verification.
          </>
        }
        summaryTitle="Registration Summary"
        summaryFields={[
          { label: 'Vehicle No', value: formData.vehicleNumber.toUpperCase(), mono: true },
          {
            label: 'Vehicle Type',
            value: `${formData.vehicleType === 'Other' ? formData.customVehicleType : formData.vehicleType} (${formData.capacity})`,
          },
          { label: 'Base Location', value: formData.location },
          { label: 'Mobile Number', value: formData.phone, mono: true },
        ]}
        promiseTitle="Onboarding Desk:"
        promiseText={
          <>
            Upload your RC, DL &amp; Insurance documents in your{' '}
            <span className="font-bold">Driver Portal</span> for instant verified status and
            priority return loads on <span className="font-['Space_Mono'] font-bold">{formData.phone}</span>.
          </>
        }
        waUrl={waUrl}
        resetLabel="Register Another Vehicle"
        onReset={handleReset}
        secondaryLink={{ label: user ? 'Upload KYC Docs' : 'Sign In to Upload KYC', to: user ? '/dashboard' : '/login' }}
      />
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 rounded-lg bg-[#EBF2F9] flex items-center justify-center text-[#0B3A66]">
          <Navigation size={18} />
        </div>
        <p className="font-['Manrope'] text-[10px] font-bold text-[#6b786d] uppercase tracking-widest">
          Truck Owner / Driver
        </p>
      </div>
      <h2 className="font-['Archivo_Narrow'] text-2xl md:text-3xl font-bold mb-4 uppercase text-[#1a1f1b]">
        Register Vehicle
      </h2>

      {/* 2-Step Progress Tabs */}
      <div className="flex items-center gap-3 mb-6 bg-[#f4f0ea] p-1.5 rounded-xl border border-[#e2dad0]">
        <button
          type="button"
          onClick={() => setCurrentStep(1)}
          className={`flex-1 py-2 px-3 rounded-lg font-['Manrope'] text-xs font-extrabold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
            currentStep === 1
              ? 'bg-[#0B3A66] text-white shadow-sm'
              : 'text-[#5a665c] hover:text-[#1a1f1b]'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center font-bold ${
              currentStep === 1 ? 'bg-white text-[#0B3A66]' : 'bg-[#e2dad0] text-[#5a665c]'
            }`}
          >
            1
          </span>
          <span>1. Driver &amp; Vehicle Essentials</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (validateStep1()) setCurrentStep(2);
          }}
          className={`flex-1 py-2 px-3 rounded-lg font-['Manrope'] text-xs font-extrabold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
            currentStep === 2
              ? 'bg-[#0B3A66] text-white shadow-sm'
              : 'text-[#5a665c] hover:text-[#1a1f1b]'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center font-bold ${
              currentStep === 2 ? 'bg-white text-[#0B3A66]' : 'bg-[#e2dad0] text-[#5a665c]'
            }`}
          >
            2
          </span>
          <span>2. Routes &amp; Compliance (Optional)</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {currentStep === 1 && (
          <div className="space-y-4 animate-fadeIn">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label="Full Name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="DRIVER / OWNER NAME"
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
                placeholder="10-DIGIT WHATSAPP NO."
                required
                error={errors.phone}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label="Driving Licence Number"
                name="dlNumber"
                value={formData.dlNumber}
                onChange={handleChange}
                placeholder="E.G., RJ1420210000123"
                required
                error={errors.dlNumber}
              />
              <FormField
                label="Vehicle Number"
                name="vehicleNumber"
                value={formData.vehicleNumber}
                onChange={handleChange}
                placeholder="E.G., RJ14GB1234"
                required
                error={errors.vehicleNumber}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Vehicle Type" name="vehicleType" required error={errors.vehicleType}>
                <select
                  id="vehicleType"
                  name="vehicleType"
                  value={formData.vehicleType}
                  onChange={handleChange}
                  required
                  className={`${inputClass} ${errors.vehicleType ? 'border-red-500 bg-red-50/40' : ''}`}
                >
                  <option value="">SELECT VEHICLE TYPE</option>
                  <option value="Mini Truck / Pickup">Mini Truck / Pickup</option>
                  <option value="Tata 407 / 14 ft">Tata 407 / 14 ft</option>
                  <option value="17–20 ft Container">17–20 ft Container</option>
                  <option value="22–24 ft Container">22–24 ft Container</option>
                  <option value="32 ft MXL / Multi-Axle">32 ft MXL / Multi-Axle</option>
                  <option value="Open Body Trailer">Open Body Trailer</option>
                  <option value="Tanker / Tipper">Tanker / Tipper</option>
                  <option value="Other">Other (Specify below)</option>
                </select>
              </FormField>

              <FormField
                label="Capacity (in Tons)"
                name="capacity"
                value={formData.capacity}
                onChange={handleChange}
                placeholder="E.G., 5 TON / 20 TON"
                required
                error={errors.capacity}
              />
            </div>

            {formData.vehicleType === 'Other' && (
              <FormField
                label="Specify Vehicle Type"
                name="customVehicleType"
                value={formData.customVehicleType}
                onChange={handleChange}
                placeholder="ENTER YOUR VEHICLE TYPE"
                required
                error={errors.customVehicleType}
              />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label="Current Location"
                name="location"
                value={formData.location}
                onChange={handleChange}
                placeholder="E.G., JAIPUR, KOTA"
                required
                error={errors.location}
              />

              <div className="flex flex-col justify-end">
                <label className="flex items-center gap-2 text-xs font-['Manrope'] font-bold text-[#3d4a3f] cursor-pointer py-3">
                  <input
                    type="checkbox"
                    name="isOwner"
                    checked={formData.isOwner}
                    onChange={handleChange}
                    className="w-4 h-4 rounded text-[#0B3A66] focus:ring-[#0B3A66]"
                  />
                  <span>I am the owner of this vehicle</span>
                </label>
              </div>
            </div>

            {!formData.isOwner && (
              <FormField
                label="Vehicle Owner Name"
                name="ownerName"
                value={formData.ownerName}
                onChange={handleChange}
                placeholder="OWNER FULL NAME"
                required
                error={errors.ownerName}
              />
            )}

            <button
              type="button"
              onClick={() => {
                if (validateStep1()) setCurrentStep(2);
              }}
              className="btn-brand w-full justify-center py-4 text-sm mt-4 uppercase tracking-wider"
            >
              <span>Next: Routes &amp; Documents (Optional)</span>
              <ArrowRight size={16} />
            </button>
          </div>
        )}

        {currentStep === 2 && (
          <div className="space-y-4 animate-fadeIn">
            <FormField
              label="Preferred Routes (Optional)"
              name="routes"
              value={formData.routes}
              onChange={handleChange}
              placeholder="E.G., JAIPUR–DELHI, ALL INDIA"
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label="Permit Valid Until (Optional)"
                name="permitExpiry"
                type="date"
                value={formData.permitExpiry}
                onChange={handleChange}
              />
              <FormField
                label="Fitness Valid Until (Optional)"
                name="fitnessExpiry"
                type="date"
                value={formData.fitnessExpiry}
                onChange={handleChange}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label="Insurance Valid Until (Optional)"
                name="insuranceExpiry"
                type="date"
                value={formData.insuranceExpiry}
                onChange={handleChange}
              />
              <FormField
                label="PUC Valid Until (Optional)"
                name="pucExpiry"
                type="date"
                value={formData.pucExpiry}
                onChange={handleChange}
              />
            </div>

            <FormField
              label="Emergency Contact Number (Optional)"
              name="emergencyContact"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={formData.emergencyContact}
              onChange={handleChange}
              placeholder="EMERGENCY MOBILE NO."
              error={errors.emergencyContact}
            />

            <label className="flex items-start gap-3 p-4 rounded-xl border border-[#e2dad0] bg-[#f9f6f2] cursor-pointer hover:border-[#0B3A66] transition-colors">
              <input
                type="checkbox"
                checked={declared}
                onChange={(e) => setDeclared(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-[#0B3A66] focus:ring-[#0B3A66] shrink-0"
              />
              <span className="font-['Manrope'] text-xs text-[#3d4a3f] leading-relaxed">
                I declare that: I am the owner or authorized operator of this vehicle; my RC, Insurance, Permit, Fitness and Driving Licence are valid. I agree to the{' '}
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

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg border-2 border-[#d0c8be] hover:border-[#1a1f1b] font-['Manrope'] font-bold text-xs uppercase tracking-wider text-[#3d4a3f] transition-all cursor-pointer"
              >
                <ArrowLeft size={16} />
                <span>Back to Step 1</span>
              </button>

              <button
                type="submit"
                disabled={!declared || isSubmitting}
                className="btn-brand flex-1 justify-center py-4 text-sm uppercase tracking-wider disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Navigation size={16} />}
                <span>{isSubmitting ? 'Submitting...' : 'Submit Vehicle Registration'}</span>
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
