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
    url: 'https://ecqntzcmjqekajqssbns.supabase.co',
    anonKey:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVjcW50emNtanFla2FqcXNzYm5zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMDIzMzMsImV4cCI6MjExMTg3ODMzM30.B6BTTRGR0MvuCdgjR2HZmMgVhq4W6X57RRGQmhM5sBk',
    serviceRoleKey:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVjcW50emNtanFla2FqcXNzYm5zIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NjMwMjMzMywiZXhwIjoyMTExODc4MzMzfQ.Es5Qwd1xgGkMl2dY0xBWSEXfjSmXcSU8fQye_f9wJO8',
  },
  auth: {
    jwtSecret: 'ittar-ubma-hackathon-jwt-secret-2026',
    jwtExpiresIn: '12h',
    qrHmacSecret: 'ittar-ubma-qr-hmac-secret-2026',
    qrWindowSeconds: 20,
    qrGraceSeconds: 5,
    enforceQrTimeWindow: false,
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
