import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import {
  executeApprovedTask,
  orchestrateCommand,
} from '../services/agents/masterAgent.ts';
import { computeNextRunAt } from '../services/agents/toolRegistry.ts';
import { AuthenticatedRequest, requireAuth } from '../services/auth.ts';
import { getDb, recordAuditLog, saveDb } from '../services/database.ts';

const router = express.Router();
router.use(requireAuth);

const createTaskSchema = z.object({
  title: z.string().min(1).max(240),
  instruction: z.string().min(1).max(4000),
  projectId: z.string().nullable().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
  runImmediately: z.boolean().optional().default(false),
});

const createScheduleSchema = z.object({
  title: z.string().min(1).max(200),
  instruction: z.string().min(1).max(2000),
  projectId: z.string().nullable().optional(),
  scheduleType: z.enum(['once', 'daily', 'weekly', 'monthly', 'custom']),
  cronExpression: z.string().max(100).nullable().optional(),
  timezone: z.string().min(1).max(80).default('UTC'),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
});

router.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const tasks = db.tasks.filter((t) => t.userId === req.user!.id);
  const scheduledTasks = db.scheduledTasks.filter((s) => s.userId === req.user!.id);
  const approvals = db.taskApprovals.filter((a) => a.userId === req.user!.id);
  res.json({ tasks, scheduledTasks, approvals });
});

router.post('/', async (req: AuthenticatedRequest, res) => {
  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid task payload.' });
  }
  if (parsed.data.runImmediately) {
    const result = await orchestrateCommand({
      userId: req.user!.id,
      instruction: parsed.data.instruction,
      projectId: parsed.data.projectId,
      priority: parsed.data.priority,
    });
    return res.status(201).json({ task: result.task, run: result.run });
  }
  const db = getDb();
  const now = new Date().toISOString();
  const task = {
    id: uuidv4(),
    userId: req.user!.id,
    projectId: parsed.data.projectId ?? null,
    agentId: null,
    title: parsed.data.title,
    instruction: parsed.data.instruction,
    intent: 'manual_task',
    priority: parsed.data.priority,
    status: 'created' as const,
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
  res.status(201).json({ task });
});

router.post('/:id/approve', async (req: AuthenticatedRequest, res) => {
  try {
    const task = await executeApprovedTask(req.user!.id, req.params.id);
    res.json({ task });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Approval failed.' });
  }
});

router.post('/:id/reject', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const task = db.tasks.find((t) => t.id === req.params.id && t.userId === req.user!.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  task.status = 'cancelled';
  task.verificationNotes = 'Rejected by user during approval gate.';
  task.updatedAt = new Date().toISOString();
  const approval = db.taskApprovals.find(
    (a) => a.taskId === task.id && a.userId === req.user!.id && a.decision === 'pending'
  );
  if (approval) {
    approval.decision = 'rejected';
    approval.decidedAt = new Date().toISOString();
  }
  saveDb();
  recordAuditLog(req.user!.id, 'TASK_REJECTED', 'task', task.id, task.title);
  res.json({ task });
});

router.post('/:id/cancel', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const task = db.tasks.find((t) => t.id === req.params.id && t.userId === req.user!.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  task.status = 'cancelled';
  task.updatedAt = new Date().toISOString();
  saveDb();
  res.json({ task });
});

router.post('/:id/retry', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const task = db.tasks.find((t) => t.id === req.params.id && t.userId === req.user!.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  const result = await orchestrateCommand({
    userId: req.user!.id,
    instruction: task.instruction,
    projectId: task.projectId,
    priority: task.priority,
  });
  res.json(result);
});

router.post('/scheduled', (req: AuthenticatedRequest, res) => {
  const parsed = createScheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid schedule configuration.' });
  }
  const db = getDb();
  const now = new Date().toISOString();
  const job = {
    id: uuidv4(),
    userId: req.user!.id,
    projectId: parsed.data.projectId ?? null,
    title: parsed.data.title,
    instruction: parsed.data.instruction,
    scheduleType: parsed.data.scheduleType,
    cronExpression: parsed.data.cronExpression ?? null,
    timezone: parsed.data.timezone,
    priority: parsed.data.priority,
    isPaused: false,
    nextRunAt: computeNextRunAt(parsed.data.scheduleType),
    lastRunAt: null,
    lastStatus: null,
    runCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.scheduledTasks.unshift(job);
  saveDb();
  recordAuditLog(req.user!.id, 'SCHEDULE_CREATED', 'scheduled_task', job.id, job.title);
  res.status(201).json({ scheduledTask: job });
});

router.patch('/scheduled/:id/toggle', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const job = db.scheduledTasks.find(
    (s) => s.id === req.params.id && s.userId === req.user!.id
  );
  if (!job) return res.status(404).json({ error: 'Scheduled task not found.' });
  job.isPaused = !job.isPaused;
  if (!job.isPaused && !job.nextRunAt) {
    job.nextRunAt = computeNextRunAt(job.scheduleType);
  }
  job.updatedAt = new Date().toISOString();
  saveDb();
  res.json({ scheduledTask: job });
});

router.delete('/scheduled/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const idx = db.scheduledTasks.findIndex(
    (s) => s.id === req.params.id && s.userId === req.user!.id
  );
  if (idx === -1) return res.status(404).json({ error: 'Scheduled task not found.' });
  db.scheduledTasks.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
});

export default router;
