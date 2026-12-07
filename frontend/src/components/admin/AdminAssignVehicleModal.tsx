import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, MessageCircle, Search, Truck, X } from 'lucide-react';
import { apiPost } from '../../lib/apiClient';
import { useToast } from '../../lib/useToast';
import {
  getDocExpiryState,
  type AdminBooking,
  type AdminVehicle,
} from '../../types/admin.types';

interface AdminAssignVehicleModalProps {
  booking: AdminBooking | null;
  vehicles: AdminVehicle[];
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminAssignVehicleModal: React.FC<AdminAssignVehicleModalProps> = ({
  booking,
  vehicles,
  onClose,
  onSuccess,
}) => {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    () => booking?.assigned_vehicle_id || ''
  );
  const [lrNumber, setLrNumber] = useState(() => booking?.lr_number || '');
  const [ewayBillNumber, setEwayBillNumber] = useState(() => booking?.eway_bill_number || '');
  const [markVehicleBusy, setMarkVehicleBusy] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [assignedResult, setAssignedResult] = useState<{
    vehicle: AdminVehicle;
    lrNumber: string;
  } | null>(null);

  const verifiedVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles
      .filter((v) => v.verification_status === 'verified')
      .filter((v) => {
        if (!q) return true;
        return [
          v.vehicle_number,
          v.driver_name,
          v.vehicle_type,
          v.current_location,
          v.preferred_routes,
        ]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q));
      })
      .sort((a, b) => Number(b.is_available) - Number(a.is_available));
  }, [vehicles, search]);

  if (!booking) return null;

  const selectedVehicle = verifiedVehicles.find((v) => v.id === selectedVehicleId);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicleId || !selectedVehicle) {
      toast.error('Select a vehicle', 'Choose a KYC-verified truck before dispatching.');
      return;
    }

    setSubmitting(true);
    const res = await apiPost<AdminBooking>(
      `/api/account/admin/bookings/${booking.id}/assign-vehicle`,
      {
        vehicleId: selectedVehicleId,
        lrNumber: lrNumber.trim() || undefined,
        ewayBillNumber: ewayBillNumber.trim() || undefined,
        markVehicleBusy,
      }
    );
    setSubmitting(false);

    if (!res.ok) {
      toast.error('Assignment failed', res.message || 'Could not assign vehicle.');
      return;
    }

    const finalLr = res.data?.lr_number || lrNumber || 'Generated';
    toast.success('Truck dispatched', `Assigned ${selectedVehicle.vehicle_number} (${finalLr}).`);
    setAssignedResult({ vehicle: selectedVehicle, lrNumber: finalLr });
    onSuccess();
  };

  const formatWaUrl = (phone: string, text: string) => {
    const digits = phone.replace(/\D/g, '').slice(-10);
    return `https://wa.me/91${digits}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071F35]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-vehicle-title"
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 border border-[#071F35]/15 shadow-2xl my-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#071F35]/10 pb-4">
          <div>
            <p className="font-['JetBrains_Mono'] text-xs text-[#4A5568]">
              {booking.reference_id} • {booking.customer_name}
            </p>
            <h3 id="assign-vehicle-title" className="font-['Syne'] text-xl font-extrabold text-[#071F35] mt-0.5">
              Assign Verified Truck & LR Number
            </h3>
            <p className="text-xs text-[#4A5568] mt-1">
              {booking.pickup_location} → {booking.drop_location} • Req: {booking.truck_type || 'Any'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vehicle assignment modal"
            className="p-2 rounded-full hover:bg-[#ECE6DD] text-[#071F35]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {assignedResult ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-['Syne'] font-bold text-emerald-950 text-base">
                  Vehicle Dispatched & Confirmed
                </h4>
                <p className="text-xs text-emerald-900 mt-1">
                  Truck <span className="font-mono font-bold">{assignedResult.vehicle.vehicle_number}</span> (Driver:{' '}
                  {assignedResult.vehicle.driver_name}) assigned with LR{' '}
                  <span className="font-mono font-bold">{assignedResult.lrNumber}</span>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href={formatWaUrl(
                  booking.phone,
                  `Dispatch Confirmed for ${booking.reference_id}!\nLR No: ${assignedResult.lrNumber}\nTruck: ${assignedResult.vehicle.vehicle_number} (${assignedResult.vehicle.vehicle_type})\nDriver: ${assignedResult.vehicle.driver_name} (${assignedResult.vehicle.phone})\nRoute: ${booking.pickup_location} to ${booking.drop_location}.`
                )}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
              >
                <MessageCircle className="w-4 h-4" /> Send Truck Details to Customer
              </a>
              <a
                href={formatWaUrl(
                  assignedResult.vehicle.phone,
                  `New Load Assignment (${assignedResult.lrNumber}):\nRef: ${booking.reference_id}\nPickup: ${booking.pickup_location}\nDrop: ${booking.drop_location}\nGoods: ${booking.goods_type || 'General'} (${booking.weight || 'Standard'})\nCustomer Contact: ${booking.customer_name} (${booking.phone}). Please inspect load & share POD on delivery.`
                )}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#071F35] text-white text-xs font-bold hover:bg-[#0B3A66]"
              >
                <Truck className="w-4 h-4" /> Send Trip Slip to Driver
              </a>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-full bg-[#F5B51B] text-[#071F35] text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAssign} className="mt-5 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4A5568] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search verified trucks by city, reg number, type, or driver..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm text-[#071F35]"
              />
            </div>

            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {verifiedVehicles.length === 0 ? (
                <div className="rounded-xl bg-[#F3F0EA] p-4 text-xs text-[#4A5568]">
                  No KYC-verified trucks match your search. Approve driver KYC under Drivers & KYC first.
                </div>
              ) : (
                verifiedVehicles.map((v) => {
                  const hasWarning = [v.insurance_expiry, v.permit_expiry, v.fitness_expiry].some(
                    (d) => {
                      const state = getDocExpiryState(d);
                      return state === 'expired' || state === 'expiring';
                    }
                  );
                  const selected = selectedVehicleId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVehicleId(v.id)}
                      className={`w-full text-left rounded-xl border p-3 transition-all flex items-center justify-between gap-3 ${
                        selected
                          ? 'bg-[#071F35] text-white border-[#071F35]'
                          : 'bg-[#F3F0EA]/60 hover:bg-[#F3F0EA] border-[#071F35]/10 text-[#071F35]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-['JetBrains_Mono'] text-xs font-bold">
                            {v.vehicle_number}
                          </span>
                          <span className={`text-[11px] font-semibold ${selected ? 'text-[#F5B51B]' : 'text-[#4A5568]'}`}>
                            {v.vehicle_type} {v.capacity ? `(${v.capacity})` : ''}
                          </span>
                          {hasWarning && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3" /> Doc Expiring
                            </span>
                          )}
                        </div>
                        <p className={`text-xs mt-0.5 ${selected ? 'text-white/80' : 'text-[#4A5568]'}`}>
                          {v.driver_name} ({v.phone}) • City: {v.current_location || 'N/A'}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                          v.is_available
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {v.is_available ? 'Ready' : 'Busy'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                  LR / Bilty Number (Auto if blank)
                </label>
                <input
                  type="text"
                  value={lrNumber}
                  onChange={(e) => setLrNumber(e.target.value)}
                  placeholder="e.g. LR-261203-A1B2"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm text-[#071F35] uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A5568] mb-1">
                  E-Way Bill No. (Optional)
                </label>
                <input
                  type="text"
                  value={ewayBillNumber}
                  onChange={(e) => setEwayBillNumber(e.target.value)}
                  placeholder="12-digit E-Way Bill No."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm text-[#071F35]"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#071F35] font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={markVehicleBusy}
                onChange={(e) => setMarkVehicleBusy(e.target.checked)}
                className="rounded border-[#071F35]/30"
              />
              Automatically mark assigned truck as &quot;Busy / On Trip&quot;
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-full border border-[#071F35]/20 text-xs font-bold text-[#071F35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedVehicleId}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#071F35] text-white text-xs font-bold hover:bg-[#0B3A66] disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm & Assign Truck
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

