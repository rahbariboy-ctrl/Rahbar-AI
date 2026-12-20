export type NavSection =
  | 'home'
  | 'chat'
  | 'agents'
  | 'automation'
  | 'research'
  | 'creative'
  | 'social'
  | 'communication'
  | 'projects'
  | 'files'
  | 'calendar'
  | 'analytics'
  | 'connected-apps'
  | 'settings';

export type ProviderKey = 'gemini' | 'openai' | 'claude' | 'perplexity';

export type TaskStatus =
  | 'created'
  | 'planning'
  | 'awaiting_approval'
  | 'scheduled'
  | 'running'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export type ScheduleType = 'once' | 'daily' | 'weekly' | 'monthly' | 'custom';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  role: 'owner' | 'member';
  timezone: string;
  language: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  id: string;
  userId: string;
  theme: 'dark' | 'midnight' | 'light';
  defaultModel: string;
  requireApprovalForExternal: boolean;
  memoryEnabled: boolean;
  notificationsEnabled: boolean;
  sidebarCollapsed: boolean;
  updatedAt: string;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  description: string;
  status: 'active' | 'paused' | 'archived';
  color: string;
  systemContext: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  fileAssetId?: string;
  inlineTextPreview?: string;
}

export interface Conversation {
  id: string;
  userId: string;
  projectId: string | null;
  title: string;
  modelId: string;
  memoryEnabled: boolean;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  modelId?: string;
  provider?: ProviderKey;
  attachments: ChatAttachment[];
  tokensUsed: number;
  latencyMs: number;
  createdAt: string;
}

export interface AgentConfig {
  id: string;
  userId: string;
  slug: string;
  name: string;
  specialty: string;
  description: string;
  systemInstructions: string;
  allowedTools: string[];
  preferredModel: string;
  status: 'idle' | 'running' | 'paused' | 'error';
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ToolCallRecord {
  toolName: string;
  args: Record<string, unknown>;
  status: 'executed' | 'awaiting_approval' | 'blocked' | 'failed';
  result?: unknown;
  error?: string;
}

export interface AgentRun {
  id: string;
  userId: string;
  agentId: string;
  agentName: string;
  taskId: string | null;
  status: 'running' | 'completed' | 'failed' | 'awaiting_approval';
  inputPrompt: string;
  outputSummary: string | null;
  toolCalls: ToolCallRecord[];
  modelUsed: string;
  tokensUsed: number;
  durationMs: number;
  errorMessage: string | null;
  createdAt: string;
}

export interface TaskPlanStep {
  stepNumber: number;
  title: string;
  toolName: string | null;
  requiresApproval: boolean;
  status: 'pending' | 'awaiting_approval' | 'completed' | 'failed' | 'skipped';
  output?: string;
}

export interface TaskItem {
  id: string;
  userId: string;
  projectId: string | null;
  agentId: string | null;
  title: string;
  instruction: string;
  intent: string;
  priority: TaskPriority;
  status: TaskStatus;
  planSteps: TaskPlanStep[];
  resultSummary: string | null;
  verificationNotes: string | null;
  errorMessage: string | null;
  requiresApproval: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledTask {
  id: string;
  userId: string;
  projectId: string | null;
  title: string;
  instruction: string;
  scheduleType: ScheduleType;
  cronExpression: string | null;
  timezone: string;
  priority: TaskPriority;
  isPaused: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastStatus: TaskStatus | null;
  runCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskApproval {
  id: string;
  userId: string;
  taskId: string;
  actionType: string;
  summary: string;
  payload: Record<string, unknown>;
  decision: 'pending' | 'approved' | 'rejected';
  decidedAt: string | null;
  createdAt: string;
}

export interface ConnectedAccount {
  id: string;
  userId: string;
  providerKey: string;
  providerName: string;
  category: 'ai' | 'database' | 'social' | 'communication' | 'productivity';
  status: 'connected' | 'configuration_required' | 'not_connected' | 'error';
  accountLabel: string | null;
  scopes: string[];
  details: string;
  lastVerifiedAt: string | null;
}

export interface MediaAsset {
  id: string;
  userId: string;
  projectId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  folder: string;
  mediaKind: 'document' | 'pdf' | 'image' | 'video' | 'audio' | 'other';
  storagePath: string;
  createdAt: string;
}

export interface ApiUsageRecord {
  id: string;
  userId: string;
  provider: ProviderKey;
  modelId: string;
  operation: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  status: 'success' | 'error';
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  userId: string;
  projectId: string | null;
  category: 'preference' | 'fact' | 'workflow' | 'context';
  content: string;
  source: string;
  createdAt: string;
}

export interface ResearchSource {
  title: string;
  uri: string;
  snippet?: string;
}

export interface ResearchSession {
  id: string;
  userId: string;
  projectId: string | null;
  query: string;
  mode: 'web' | 'deep' | 'academic' | 'document';
  analysisMarkdown: string;
  sources: ResearchSource[];
  citations: string[];
  notes: string;
  modelUsed: string;
  createdAt: string;
}

export interface ImageEditPlan {
  summary: string;
  brightness: number;
  contrast: number;
  saturate: number;
  hueRotate: number;
  sepia: number;
  grayscale: number;
  blur: number;
  warmth: number;
  vignette: number;
  tintColor: string | null;
  tintOpacity: number;
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  cropAspect: 'original' | '1:1' | '16:9' | '9:16' | '4:5';
  overlayText: string | null;
  overlayPosition: 'top' | 'center' | 'bottom';
  overlayColor: string;
  overlayStyle: 'clean' | 'banner' | 'glow';
  borderRadius: number;
}

export interface CreativeJob {
  id: string;
  userId: string;
  modality: 'image' | 'video' | 'audio';
  subType: string;
  prompt: string;
  generatedBrief: string;
  status: 'drafted' | 'configuration_required' | 'completed' | 'failed';
  providerRequired: string;
  outputUrl: string | null;
  sourceUrl?: string | null;
  editMode?: 'photo' | 'vector' | null;
  editPlan?: ImageEditPlan | null;
  createdAt: string;
}

export interface SocialDraft {
  id: string;
  userId: string;
  platform: 'youtube' | 'instagram' | 'facebook' | 'whatsapp' | 'telegram';
  title: string;
  caption: string;
  hashtags: string[];
  scheduledFor: string | null;
  status: 'draft' | 'awaiting_approval' | 'approved' | 'not_connected_blocked';
  createdAt: string;
}

export interface VerifiedContact {
  id: string;
  userId: string;
  name: string;
  channel: 'email' | 'whatsapp' | 'telegram';
  handle: string;
  isVerified: boolean;
  createdAt: string;
}

export interface CommunicationDraft {
  id: string;
  userId: string;
  contactId: string | null;
  recipientName: string;
  recipientHandle: string;
  channel: 'email' | 'whatsapp' | 'telegram';
  subject: string;
  body: string;
  scheduledFor: string | null;
  status: 'draft' | 'awaiting_approval' | 'approved' | 'not_connected_blocked';
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: string;
  createdAt: string;
}

export interface ConfiguredModelInfo {
  id: string;
  label: string;
  provider: ProviderKey;
  providerName: string;
  tier: 'primary' | 'fast' | 'reasoning';
  supportsStreaming: boolean;
  supportsMultimodal: boolean;
  supportsSearchGrounding: boolean;
}

export interface SystemCapabilities {
  configuredModels: ConfiguredModelInfo[];
  providers: Array<{
    key: ProviderKey;
    name: string;
    configured: boolean;
    statusLabel: 'Connected' | 'Configuration Required';
  }>;
  databaseMode: 'local_persistent_store' | 'supabase_postgresql';
  supabaseConfigured: boolean;
}

export interface SupabaseSyncStatus {
  configured: boolean;
  status: 'local_only' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  lastError: string | null;
  lastTransferredBytes: number;
}

export interface IntegrationSetupResponse {
  databaseMode: 'local_persistent_store' | 'supabase_postgresql';
  schemaFileName: string;
  totalBytes: number;
  totalKb: number;
  totalTables: number;
  totalRecordsForUser: number;
  supabase: SupabaseSyncStatus;
  envChecklist: Record<string, boolean>;
}

export interface SupabaseSchemaResponse {
  fileName: string;
  tableCount: number;
  sizeBytes: number;
  sql: string;
}

export interface SupabaseSyncTestResponse {
  ok: boolean;
  message: string;
  latencyMs: number;
  missingVars: string[];
  supabase: SupabaseSyncStatus;
}
