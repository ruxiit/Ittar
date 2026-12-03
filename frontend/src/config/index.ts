/**
 * Centralized frontend configuration.
 * All settings are stored here instead of using .env files.
 */
const config = {
  apiBaseUrl: 'http://localhost:5000/api',
} as const;

export default config;
