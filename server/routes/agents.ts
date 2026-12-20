import express from 'express';
import { z } from 'zod';
import { orchestrateCommand } from '../services/agents/masterAgent.ts';
import { TOOL_REGISTRY } from '../services/agents/toolRegistry.ts';
import { AuthenticatedRequest, requireAuth } from '../services/auth.ts';
import { getDb, saveDb } from '../services/database.ts';

const router = express.Router();
router.use(requireAuth);

const orchestrateSchema = z.object({
  instruction: z.string().min(2).max(4000),
  projectId: z.string().nullable().optional(),
  agentSlug: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
});

const updateAgentSchema = z.object({
  systemInstructions: z.string().min(5).max(4000).optional(),
  preferredModel: z.string().min(1).max(80).optional(),
  isEnabled: z.boolean().optional(),
});

router.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const agents = db.agents.filter((a) => a.userId === req.user!.id);
  const runs = db.agentRuns.filter((r) => r.userId === req.user!.id).slice(0, 50);
  const tools = Object.values(TOOL_REGISTRY).map((t) => ({
    name: t.name,
    description: t.description,
    sensitive: t.sensitive,
  }));
  res.json({ agents, runs, tools });
});

router.patch('/:id', (req: AuthenticatedRequest, res) => {
  const parsed = updateAgentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid agent configuration.' });
  }
  const db = getDb();
  const agent = db.agents.find(
    (a) => a.id === req.params.id && a.userId === req.user!.id
  );
  if (!agent) {
    return res.status(404).json({ error: 'Agent not found.' });
  }
  Object.assign(agent, parsed.data, { updatedAt: new Date().toISOString() });
  saveDb();
  res.json({ agent });
});

router.post('/orchestrate', async (req: AuthenticatedRequest, res) => {
  const parsed = orchestrateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Command instruction is required.' });
  }
  try {
    const result = await orchestrateCommand({
      userId: req.user!.id,
      instruction: parsed.data.instruction,
      projectId: parsed.data.projectId,
      agentSlug: parsed.data.agentSlug,
      priority: parsed.data.priority,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Master Agent orchestration failed.',
    });
  }
});

export default router;
