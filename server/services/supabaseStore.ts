import type { RahbarDatabase } from './database.ts';
import { getEnvConfig } from '../config/env.ts';

type CollectionKey = keyof RahbarDatabase;

interface TableSpec<K extends CollectionKey = CollectionKey> {
  key: K;
  table: string;
  pk?: string;
  toRow: (item: RahbarDatabase[K][number]) => Record<string, unknown>;
  fromRow: (row: Record<string, unknown>) => RahbarDatabase[K][number];
}

// Ordered parent -> child for safe FK upserts; deletes run in reverse order.
const TABLE_SPECS: TableSpec[] = [
  {
    key: 'profiles',
    table: 'profiles',
    toRow: (r: any) => ({
      id: r.id,
      email: r.email,
      full_name: r.fullName,
      avatar_url: r.avatarUrl || null,
      role: r.role || 'owner',
      timezone: r.timezone || 'UTC',
      language: r.language || 'en',
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      email: String(r.email),
      fullName: String(r.full_name || ''),
      avatarUrl: String(r.avatar_url || ''),
      role: (r.role as 'owner' | 'member') || 'owner',
      timezone: String(r.timezone || 'UTC'),
      language: String(r.language || 'en'),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at || r.created_at),
    }),
  },
  {
    key: 'preferences',
    table: 'user_preferences',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      theme: r.theme || 'dark',
      default_model: r.defaultModel || 'gemini-helium',
      require_approval_for_external: Boolean(r.requireApprovalForExternal),
      memory_enabled: Boolean(r.memoryEnabled),
      notifications_enabled: Boolean(r.notificationsEnabled),
      sidebar_collapsed: Boolean(r.sidebarCollapsed),
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      theme: (r.theme as 'dark' | 'midnight' | 'light') || 'dark',
      defaultModel: String(r.default_model || 'gemini-helium'),
      requireApprovalForExternal: Boolean(r.require_approval_for_external),
      memoryEnabled: Boolean(r.memory_enabled),
      notificationsEnabled: Boolean(r.notifications_enabled),
      sidebarCollapsed: Boolean(r.sidebar_collapsed),
      updatedAt: String(r.updated_at || new Date().toISOString()),
    }),
  },
  {
    key: 'projects',
    table: 'projects',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      name: r.name,
      description: r.description || '',
      status: r.status || 'active',
      color: r.color || '#3B82F6',
      system_context: r.systemContext || '',
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      name: String(r.name),
      description: String(r.description || ''),
      status: (r.status as 'active' | 'paused' | 'archived') || 'active',
      color: String(r.color || '#3B82F6'),
      systemContext: String(r.system_context || ''),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at || r.created_at),
    }),
  },
  {
    key: 'agents',
    table: 'agents',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      slug: r.slug,
      name: r.name,
      specialty: r.specialty,
      description: r.description,
      system_instructions: r.systemInstructions,
      allowed_tools: r.allowedTools || [],
      preferred_model: r.preferredModel || 'gemini-helium',
      status: r.status || 'idle',
      is_enabled: Boolean(r.isEnabled),
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      slug: String(r.slug),
      name: String(r.name),
      specialty: String(r.specialty || ''),
      description: String(r.description || ''),
      systemInstructions: String(r.system_instructions || ''),
      allowedTools: Array.isArray(r.allowed_tools) ? r.allowed_tools.map(String) : [],
      preferredModel: String(r.preferred_model || 'gemini-helium'),
      status: (r.status as 'idle' | 'running' | 'paused' | 'error') || 'idle',
      isEnabled: r.is_enabled !== false,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at || r.created_at),
    }),
  },
  {
    key: 'connectedAccounts',
    table: 'connected_accounts',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      provider_key: r.providerKey,
      provider_name: r.providerName,
      category: r.category,
      status: r.status,
      account_label: r.accountLabel || null,
      scopes: r.scopes || [],
      details: r.details || '',
      last_verified_at: r.lastVerifiedAt || null,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      providerKey: String(r.provider_key),
      providerName: String(r.provider_name),
      category: r.category as any,
      status: r.status as any,
      accountLabel: r.account_label ? String(r.account_label) : null,
      scopes: Array.isArray(r.scopes) ? r.scopes.map(String) : [],
      details: String(r.details || ''),
      lastVerifiedAt: r.last_verified_at ? String(r.last_verified_at) : null,
    }),
  },
  {
    key: 'conversations',
    table: 'conversations',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      project_id: r.projectId || null,
      title: r.title,
      model_id: r.modelId || 'gemini-helium',
      memory_enabled: Boolean(r.memoryEnabled),
      last_message_at: r.lastMessageAt,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: r.project_id ? String(r.project_id) : null,
      title: String(r.title || 'New Conversation'),
      modelId: String(r.model_id || 'gemini-helium'),
      memoryEnabled: r.memory_enabled !== false,
      lastMessageAt: String(r.last_message_at || r.created_at),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at || r.created_at),
    }),
  },
  {
    key: 'messages',
    table: 'messages',
    toRow: (r: any) => ({
      id: r.id,
      conversation_id: r.conversationId,
      user_id: r.userId,
      role: r.role,
      content: r.content,
      model_id: r.modelId || null,
      provider: r.provider || null,
      attachments: r.attachments && r.attachments.length > 0 ? r.attachments : null,
      tokens_used: r.tokensUsed || 0,
      latency_ms: r.latencyMs || 0,
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      conversationId: String(r.conversation_id),
      userId: String(r.user_id),
      role: r.role as 'user' | 'assistant' | 'system',
      content: String(r.content || ''),
      modelId: r.model_id ? String(r.model_id) : undefined,
      provider: r.provider ? (r.provider as any) : undefined,
      attachments: Array.isArray(r.attachments) ? r.attachments : [],
      tokensUsed: Number(r.tokens_used || 0),
      latencyMs: Number(r.latency_ms || 0),
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'tasks',
    table: 'tasks',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      project_id: r.projectId || null,
      agent_id: r.agentId || null,
      title: r.title,
      instruction: r.instruction,
      intent: r.intent || 'general',
      priority: r.priority || 'medium',
      status: r.status || 'created',
      plan_steps: r.planSteps && r.planSteps.length > 0 ? r.planSteps : null,
      result_summary: r.resultSummary || null,
      verification_notes: r.verificationNotes || null,
      error_message: r.errorMessage || null,
      requires_approval: Boolean(r.requiresApproval),
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: r.project_id ? String(r.project_id) : null,
      agentId: r.agent_id ? String(r.agent_id) : null,
      title: String(r.title || ''),
      instruction: String(r.instruction || ''),
      intent: String(r.intent || 'general'),
      priority: (r.priority as any) || 'medium',
      status: (r.status as any) || 'created',
      planSteps: Array.isArray(r.plan_steps) ? r.plan_steps : [],
      resultSummary: r.result_summary ? String(r.result_summary) : null,
      verificationNotes: r.verification_notes ? String(r.verification_notes) : null,
      errorMessage: r.error_message ? String(r.error_message) : null,
      requiresApproval: Boolean(r.requires_approval),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at || r.created_at),
    }),
  },
  {
    key: 'agentRuns',
    table: 'agent_runs',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      agent_id: r.agentId === 'master' ? null : r.agentId,
      agent_name: r.agentName || 'Master Agent',
      task_id: r.taskId || null,
      status: r.status,
      input_prompt: r.inputPrompt,
      output_summary: r.outputSummary || null,
      tool_calls: r.toolCalls && r.toolCalls.length > 0 ? r.toolCalls : null,
      model_used: r.modelUsed || 'gemini-helium',
      tokens_used: r.tokensUsed || 0,
      duration_ms: r.durationMs || 0,
      error_message: r.errorMessage || null,
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      agentId: r.agent_id ? String(r.agent_id) : 'master',
      agentName: String(r.agent_name || 'Master Agent'),
      taskId: r.task_id ? String(r.task_id) : null,
      status: r.status as any,
      inputPrompt: String(r.input_prompt || ''),
      outputSummary: r.output_summary ? String(r.output_summary) : null,
      toolCalls: Array.isArray(r.tool_calls) ? r.tool_calls : [],
      modelUsed: String(r.model_used || 'gemini-helium'),
      tokensUsed: Number(r.tokens_used || 0),
      durationMs: Number(r.duration_ms || 0),
      errorMessage: r.error_message ? String(r.error_message) : null,
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'scheduledTasks',
    table: 'scheduled_tasks',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      project_id: r.projectId || null,
      title: r.title,
      instruction: r.instruction,
      schedule_type: r.scheduleType,
      cron_expression: r.cronExpression || null,
      timezone: r.timezone || 'UTC',
      priority: r.priority || 'medium',
      is_paused: Boolean(r.isPaused),
      next_run_at: r.nextRunAt || null,
      last_run_at: r.lastRunAt || null,
      last_status: r.lastStatus || null,
      run_count: r.runCount || 0,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: r.project_id ? String(r.project_id) : null,
      title: String(r.title || ''),
      instruction: String(r.instruction || ''),
      scheduleType: r.schedule_type as any,
      cronExpression: r.cron_expression ? String(r.cron_expression) : null,
      timezone: String(r.timezone || 'UTC'),
      priority: (r.priority as any) || 'medium',
      isPaused: Boolean(r.is_paused),
      nextRunAt: r.next_run_at ? String(r.next_run_at) : null,
      lastRunAt: r.last_run_at ? String(r.last_run_at) : null,
      lastStatus: r.last_status ? (r.last_status as any) : null,
      runCount: Number(r.run_count || 0),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at || r.created_at),
    }),
  },
  {
    key: 'taskApprovals',
    table: 'task_approvals',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      task_id: r.taskId,
      action_type: r.actionType,
      summary: r.summary,
      payload: r.payload && Object.keys(r.payload).length > 0 ? r.payload : null,
      decision: r.decision || 'pending',
      decided_at: r.decidedAt || null,
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      taskId: String(r.task_id),
      actionType: String(r.action_type || ''),
      summary: String(r.summary || ''),
      payload: r.payload && typeof r.payload === 'object' ? (r.payload as Record<string, unknown>) : {},
      decision: (r.decision as any) || 'pending',
      decidedAt: r.decided_at ? String(r.decided_at) : null,
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'mediaAssets',
    table: 'media_assets',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      project_id: r.projectId || null,
      file_name: r.fileName,
      mime_type: r.mimeType,
      size_bytes: r.sizeBytes || 0,
      folder: r.folder || 'root',
      media_kind: r.mediaKind || 'other',
      storage_path: r.storagePath,
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: r.project_id ? String(r.project_id) : null,
      fileName: String(r.file_name || ''),
      mimeType: String(r.mime_type || 'application/octet-stream'),
      sizeBytes: Number(r.size_bytes || 0),
      folder: String(r.folder || 'root'),
      mediaKind: (r.media_kind as any) || 'other',
      storagePath: String(r.storage_path || ''),
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'apiUsage',
    table: 'api_usage',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      provider: r.provider || 'gemini',
      model_id: r.modelId,
      operation: r.operation,
      input_tokens: r.inputTokens || 0,
      output_tokens: r.outputTokens || 0,
      total_tokens: r.totalTokens || 0,
      estimated_cost_usd: r.estimatedCostUsd || 0,
      latency_ms: r.latencyMs || 0,
      status: r.status || 'success',
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      provider: (r.provider as any) || 'gemini',
      modelId: String(r.model_id || 'gemini-helium'),
      operation: String(r.operation || ''),
      inputTokens: Number(r.input_tokens || 0),
      outputTokens: Number(r.output_tokens || 0),
      totalTokens: Number(r.total_tokens || 0),
      estimatedCostUsd: Number(r.estimated_cost_usd || 0),
      latencyMs: Number(r.latency_ms || 0),
      status: (r.status as 'success' | 'error') || 'success',
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'memories',
    table: 'memories',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      project_id: r.projectId || null,
      category: r.category || 'fact',
      content: r.content,
      source: r.source || 'user',
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: r.project_id ? String(r.project_id) : null,
      category: (r.category as any) || 'fact',
      content: String(r.content || ''),
      source: String(r.source || 'user'),
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'researchSessions',
    table: 'research_sessions',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      project_id: r.projectId || null,
      query: r.query,
      mode: r.mode || 'web',
      analysis_markdown: r.analysisMarkdown,
      sources: r.sources && r.sources.length > 0 ? r.sources : null,
      citations: r.citations && r.citations.length > 0 ? r.citations : null,
      notes: r.notes || '',
      model_used: r.modelUsed || 'gemini-helium',
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: r.project_id ? String(r.project_id) : null,
      query: String(r.query || ''),
      mode: (r.mode as any) || 'web',
      analysisMarkdown: String(r.analysis_markdown || ''),
      sources: Array.isArray(r.sources) ? r.sources : [],
      citations: Array.isArray(r.citations) ? r.citations.map(String) : [],
      notes: String(r.notes || ''),
      modelUsed: String(r.model_used || 'gemini-helium'),
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'creativeJobs',
    table: 'creative_jobs',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      modality: r.modality,
      sub_type: r.subType,
      prompt: r.prompt,
      generated_brief: r.generatedBrief,
      status: r.status || 'drafted',
      provider_required: r.providerRequired || '',
      output_url: r.outputUrl || null,
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      modality: r.modality as any,
      subType: String(r.sub_type || ''),
      prompt: String(r.prompt || ''),
      generatedBrief: String(r.generated_brief || ''),
      status: (r.status as any) || 'drafted',
      providerRequired: String(r.provider_required || ''),
      outputUrl: r.output_url ? String(r.output_url) : null,
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'socialDrafts',
    table: 'social_drafts',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      platform: r.platform,
      title: r.title,
      caption: r.caption,
      hashtags: r.hashtags && r.hashtags.length > 0 ? r.hashtags : null,
      scheduled_for: r.scheduledFor || null,
      status: r.status || 'draft',
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      platform: r.platform as any,
      title: String(r.title || ''),
      caption: String(r.caption || ''),
      hashtags: Array.isArray(r.hashtags) ? r.hashtags.map(String) : [],
      scheduledFor: r.scheduled_for ? String(r.scheduled_for) : null,
      status: (r.status as any) || 'draft',
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'verifiedContacts',
    table: 'verified_contacts',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      name: r.name,
      channel: r.channel,
      handle: r.handle,
      is_verified: Boolean(r.isVerified),
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      name: String(r.name || ''),
      channel: r.channel as any,
      handle: String(r.handle || ''),
      isVerified: Boolean(r.is_verified),
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'communicationDrafts',
    table: 'communication_drafts',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      contact_id: r.contactId || null,
      recipient_name: r.recipientName,
      recipient_handle: r.recipientHandle,
      channel: r.channel,
      subject: r.subject || '',
      body: r.body,
      scheduled_for: r.scheduledFor || null,
      status: r.status || 'draft',
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      contactId: r.contact_id ? String(r.contact_id) : null,
      recipientName: String(r.recipient_name || ''),
      recipientHandle: String(r.recipient_handle || ''),
      channel: r.channel as any,
      subject: String(r.subject || ''),
      body: String(r.body || ''),
      scheduledFor: r.scheduled_for ? String(r.scheduled_for) : null,
      status: (r.status as any) || 'draft',
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'notifications',
    table: 'notifications',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      title: r.title,
      message: r.message,
      severity: r.severity || 'info',
      is_read: Boolean(r.isRead),
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      title: String(r.title || ''),
      message: String(r.message || ''),
      severity: (r.severity as any) || 'info',
      isRead: Boolean(r.is_read),
      createdAt: String(r.created_at),
    }),
  },
  {
    key: 'auditLogs',
    table: 'audit_logs',
    toRow: (r: any) => ({
      id: r.id,
      user_id: r.userId,
      action: r.action,
      resource_type: r.resourceType,
      resource_id: r.resourceId || null,
      details: r.details || '',
      created_at: r.createdAt,
    }),
    fromRow: (r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      action: String(r.action || ''),
      resourceType: String(r.resource_type || ''),
      resourceId: r.resource_id ? String(r.resource_id) : null,
      details: String(r.details || ''),
      createdAt: String(r.created_at),
    }),
  },
];

// Keep snapshot maps of id -> compact JSON string so only changed/new/deleted rows transfer
const lastSynced = new Map<CollectionKey, Map<string, string>>();
let syncTimer: NodeJS.Timeout | null = null;
let syncInFlight = false;
let pendingDbRef: RahbarDatabase | null = null;

export interface SupabaseSyncStatus {
  configured: boolean;
  status: 'local_only' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  lastError: string | null;
  lastTransferredBytes: number;
}

const syncState: SupabaseSyncStatus = {
  configured: false,
  status: 'local_only',
  lastSyncedAt: null,
  lastError: null,
  lastTransferredBytes: 0,
};

export function getSupabaseSyncStatus(): SupabaseSyncStatus {
  const cfg = getEnvConfig();
  return {
    ...syncState,
    configured: cfg.hasSupabase,
    status: cfg.hasSupabase ? syncState.status : 'local_only',
  };
}

function getHeaders(extra?: Record<string, string>): Record<string, string> {
  const { supabaseServiceKey } = getEnvConfig();
  return {
    apikey: supabaseServiceKey,
    Authorization: `Bearer ${supabaseServiceKey}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function supabaseFetch(path: string, init: RequestInit): Promise<Response> {
  const { supabaseUrl } = getEnvConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    return await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function hydrateDatabaseFromSupabase(
  targetDb: RahbarDatabase
): Promise<boolean> {
  const cfg = getEnvConfig();
  if (!cfg.hasSupabase) {
    syncState.configured = false;
    syncState.status = 'local_only';
    return false;
  }

  syncState.configured = true;
  syncState.status = 'syncing';
  let loadedAny = false;

  try {
    for (const spec of TABLE_SPECS) {
      const res = await supabaseFetch(`${spec.table}?select=*`, {
        method: 'GET',
        headers: getHeaders(),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Supabase read failed on "${spec.table}" (${res.status}): ${body.slice(0, 140)}`);
      }
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      const items = rows.map(spec.fromRow);
      (targetDb as any)[spec.key] = items;

      const snap = new Map<string, string>();
      for (const item of items as Array<any>) {
        const rowJson = JSON.stringify(spec.toRow(item));
        snap.set(String(item.id), rowJson);
      }
      lastSynced.set(spec.key, snap);
      if (items.length > 0) loadedAny = true;
    }

    syncState.status = 'synced';
    syncState.lastSyncedAt = new Date().toISOString();
    syncState.lastError = null;
    console.log('[RAHBAR Supabase] Hydrated all 21 feature tables from Supabase.');
    return loadedAny;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supabase hydration error';
    syncState.status = 'error';
    syncState.lastError = msg;
    console.error('[RAHBAR Supabase]', msg);
    return false;
  }
}

async function flushDiffToSupabase(db: RahbarDatabase): Promise<void> {
  const cfg = getEnvConfig();
  if (!cfg.hasSupabase) return;

  if (syncInFlight) {
    pendingDbRef = db;
    return;
  }

  syncInFlight = true;
  syncState.configured = true;
  syncState.status = 'syncing';
  let bytesSent = 0;

  try {
    const deletions: Array<{ table: string; ids: string[] }> = [];

    // 1. Upsert only new/changed rows in FK parent -> child order
    for (const spec of TABLE_SPECS) {
      const items = ((db as any)[spec.key] || []) as Array<any>;
      const prevSnap = lastSynced.get(spec.key) || new Map<string, string>();
      const nextSnap = new Map<string, string>();
      const changedRows: Array<Record<string, unknown>> = [];

      for (const item of items) {
        if (!item?.id) continue;
        const id = String(item.id);
        const row = spec.toRow(item);
        const serialized = JSON.stringify(row);
        nextSnap.set(id, serialized);
        if (prevSnap.get(id) !== serialized) {
          changedRows.push(row);
        }
      }

      const deletedIds: string[] = [];
      for (const oldId of prevSnap.keys()) {
        if (!nextSnap.has(oldId)) {
          deletedIds.push(oldId);
        }
      }
      if (deletedIds.length > 0) {
        deletions.push({ table: spec.table, ids: deletedIds });
      }

      if (changedRows.length > 0) {
        // Chunk in compact batches of 50 rows
        for (let i = 0; i < changedRows.length; i += 50) {
          const batch = changedRows.slice(i, i + 50);
          const payload = JSON.stringify(batch);
          bytesSent += Buffer.byteLength(payload, 'utf8');
          const res = await supabaseFetch(`${spec.table}?on_conflict=id`, {
            method: 'POST',
            headers: getHeaders({
              Prefer: 'resolution=merge-duplicates,return=minimal',
            }),
            body: payload,
          });
          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            throw new Error(`Upsert failed on "${spec.table}" (${res.status}): ${errText.slice(0, 140)}`);
          }
        }
      }

      lastSynced.set(spec.key, nextSnap);
    }

    // 2. Delete removed rows in reverse FK order
    for (let i = deletions.length - 1; i >= 0; i--) {
      const { table, ids } = deletions[i];
      for (let j = 0; j < ids.length; j += 50) {
        const chunk = ids.slice(j, j + 50);
        const encoded = chunk.map((id) => encodeURIComponent(id)).join(',');
        const res = await supabaseFetch(`${table}?id=in.(${encoded})`, {
          method: 'DELETE',
          headers: getHeaders({ Prefer: 'return=minimal' }),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new Error(`Delete failed on "${table}" (${res.status}): ${errText.slice(0, 140)}`);
        }
      }
    }

    syncState.status = 'synced';
    syncState.lastSyncedAt = new Date().toISOString();
    syncState.lastError = null;
    syncState.lastTransferredBytes = bytesSent;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supabase sync failed';
    syncState.status = 'error';
    syncState.lastError = msg;
    console.error('[RAHBAR Supabase]', msg);
  } finally {
    syncInFlight = false;
    if (pendingDbRef) {
      const next = pendingDbRef;
      pendingDbRef = null;
      void flushDiffToSupabase(next);
    }
  }
}

export function scheduleSupabaseSync(db: RahbarDatabase): void {
  if (!getEnvConfig().hasSupabase) return;
  pendingDbRef = db;
  if (syncTimer) return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    if (pendingDbRef) {
      const target = pendingDbRef;
      pendingDbRef = null;
      void flushDiffToSupabase(target);
    }
  }, 200);
}

export interface ImmediateDeleteResult {
  configured: boolean;
  deleted: boolean;
  error?: string;
}

/**
 * Immediately deletes specific rows from Supabase (in addition to normal diff sync)
 * so UI delete actions confirm real remote deletion instead of only queuing it.
 */
export async function deleteRowsFromSupabaseNow(
  collectionKey: CollectionKey,
  ids: string[]
): Promise<ImmediateDeleteResult> {
  const cleanIds = ids.map((id) => String(id).trim()).filter(Boolean);
  const spec = TABLE_SPECS.find((s) => s.key === collectionKey);
  if (!spec || cleanIds.length === 0) {
    return { configured: getEnvConfig().hasSupabase, deleted: true };
  }

  const cfg = getEnvConfig();
  if (!cfg.hasSupabase) {
    // Still prune local snapshot map so future connections don't treat it as stale
    const snap = lastSynced.get(collectionKey);
    if (snap) {
      for (const id of cleanIds) snap.delete(id);
    }
    return { configured: false, deleted: false };
  }

  try {
    for (let j = 0; j < cleanIds.length; j += 50) {
      const chunk = cleanIds.slice(j, j + 50);
      const encoded = chunk.map((id) => encodeURIComponent(id)).join(',');
      const res = await supabaseFetch(`${spec.table}?id=in.(${encoded})`, {
        method: 'DELETE',
        headers: getHeaders({ Prefer: 'return=minimal' }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const msg = `Supabase delete failed on "${spec.table}" (${res.status}): ${errText.slice(0, 140)}`;
        syncState.status = 'error';
        syncState.lastError = msg;
        console.error('[RAHBAR Supabase]', msg);
        return { configured: true, deleted: false, error: msg };
      }
    }

    const snap = lastSynced.get(collectionKey);
    if (snap) {
      for (const id of cleanIds) snap.delete(id);
    }
    syncState.status = 'synced';
    syncState.lastSyncedAt = new Date().toISOString();
    syncState.lastError = null;
    return { configured: true, deleted: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supabase delete request failed.';
    syncState.status = 'error';
    syncState.lastError = msg;
    console.error('[RAHBAR Supabase]', msg);
    return { configured: true, deleted: false, error: msg };
  }
}

export interface SupabaseSyncTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
  missingVars: string[];
  supabase: SupabaseSyncStatus;
}

export async function testAndSyncSupabaseNow(
  db: RahbarDatabase
): Promise<SupabaseSyncTestResult> {
  const cfg = getEnvConfig();
  const missingVars: string[] = [];
  if (!cfg.hasSupabaseUrl) missingVars.push('SUPABASE_URL');
  if (!cfg.hasSupabaseServiceKey) missingVars.push('SUPABASE_SERVICE_ROLE_KEY');

  if (missingVars.length > 0) {
    return {
      ok: false,
      message: `Configuration Required: Missing ${missingVars.join(' and ')} in server secrets.`,
      latencyMs: 0,
      missingVars,
      supabase: getSupabaseSyncStatus(),
    };
  }

  const startedAt = Date.now();
  try {
    const pingRes = await supabaseFetch('profiles?select=id&limit=1', {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!pingRes.ok) {
      const errText = await pingRes.text().catch(() => '');
      const msg =
        pingRes.status === 404
          ? 'Connected to Supabase, but table "profiles" was not found. Run 002_rahbar_compact_supabase.sql in Supabase SQL Editor first.'
          : `Supabase check failed (${pingRes.status}): ${errText.slice(0, 160)}`;
      syncState.status = 'error';
      syncState.lastError = msg;
      return {
        ok: false,
        message: msg,
        latencyMs: Date.now() - startedAt,
        missingVars: [],
        supabase: getSupabaseSyncStatus(),
      };
    }

    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    pendingDbRef = null;
    await flushDiffToSupabase(db);
    const finalStatus = getSupabaseSyncStatus();
    if (finalStatus.status === 'error') {
      return {
        ok: false,
        message: finalStatus.lastError || 'Supabase sync failed.',
        latencyMs: Date.now() - startedAt,
        missingVars: [],
        supabase: finalStatus,
      };
    }

    return {
      ok: true,
      message: `Supabase connected and synced (${finalStatus.lastTransferredBytes} bytes transferred).`,
      latencyMs: Date.now() - startedAt,
      missingVars: [],
      supabase: finalStatus,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach Supabase endpoint.';
    syncState.status = 'error';
    syncState.lastError = msg;
    return {
      ok: false,
      message: msg,
      latencyMs: Date.now() - startedAt,
      missingVars: [],
      supabase: getSupabaseSyncStatus(),
    };
  }
}
