import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Truck,
  Loader2,
  ArrowRight,
  Package,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  AlertCircle,
  Bookmark,
} from 'lucide-react';
import { sendAutomatedForm, getWhatsAppUrl } from '../lib/whatsapp';
import { useToast } from '../lib/useToast';
import {
  calculateFreightEstimate,
  calculateParcelEstimate,
  VEHICLE_OPTIONS,
} from '../lib/freightCalculator';
import { useBotProtection } from '../lib/botProtection';
import { saveBookingToAccount } from '../lib/leadSync';
import { useAuth } from '../lib/useAuth';
import { apiGet } from '../lib/apiClient';
import {
  isIndianMobile,
  isValidGSTIN,
  isValidGoods,
  isValidLocation,
  isValidName,
  validateParcelWeight,
} from '../lib/validation';
import { BotCheck } from './BotCheck';
import { FormField, inputClass, labelClass } from './ui/FormField';
import { FormSuccessCard } from './ui/FormSuccessCard';

interface SavedAddressItem {
  id: string;
  label: string;
  address_type: 'pickup' | 'drop' | 'both';
  address_line: string;
  city: string;
  state: string;
}

export interface BookingPrefill {
  pickup?: string;
  drop?: string;
  goods?: string;
  weight?: string;
  loadType?: string;
  vehicleId?: string;
  truckLabel?: string;
  company?: string;
  gst?: string;
  name?: string;
  phone?: string;
  source?: 'booking_form' | 'route_page' | 'quick_requirement' | 'rebook';
}

interface BookingFormProps {
  prefill?: BookingPrefill;
  compact?: boolean;
}

function mapVehicleLabelToId(label: string): string {
  const l = label.toLowerCase();
  if (!l || l === 'not sure' || l === 'other') return 'truck-14ft';
  const exact = VEHICLE_OPTIONS.find((v) => v.id === label || v.name.toLowerCase() === l);
  if (exact) return exact.id;
  if (l.includes('pickup') || l.includes('bolero') || l.includes('1.5')) return 'pickup-1.5t';
  if (l.includes('14')) return 'truck-14ft';
  if (l.includes('17')) return 'truck-17ft';
  if (l.includes('19') || l.includes('20') || l.includes('22')) return 'truck-20-22ft';
  if (l.includes('32') && (l.includes('mxl') || l.includes('multi') || l.includes('15')))
    return 'container-32ft-mxl';
  if (l.includes('32')) return 'container-32ft-sxl';
  if (l.includes('10') || l.includes('12') || l.includes('14 tyre') || l.includes('taurus') || l.includes('trailer'))
    return 'multi-axle-10-12-tyre';
  return 'truck-14ft';
}

export const BookingForm: React.FC<BookingFormProps> = ({ prefill, compact = false }) => {
  const toast = useToast();
  const bot = useBotProtection();
  const { user, profile } = useAuth();
  const [searchParams] = useSearchParams();

  const paramType = searchParams.get('type') || searchParams.get('service');
  const isInitialParcel =
    paramType === 'parcel' ||
    Boolean(prefill?.loadType?.toLowerCase().includes('parcel'));

  const initialFrom = prefill?.pickup || searchParams.get('from') || '';
  const initialTo = prefill?.drop || searchParams.get('to') || '';
  const initialVehicleParam =
    prefill?.vehicleId ||
    prefill?.truckLabel ||
    searchParams.get('vehicle') ||
    '';
  const initialVehicleId = initialVehicleParam
    ? mapVehicleLabelToId(initialVehicleParam)
    : 'Not sure';

  const [formData, setFormData] = useState({
    pickup: initialFrom,
    drop: initialTo,
    goods: prefill?.goods || searchParams.get('goods') || '',
    weight: prefill?.weight || searchParams.get('weight') || '',
    materialValue: '',
    loadType: isInitialParcel
      ? 'Book a Parcel (0 to 150 kg)'
      : prefill?.loadType || searchParams.get('loadType') || 'Full Load (FTL)',
    truck: isInitialParcel
      ? 'Parcel Express / Small Courier Van'
      : initialVehicleId,
    customTruck: '',
    date: '',
    name: prefill?.name || '',
    phone: prefill?.phone || '',
    company: prefill?.company || '',
    gst: prefill?.gst || '',
  });

  const [savedAddresses, setSavedAddresses] = useState<SavedAddressItem[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(initialVehicleParam || prefill?.company || prefill?.gst)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [declared, setDeclared] = useState(false);
  const [refId, setRefId] = useState('');
  const [waUrl, setWaUrl] = useState('');

  // Auto-fill signed-in customer profile fields when blank
  useEffect(() => {
    if (!profile) return;
    setFormData((prev) => ({
      ...prev,
      name: prev.name || profile.full_name || '',
      phone: prev.phone || (profile.phone ? profile.phone.replace(/^\+91/, '') : ''),
      company: prev.company || profile.company_name || '',
      gst: prev.gst || profile.gstin || '',
    }));
  }, [profile]);

  // Load saved addresses for signed-in users
  useEffect(() => {
    if (!user) {
      setSavedAddresses([]);
      return;
    }
    apiGet<SavedAddressItem[]>('/api/account/addresses').then((res) => {
      if (res.ok && Array.isArray(res.data)) {
        setSavedAddresses(res.data);
      }
    });
  }, [user]);

  // Sync external prefill (e.g. clicking "Select & Book" on RouteTemplatePage)
  const prefillPickup = prefill?.pickup;
  const prefillDrop = prefill?.drop;
  const prefillVehicleId = prefill?.vehicleId;
  const prefillTruckLabel = prefill?.truckLabel;

  useEffect(() => {
    if (!prefillPickup && !prefillDrop && !prefillVehicleId && !prefillTruckLabel) return;
    setFormData((prev) => ({
      ...prev,
      pickup: prefillPickup ?? prev.pickup,
      drop: prefillDrop ?? prev.drop,
      truck: prefillVehicleId
        ? prefillVehicleId
        : prefillTruckLabel
          ? mapVehicleLabelToId(prefillTruckLabel)
          : prev.truck,
    }));
  }, [prefillPickup, prefillDrop, prefillVehicleId, prefillTruckLabel]);

  // Sync URL query parameters
  useEffect(() => {
    const typeParam = searchParams.get('type') || searchParams.get('service');
    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');
    const vehicleParam = searchParams.get('vehicle');

    if (typeParam === 'parcel' || fromParam || toParam || vehicleParam) {
      setFormData((prev) => ({
        ...prev,
        ...(fromParam ? { pickup: fromParam } : {}),
        ...(toParam ? { drop: toParam } : {}),
        ...(vehicleParam ? { truck: mapVehicleLabelToId(vehicleParam) } : {}),
        ...(typeParam === 'parcel'
          ? {
              loadType: 'Book a Parcel (0 to 150 kg)',
              truck: 'Parcel Express / Small Courier Van',
            }
          : {}),
      }));
      if (vehicleParam) setShowAdvanced(true);
    }
  }, [searchParams]);

  const isParcel = formData.loadType === 'Book a Parcel (0 to 150 kg)';

  const handleLoadTypeChange = (newLoadType: string) => {
    setFormData((prev) => ({
      ...prev,
      loadType: newLoadType,
      truck:
        newLoadType === 'Book a Parcel (0 to 150 kg)'
          ? 'Parcel Express / Small Courier Van'
          : prev.truck.includes('Parcel')
            ? 'Not sure'
            : prev.truck,
      weight:
        newLoadType === 'Book a Parcel (0 to 150 kg)' && prev.weight.includes('ton')
          ? ''
          : prev.weight,
    }));
    if (errors.weight) {
      setErrors((prev) => ({ ...prev, weight: '' }));
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    if (name === 'loadType') {
      handleLoadTypeChange(value);
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const selectedVehicleObj = useMemo(
    () => VEHICLE_OPTIONS.find((v) => v.id === formData.truck),
    [formData.truck]
  );

  // Live Freight / Parcel Estimate reacts dynamically to selected vehicle!
  const liveEstimate = useMemo(() => {
    if (formData.pickup.trim().length < 2 || formData.drop.trim().length < 2) return null;
    try {
      if (isParcel) {
        const weightNum = parseFloat(formData.weight) || 10;
        return calculateParcelEstimate(formData.pickup, formData.drop, weightNum);
      }
      const calcVehicleId = mapVehicleLabelToId(
        formData.truck === 'Other' ? formData.customTruck : formData.truck
      );
      return calculateFreightEstimate(formData.pickup, formData.drop, calcVehicleId);
    } catch {
      return null;
    }
  }, [formData.pickup, formData.drop, formData.truck, formData.customTruck, isParcel, formData.weight]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!isValidLocation(formData.pickup)) {
      newErrors.pickup = 'Enter a valid Pickup city/location (e.g. Jaipur)';
    }
    if (!isValidLocation(formData.drop)) {
      newErrors.drop = 'Enter a valid Drop city/location (e.g. Delhi)';
    }
    if (!isValidGoods(formData.goods)) {
      newErrors.goods = isParcel
        ? 'Enter parcel contents (e.g. Spare Parts, Box, Samples)'
        : 'Enter a valid Goods Type (e.g. Marble, Steel, Tiles)';
    }

    if (isParcel) {
      const weightCheck = validateParcelWeight(formData.weight);
      if (!weightCheck.valid) {
        newErrors.weight = weightCheck.error || 'Parcel weight must be between 0.5 and 150 kg';
      }
    }

    if (!isValidName(formData.name)) {
      newErrors.name = 'Enter a valid contact name (at least 3 letters)';
    }
    if (!isIndianMobile(formData.phone)) {
      newErrors.phone = 'Enter a valid 10-digit mobile number starting with 6-9';
    }
    if (
      formData.truck === 'Other' &&
      (!formData.customTruck || formData.customTruck.trim().length < 2)
    ) {
      newErrors.customTruck = 'Please specify your vehicle type';
    }
    if (formData.gst && !isValidGSTIN(formData.gst)) {
      newErrors.gst = 'Enter a valid 15-character GSTIN format (e.g. 08AAAAA0000A1Z5)';
    }
    if (!declared) {
      newErrors.declaration = 'Please confirm details to submit request';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!validateForm()) {
      toast.warning('Please check required fields highlighted in red.', 'Incomplete Form');
      return;
    }

    const botCheck = await bot.verifySubmission();
    if (!botCheck.ok) {
      toast.warning(botCheck.message || 'Verification required.', 'Bot Check');
      return;
    }

    setIsSubmitting(true);

    const truckDisplay =
      formData.truck === 'Other'
        ? formData.customTruck || 'Other'
        : selectedVehicleObj
          ? `${selectedVehicleObj.name} (${selectedVehicleObj.capacity})`
          : formData.truck !== 'Not sure'
            ? formData.truck
            : 'Best Match Recommended';

    const weightFormatted = formData.weight
      ? isParcel && !formData.weight.toLowerCase().includes('kg')
        ? `${formData.weight} kg`
        : formData.weight
      : 'Flexible';

    const source =
      prefill?.source ||
      (searchParams.get('rebook') === '1' ? 'rebook' : 'booking_form');

    try {
      const syncResult = await saveBookingToAccount({
        name: formData.name,
        phone: formData.phone,
        companyName: formData.company,
        gstNumber: formData.gst,
        pickup: formData.pickup,
        drop: formData.drop,
        goodsType: formData.goods,
        weight: weightFormatted,
        loadType: formData.loadType,
        truckType: truckDisplay,
        pickupDate: formData.date,
        estimatedPrice: liveEstimate?.priceFormatted,
        estimatedDistance: liveEstimate ? `~${liveEstimate.distanceKm} km` : undefined,
        comments: formData.materialValue ? `Material Value: ${formData.materialValue}` : undefined,
        source,
        botSignals: bot.getBotSignals(),
      });

      if (!syncResult.ok || !syncResult.referenceId) {
        const errMsg =
          syncResult.error || 'Could not save your booking right now. Please retry or call dispatch.';
        setSubmitError(errMsg);
        toast.error(errMsg, 'Submission Failed');
        return;
      }

      const confirmedRefId = syncResult.referenceId;
      setRefId(confirmedRefId);

      const emailSubject = isParcel
        ? `SHREE KRISHNA TRANSPORT — PARCEL BOOKING (${confirmedRefId})`
        : `SHREE KRISHNA TRANSPORT — TRUCK BOOKING (${confirmedRefId})`;

      const notifyPayload: Record<string, string> = {
        'Reference ID': confirmedRefId,
        'Booking Type': isParcel ? 'Parcel Booking (0–150 kg)' : 'Freight Truck Booking',
        'Pickup Location': formData.pickup,
        'Drop Location': formData.drop,
        'Goods / Cargo Details': formData.goods,
        'Loading Type': formData.loadType,
        Weight: weightFormatted,
        'Vehicle Preference': truckDisplay,
        'Customer Name': formData.name,
        'Mobile Number': formData.phone,
        ...(liveEstimate
          ? {
              'Est. Rate Range': liveEstimate.priceFormatted,
              'Est. Distance': `~${liveEstimate.distanceKm} km`,
            }
          : {}),
        ...(formData.materialValue ? { 'Est. Material Value': formData.materialValue } : {}),
        ...(formData.date ? { 'Pickup Date': formData.date } : {}),
        ...(formData.company ? { 'Company Name': formData.company } : {}),
        ...(formData.gst ? { 'GST Number': formData.gst } : {}),
      };

      setWaUrl(getWhatsAppUrl(emailSubject, notifyPayload));
      await sendAutomatedForm(emailSubject, notifyPayload);
      toast.success(`Booking ${confirmedRefId} saved & sent to dispatch!`, 'Booking Received');
      setSubmitted(true);
    } catch (err) {
      console.error('Booking submission error:', err);
      const errMsg = 'Network error while submitting. Please retry or call our 24/7 dispatch desk.';
      setSubmitError(errMsg);
      toast.error(errMsg, 'Submission Failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setFormData({
      pickup: prefill?.pickup || '',
      drop: prefill?.drop || '',
      goods: '',
      weight: '',
      materialValue: '',
      loadType: 'Full Load (FTL)',
      truck: 'Not sure',
      customTruck: '',
      date: '',
      name: profile?.full_name || '',
      phone: profile?.phone ? profile.phone.replace(/^\+91/, '') : '',
      company: profile?.company_name || '',
      gst: profile?.gstin || '',
    });
    setErrors({});
    setSubmitError('');
    setSubmitted(false);
    setDeclared(false);
    setRefId('');
    setWaUrl('');
    bot.resetBotCheck();
  };

  if (submitted) {
    return (
      <FormSuccessCard
        refId={refId}
        title={isParcel ? 'Parcel Booking Request Received!' : 'Booking Request Received!'}
        subtitle={
          <>
            Thank you, <strong className="text-[#1a1f1b]">{formData.name}</strong>. Your freight
            request is logged in our system and dispatched to our coordinator desk.
          </>
        }
        summaryTitle="Booking Request Summary"
        summaryBadge={formData.loadType}
        summaryFields={[
          { label: 'Route', value: `${formData.pickup} → ${formData.drop}`, mono: true },
          { label: 'Cargo / Goods', value: formData.goods },
          { label: 'Weight', value: formData.weight || 'Flexible' },
          { label: 'Mobile Number', value: formData.phone, mono: true },
        ]}
        extraFooter={
          liveEstimate && (
            <div className="mt-2 pt-2 border-t border-[#e2dad0] flex items-center justify-between text-xs">
              <span className="text-neutral-500">Estimated Tariff Range:</span>
              <strong className="text-[#0B3A66] font-['Space_Mono'] font-bold">
                {liveEstimate.priceFormatted}
              </strong>
            </div>
          )
        }
        promiseText={
          <>
            Our dispatch desk reviews vehicle availability and sends your binding quotation within{' '}
            <strong>60 minutes</strong>. Track anytime using ID{' '}
            <span className="font-['Space_Mono'] font-bold">{refId}</span>.
          </>
        }
        waUrl={waUrl}
        resetLabel="Book Another Route"
        onReset={handleReset}
        secondaryLink={{ label: user ? 'View in Dashboard' : 'Track Shipment', to: user ? '/dashboard' : `/track?ref=${encodeURIComponent(refId)}` }}
      />
    );
  }

  return (
    <div>
      {!compact && (
        <>
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-[#EBF2F9] flex items-center justify-center text-[#0B3A66]">
              {isParcel ? <Package size={18} /> : <Truck size={18} />}
            </div>
            <p className="font-['Manrope'] text-[10px] font-bold text-[#6b786d] uppercase tracking-widest">
              {isParcel ? 'Parcel & Package Booking' : 'Freight & Truck Booking'}
            </p>
          </div>
          <h2 className="font-['Archivo_Narrow'] text-2xl md:text-3xl font-bold mb-4 uppercase text-[#1a1f1b]">
            {isParcel ? 'Book a Parcel (0 - 150 kg)' : 'Book Freight / Truck'}
          </h2>
        </>
      )}

      {/* Service Type Switcher Tabs */}
      <div className="mb-5">
        <label className={labelClass}>Select Booking Service</label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { id: 'Full Load (FTL)', title: 'Full Load (FTL)', sub: 'Full dedicated truck', Icon: Truck },
            { id: 'Part Load (PTL)', title: 'Part Load (PTL)', sub: 'Shared truck space', Icon: Truck },
            {
              id: 'Book a Parcel (0 to 150 kg)',
              title: 'Parcel (0-150 kg)',
              sub: 'Box & carton courier',
              Icon: Package,
            },
          ].map(({ id, title, sub, Icon }) => {
            const active = formData.loadType === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleLoadTypeChange(id)}
                className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                  active
                    ? 'bg-[#0B3A66] border-[#0B3A66] text-white shadow-sm'
                    : 'bg-[#f4f0ea] border-[#e2dad0] text-[#3d4a3f] hover:bg-[#eae3d9]'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <span className="font-['Archivo_Narrow'] font-bold text-xs uppercase">{title}</span>
                  <Icon size={15} className={active ? 'text-white' : 'text-[#0B3A66]'} />
                </div>
                <span className={`text-[10px] font-['Manrope'] ${active ? 'text-[#cbe8d5]' : 'text-neutral-500'}`}>
                  {sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Saved Addresses Quick-Fill Pills (Signed-in Customers) */}
      {savedAddresses.length > 0 && (
        <div className="mb-4 p-3 rounded-xl bg-[#f9f6f2] border border-[#e2dad0] space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-['Space_Mono'] font-bold uppercase text-[#0B3A66]">
            <Bookmark size={12} />
            <span>Quick Fill From Saved Addresses</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {savedAddresses.map((addr) => (
              <div key={addr.id} className="inline-flex items-center rounded-lg border border-[#c5beb4] bg-white overflow-hidden text-[10px] font-['Manrope']">
                <span className="px-2 py-1 font-bold text-[#1a1f1b]">{addr.label}</span>
                {(addr.address_type === 'pickup' || addr.address_type === 'both') && (
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        pickup: `${addr.address_line}, ${addr.city}`,
                      }))
                    }
                    className="px-2 py-1 bg-[#EBF2F9] text-[#0B3A66] font-bold hover:bg-[#0B3A66] hover:text-white transition-colors cursor-pointer"
                  >
                    Use Pickup
                  </button>
                )}
                {(addr.address_type === 'drop' || addr.address_type === 'both') && (
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        drop: `${addr.address_line}, ${addr.city}`,
                      }))
                    }
                    className="px-2 py-1 bg-amber-50 text-amber-900 font-bold hover:bg-[#F5B51B] transition-colors cursor-pointer"
                  >
                    Use Drop
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label="Pickup Location / City"
            name="pickup"
            value={formData.pickup}
            onChange={handleChange}
            placeholder="e.g. Jaipur, Rajasthan"
            required
            error={errors.pickup}
          />
          <FormField
            label="Drop Location / City"
            name="drop"
            value={formData.drop}
            onChange={handleChange}
            placeholder="e.g. Delhi NCR, Mumbai, Ahmedabad"
            required
            error={errors.drop}
          />
        </div>

        {/* Live Vehicle Selection (Visible for FTL/PTL so price estimate reacts immediately) */}
        {!isParcel && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Vehicle Type" name="truck">
              <select
                id="truck"
                name="truck"
                value={formData.truck}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="Not sure">Not sure (Recommend best truck for me)</option>
                {VEHICLE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} — {v.capacity}
                  </option>
                ))}
                <option value="Other">Other (Specify manually)</option>
              </select>
            </FormField>

            <FormField
              label="Preferred Pickup Date"
              name="date"
              type="date"
              value={formData.date}
              onChange={handleChange}
            />
          </div>
        )}

        {formData.truck === 'Other' && !isParcel && (
          <FormField
            label="Specify Vehicle Type"
            name="customTruck"
            value={formData.customTruck}
            onChange={handleChange}
            placeholder="e.g. 24ft Open Taurus, Reefer Cold Truck"
            error={errors.customTruck}
          />
        )}

        {/* Live Estimated Price Card */}
        {liveEstimate && (
          <div className="bg-[#EBF2F9] border border-[#85B7EB]/60 rounded-2xl p-4 transition-all duration-300 shadow-sm animate-fadeIn">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[#0B3A66]" />
                <span className="font-['Manrope'] font-bold text-xs uppercase tracking-wider text-[#0B3A66]">
                  Estimated Rate Range
                </span>
              </div>
              <span className="font-['Space_Mono'] font-bold text-base text-[#071F35] bg-white px-3 py-1 rounded-xl border border-[#85B7EB]/40 shadow-xs">
                {liveEstimate.priceFormatted}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-neutral-600 font-['Manrope'] mt-2">
              <span>Distance: ~{liveEstimate.distanceKm} km</span>
              <span>•</span>
              <span>Transit: {liveEstimate.transitTime}</span>
              {'vehicleName' in liveEstimate && (
                <>
                  <span>•</span>
                  <span className="font-semibold text-[#0B3A66]">{liveEstimate.vehicleName}</span>
                </>
              )}
            </div>
            <p className="text-[10px] text-neutral-500 font-['Manrope'] mt-1">
              *Indicative corridor tariff. Binding quote provided by dispatch team after reviewing cargo specs.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label="Your Full Name"
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="e.g. Rajesh Sharma"
            required
            error={errors.name}
          />
          <FormField
            label="10-Digit Mobile Number"
            name="phone"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={formData.phone}
            onChange={handleChange}
            placeholder="e.g. 9829012345"
            required
            error={errors.phone}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label={isParcel ? 'Parcel Contents' : 'Goods / Cargo Details'}
            name="goods"
            value={formData.goods}
            onChange={handleChange}
            placeholder={
              isParcel
                ? 'e.g. Auto Spare Parts, Garments, Documents'
                : 'e.g. Marble, Steel Pipes, Tiles, FMCG'
            }
            required
            error={errors.goods}
          />
          <FormField
            label={isParcel ? 'Approx Weight (kg) [Max 150 kg]' : 'Approx Weight (Tons/Kg)'}
            name="weight"
            value={formData.weight}
            onChange={handleChange}
            placeholder={isParcel ? 'e.g. 25 kg' : 'e.g. 7 Tons, 12 Tons'}
            error={errors.weight}
          />
        </div>

        {/* Collapsible Accordion: Billing & Material Value */}
        <div className="border border-[#e2dad0] rounded-2xl overflow-hidden bg-white/70">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full px-4 py-3 bg-[#f8f5f0] hover:bg-[#f1ebe2] text-left flex items-center justify-between text-xs font-['Manrope'] font-bold uppercase tracking-wider text-[#3d4a3f] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span>Business &amp; GST Billing Details</span>
              <span className="text-[10px] text-neutral-500 normal-case font-normal">(Optional)</span>
            </div>
            {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {showAdvanced && (
            <div className="p-4 space-y-4 border-t border-[#e2dad0] bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  label="Company / Firm Name"
                  name="company"
                  value={formData.company}
                  onChange={handleChange}
                  placeholder="e.g. Shree Krishna Industries"
                />
                <FormField
                  label="GST Number (GSTIN)"
                  name="gst"
                  value={formData.gst}
                  onChange={handleChange}
                  placeholder="e.g. 08AAAAA0000A1Z5"
                  error={errors.gst}
                />
              </div>

              <FormField
                label="Approx Material Value (INR)"
                name="materialValue"
                value={formData.materialValue}
                onChange={handleChange}
                placeholder="e.g. ₹5,00,000 (used for transit insurance allocation)"
              />
            </div>
          )}
        </div>

        <div className="pt-1">
          <label className="flex items-start gap-2.5 cursor-pointer text-xs font-['Manrope'] text-[#3d4a3f] select-none">
            <input
              type="checkbox"
              checked={declared}
              onChange={(e) => {
                setDeclared(e.target.checked);
                if (errors.declaration) setErrors((prev) => ({ ...prev, declaration: '' }));
              }}
              className="mt-0.5 w-4 h-4 rounded border-[#c5beb4] text-[#0B3A66] focus:ring-[#0B3A66]"
            />
            <span>
              I confirm the shipment details are accurate and agree to the{' '}
              <Link to="/terms-and-conditions" className="text-[#0B3A66] font-bold underline">
                Terms &amp; Conditions
              </Link>
              .
            </span>
          </label>
          {errors.declaration && (
            <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
              <AlertCircle size={12} className="shrink-0" />
              <span>{errors.declaration}</span>
            </p>
          )}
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

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2.5 bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-sm uppercase tracking-wider py-4 rounded-2xl shadow-md hover:shadow-xl transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed group cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="animate-spin text-[#071F35]" />
                <span>Submitting Booking Request...</span>
              </>
            ) : (
              <>
                <span>Submit Booking Request</span>
                <ArrowRight size={18} className="transition-transform group-hover:translate-x-1 text-[#071F35]" />
              </>
            )}
          </button>

          <p className="text-[11px] text-center text-neutral-500 font-['Manrope'] mt-2 flex items-center justify-center gap-1.5">
            <ShieldCheck size={14} className="text-[#0B3A66]" />
            <span>100% verified vehicle partners • Direct quote within 60 minutes</span>
          </p>
        </div>
      </form>
    </div>
  );
};
