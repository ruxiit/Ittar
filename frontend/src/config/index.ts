/**
 * Centralized frontend configuration.
 * All settings are stored here instead of using .env files.
 *
 * `apiBaseUrl` follows whatever port the backend ended up on: scripts/dev.mjs
 * exports NEXT_PUBLIC_API_BASE_URL when it has to move the API off port 5000.
 * The default (5000) is unchanged, so production/Docker builds are unaffected.
 */
const config = {
  apiBaseUrl:
    process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:5000/api',
} as const;

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(config.apiBaseUrl);
      const host = window.location.hostname;
      if (
        parsed.hostname === 'localhost' &&
        host &&
        host !== 'localhost' &&
        host !== '::1'
      ) {
        const port = parsed.port || '5000';
        return `${window.location.protocol}//${host}:${port}${parsed.pathname.replace(/\/+$/, '')}`;
      }
    } catch {
      // fall back to configured apiBaseUrl
    }
  }
  return config.apiBaseUrl;
}

export default config;
