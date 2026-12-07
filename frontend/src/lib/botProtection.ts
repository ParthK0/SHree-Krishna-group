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
 * Hook managing honeypot, form fill timing, and Cloudflare Turnstile verification state.
 */
export function useBotProtection() {
  const [honeypot, setHoneypot] = useState('');
  const [formStartedAt, setFormStartedAt] = useState(() => Date.now());
  const [turnstileToken, setTurnstileToken] = useState('');
  const [botError, setBotError] = useState('');
  const [resetNonce, setResetNonce] = useState(0);

  const resetBotCheck = useCallback(() => {
    setHoneypot('');
    setFormStartedAt(Date.now());
    setTurnstileToken('');
    setBotError('');
    setResetNonce((n) => n + 1);
  }, []);

  const getBotSignals = useCallback(
    (): BotSignals => ({
      turnstileToken,
      _hp_website: honeypot,
      _formStartedAt: formStartedAt,
    }),
    [turnstileToken, honeypot, formStartedAt]
  );

  const verifySubmission = useCallback(async (): Promise<BotCheckValidation> => {
    setBotError('');

    if (honeypot.trim().length > 0) {
      const message = 'Submission blocked by spam protection.';
      setBotError(message);
      return { ok: false, message };
    }

    if (Date.now() - formStartedAt < MIN_HUMAN_FILL_MS) {
      const message = 'Please take a moment to review your details before submitting.';
      setBotError(message);
      return { ok: false, message };
    }

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      const message = 'Please complete the human verification check below.';
      setBotError(message);
      return { ok: false, message };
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
    resetNonce,
    resetBotCheck,
    getBotSignals,
    verifySubmission,
    turnstileEnabled: Boolean(TURNSTILE_SITE_KEY),
  };
}
