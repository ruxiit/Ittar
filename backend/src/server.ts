import config from '../config/index.js';
import { isSupabaseConfigured } from '../config/supabase.js';
import app from './app.js';
import { ensureStoreHydrated } from './data/store.js';
import { startTeacherAbsenceScheduler } from './services/teacher-absence.service.js';
import { warmUpTimetableCache } from './services/timetable-data.service.js';

const { port, name, env } = config.app;

app.listen(port, () => {
  console.log(`[${name}] Server running on http://localhost:${port} (${env})`);
  if (!isSupabaseConfigured()) {
    console.warn(
      '[Supabase] Placeholder credentials detected. Update backend/config/index.ts to connect to Supabase.'
    );
  }
  const warmTimer = setTimeout(() => {
    void ensureStoreHydrated().then(() => warmUpTimetableCache());
  }, 50);
  if (typeof warmTimer.unref === 'function') {
    warmTimer.unref();
  }
  startTeacherAbsenceScheduler();
});
