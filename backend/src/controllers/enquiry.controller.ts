import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { generateReferenceId } from '../utils/referenceId.js';
import { dispatchOperationalNotification } from '../services/notification.service.js';

export interface EnquiryPayload {
  name: string;
  company?: string;
  phone: string;
  email?: string;
  enquiryType?: string;
  preferredContact?: string;
  message: string;
  subject?: string;
}

export const submitEnquiry = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({
      success: false,
      message: 'Database service is unavailable. Please try again or contact dispatch via WhatsApp.',
    });
    return;
  }

  const {
    name,
    company,
    phone,
    email,
    enquiryType,
    preferredContact,
    message,
    subject,
  }: EnquiryPayload = req.body;

  if (!name || !phone || !message) {
    res.status(400).json({
      success: false,
      message: 'Missing required fields: name, phone, and message are required.',
    });
    return;
  }

  const enquiryId = generateReferenceId('ENQ');
  const timestamp = new Date().toISOString();

  const { data, error: dbError } = await db
    .from('enquiries')
    .insert({
      reference_id: enquiryId,
      user_id: req.user?.id || null,
      name: name.trim(),
      company: company?.trim() || null,
      phone: phone.trim(),
      email: email?.trim() || null,
      enquiry_type: enquiryType || subject || 'General Transport Enquiry',
      preferred_contact: preferredContact || 'WhatsApp',
      message: message.trim(),
    })
    .select('id')
    .single();

  if (dbError) {
    console.error('[EnquiryController Supabase Error]:', dbError.message);
    res.status(500).json({
      success: false,
      message: 'Failed to persist enquiry. Please try again or contact us via WhatsApp.',
    });
    return;
  }

  console.log(`[Enquiry Received] ID: ${enquiryId}`);

  void dispatchOperationalNotification({
    event: 'enquiry_created',
    title: `New Enquiry ${enquiryId}: ${enquiryType || subject || 'General Enquiry'}`,
    message: `From ${name.trim()} (${phone.trim()}): ${message.trim()}`,
    recipientEmail: email?.trim() || null,
    recipientPhone: phone.trim(),
  });

  res.status(201).json({
    success: true,
    message: 'Enquiry submitted successfully',
    data: {
      id: data?.id,
      enquiryId,
      referenceId: enquiryId,
      timestamp,
      enquiry: {
        name: name.trim(),
        phone: phone.trim(),
        email: email?.trim() || '',
        message: message.trim(),
        subject: subject || enquiryType || 'General Transport Enquiry',
      },
    },
  });
};
