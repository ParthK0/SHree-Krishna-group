import type { Response } from 'express';
import { getSupabaseAdmin } from '../lib/supabase.js';

export function sendSafeDbError(
  res: Response,
  err: { message?: string } | null | undefined,
  fallbackMessage: string,
  statusCode = 500,
  contextTag = 'DB Error'
): void {
  if (err?.message) {
    console.error(`[${contextTag}]:`, err.message);
  }
  res.status(statusCode).json({
    success: false,
    message: fallbackMessage,
  });
}

export const isMissingSchemaError = (err: { code?: string; message?: string } | null | undefined): boolean => {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === '42703' ||
    err.code === 'PGRST204' ||
    err.code === 'PGRST205' ||
    (typeof err.message === 'string' &&
      (err.message.includes('does not exist') || err.message.includes('Could not find the')))
  );
};

export async function recordBookingEvent(params: {
  bookingId: string;
  eventType: string;
  title: string;
  description?: string;
  location?: string;
  createdBy?: string | null;
}): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) return;
  try {
    const { error } = await db.from('booking_events').insert({
      booking_id: params.bookingId,
      event_type: params.eventType,
      title: params.title,
      description: params.description || null,
      location: params.location || null,
      created_by: params.createdBy || null,
    });
    if (error && !isMissingSchemaError(error)) {
      console.warn('[recordBookingEvent]:', error.message);
    }
  } catch (err) {
    console.warn('[recordBookingEvent] skipped:', err);
  }
}

export async function writeAuditLog(params: {
  adminId?: string | null;
  adminEmail?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  beforeData?: unknown;
  afterData?: unknown;
}): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) return;
  try {
    const { error } = await db.from('admin_audit_logs').insert({
      admin_id: params.adminId || null,
      admin_email: params.adminEmail || null,
      entity_type: params.entityType,
      entity_id: params.entityId,
      action: params.action,
      before_data: params.beforeData ?? null,
      after_data: params.afterData ?? null,
    });
    if (error && !isMissingSchemaError(error)) {
      console.warn('[writeAuditLog]:', error.message);
    }
  } catch (err) {
    console.warn('[writeAuditLog] skipped:', err);
  }
}

