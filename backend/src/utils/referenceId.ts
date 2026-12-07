import crypto from 'crypto';

export type ReferencePrefix = 'BK' | 'PCL' | 'REQ' | 'DRV' | 'ENQ' | 'INV' | 'LR';

/**
 * Generates unified, collision-resistant SKT reference numbers:
 * e.g. SKT-BK-202612-8F3A
 */
export function generateReferenceId(prefix: ReferencePrefix): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SKT-${prefix}-${ym}-${rand}`;
}

