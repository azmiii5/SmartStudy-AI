import dotenv from 'dotenv';

dotenv.config();

export function isValidHttpUrl(value?: string): value is string {
  if (!value || value.includes('your_supabase_url')) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  openRouterApiKey: process.env.OPENROUTER_API_KEY || '',
  openRouterModel: process.env.OPENROUTER_MODEL || 'openrouter/free',
  openRouterFallbackModels: (process.env.OPENROUTER_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
  openRouterAppName: process.env.OPENROUTER_APP_NAME || 'SmartStudy AI',
  openRouterSiteUrl: process.env.OPENROUTER_SITE_URL || 'http://localhost:5173',
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 45000,
};

export function isSupabaseConfigured(): boolean {
  return (
    isValidHttpUrl(env.supabaseUrl) &&
    Boolean(env.supabaseAnonKey && !env.supabaseAnonKey.includes('your_supabase_anon_key'))
  );
}

export function isOpenRouterConfigured(): boolean {
  return Boolean(
    env.openRouterApiKey &&
      !env.openRouterApiKey.includes('your_api_key') &&
      env.openRouterApiKey.trim().length > 10
  );
}
