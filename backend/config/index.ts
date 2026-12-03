import type { AppConfig } from '../src/types/domain.js';

/**
 * Centralized application configuration.
 * All settings are stored directly here instead of using .env files.
 */
const config: AppConfig = {
  app: {
    name: 'Ittar Backend',
    port: 5000,
    env: 'development',
    corsOrigin: 'http://localhost:3000',
  },
  supabase: {
    // Replace these placeholders with your actual Supabase project credentials
    url: 'https://YOUR_PROJECT_ID.supabase.co',
    anonKey: 'YOUR_SUPABASE_ANON_KEY',
    serviceRoleKey: 'YOUR_SUPABASE_SERVICE_ROLE_KEY',
  },
  auth: {
    jwtSecret: 'ittar-ubma-hackathon-jwt-secret-2026',
    jwtExpiresIn: '12h',
    qrHmacSecret: 'ittar-ubma-qr-hmac-secret-2026',
    qrWindowSeconds: 20,
    qrGraceSeconds: 5,
  },
  storage: {
    resourcesBucket: 'course-resources',
    justificationsBucket: 'absence-justifications',
    signedUrlTtlSeconds: 60,
  },
  externalMocks: {
    timeoutMs: 2000,
    r13BaseUrl: 'http://localhost:5000/api/mocks/r13',
    progresBaseUrl: 'http://localhost:5000/api/mocks/progres',
  },
};

export default config;
