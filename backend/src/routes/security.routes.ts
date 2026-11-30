import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { evaluateBotSignals } from '../middleware/botCheck.js';

const router = Router();

/**
 * POST /api/security/verify-turnstile
 * Verifies honeypot, timing, and Cloudflare Turnstile token for client-dispatched forms.
 */
router.post(
  '/verify-turnstile',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await evaluateBotSignals(req);
    if (!result.ok) {
      res.status(result.status).json({
        success: false,
        verified: false,
        error: {
          code: result.code,
          message: result.message,
        },
      });
      return;
    }

    res.status(200).json({
      success: true,
      verified: true,
    });
  })
);

export default router;
