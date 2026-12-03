/**
 * Centralized application configuration.
 * All settings are stored directly here instead of using .env files.
 */
const config = {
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
};

export default config;
