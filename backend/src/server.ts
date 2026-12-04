import config from '../config/index.js';
import { isSupabaseConfigured } from '../config/supabase.js';
import app from './app.js';
import { startTeacherAbsenceScheduler } from './services/teacher-absence.service.js';

const { port, name, env } = config.app;

app.listen(port, () => {
  console.log(`[${name}] Server running on http://localhost:${port} (${env})`);
  if (!isSupabaseConfigured()) {
    console.warn(
      '[Supabase] Placeholder credentials detected. Update backend/config/index.ts to connect to Supabase.'
    );
  }
  startTeacherAbsenceScheduler();
});
