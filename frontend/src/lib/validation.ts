export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i;

export const DL_STATE_PREFIX =
  /^(AN|AP|AR|AS|BR|CG|CH|DD|DL|DN|GA|GJ|HR|HP|JH|JK|KA|KL|LA|LD|MH|ML|MN|MP|MZ|NL|OD|PB|PY|RJ|SK|TN|TR|TS|UK|UP|WB)/;

export const isIndianMobile = (phone: string): boolean => {
  const clean = phone.trim().replace(/[\s+-]/g, '');
  return /^(?:91)?[6-9]\d{9}$/.test(clean);
};

export const normalizeIndianPhone10 = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
};

export const normalizeIndianPhoneE164 = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  return phone.startsWith('+') ? phone : `+${digits}`;
};

export const isValidName = (name: string): boolean =>
  /^[a-zA-Z\s.]{3,60}$/.test(name.trim());

export const isValidLocation = (loc: string): boolean =>
  loc.trim().length >= 2 && /[a-zA-Z]/.test(loc);

export const isValidGoods = (goods: string): boolean =>
  goods.trim().length >= 2 && /[a-zA-Z]/.test(goods);

export const isValidEmail = (email: string): boolean =>
  !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const isValidGSTIN = (gst: string): boolean =>
  !gst.trim() || GSTIN_REGEX.test(gst.trim());

export const isValidPAN = (pan: string): boolean =>
  !pan.trim() || PAN_REGEX.test(pan.trim());

export const isValidVehicleNumber = (vNo: string): boolean =>
  /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/i.test(vNo.replace(/[\s-]+/g, ''));

export const isValidDrivingLicence = (dl: string): boolean => {
  const clean = dl.trim().replace(/[\s-]+/g, '').toUpperCase();
  return (
    DL_STATE_PREFIX.test(clean) &&
    clean.length >= 13 &&
    clean.length <= 16 &&
    /^[A-Z]{2}[0-9]{11,14}$/.test(clean)
  );
};

export const isValidCapacity = (cap: string): boolean =>
  cap.trim().length >= 1 && /\d/.test(cap);

export const validateParcelWeight = (
  weightStr: string
): { valid: boolean; error?: string } => {
  if (!weightStr || !weightStr.trim()) {
    return { valid: false, error: 'Please enter parcel weight (0.1 to 150 kg)' };
  }
  const clean = weightStr.trim().toLowerCase();
  if (clean.includes('ton') || clean.includes('tonne')) {
    return {
      valid: false,
      error:
        'Parcel limit is 150 kg max. For tons, please select Full Load (FTL) or Part Load (PTL).',
    };
  }
  const numMatch = clean.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!numMatch) {
    return { valid: false, error: 'Enter a valid weight number in kg (0.5 to 150 kg)' };
  }
  const val = parseFloat(numMatch[1]);
  if (Number.isNaN(val) || val <= 0) {
    return { valid: false, error: 'Weight must be greater than 0 kg' };
  }
  if (val > 150) {
    return {
      valid: false,
      error: `Weight is ${val} kg. Parcel limit is 150 kg max. Switch to Part Load (PTL) or Full Load.`,
    };
  }
  return { valid: true };
};

