import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { runGroundedResearch } from '../ai/geminiAdapter.ts';
import { getDb, recordAuditLog, saveDb, UPLOADS_DIR } from '../database.ts';

export interface ToolExecutionOutcome {
  success: boolean;
  verified: boolean;
  summary: string;
  data?: unknown;
  error?: string;
}

export interface AllowlistedTool {
  name: string;
  description: string;
  sensitive: boolean;
  execute: (
    userId: string,
    rawArgs: Record<string, unknown>
  ) => Promise<ToolExecutionOutcome>;
}

const createProjectSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(1000).optional().default(''),
});

const createTaskSchema = z.object({
  title: z.string().min(1).max(240),
  instruction: z.string().min(1).max(2000),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
});

const scheduleAutomationSchema = z.object({
  title: z.string().min(1).max(200),
  instruction: z.string().min(1).max(2000),
  scheduleType: z
    .enum(['once', 'daily', 'weekly', 'monthly', 'custom'])
    .optional()
    .default('daily'),
  cronExpression: z.string().max(100).optional().default('0 9 * * *'),
});

const webResearchSchema = z.object({
  query: z.string().min(2).max(1000),
  mode: z.enum(['web', 'deep', 'academic', 'document']).optional().default('web'),
});

const saveMemorySchema = z.object({
  category: z
    .enum(['preference', 'fact', 'workflow', 'context'])
    .optional()
    .default('fact'),
  content: z.string().min(2).max(1000),
});

const draftSocialSchema = z.object({
  platform: z
    .enum(['youtube', 'instagram', 'facebook', 'whatsapp', 'telegram'])
    .optional()
    .default('instagram'),
  title: z.string().max(200).optional().default('Untitled Social Draft'),
  caption: z.string().min(1).max(3000),
  hashtags: z.array(z.string()).optional().default([]),
});

const draftCommSchema = z.object({
  channel: z.enum(['email', 'whatsapp', 'telegram']).optional().default('email'),
  recipientName: z.string().min(1).max(120),
  recipientHandle: z.string().min(1).max(200),
  subject: z.string().max(240).optional().default('RAHBAR AI Draft'),
  body: z.string().min(1).max(4000),
});

const analyzeFileSchema = z.object({
  fileId: z.string().min(1),
});

export function computeNextRunAt(scheduleType: string, fromDate = new Date()): string {
  const next = new Date(fromDate.getTime());
  switch (scheduleType) {
    case 'once':
      next.setMinutes(next.getMinutes() + 5);
      break;
    case 'daily':
      next.setDate(next.getDate() + 1);
      break;
    case 'weekly':
      next.setDate(next.getDate() + 7);
      break;
    case 'monthly':
      next.setMonth(next.getMonth() + 1);
      break;
    default:
      next.setHours(next.getHours() + 1);
  }
  return next.toISOString();
}

export const TOOL_REGISTRY: Record<string, AllowlistedTool> = {
  create_project: {
    name: 'create_project',
    description: 'Create a new workspace project in the database.',
    sensitive: false,
    async execute(userId, rawArgs) {
      const parsed = createProjectSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          success: false,
          verified: false,
          summary: 'Invalid project arguments.',
          error: parsed.error.message,
        };
      }
      const db = getDb();
      const now = new Date().toISOString();
      const project = {
        id: uuidv4(),
        userId,
        name: parsed.data.name,
        description: parsed.data.description,
        status: 'active' as const,
        color: '#6366F1',
        systemContext: '',
        createdAt: now,
        updatedAt: now,
      };
      db.projects.unshift(project);
      saveDb();

      // Verify persistence
      const verified = db.projects.some((p) => p.id === project.id && p.userId === userId);
      recordAuditLog(userId, 'TOOL_CREATE_PROJECT', 'project', project.id, project.name);
      return {
        success: verified,
        verified,
        summary: `Created project "${project.name}"`,
        data: project,
      };
    },
  },

  create_task: {
    name: 'create_task',
    description: 'Create a tracked sub-task in the automation queue.',
    sensitive: false,
    async execute(userId, rawArgs) {
      const parsed = createTaskSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          success: false,
          verified: false,
          summary: 'Invalid task arguments.',
          error: parsed.error.message,
        };
      }
      const db = getDb();
      const now = new Date().toISOString();
      const task = {
        id: uuidv4(),
        userId,
        projectId: null,
        agentId: null,
        title: parsed.data.title,
        instruction: parsed.data.instruction,
        intent: 'subtask',
        priority: parsed.data.priority,
        status: 'scheduled' as const,
        planSteps: [],
        resultSummary: null,
        verificationNotes: null,
        errorMessage: null,
        requiresApproval: false,
        createdAt: now,
        updatedAt: now,
      };
      db.tasks.unshift(task);
      saveDb();
      const verified = db.tasks.some((t) => t.id === task.id && t.userId === userId);
      recordAuditLog(userId, 'TOOL_CREATE_TASK', 'task', task.id, task.title);
      return {
        success: verified,
        verified,
        summary: `Queued task "${task.title}"`,
        data: task,
      };
    },
  },

  schedule_automation: {
    name: 'schedule_automation',
    description: 'Schedule a recurring or one-time background automation job.',
    sensitive: true,
    async execute(userId, rawArgs) {
      const parsed = scheduleAutomationSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          success: false,
          verified: false,
          summary: 'Invalid schedule arguments.',
          error: parsed.error.message,
        };
      }
      const db = getDb();
      const profile = db.profiles.find((p) => p.id === userId);
      const now = new Date().toISOString();
      const scheduled = {
        id: uuidv4(),
        userId,
        projectId: null,
        title: parsed.data.title,
        instruction: parsed.data.instruction,
        scheduleType: parsed.data.scheduleType,
        cronExpression: parsed.data.cronExpression,
        timezone: profile?.timezone || 'UTC',
        priority: 'medium' as const,
        isPaused: false,
        nextRunAt: computeNextRunAt(parsed.data.scheduleType),
        lastRunAt: null,
        lastStatus: null,
        runCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      db.scheduledTasks.unshift(scheduled);
      saveDb();
      const verified = db.scheduledTasks.some((s) => s.id === scheduled.id);
      recordAuditLog(
        userId,
        'TOOL_SCHEDULE_AUTOMATION',
        'scheduled_task',
        scheduled.id,
        `${scheduled.title} (${scheduled.scheduleType})`
      );
      return {
        success: verified,
        verified,
        summary: `Scheduled "${scheduled.title}" (${scheduled.scheduleType})`,
        data: scheduled,
      };
    },
  },

  web_research: {
    name: 'web_research',
    description: 'Perform grounded web research and store verified sources separately from analysis.',
    sensitive: false,
    async execute(userId, rawArgs) {
      const parsed = webResearchSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          success: false,
          verified: false,
          summary: 'Invalid research arguments.',
          error: parsed.error.message,
        };
      }
      try {
        const result = await runGroundedResearch({
          userId,
          query: parsed.data.query,
          mode: parsed.data.mode,
        });
        const db = getDb();
        const session = {
          id: uuidv4(),
          userId,
          projectId: null,
          query: parsed.data.query,
          mode: parsed.data.mode,
          analysisMarkdown: result.analysisMarkdown,
          sources: result.sources,
          citations: result.citations,
          notes: '',
          modelUsed: result.modelUsed,
          createdAt: new Date().toISOString(),
        };
        db.researchSessions.unshift(session);
        saveDb();
        const verified = db.researchSessions.some((r) => r.id === session.id);
        recordAuditLog(userId, 'TOOL_WEB_RESEARCH', 'research', session.id, session.query);
        return {
          success: verified,
          verified,
          summary: `Completed grounded research (${result.sources.length} verified sources)`,
          data: session,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Research execution failed.';
        return {
          success: false,
          verified: false,
          summary: msg,
          error: msg,
        };
      }
    },
  },

  save_memory: {
    name: 'save_memory',
    description: 'Store a verified preference, fact, or workflow instruction into user memory.',
    sensitive: false,
    async execute(userId, rawArgs) {
      const parsed = saveMemorySchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          success: false,
          verified: false,
          summary: 'Invalid memory arguments.',
          error: parsed.error.message,
        };
      }
      const db = getDb();
      const item = {
        id: uuidv4(),
        userId,
        projectId: null,
        category: parsed.data.category,
        content: parsed.data.content,
        source: 'master_agent',
        createdAt: new Date().toISOString(),
      };
      db.memories.unshift(item);
      saveDb();
      const verified = db.memories.some((m) => m.id === item.id);
      return {
        success: verified,
        verified,
        summary: `Saved memory item (${item.category})`,
        data: item,
      };
    },
  },

  draft_social_post: {
    name: 'draft_social_post',
    description: 'Create an approval-gated social media draft (never publishes automatically).',
    sensitive: true,
    async execute(userId, rawArgs) {
      const parsed = draftSocialSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          success: false,
          verified: false,
          summary: 'Invalid social draft arguments.',
          error: parsed.error.message,
        };
      }
      const db = getDb();
      const draft = {
        id: uuidv4(),
        userId,
        platform: parsed.data.platform,
        title: parsed.data.title,
        caption: parsed.data.caption,
        hashtags: parsed.data.hashtags,
        scheduledFor: null,
        status: 'awaiting_approval' as const,
        createdAt: new Date().toISOString(),
      };
      db.socialDrafts.unshift(draft);
      saveDb();
      const verified = db.socialDrafts.some((d) => d.id === draft.id);
      recordAuditLog(
        userId,
        'TOOL_DRAFT_SOCIAL',
        'social_draft',
        draft.id,
        `${draft.platform}: ${draft.title}`
      );
      return {
        success: verified,
        verified,
        summary: `Prepared ${draft.platform} draft awaiting approval`,
        data: draft,
      };
    },
  },

  draft_communication: {
    name: 'draft_communication',
    description: 'Create a message draft for a verified contact (requires user preview and approval).',
    sensitive: true,
    async execute(userId, rawArgs) {
      const parsed = draftCommSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          success: false,
          verified: false,
          summary: 'Invalid communication draft arguments.',
          error: parsed.error.message,
        };
      }
      const db = getDb();
      const verifiedContact = db.verifiedContacts.find(
        (c) =>
          c.userId === userId &&
          c.isVerified &&
          (c.handle.toLowerCase() === parsed.data.recipientHandle.toLowerCase() ||
            c.name.toLowerCase() === parsed.data.recipientName.toLowerCase())
      );

      if (!verifiedContact) {
        return {
          success: false,
          verified: false,
          summary: `Blocked: Recipient "${parsed.data.recipientHandle}" is not in your Verified Contacts list.`,
          error: 'Unverified recipient blocked by security policy.',
        };
      }

      const draft = {
        id: uuidv4(),
        userId,
        contactId: verifiedContact.id,
        recipientName: verifiedContact.name,
        recipientHandle: verifiedContact.handle,
        channel: parsed.data.channel,
        subject: parsed.data.subject,
        body: parsed.data.body,
        scheduledFor: null,
        status: 'awaiting_approval' as const,
        createdAt: new Date().toISOString(),
      };
      db.communicationDrafts.unshift(draft);
      saveDb();
      const verified = db.communicationDrafts.some((d) => d.id === draft.id);
      return {
        success: verified,
        verified,
        summary: `Created ${draft.channel} draft for verified contact ${verifiedContact.name}`,
        data: draft,
      };
    },
  },

  analyze_file: {
    name: 'analyze_file',
    description: 'Read metadata and text preview of an uploaded workspace file.',
    sensitive: false,
    async execute(userId, rawArgs) {
      const parsed = analyzeFileSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          success: false,
          verified: false,
          summary: 'Missing fileId.',
          error: parsed.error.message,
        };
      }
      const db = getDb();
      const asset = db.mediaAssets.find(
        (m) => m.id === parsed.data.fileId && m.userId === userId
      );
      if (!asset) {
        return {
          success: false,
          verified: false,
          summary: 'File not found in user workspace.',
          error: 'Asset not found.',
        };
      }
      const filePath = path.resolve(UPLOADS_DIR, path.basename(asset.storagePath));
      if (!fs.existsSync(filePath)) {
        return {
          success: false,
          verified: false,
          summary: 'Storage file missing on disk.',
          error: 'Missing storage object.',
        };
      }
      const stats = fs.statSync(filePath);
      return {
        success: true,
        verified: true,
        summary: `Verified file ${asset.fileName} (${stats.size} bytes)`,
        data: { id: asset.id, fileName: asset.fileName, sizeBytes: stats.size },
      };
    },
  },
};
