import crypto from 'crypto';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../lib/supabase.js';

export interface EnquiryPayload {
  referenceId?: string;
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
  try {
    const {
      name,
      company,
      phone,
      email,
      enquiryType,
      preferredContact,
      message,
      subject
    }: EnquiryPayload = req.body;

    if (!name || !phone || !message) {
      res.status(400).json({
        success: false,
        message: 'Missing required fields: name, phone, and message are required.'
      });
      return;
    }

    const enquiryId = `SKG-ENQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const timestamp = new Date().toISOString();

    if (supabaseAdmin) {
      const { error: dbError } = await supabaseAdmin.from('enquiries').insert({
        reference_id: enquiryId,
        user_id: req.user?.id || null,
        name: name.trim(),
        company: company?.trim() || null,
        phone: phone.trim(),
        email: email?.trim() || null,
        enquiry_type: enquiryType || subject || 'General Transport Enquiry',
        preferred_contact: preferredContact || 'WhatsApp',
        message: message.trim(),
      });
      if (dbError) {
        console.error('[EnquiryController Supabase Error]:', dbError.message);
        res.status(500).json({
          success: false,
          message: 'Failed to persist enquiry. Please try again or contact us via WhatsApp.',
        });
        return;
      }
    }

    console.log(`[Enquiry Received] ID: ${enquiryId}`);

    res.status(201).json({
      success: true,
      message: 'Enquiry submitted successfully',
      data: {
        enquiryId,
        timestamp,
        enquiry: {
          name,
          phone,
          email: email || '',
          message,
          subject: subject || 'General Transport Enquiry'
        }
      }
    });
  } catch (error: any) {
    console.error('[EnquiryController Error]:', error);
    res.status(500).json({
      success: false,
      message: 'An unexpected internal error occurred while submitting your enquiry.'
    });
  }
};
