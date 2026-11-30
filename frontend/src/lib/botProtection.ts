import { useCallback, useState } from 'react';

export const TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';

const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, '') || '';

const MIN_HUMAN_FILL_MS = 1500;

export interface BotCheckValidation {
  ok: boolean;
  message?: string;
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

    // 4. Optional backend verification when VITE_API_URL is configured
    if (API_URL) {
      try {
        const res = await fetch(`${API_URL}/api/security/verify-turnstile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            turnstileToken,
            _hp_website: honeypot,
            _formStartedAt: formStartedAt,
          }),
          signal: AbortSignal.timeout(5000),
        });

        if (!res.ok) {
          const data = (await res.json().catch(() => null)) as {
            error?: { message?: string };
          } | null;
          const message =
            data?.error?.message || 'Human verification failed. Please try again.';
          setBotError(message);
          return { ok: false, message };
        }
      } catch {
        // If backend is unreachable, fall back to client-side checks so leads aren't lost
      }
    }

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
    verifySubmission,
    turnstileEnabled: Boolean(TURNSTILE_SITE_KEY),
  };
}
