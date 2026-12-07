import crypto from 'node:crypto';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export const VEHICLE_NO_REGEX = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/i;

export const DL_REGEX =
  /^(AN|AP|AR|AS|BR|CG|CH|DD|DL|DN|GA|GJ|HR|HP|JH|JK|KA|KL|LA|LD|MH|ML|MN|MP|MZ|NL|OD|PB|PY|RJ|SK|TN|TR|TS|UK|UP|WB)[0-9]{11,14}$/;

export const isUuid = (value: string): boolean => UUID_REGEX.test(value.trim());

export const isIndianMobile = (phone: string): boolean => {
  if (!phone || typeof phone !== 'string') return false;
  const clean = phone.replace(/[\s+-]/g, '');
  return /^(?:91)?[6-9]\d{9}$/.test(clean);
};

export const normalizeIndianPhone10 = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
};

export const isValidEmail = (email: string): boolean => {
  if (!email) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
};

export const isValidGSTIN = (gstin: string): boolean => {
  if (!gstin) return true;
  return GSTIN_REGEX.test(gstin.trim().toUpperCase());
};

export const isValidPAN = (pan: string): boolean => {
  if (!pan) return true;
  return PAN_REGEX.test(pan.trim().toUpperCase());
};

export const isValidVehicleNumber = (vNo: string): boolean => {
  if (!vNo || typeof vNo !== 'string') return false;
  return VEHICLE_NO_REGEX.test(vNo.replace(/[\s-]+/g, '').toUpperCase());
};

export const isValidDrivingLicence = (dl: string): boolean => {
  if (!dl || typeof dl !== 'string') return false;
  const clean = dl.trim().replace(/[\s-]+/g, '').toUpperCase();
  return clean.length >= 13 && clean.length <= 16 && DL_REGEX.test(clean);
};

export const sanitizeText = (val: unknown, maxLen = 500): string => {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
};

export const isValidSlug = (slug: string): boolean =>
  typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim()) && slug.length <= 120;

/**
 * Strips PostgREST `.or()` filter metacharacters (commas, parentheses, wildcards, quotes)
 * so user-supplied search strings cannot inject or corrupt PostgREST query syntax.
 */
export const sanitizeSearchQuery = (val: unknown, maxLen = 80): string => {
  if (typeof val !== 'string') return '';
  return val
    .trim()
    .replace(/[,()%"'`;\\*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
};

/**
 * Validates private bucket object paths strictly as `<folder>/<safe-file>` without traversal or URL schemes.
 */
export const isValidStorageObjectPath = (path: unknown, expectedFolder?: string): path is string => {
  if (typeof path !== 'string') return false;
  const trimmed = path.trim();
  if (!trimmed || trimmed.length > 220 || trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('//')) {
    return false;
  }
  if (!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return false;
  }
  if (expectedFolder) {
    return trimmed.startsWith(`${expectedFolder}/`);
  }
  return true;
};

export const timingSafeEqualHex = (a: string, b: string): boolean => {
  if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

export interface PaginationParams {
  page: number;
  limit: number;
  from: number;
  to: number;
}

export const parsePagination = (
  pageRaw: unknown,
  limitRaw: unknown,
  defaultLimit = 25,
  maxLimit = 100
): PaginationParams => {
  const page = Math.max(1, Number.parseInt(String(pageRaw || '1'), 10) || 1);
  const limit = Math.min(
    maxLimit,
    Math.max(1, Number.parseInt(String(limitRaw || String(defaultLimit)), 10) || defaultLimit)
  );
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  return { page, limit, from, to };
};

