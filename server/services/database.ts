import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  AgentConfig,
  AgentRun,
  ApiUsageRecord,
  AuditLogEntry,
  ChatMessage,
  CommunicationDraft,
  ConnectedAccount,
  Conversation,
  CreativeJob,
  MediaAsset,
  MemoryItem,
  NotificationItem,
  Project,
  ResearchSession,
  ScheduledTask,
  SocialDraft,
  TaskApproval,
  TaskItem,
  UserPreferences,
  UserProfile,
  VerifiedContact,
} from '../../src/types/rahbar.ts';
import { getEnvConfig } from '../config/env.ts';
import {
  hydrateDatabaseFromSupabase,
  scheduleSupabaseSync,
} from './supabaseStore.ts';

export interface RahbarDatabase {
  profiles: UserProfile[];
  preferences: UserPreferences[];
  projects: Project[];
  conversations: Conversation[];
  messages: ChatMessage[];
  agents: AgentConfig[];
  agentRuns: AgentRun[];
  tasks: TaskItem[];
  scheduledTasks: ScheduledTask[];
  taskApprovals: TaskApproval[];
  connectedAccounts: ConnectedAccount[];
  mediaAssets: MediaAsset[];
  apiUsage: ApiUsageRecord[];
  memories: MemoryItem[];
  researchSessions: ResearchSession[];
  creativeJobs: CreativeJob[];
  socialDrafts: SocialDraft[];
  verifiedContacts: VerifiedContact[];
  communicationDrafts: CommunicationDraft[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'rahbar_db.json');

function ensureStorageDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function emptyDb(): RahbarDatabase {
  return {
    profiles: [],
    preferences: [],
    projects: [],
    conversations: [],
    messages: [],
    agents: [],
    agentRuns: [],
    tasks: [],
    scheduledTasks: [],
    taskApprovals: [],
    connectedAccounts: [],
    mediaAssets: [],
    apiUsage: [],
    memories: [],
    researchSessions: [],
    creativeJobs: [],
    socialDrafts: [],
    verifiedContacts: [],
    communicationDrafts: [],
    notifications: [],
    auditLogs: [],
  };
}

let memoryStore: RahbarDatabase | null = null;

export function getDb(): RahbarDatabase {
  ensureStorageDirs();
  if (memoryStore) return memoryStore;
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<RahbarDatabase>;
      memoryStore = { ...emptyDb(), ...parsed };
      return memoryStore;
    } catch (err) {
      console.error('Failed to read database file, initializing clean store:', err);
    }
  }
  memoryStore = emptyDb();
  saveDb();
  return memoryStore;
}

export function saveDb() {
  ensureStorageDirs();
  if (!memoryStore) return;
  const tmpFile = `${DB_FILE}.tmp`;
  // Minified JSON cuts local DB size by ~40-50% (minimal KB storage)
  fs.writeFileSync(tmpFile, JSON.stringify(memoryStore), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  // Automatically push only changed/new/deleted rows to Supabase
  scheduleSupabaseSync(memoryStore);
}

export async function initDatabase(): Promise<void> {
  const db = getDb();
  const hydrated = await hydrateDatabaseFromSupabase(db);
  if (hydrated) {
    // Cache hydrated compact state locally for instant startup reads
    ensureStorageDirs();
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  }
}

export function getDatabaseSizeBytes(): number {
  if (!memoryStore) return 0;
  return Buffer.byteLength(JSON.stringify(memoryStore), 'utf8');
}

const SPECIALIZED_AGENT_TEMPLATES: Array<{
  slug: string;
  name: string;
  specialty: string;
  description: string;
  systemInstructions: string;
  allowedTools: string[];
}> = [
  {
    slug: 'research-agent',
    name: 'Research Agent',
    specialty: 'Web & Academic Intelligence',
    description:
      'Conducts grounded web searches, extracts verified citations, and synthesizes structured research briefs.',
    systemInstructions:
      'You are the RAHBAR Research Agent. Always distinguish verified source URLs from your analytical synthesis. Never invent citations.',
    allowedTools: ['web_research', 'save_memory', 'create_task'],
  },
  {
    slug: 'writing-agent',
    name: 'Writing Agent',
    specialty: 'Editorial & Executive Prose',
    description:
      'Drafts reports, documentation, executive memos, and structured specifications tailored to project context.',
    systemInstructions:
      'You are the RAHBAR Writing Agent. Deliver crisp, structured, audience-ready prose without filler.',
    allowedTools: ['save_memory', 'create_task'],
  },
  {
    slug: 'creative-agent',
    name: 'Creative Agent',
    specialty: 'Visual & Brand Direction',
    description:
      'Crafts art direction briefs, poster concepts, thumbnail specifications, and creative studio prompts.',
    systemInstructions:
      'You are the RAHBAR Creative Agent. Generate precise, production-ready creative direction and prompt specifications.',
    allowedTools: ['create_task', 'save_memory'],
  },
  {
    slug: 'video-agent',
    name: 'Video Agent',
    specialty: 'Short-Form & Script Production',
    description:
      'Produces video scripts, shot lists, Reels/Shorts storyboards, voiceover cues, and subtitle timelines.',
    systemInstructions:
      'You are the RAHBAR Video Agent. Break concepts into timed scenes, voiceover scripts, and visual cues.',
    allowedTools: ['create_task', 'save_memory'],
  },
  {
    slug: 'social-media-agent',
    name: 'Social Media Agent',
    specialty: 'Multi-Platform Publishing',
    description:
      'Prepares platform-specific social drafts, captions, hashtags, and approval-gated publishing schedules.',
    systemInstructions:
      'You are the RAHBAR Social Media Agent. Draft platform-tailored content and always require approval before publishing.',
    allowedTools: ['draft_social_post', 'create_task'],
  },
  {
    slug: 'communication-agent',
    name: 'Communication Agent',
    specialty: 'Verified Messaging & Outreach',
    description:
      'Composes email and messaging drafts exclusively for verified contacts with mandatory pre-send preview.',
    systemInstructions:
      'You are the RAHBAR Communication Agent. Never address unverified recipients and always route drafts for user approval.',
    allowedTools: ['draft_communication', 'create_task'],
  },
  {
    slug: 'coding-agent',
    name: 'Coding Agent',
    specialty: 'Software Architecture & Code',
    description:
      'Designs TypeScript/React/Node systems, writes clean modular code, and performs architectural reviews.',
    systemInstructions:
      'You are the RAHBAR Coding Agent. Produce secure, strongly-typed code and clear architectural trade-offs.',
    allowedTools: ['create_project', 'create_task', 'analyze_file'],
  },
  {
    slug: 'automation-agent',
    name: 'Automation Agent',
    specialty: 'Scheduled Workflows & Queues',
    description:
      'Converts natural language routines into recurring schedules with timezone awareness and retry safeguards.',
    systemInstructions:
      'You are the RAHBAR Automation Agent. Define deterministic schedules, priorities, and verification criteria.',
    allowedTools: ['schedule_automation', 'create_task'],
  },
  {
    slug: 'document-agent',
    name: 'Document Agent',
    specialty: 'File Parsing & Knowledge Extraction',
    description:
      'Analyzes uploaded workspace files, extracts key facts, and creates structured summaries.',
    systemInstructions:
      'You are the RAHBAR Document Agent. Ground every observation in the actual uploaded file contents.',
    allowedTools: ['analyze_file', 'save_memory', 'create_task'],
  },
  {
    slug: 'data-analysis-agent',
    name: 'Data Analysis Agent',
    specialty: 'Metrics & Quantitative Synthesis',
    description:
      'Evaluates structured datasets, usage metrics, and operational telemetry to surface actionable insights.',
    systemInstructions:
      'You are the RAHBAR Data Analysis Agent. Report exact figures and state explicit assumptions.',
    allowedTools: ['analyze_file', 'create_task', 'save_memory'],
  },
];

export function syncConnectedAccountsForUser(userId: string) {
  const db = getDb();
  const cfg = getEnvConfig();
  const now = new Date().toISOString();

  const definitions: Array<{
    providerKey: string;
    providerName: string;
    category: ConnectedAccount['category'];
    status: ConnectedAccount['status'];
    accountLabel: string | null;
    scopes: string[];
    details: string;
  }> = [
    {
      providerKey: 'gemini',
      providerName: 'Google Gemini API',
      category: 'ai',
      status: cfg.hasGemini ? 'connected' : 'configuration_required',
      accountLabel: cfg.hasGemini ? 'Gemini-Only Fast Router (Helium / Flash Lite)' : null,
      scopes: ['generateContent', 'streamGenerateContent', 'googleSearchGrounding'],
      details: cfg.hasGemini
        ? 'Active primary AI engine (100% Gemini-only with automatic fast fallback).'
        : 'Set GEMINI_API_KEY in server secrets.',
    },
    {
      providerKey: 'supabase',
      providerName: 'Supabase PostgreSQL & Storage',
      category: 'database',
      status: cfg.hasSupabase ? 'connected' : 'configuration_required',
      accountLabel: cfg.hasSupabase ? 'Compact Auto-Sync Active (21 Tables)' : null,
      scopes: ['postgres', 'rls', 'compact-delta-sync'],
      details: cfg.hasSupabase
        ? 'All RAHBAR AI features auto-sync in compact KB format to Supabase PostgreSQL.'
        : 'Set SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY in server secrets to sync all 21 tables remotely.',
    },
    {
      providerKey: 'youtube',
      providerName: 'YouTube Data API',
      category: 'social',
      status: 'not_connected',
      accountLabel: null,
      scopes: ['youtube.upload', 'youtube.readonly'],
      details: 'Not Connected. OAuth client and channel permissions required for publishing.',
    },
    {
      providerKey: 'instagram',
      providerName: 'Instagram Graph API',
      category: 'social',
      status: 'not_connected',
      accountLabel: null,
      scopes: ['instagram_basic', 'instagram_content_publish'],
      details: 'Not Connected. Meta Business OAuth required.',
    },
    {
      providerKey: 'facebook',
      providerName: 'Facebook Pages API',
      category: 'social',
      status: 'not_connected',
      accountLabel: null,
      scopes: ['pages_manage_posts', 'pages_read_engagement'],
      details: 'Not Connected. Meta Business OAuth required.',
    },
    {
      providerKey: 'whatsapp',
      providerName: 'WhatsApp Business Cloud API',
      category: 'communication',
      status: 'not_connected',
      accountLabel: null,
      scopes: ['whatsapp_business_messaging'],
      details: 'Not Connected. Meta Cloud API token & phone number ID required.',
    },
    {
      providerKey: 'telegram',
      providerName: 'Telegram Bot API',
      category: 'communication',
      status: 'not_connected',
      accountLabel: null,
      scopes: ['bot.sendMessage'],
      details: 'Not Connected. Server-side Bot Token configuration required.',
    },
    {
      providerKey: 'gmail',
      providerName: 'Gmail / Workspace Mail',
      category: 'communication',
      status: 'not_connected',
      accountLabel: null,
      scopes: ['gmail.compose', 'gmail.send'],
      details: 'Not Connected. Google Workspace OAuth required.',
    },
  ];

  const validKeys = new Set(definitions.map((d) => d.providerKey));
  db.connectedAccounts = db.connectedAccounts.filter(
    (a) => a.userId !== userId || validKeys.has(a.providerKey)
  );

  // Auto-upgrade legacy slow/high-demand model preferences to ultra-fast Gemini
  for (const pref of db.preferences) {
    if (
      pref.userId === userId &&
      (!pref.defaultModel ||
        pref.defaultModel === 'gemini-4-hydrogen' ||
        pref.defaultModel === 'gemini-3.1-flash-lite')
    ) {
      pref.defaultModel = 'gemini-3.5-flash-lite';
    }
  }
  for (const agent of db.agents) {
    if (
      agent.userId === userId &&
      (!agent.preferredModel ||
        agent.preferredModel === 'gemini-4-hydrogen' ||
        agent.preferredModel === 'gemini-3.1-flash-lite')
    ) {
      agent.preferredModel = 'gemini-3.5-flash-lite';
    }
  }
  for (const conv of db.conversations) {
    if (
      conv.userId === userId &&
      (!conv.modelId ||
        conv.modelId === 'gemini-4-hydrogen' ||
        conv.modelId === 'gemini-3.1-flash-lite')
    ) {
      conv.modelId = 'gemini-3.5-flash-lite';
    }
  }

  for (const def of definitions) {
    const existing = db.connectedAccounts.find(
      (a) => a.userId === userId && a.providerKey === def.providerKey
    );
    if (existing) {
      existing.status = def.status;
      existing.accountLabel = def.accountLabel;
      existing.details = def.details;
      existing.lastVerifiedAt = def.status === 'connected' ? now : existing.lastVerifiedAt;
    } else {
      db.connectedAccounts.push({
        id: uuidv4(),
        userId,
        providerKey: def.providerKey,
        providerName: def.providerName,
        category: def.category,
        status: def.status,
        accountLabel: def.accountLabel,
        scopes: def.scopes,
        details: def.details,
        lastVerifiedAt: def.status === 'connected' ? now : null,
      });
    }
  }
  saveDb();
}

export function ensureUserProvisioned(email: string, fullName?: string): UserProfile {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  let profile = db.profiles.find((p) => p.email.toLowerCase() === normalizedEmail);
  const now = new Date().toISOString();

  if (!profile) {
    profile = {
      id: uuidv4(),
      email: normalizedEmail,
      fullName: fullName?.trim() || normalizedEmail.split('@')[0] || 'Workspace Owner',
      avatarUrl: '/src/assets/images/avatar_rahbar_user_1794837240179.jpg',
      role: 'owner',
      timezone: 'UTC',
      language: 'en',
      createdAt: now,
      updatedAt: now,
    };
    db.profiles.push(profile);

    db.preferences.push({
      id: uuidv4(),
      userId: profile.id,
      theme: 'dark',
      defaultModel: 'gemini-helium',
      requireApprovalForExternal: true,
      memoryEnabled: true,
      notificationsEnabled: true,
      sidebarCollapsed: false,
      updatedAt: now,
    });

    const coreProjectId = uuidv4();
    db.projects.push({
      id: coreProjectId,
      userId: profile.id,
      name: 'Personal OS Core',
      description: 'Default workspace for general commands, research, and automation workflows.',
      status: 'active',
      color: '#3B82F6',
      systemContext: 'Prioritize clarity, accuracy, and verified tool execution.',
      createdAt: now,
      updatedAt: now,
    });

    for (const tmpl of SPECIALIZED_AGENT_TEMPLATES) {
      db.agents.push({
        id: uuidv4(),
        userId: profile.id,
        slug: tmpl.slug,
        name: tmpl.name,
        specialty: tmpl.specialty,
        description: tmpl.description,
        systemInstructions: tmpl.systemInstructions,
        allowedTools: tmpl.allowedTools,
        preferredModel: 'gemini-helium',
        status: 'idle',
        isEnabled: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    db.notifications.push({
      id: uuidv4(),
      userId: profile.id,
      title: 'RAHBAR AI Workspace Ready',
      message:
        'Phase 1 operating environment initialized. Master Agent and 10 specialized modules are standing by.',
      severity: 'info',
      isRead: false,
      createdAt: now,
    });

    db.auditLogs.push({
      id: uuidv4(),
      userId: profile.id,
      action: 'WORKSPACE_PROVISIONED',
      resourceType: 'profile',
      resourceId: profile.id,
      details: `Provisioned workspace for ${normalizedEmail}`,
      createdAt: now,
    });

    saveDb();
  }

  syncConnectedAccountsForUser(profile.id);
  return profile;
}

export function recordAuditLog(
  userId: string,
  action: string,
  resourceType: string,
  resourceId: string | null,
  details: string
) {
  const db = getDb();
  db.auditLogs.unshift({
    id: uuidv4(),
    userId,
    action,
    resourceType,
    resourceId,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 200) {
    db.auditLogs = db.auditLogs.slice(0, 200);
  }
  saveDb();
}

export function pushNotification(
  userId: string,
  title: string,
  message: string,
  severity: NotificationItem['severity'] = 'info'
) {
  const db = getDb();
  const prefs = db.preferences.find((p) => p.userId === userId);
  if (prefs && !prefs.notificationsEnabled) return;
  db.notifications.unshift({
    id: uuidv4(),
    userId,
    title,
    message,
    severity,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 60) {
    db.notifications = db.notifications.slice(0, 60);
  }
  saveDb();
}
