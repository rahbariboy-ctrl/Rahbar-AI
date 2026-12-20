export interface EnvVarGuide {
  key: string;
  label: string;
  requiredForFeature: string;
  required: boolean;
  whereToFind: string;
  securityNote: string;
  examplePlaceholder: string;
}

export interface IntegrationGuideEntry {
  providerKey: string;
  title: string;
  category: 'core' | 'ai' | 'database' | 'social' | 'communication';
  summary: string;
  portalLabel: string;
  portalUrl: string;
  envVars: EnvVarGuide[];
  steps: string[];
  adapterNote: string;
}

export const INTEGRATION_GUIDES: IntegrationGuideEntry[] = [
  {
    providerKey: 'supabase',
    title: 'Supabase PostgreSQL & Auto-Sync',
    category: 'database',
    summary:
      'Syncs all 21 RAHBAR AI tables remotely using compact delta-sync. Only changed rows are pushed to keep database usage minimal.',
    portalLabel: 'Open Supabase Dashboard',
    portalUrl: 'https://supabase.com/dashboard',
    envVars: [
      {
        key: 'SUPABASE_URL',
        label: 'Project URL',
        requiredForFeature: 'Supabase remote sync',
        required: true,
        whereToFind:
          'Supabase Dashboard → Select Project → Project Settings → Data API (or API) → Project URL (https://<ref>.supabase.co).',
        securityNote: 'Safe identifier URL, still configured in server environment variables.',
        examplePlaceholder: 'https://your-project-ref.supabase.co',
      },
      {
        key: 'SUPABASE_SERVICE_ROLE_KEY',
        label: 'Service Role Secret Key',
        requiredForFeature: 'Server-side 21-table sync',
        required: true,
        whereToFind:
          'Supabase Dashboard → Project Settings → API Keys → service_role (secret) key. On newer dashboards look under "Secret keys".',
        securityNote: 'SERVER-ONLY secret. Never place in browser code, Git, or Android APK.',
        examplePlaceholder: '',
      },
      {
        key: 'SUPABASE_ANON_KEY',
        label: 'Anon / Publishable Public Key',
        requiredForFeature: 'Optional future direct Auth/RLS client',
        required: false,
        whereToFind:
          'Supabase Dashboard → Project Settings → API Keys → anon (public) key (or "Publishable key").',
        securityNote: 'Optional for current server-side sync; protected by Row Level Security.',
        examplePlaceholder: '',
      },
    ],
    steps: [
      'Create a project at supabase.com/dashboard (Free tier works).',
      'Open SQL Editor → New query, paste supabase/migrations/002_rahbar_compact_supabase.sql, and click Run once to create all 21 tables + RLS.',
      'Open Project Settings → API (or API Keys) and copy Project URL, service_role secret key, and optionally anon public key.',
      'Add SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (and optional SUPABASE_ANON_KEY) to your server environment secrets — never inside browser code.',
      'Return here and click "Test & Sync Now" to verify live PostgreSQL connectivity.',
    ],
    adapterNote:
      'Active server adapter ready. Falls back cleanly to local persistent JSON until SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.',
  },
  {
    providerKey: 'gemini',
    title: 'Google Gemini API',
    category: 'ai',
    summary:
      'Primary intelligence engine powering Chat, Grounded Research, Master Agent, Creative blueprints, and voice transcription.',
    portalLabel: 'Open Google AI Studio',
    portalUrl: 'https://aistudio.google.com/apikey',
    envVars: [
      {
        key: 'GEMINI_API_KEY',
        label: 'Gemini API Key',
        requiredForFeature: 'All AI chat, agent, and research features',
        required: true,
        whereToFind:
          'Google AI Studio (aistudio.google.com/apikey) → Create API Key → Select Google Cloud project.',
        securityNote: 'SERVER-ONLY secret managed via environment secrets.',
        examplePlaceholder: '',
      },
    ],
    steps: [
      'Sign in at aistudio.google.com/apikey.',
      'Click "Create API key" and copy the generated server key.',
      'Configure GEMINI_API_KEY in your hosting / AI Studio server secrets.',
      'Click "Verify Status" on this page to confirm Connected status.',
    ],
    adapterNote: 'Active primary engine (100% Gemini-only fast router).',
  },
  {
    providerKey: 'core',
    title: 'Core Server & Security Config',
    category: 'core',
    summary:
      'Server-side session cookie signing secret and public deployment host URL used across web and Android companion clients.',
    portalLabel: 'Node.js Crypto Guide',
    portalUrl: 'https://nodejs.org/api/crypto.html',
    envVars: [
      {
        key: 'SESSION_SECRET',
        label: 'Session Signing Secret',
        requiredForFeature: 'Production HTTP-only cookie signing',
        required: true,
        whereToFind:
          'Not from a dashboard — generate locally with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
        securityNote: 'Keep private on the server; rotating it signs out active sessions.',
        examplePlaceholder: '',
      },
      {
        key: 'APP_URL',
        label: 'Public App URL',
        requiredForFeature: 'OAuth redirects & Android companion backend URL',
        required: false,
        whereToFind:
          'Your deployed server URL from your hosting dashboard (e.g., AI Studio / Cloud Run URL shown in the preview/deploy panel).',
        securityNote: 'Public URL (no secrets). Must match OAuth redirect URIs when added.',
        examplePlaceholder: 'https://your-app-url.run.app',
      },
    ],
    steps: [
      'Generate a random 64-character hex string for SESSION_SECRET using Node.js crypto or OpenSSL.',
      'Set APP_URL to the HTTPS URL of your running backend server.',
      'For the Android app, only the public backend URL is needed in build.gradle.kts (never API keys).',
    ],
    adapterNote:
      'Local dev falls back to a built-in default session key; always set a random SESSION_SECRET in production.',
  },
  {
    providerKey: 'youtube',
    title: 'YouTube Data API v3',
    category: 'social',
    summary: 'Required to upload videos, shorts, titles, and manage playlists directly from Social Media drafts.',
    portalLabel: 'Google Cloud Console',
    portalUrl: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
    envVars: [
      {
        key: 'YOUTUBE_CLIENT_ID',
        label: 'OAuth Client ID',
        requiredForFeature: 'YouTube channel connection',
        required: true,
        whereToFind:
          'Google Cloud Console → APIs & Services → Library → enable YouTube Data API v3 → Credentials → Create OAuth 2.0 Client ID.',
        securityNote: 'Requires authorized redirect URI matching APP_URL.',
        examplePlaceholder: '',
      },
    ],
    steps: [
      'Open Google Cloud Console and select or create a project.',
      'Enable "YouTube Data API v3" under APIs & Services → Library.',
      'Configure OAuth consent screen and add youtube.upload + youtube.readonly scopes.',
      'Create an OAuth 2.0 Client ID (Web application) and keep its secret strictly on the server.',
    ],
    adapterNote: 'Social drafts work locally today; direct publishing activates once the OAuth server adapter is wired.',
  },
  {
    providerKey: 'instagram',
    title: 'Instagram Graph API',
    category: 'social',
    summary: 'Publishes Reels, carousels, and image captions to Instagram Business/Creator accounts.',
    portalLabel: 'Meta for Developers',
    portalUrl: 'https://developers.facebook.com/apps/',
    envVars: [
      {
        key: 'INSTAGRAM_APP_ID',
        label: 'Meta App ID & Token',
        requiredForFeature: 'Instagram publishing',
        required: true,
        whereToFind:
          'Meta for Developers → My Apps → Create App (Business) → Add Instagram Graph API → Link Instagram Business Account to a Facebook Page.',
        securityNote: 'Store long-lived tokens strictly in server environment secrets.',
        examplePlaceholder: '',
      },
    ],
    steps: [
      'Convert your Instagram profile to a Business or Creator account and link it to a Facebook Page.',
      'Create a Business App at developers.facebook.com/apps.',
      'Request instagram_basic and instagram_content_publish permissions.',
      'Generate a long-lived System User token in Meta Business Settings.',
    ],
    adapterNote: 'Approval-gated draft generation works locally; live Meta OAuth publishing is not yet connected.',
  },
  {
    providerKey: 'facebook',
    title: 'Facebook Pages API',
    category: 'social',
    summary: 'Posts approved updates and schedules content for Facebook Pages.',
    portalLabel: 'Meta for Developers',
    portalUrl: 'https://developers.facebook.com/tools/explorer/',
    envVars: [
      {
        key: 'FACEBOOK_PAGE_ID',
        label: 'Facebook Page ID & Token',
        requiredForFeature: 'Facebook Page publishing',
        required: true,
        whereToFind:
          'Facebook Page → About → Page Transparency (Page ID), and Meta Graph API Explorer / Business Settings for Page Access Token.',
        securityNote: 'Never commit Page Access Tokens or embed them in client code.',
        examplePlaceholder: '',
      },
    ],
    steps: [
      'Open Meta for Developers → Create Business App → Add Pages API.',
      'Use Business Settings → System Users to generate a permanent Page Access Token with pages_manage_posts.',
      'Copy the numeric Page ID from your Facebook Page settings.',
    ],
    adapterNote: 'Drafts are generated and stored locally; live Page publishing requires connecting the Meta adapter.',
  },
  {
    providerKey: 'whatsapp',
    title: 'WhatsApp Business Cloud API',
    category: 'communication',
    summary: 'Sends approved messages to verified contacts via Meta’s official WhatsApp Cloud API.',
    portalLabel: 'Meta WhatsApp Setup',
    portalUrl: 'https://developers.facebook.com/apps/',
    envVars: [
      {
        key: 'WHATSAPP_PHONE_NUMBER_ID',
        label: 'Phone Number ID & Access Token',
        requiredForFeature: 'Official WhatsApp messaging',
        required: true,
        whereToFind:
          'Meta for Developers → Your App → WhatsApp → API Setup → Phone Number ID and Business Account ID; create permanent token under Business Settings → System Users.',
        securityNote: 'Only verified contacts are allowed by RAHBAR security policy.',
        examplePlaceholder: '',
      },
    ],
    steps: [
      'Create a Business App at developers.facebook.com and add the "WhatsApp" product.',
      'Copy Phone Number ID from WhatsApp → API Setup.',
      'Create a System User with whatsapp_business_messaging permission to obtain a permanent server token.',
      'Configure webhook callback URL if receiving replies.',
    ],
    adapterNote: 'Message drafting and verified-contact gating work now; outbound Cloud API sending is not connected yet.',
  },
  {
    providerKey: 'telegram',
    title: 'Telegram Bot API',
    category: 'communication',
    summary: 'Delivers approved alerts and messages via your own official Telegram bot.',
    portalLabel: 'Telegram BotFather',
    portalUrl: 'https://t.me/BotFather',
    envVars: [
      {
        key: 'TELEGRAM_BOT_TOKEN',
        label: 'Bot Token',
        requiredForFeature: 'Telegram bot messaging',
        required: true,
        whereToFind:
          'Open Telegram → Search @BotFather → Send /newbot → Choose name & username → Copy the HTTP API Token.',
        securityNote: 'Keep your Bot Token strictly server-side; anyone with it controls the bot.',
        examplePlaceholder: '',
      },
    ],
    steps: [
      'Open Telegram and start a chat with @BotFather (verified blue checkmark).',
      'Send /newbot, enter a display name and a username ending in "bot".',
      'Copy the returned Bot Token and save it in server secrets.',
      'Have each recipient send /start to your bot so it can message their chat ID.',
    ],
    adapterNote: 'Drafting works locally; live bot dispatch requires connecting the server-side Telegram webhook/sender.',
  },
  {
    providerKey: 'gmail',
    title: 'Gmail / Google Workspace Mail',
    category: 'communication',
    summary: 'Sends approved email drafts through your Gmail account using Google OAuth 2.0.',
    portalLabel: 'Google Cloud Console',
    portalUrl: 'https://console.cloud.google.com/apis/library/gmail.googleapis.com',
    envVars: [
      {
        key: 'GOOGLE_CLIENT_ID',
        label: 'Google OAuth Client ID',
        requiredForFeature: 'Gmail send & compose',
        required: true,
        whereToFind:
          'Google Cloud Console → APIs & Services → Library → enable Gmail API → Credentials → OAuth 2.0 Client ID.',
        securityNote: 'Use least-privilege scopes (gmail.compose, gmail.send) and verified recipients.',
        examplePlaceholder: '',
      },
    ],
    steps: [
      'Open Google Cloud Console and enable the Gmail API.',
      'Configure OAuth Consent Screen and add test user email(s).',
      'Create an OAuth 2.0 Client ID with authorized redirect URI matching your app URL.',
      'Use client-side OAuth tokens passed securely to the backend when enabling live send.',
    ],
    adapterNote: 'Email drafts work locally today; live Gmail sending requires Google OAuth setup.',
  },
];

export const CORE_ENV_KEYS = [
  'GEMINI_API_KEY',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_ANON_KEY',
  'SESSION_SECRET',
  'APP_URL',
] as const;

export function getIntegrationGuideByProvider(
  providerKey: string
): IntegrationGuideEntry | undefined {
  return INTEGRATION_GUIDES.find((g) => g.providerKey === providerKey);
}

export function buildEnvTemplate(
  includeOptionalAdapters = false
): string {
  const lines: string[] = [
    '# RAHBAR AI — Server Environment Template (keep real secrets private)',
    '# Primary AI',
    'GEMINI_API_KEY=""',
    '',
    '# Server Security & Host',
    'APP_URL=""',
    'SESSION_SECRET=""',
    '',
    '# Supabase PostgreSQL & Auto-Sync (21 compact tables)',
    'SUPABASE_URL=""',
    'SUPABASE_SERVICE_ROLE_KEY=""',
    'SUPABASE_ANON_KEY=""',
  ];

  if (includeOptionalAdapters) {
    lines.push(
      '',
      '# Optional Social & Messaging Credentials (for future live adapters)',
      'YOUTUBE_CLIENT_ID=""',
      'INSTAGRAM_APP_ID=""',
      'FACEBOOK_PAGE_ID=""',
      'WHATSAPP_PHONE_NUMBER_ID=""',
      'TELEGRAM_BOT_TOKEN=""',
      'GOOGLE_CLIENT_ID=""'
    );
  }

  return `${lines.join('\n')}\n`;
}

export function computeIntegrationReadiness(
  providerKey: string,
  envChecklist: Record<string, boolean>
): { ready: boolean; missingRequired: string[]; configuredCount: number; totalCount: number } {
  const guide = getIntegrationGuideByProvider(providerKey);
  if (!guide) {
    return { ready: false, missingRequired: [], configuredCount: 0, totalCount: 0 };
  }

  const requiredVars = guide.envVars.filter((v) => v.required);
  const missingRequired = requiredVars
    .filter((v) => !envChecklist[v.key])
    .map((v) => v.key);
  const configuredCount = guide.envVars.filter((v) => Boolean(envChecklist[v.key])).length;

  return {
    ready: requiredVars.length > 0 && missingRequired.length === 0,
    missingRequired,
    configuredCount,
    totalCount: guide.envVars.length,
  };
}

export function summarizeEnvChecklist(
  envChecklist: Record<string, boolean>,
  keys: readonly string[] = CORE_ENV_KEYS
): { configured: number; missing: string[]; total: number } {
  const missing = keys.filter((k) => !envChecklist[k]);
  return {
    configured: keys.length - missing.length,
    missing,
    total: keys.length,
  };
}
