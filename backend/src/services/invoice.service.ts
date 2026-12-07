export type GstMode = 'rcm_5' | 'fcm_12' | 'unregistered';

export interface GstCalculationInput {
  taxableAmountInr: number;
  gstMode?: GstMode;
  customerGstin?: string | null;
  supplierStateCode?: string; // '08' for Rajasthan
}

export interface GstCalculationResult {
  taxableAmountInr: number;
  gstMode: GstMode;
  gstRatePct: number;
  isInterState: boolean;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  taxPayableByOperatorInr: number;
  totalInvoiceInr: number;
}

/**
 * Computes Indian road freight GST (SAC 996511).
 * - Under RCM (5%), recipient pays GST directly under Reverse Charge, so operator invoice total = taxable amount.
 * - Under FCM (12%), operator charges 12% GST: 6% CGST + 6% SGST (intra-state 08) or 12% IGST (inter-state).
 */
export function calculateFreightGst({
  taxableAmountInr,
  gstMode = 'rcm_5',
  customerGstin,
  supplierStateCode = '08',
}: GstCalculationInput): GstCalculationResult {
  const safeBase = Math.max(0, Math.round(taxableAmountInr * 100) / 100);
  const cleanGstin = (customerGstin || '').trim().toUpperCase();
  const isInterState = Boolean(cleanGstin && !cleanGstin.startsWith(supplierStateCode));

  if (gstMode === 'unregistered') {
    return {
      taxableAmountInr: safeBase,
      gstMode,
      gstRatePct: 0,
      isInterState,
      cgstInr: 0,
      sgstInr: 0,
      igstInr: 0,
      taxPayableByOperatorInr: 0,
      totalInvoiceInr: safeBase,
    };
  }

  if (gstMode === 'rcm_5') {
    return {
      taxableAmountInr: safeBase,
      gstMode,
      gstRatePct: 5,
      isInterState,
      cgstInr: 0,
      sgstInr: 0,
      igstInr: 0,
      taxPayableByOperatorInr: 0,
      totalInvoiceInr: safeBase,
    };
  }

  // Forward Charge Mechanism (12%)
  const taxTotal = Math.round(safeBase * 0.12 * 100) / 100;
  const cgstInr = isInterState ? 0 : Math.round((taxTotal / 2) * 100) / 100;
  const sgstInr = isInterState ? 0 : Math.round((taxTotal - cgstInr) * 100) / 100;
  const igstInr = isInterState ? taxTotal : 0;

  return {
    taxableAmountInr: safeBase,
    gstMode,
    gstRatePct: 12,
    isInterState,
    cgstInr,
    sgstInr,
    igstInr,
    taxPayableByOperatorInr: taxTotal,
    totalInvoiceInr: Math.round((safeBase + taxTotal) * 100) / 100,
  };
}

