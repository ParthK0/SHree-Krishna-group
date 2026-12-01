import { useCallback, useState } from 'react';

export const TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';

const MIN_HUMAN_FILL_MS = 1500;

export interface BotCheckValidation {
  ok: boolean;
  message?: string;
}

export interface BotSignals {
  turnstileToken: string;
  _hp_website: string;
  _formStartedAt: number;
}

/**
 * Hook that manages honeypot, form fill timing, and Cloudflare Turnstile state.
 */
export function useBotProtection() {
  const [honeypot, setHoneypot] = useState('');
  const [formStartedAt, setFormStartedAt] = useState(() => Date.now());
  const [turnstileToken, setTurnstileToken] = useState('');
  const [botError, setBotError] = useState('');

  const resetBotCheck = useCallback(() => {
    setHoneypot('');
    setFormStartedAt(Date.now());
    setTurnstileToken('');
    setBotError('');
  }, []);

  const getBotSignals = useCallback((): BotSignals => ({
    turnstileToken,
    _hp_website: honeypot,
    _formStartedAt: formStartedAt,
  }), [turnstileToken, honeypot, formStartedAt]);

  const verifySubmission = useCallback(async (): Promise<BotCheckValidation> => {
    setBotError('');

    // 1. Honeypot check
    if (honeypot.trim().length > 0) {
      const message = 'Submission blocked by spam protection.';
      setBotError(message);
      return { ok: false, message };
    }

    // 2. Minimum human fill time check
    if (Date.now() - formStartedAt < MIN_HUMAN_FILL_MS) {
      const message = 'Please take a moment to review your details before submitting.';
      setBotError(message);
      return { ok: false, message };
    }

    // 3. Turnstile token presence check (when configured)
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      const message = 'Please complete the human verification check below.';
      setBotError(message);
      return { ok: false, message };
    }

    // Note: When API_URL is configured, the single-use Turnstile token is forwarded
    // directly to /api/bookings, /api/drivers, or /api/enquiries so it is not
    // consumed prematurely by /api/security/verify-turnstile.
    return { ok: true };
  }, [honeypot, formStartedAt, turnstileToken]);

  return {
    honeypot,
    setHoneypot,
    formStartedAt,
    turnstileToken,
    setTurnstileToken,
    botError,
    setBotError,
    resetBotCheck,
    getBotSignals,
    verifySubmission,
    turnstileEnabled: Boolean(TURNSTILE_SITE_KEY),
  };
}
