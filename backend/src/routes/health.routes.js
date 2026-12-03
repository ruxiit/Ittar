import { Router } from 'express';
import config from '../../config/index.js';
import { isSupabaseConfigured } from '../../config/supabase.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: config.app.name,
    environment: config.app.env,
    supabaseConfigured: isSupabaseConfigured(),
    timestamp: new Date().toISOString(),
  });
});

export default router;
