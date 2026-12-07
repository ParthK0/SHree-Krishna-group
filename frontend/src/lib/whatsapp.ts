import emailjs from '@emailjs/browser';
import { WHATSAPP_NUMBER, PHONE_DISPLAY, CONTACT_EMAIL } from './constants';

export { WHATSAPP_NUMBER, PHONE_DISPLAY, CONTACT_EMAIL };

const EMAILJS_SERVICE_ID = (import.meta.env.VITE_EMAILJS_SERVICE_ID as string | undefined)?.trim() || '';
const EMAILJS_TEMPLATE_ID = (import.meta.env.VITE_EMAILJS_TEMPLATE_ID as string | undefined)?.trim() || '';
const EMAILJS_PUBLIC_KEY = (import.meta.env.VITE_EMAILJS_PUBLIC_KEY as string | undefined)?.trim() || '';
const WEB3FORMS_ACCESS_KEY = (import.meta.env.VITE_WEB3FORMS_ACCESS_KEY as string | undefined)?.trim() || '';

export interface WhatsAppData {
  [key: string]: string | undefined;
}

export function getISTTimestamp(): string {
  const now = new Date();
  return (
    now.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }) + ' (IST)'
  );
}

export function formatFormMessage(title: string, data: WhatsAppData): string {
  const formattedLines = Object.entries(data)
    .filter(([, value]) => value && value.trim() !== '')
    .map(([key, value]) => `${key}: ${value?.trim()}`);

  return `${title}\n\n${formattedLines.join('\n')}`;
}

export function getWhatsAppUrl(title: string, data: WhatsAppData): string {
  const formattedLines = Object.entries(data)
    .filter(([, value]) => value && value.trim() !== '')
    .map(([key, value]) => `*${key}:* ${value?.trim()}`);

  const message = `*${title}*\n\n${formattedLines.join('\n')}`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function sendWhatsAppMessage(title: string, data: WhatsAppData): void {
  const encodedUrl = getWhatsAppUrl(title, data);
  window.open(encodedUrl, '_blank', 'noopener,noreferrer');
}

export async function sendAutomatedForm(
  title: string,
  rawData: WhatsAppData
): Promise<{ success: boolean; waUrl: string }> {
  const istTimestamp = getISTTimestamp();
  const data: WhatsAppData = {
    'Submission Time (IST)': istTimestamp,
    ...rawData,
  };

  const waUrl = getWhatsAppUrl(title, data);
  const formattedMessage = formatFormMessage(title, data);
  let emailSuccess = false;

  if (EMAILJS_SERVICE_ID && EMAILJS_TEMPLATE_ID && EMAILJS_PUBLIC_KEY) {
    try {
      const result = await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        {
          subject: title,
          to_email: CONTACT_EMAIL,
          message: formattedMessage,
          submission_time: istTimestamp,
          ...data,
        },
        { publicKey: EMAILJS_PUBLIC_KEY }
      );
      if (result.status === 200 || result.text === 'OK') {
        emailSuccess = true;
      }
    } catch (err) {
      console.warn('EmailJS dispatch warning:', err);
    }
  }

  if (!emailSuccess && WEB3FORMS_ACCESS_KEY) {
    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          subject: `${title} - ${istTimestamp}`,
          from_name: 'Shree Krishna Transport Portal',
          to: CONTACT_EMAIL,
          ...data,
        }),
      });
      const resJson = (await response.json()) as { success?: boolean };
      emailSuccess = Boolean(resJson.success);
    } catch (err) {
      console.warn('Web3Forms relay warning:', err);
    }
  }

  return { success: emailSuccess, waUrl };
}
