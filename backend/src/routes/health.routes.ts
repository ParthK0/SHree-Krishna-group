import { Router, Request, Response } from 'express';
import { getSupabaseAdmin, isSupabaseConfigured } from '../lib/supabase.js';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  const configured = isSupabaseConfigured();
  let database: 'connected' | 'unconfigured' | 'error' = configured ? 'connected' : 'unconfigured';

  const db = getSupabaseAdmin();
  if (db) {
    const { error } = await db.from('profiles').select('id').limit(1);
    if (error) {
      database = 'error';
    }
  }

  const healthy = database === 'connected';
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'Shree Krishna Group Transportation API',
    database,
    turnstileConfigured: Boolean(process.env.TURNSTILE_SECRET_KEY?.trim()),
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

export default router;
