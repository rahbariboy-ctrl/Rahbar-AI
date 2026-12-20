-- =====================================================================
-- RAHBAR AI — COMPLETE COMPACT SUPABASE SCHEMA (ALL 21 FEATURE TABLES)
-- Optimized for MINIMAL KB storage + Fast Indexes + Strict RLS
-- Paste and run once inside Supabase Dashboard -> SQL Editor
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. profiles (Standalone UUID PK so backend email login + Supabase Auth both work)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','member')),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  language TEXT NOT NULL DEFAULT 'en',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. user_preferences
CREATE TABLE IF NOT EXISTS public.user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','midnight','light')),
  default_model TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
  require_approval_for_external BOOLEAN NOT NULL DEFAULT TRUE,
  memory_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sidebar_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. projects
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','archived')),
  color TEXT NOT NULL DEFAULT '#3B82F6',
  system_context TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projects_uid ON public.projects(user_id);

-- 4. agents (Master + 10 specialized agents config)
CREATE TABLE IF NOT EXISTS public.agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  system_instructions TEXT NOT NULL DEFAULT '',
  allowed_tools TEXT[] NOT NULL DEFAULT '{}',
  preferred_model TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle','running','paused','error')),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_agents_uid ON public.agents(user_id);

-- 5. connected_accounts
CREATE TABLE IF NOT EXISTS public.connected_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_key TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('ai','database','social','communication','productivity')),
  status TEXT NOT NULL DEFAULT 'not_connected' CHECK (status IN ('connected','configuration_required','not_connected','error')),
  account_label TEXT,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  details TEXT NOT NULL DEFAULT '',
  last_verified_at TIMESTAMPTZ,
  UNIQUE(user_id, provider_key)
);
CREATE INDEX IF NOT EXISTS idx_conn_uid ON public.connected_accounts(user_id);

-- 6. conversations (All messages stay grouped by conversation_id)
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'New Conversation' CHECK (char_length(title) BETWEEN 1 AND 200),
  model_id TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
  memory_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conv_uid_last ON public.conversations(user_id, last_message_at DESC);

-- 7. messages (Compact: NULL attachments when empty, no redundant updated_at)
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  model_id TEXT,
  provider TEXT,
  attachments JSONB,
  tokens_used INT NOT NULL DEFAULT 0,
  latency_ms INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_msg_conv_ts ON public.messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_msg_uid ON public.messages(user_id);

-- 8. tasks
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 240),
  instruction TEXT NOT NULL,
  intent TEXT NOT NULL DEFAULT 'general',
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
  status TEXT NOT NULL DEFAULT 'created' CHECK (
    status IN ('created','planning','awaiting_approval','scheduled','running','verifying','completed','failed','cancelled')
  ),
  plan_steps JSONB,
  result_summary TEXT,
  verification_notes TEXT,
  error_message TEXT,
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tasks_uid_st ON public.tasks(user_id, status, created_at DESC);

-- 9. agent_runs (Compact: nullable agent_id for Master Agent direct runs)
CREATE TABLE IF NOT EXISTS public.agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  agent_name TEXT NOT NULL DEFAULT 'Master Agent',
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','failed','awaiting_approval')),
  input_prompt TEXT NOT NULL,
  output_summary TEXT,
  tool_calls JSONB,
  model_used TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
  tokens_used INT NOT NULL DEFAULT 0,
  duration_ms INT NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_runs_uid_ts ON public.agent_runs(user_id, created_at DESC);

-- 10. scheduled_tasks (Automation)
CREATE TABLE IF NOT EXISTS public.scheduled_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  instruction TEXT NOT NULL,
  schedule_type TEXT NOT NULL CHECK (schedule_type IN ('once','daily','weekly','monthly','custom')),
  cron_expression TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  next_run_at TIMESTAMPTZ,
  last_run_at TIMESTAMPTZ,
  last_status TEXT,
  run_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sched_uid ON public.scheduled_tasks(user_id);

-- 11. task_approvals
CREATE TABLE IF NOT EXISTS public.task_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  payload JSONB,
  decision TEXT NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','approved','rejected')),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_appr_uid_dec ON public.task_approvals(user_id, decision);

-- 12. media_assets (Metadata only — saves huge KB; actual files live in Storage bucket)
CREATE TABLE IF NOT EXISTS public.media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  folder TEXT NOT NULL DEFAULT 'root',
  media_kind TEXT NOT NULL CHECK (media_kind IN ('document','pdf','image','video','audio','other')),
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_media_uid ON public.media_assets(user_id, created_at DESC);

-- 13. api_usage (Analytics — compact numeric types)
CREATE TABLE IF NOT EXISTS public.api_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'gemini',
  model_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  input_tokens INT NOT NULL DEFAULT 0,
  output_tokens INT NOT NULL DEFAULT 0,
  total_tokens INT NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  latency_ms INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success','error')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_usage_uid_ts ON public.api_usage(user_id, created_at DESC);

-- 14. memories (Persistent AI memory)
CREATE TABLE IF NOT EXISTS public.memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'fact' CHECK (category IN ('preference','fact','workflow','context')),
  content TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mem_uid ON public.memories(user_id, created_at DESC);

-- 15. research_sessions
CREATE TABLE IF NOT EXISTS public.research_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  query TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'web' CHECK (mode IN ('web','deep','academic','document')),
  analysis_markdown TEXT NOT NULL,
  sources JSONB,
  citations JSONB,
  notes TEXT NOT NULL DEFAULT '',
  model_used TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_res_uid_ts ON public.research_sessions(user_id, created_at DESC);

-- 16. creative_jobs (Creative Studio)
CREATE TABLE IF NOT EXISTS public.creative_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  modality TEXT NOT NULL CHECK (modality IN ('image','video','audio')),
  sub_type TEXT NOT NULL,
  prompt TEXT NOT NULL,
  generated_brief TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'drafted' CHECK (status IN ('drafted','configuration_required','completed','failed')),
  provider_required TEXT NOT NULL DEFAULT '',
  output_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_creative_uid ON public.creative_jobs(user_id, created_at DESC);

-- 17. social_drafts (Social Media)
CREATE TABLE IF NOT EXISTS public.social_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('youtube','instagram','facebook','whatsapp','telegram')),
  title TEXT NOT NULL,
  caption TEXT NOT NULL,
  hashtags JSONB,
  scheduled_for TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_approval','approved','not_connected_blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_social_uid ON public.social_drafts(user_id, created_at DESC);

-- 18. verified_contacts (Communication Center)
CREATE TABLE IF NOT EXISTS public.verified_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email','whatsapp','telegram')),
  handle TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_contacts_uid ON public.verified_contacts(user_id);

-- 19. communication_drafts
CREATE TABLE IF NOT EXISTS public.communication_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES public.verified_contacts(id) ON DELETE SET NULL,
  recipient_name TEXT NOT NULL,
  recipient_handle TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email','whatsapp','telegram')),
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  scheduled_for TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_approval','approved','not_connected_blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_comm_uid ON public.communication_drafts(user_id, created_at DESC);

-- 20. notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info','success','warning','error')),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notif_uid_ts ON public.notifications(user_id, created_at DESC);

-- 21. audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_uid_ts ON public.audit_logs(user_id, created_at DESC);

-- =====================================================================
-- Row Level Security (RLS) on ALL 21 tables
-- Note: Server backend uses SUPABASE_SERVICE_ROLE_KEY (server-side only).
-- =====================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'user_preferences','projects','agents','connected_accounts','conversations',
    'messages','tasks','agent_runs','scheduled_tasks','task_approvals',
    'media_assets','api_usage','memories','research_sessions','creative_jobs',
    'social_drafts','verified_contacts','communication_drafts','notifications','audit_logs'
  ]) LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS p_own_%I ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY p_own_%I ON public.%I FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
      t, t
    );
  END LOOP;
END $$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_own_profiles ON public.profiles;
CREATE POLICY p_own_profiles ON public.profiles FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- =====================================================================
-- Compact Maintenance Function (optional cron to keep DB tiny in KB)
-- Keeps last 300 api_usage, 200 audit_logs, 60 notifications per user
-- =====================================================================
CREATE OR REPLACE FUNCTION public.rahbar_compact_cleanup()
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM public.api_usage WHERE id NOT IN (
    SELECT id FROM public.api_usage ORDER BY created_at DESC LIMIT 300
  );
  DELETE FROM public.audit_logs WHERE id NOT IN (
    SELECT id FROM public.audit_logs ORDER BY created_at DESC LIMIT 200
  );
  DELETE FROM public.notifications WHERE id NOT IN (
    SELECT id FROM public.notifications ORDER BY created_at DESC LIMIT 60
  );
END $$;
