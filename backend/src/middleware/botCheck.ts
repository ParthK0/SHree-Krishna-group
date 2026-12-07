import { Request, Response, NextFunction } from 'express';

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const DEFAULT_MIN_SUBMIT_MS = 1500;

interface TurnstileVerifyResponse {
  success: boolean;
  'error-codes'?: string[];
  challenge_ts?: string;
  hostname?: string;
}

export interface BotCheckResult {
  ok: boolean;
  status: number;
  code: string;
  message: string;
}

/**
 * Verifies a Cloudflare Turnstile token against Cloudflare's siteverify API.
 */
export const verifyTurnstileToken = async (
  token: string,
  remoteIp?: string
): Promise<{ success: boolean; errorCodes?: string[] }> => {
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  const isProduction = process.env.NODE_ENV === 'production';

  if (!secretKey) {
    if (isProduction) {
      throw new Error('TURNSTILE_SECRET_KEY is not configured in production.');
    }
    return { success: true };
  }

  const body = new URLSearchParams({
    secret: secretKey,
    response: token,
  });

  if (remoteIp) {
    body.set('remoteip', remoteIp);
  }

  const response = await fetch(TURNSTILE_VERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Turnstile verification HTTP ${response.status}`);
  }

  const data = (await response.json()) as TurnstileVerifyResponse;
  return {
    success: Boolean(data.success),
    errorCodes: data['error-codes'],
  };
};

/**
 * Evaluates honeypot, minimum form fill timing, and Turnstile token.
 */
export const evaluateBotSignals = async (
  req: Request
): Promise<BotCheckResult> => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const isProduction = process.env.NODE_ENV === 'production';

  // 1. Honeypot check: hidden field must remain empty
  const honeypot = body._hp_website;
  if (typeof honeypot === 'string' && honeypot.trim().length > 0) {
    return {
      ok: false,
      status: 400,
      code: 'BOT_HONEYPOT_TRIGGERED',
      message: 'Submission rejected by automated spam protection.',
    };
  }

  // 2. Timing check: reject instant or omitted-timing bot submissions in production
  const startedAtRaw = body._formStartedAt;
  if (startedAtRaw === undefined || startedAtRaw === null || startedAtRaw === '') {
    if (isProduction) {
      return {
        ok: false,
        status: 400,
        code: 'BOT_TIMING_MISSING',
        message: 'Form verification metadata missing. Please refresh and try again.',
      };
    }
  } else {
    const startedAt = Number(startedAtRaw);
    const minMs = Number(process.env.BOT_MIN_SUBMIT_MS || DEFAULT_MIN_SUBMIT_MS);
    const elapsed = Date.now() - startedAt;

    if (!Number.isFinite(startedAt) || elapsed < minMs || elapsed < -5000) {
      return {
        ok: false,
        status: 400,
        code: 'BOT_TIMING_TOO_FAST',
        message: 'Please wait a moment before submitting the form.',
      };
    }
  }

  // 3. Cloudflare Turnstile verification
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secretKey) {
    if (isProduction && process.env.ALLOW_TURNSTILE_BYPASS !== 'true') {
      return {
        ok: false,
        status: 503,
        code: 'TURNSTILE_NOT_CONFIGURED',
        message: 'Human verification service is not configured.',
      };
    }
    return { ok: true, status: 200, code: 'OK', message: 'Verified (dev mode)' };
  }

  const token =
    typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';

  if (!token) {
    return {
      ok: false,
      status: 403,
      code: 'TURNSTILE_TOKEN_MISSING',
      message: 'Please complete the human verification check before submitting.',
    };
  }

  try {
    const result = await verifyTurnstileToken(token, req.ip);
    if (!result.success) {
      return {
        ok: false,
        status: 403,
        code: 'TURNSTILE_VERIFICATION_FAILED',
        message: 'Human verification failed or expired. Please try again.',
      };
    }
  } catch (err) {
    console.error('Turnstile verification error:', err);
    return {
      ok: false,
      status: 503,
      code: 'TURNSTILE_UNAVAILABLE',
      message: 'Verification service temporarily unavailable. Please retry.',
    };
  }

  return { ok: true, status: 200, code: 'OK', message: 'Verified' };
};

/**
 * Express middleware that blocks automated spam/bot form submissions.
 */
export const botCheck = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const result = await evaluateBotSignals(req);
  if (!result.ok) {
    res.status(result.status).json({
      success: false,
      message: result.message,
      error: {
        code: result.code,
        message: result.message,
      },
    });
    return;
  }

  next();
};
