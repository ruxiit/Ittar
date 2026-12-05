import fs from 'node:fs';
import path from 'node:path';
import type { AppConfig } from '../src/types/domain.js';

if (process.env.ITTAR_TEST_MODE !== '1') {
  const envCandidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'backend/.env'),
  ];
  for (const envPath of envCandidates) {
    if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
      try {
        process.loadEnvFile(envPath);
      } catch {
        // Ignore malformed optional .env file
      }
      break;
    }
  }
}

/**
 * Centralized application configuration.
 * All settings are stored directly here instead of using .env files.
 *
 * The HTTP port can still be overridden at runtime with the PORT environment
 * variable; scripts/dev.mjs uses that to pick a free port when the default one
 * is already taken on the machine. The default (5000) is unchanged, so the
 * Docker image and docker-compose mapping keep working as before.
 */
const port = Number(process.env.PORT ?? 5000);
const resendApiKey =
  process.env.RESEND_API_KEY ?? 're_2ajqeRSK_4dJqaRnFtVGQD2dfqeTd7VD5';

const config: AppConfig = {
  app: {
    name: 'Ittar Backend',
    port,
    env: process.env.NODE_ENV ?? 'development',
    corsOrigin:
      process.env.CORS_ORIGIN ??
      'http://localhost:3000,https://ittar-phi.vercel.app',
  },
  supabase: {
    url: process.env.SUPABASE_URL ?? 'https://ecqntzcmjqekajqssbns.supabase.co',
    anonKey:
      process.env.SUPABASE_ANON_KEY ??
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVjcW50emNtanFla2FqcXNzYm5zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMDIzMzMsImV4cCI6MjExMTg3ODMzM30.B6BTTRGR0MvuCdgjR2HZmMgVhq4W6X57RRGQmhM5sBk',
    serviceRoleKey:
      process.env.SUPABASE_SERVICE_ROLE_KEY ??
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVjcW50emNtanFla2FqcXNzYm5zIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NjMwMjMzMywiZXhwIjoyMTExODc4MzMzfQ.Es5Qwd1xgGkMl2dY0xBWSEXfjSmXcSU8fQye_f9wJO8',
  },
  auth: {
    jwtSecret:
      process.env.JWT_SECRET ?? 'ittar-ubma-hackathon-jwt-secret-2026',
    jwtExpiresIn: '12h',
    qrHmacSecret:
      process.env.QR_HMAC_SECRET ?? 'ittar-ubma-qr-hmac-secret-2026',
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
    r13BaseUrl: `http://localhost:${port}/api/mocks/r13`,
    progresBaseUrl: `http://localhost:${port}/api/mocks/progres`,
  },
  email: {
    enabled: process.env.EMAIL_NOTIFICATIONS_ENABLED !== 'false',
    from:
      process.env.EMAIL_FROM ??
      (resendApiKey
        ? 'Ittar UBMA <onboarding@resend.dev>'
        : 'Ittar · UBMA <no-reply@ittar.ubma.dz>'),
    overrideTo:
      process.env.EMAIL_OVERRIDE_TO ?? 'sidahmedlokmanguelati@gmail.com',
    appUrl: process.env.FRONTEND_URL ?? 'https://ittar-phi.vercel.app',
    resendApiKey,
    webhookUrl: process.env.EMAIL_WEBHOOK_URL ?? '',
    webhookSecret: process.env.EMAIL_WEBHOOK_SECRET ?? '',
    smtp: {
      host: process.env.SMTP_HOST ?? '',
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER ?? '',
      pass: process.env.SMTP_PASS ?? '',
    },
  },
};

export default config;
