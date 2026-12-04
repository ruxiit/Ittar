/**
 * Centralized frontend configuration.
 * All settings are stored here instead of using .env files.
 */
const config = {
  apiBaseUrl: 'http://localhost:5000/api',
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
