import dotenv from 'dotenv';
import { ConfiguredModelInfo, SystemCapabilities } from '../../src/types/rahbar.ts';

dotenv.config();

export function getEnvConfig() {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const supabaseServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const rawSessionSecret = (process.env.SESSION_SECRET || '').trim();
  const rawAppUrl = (process.env.APP_URL || '').trim();
  const sessionSecret =
    rawSessionSecret || 'rahbar-ai-local-session-signing-key-change-in-prod';

  const hasSupabaseUrl = Boolean(supabaseUrl);
  const hasSupabaseAnonKey = Boolean(supabaseAnonKey);
  const hasSupabaseServiceKey = Boolean(supabaseServiceKey);
  const hasCustomSessionSecret = Boolean(
    rawSessionSecret &&
      rawSessionSecret !== 'CHANGE_ME_TO_A_RANDOM_64_CHAR_HEX_STRING'
  );
  const hasAppUrl = Boolean(rawAppUrl && rawAppUrl !== 'MY_APP_URL');

  return {
    port: Number(process.env.PORT || 3000),
    appUrl: hasAppUrl ? rawAppUrl : 'http://localhost:3000',
    hasAppUrl,
    hasCustomSessionSecret,
    hasGemini: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
    hasOpenAI: false,
    hasAnthropic: false,
    hasPerplexity: false,
    hasSupabaseUrl,
    hasSupabaseAnonKey,
    hasSupabaseServiceKey,
    hasSupabase: hasSupabaseUrl && hasSupabaseServiceKey,
    supabaseUrl,
    supabaseServiceKey,
    geminiKey,
    sessionSecret,
  };
}

export const GEMINI_FAST_MODELS: ConfiguredModelInfo[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Super Fast)',
    provider: 'gemini',
    providerName: 'Google Gemini',
    tier: 'fast',
    supportsStreaming: true,
    supportsMultimodal: true,
    supportsSearchGrounding: true,
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium (Smart & Fast)',
    provider: 'gemini',
    providerName: 'Google Gemini',
    tier: 'primary',
    supportsStreaming: true,
    supportsMultimodal: true,
    supportsSearchGrounding: true,
  },
];

export function getSystemCapabilities(): SystemCapabilities {
  const cfg = getEnvConfig();
  return {
    configuredModels: cfg.hasGemini ? GEMINI_FAST_MODELS : [],
    providers: [
      {
        key: 'gemini',
        name: 'Google Gemini (Only Active AI)',
        configured: cfg.hasGemini,
        statusLabel: cfg.hasGemini ? 'Connected' : 'Configuration Required',
      },
    ],
    databaseMode: cfg.hasSupabase ? 'supabase_postgresql' : 'local_persistent_store',
    supabaseConfigured: cfg.hasSupabase,
  };
}
