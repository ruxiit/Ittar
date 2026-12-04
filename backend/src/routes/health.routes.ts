import { Router, type Request, type Response } from 'express';
import config from '../../config/index.js';
import { isSupabaseConfigured } from '../../config/supabase.js';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  const configured = isSupabaseConfigured();
  res.json({
    status: 'ok',
    service: config.app.name,
    environment: config.app.env,
    supabaseConfigured: configured,
    storageMode: configured ? 'supabase' : 'local-fallback',
    timestamp: new Date().toISOString(),
  });
});

export default router;
