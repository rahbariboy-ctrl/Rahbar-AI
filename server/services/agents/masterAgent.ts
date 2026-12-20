import { v4 as uuidv4 } from 'uuid';
import {
  AgentRun,
  TaskItem,
  TaskPlanStep,
  TaskPriority,
  ToolCallRecord,
} from '../../../src/types/rahbar.ts';
import { generateGeminiText, planWithGemini } from '../ai/geminiAdapter.ts';
import { resolveConfiguredModel } from '../ai/modelRouter.ts';
import { getDb, pushNotification, recordAuditLog, saveDb } from '../database.ts';
import { TOOL_REGISTRY } from './toolRegistry.ts';

function safeParseToolArgs(jsonStr: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function isDirectQuestionCommand(instruction: string): boolean {
  const lower = instruction.trim().toLowerCase();
  const actionPattern =
    /\b(create project|new project|create task|add task|queue task|schedule|automate|remind me|every day|every week|cron|research online|search web|web search|save memory|remember that|draft post|instagram post|youtube post|facebook post|social post|draft email|send email|send message|whatsapp|telegram)\b/;
  return !actionPattern.test(lower);
}

export async function orchestrateCommand(params: {
  userId: string;
  instruction: string;
  projectId?: string | null;
  agentSlug?: string;
  priority?: TaskPriority;
}): Promise<{ task: TaskItem; run: AgentRun }> {
  const db = getDb();
  const startedAt = Date.now();
  const now = new Date().toISOString();
  const prefs = db.preferences.find((p) => p.userId === params.userId);
  const requireApprovalPolicy = prefs?.requireApprovalForExternal ?? true;

  // Step 1: Create Task in 'created' -> 'planning'
  const task: TaskItem = {
    id: uuidv4(),
    userId: params.userId,
    projectId: params.projectId || null,
    agentId: null,
    title: params.instruction.slice(0, 80),
    instruction: params.instruction,
    intent: 'analyzing',
    priority: params.priority || 'medium',
    status: 'planning',
    planSteps: [],
    resultSummary: null,
    verificationNotes: null,
    errorMessage: null,
    requiresApproval: false,
    createdAt: now,
    updatedAt: now,
  };
  db.tasks.unshift(task);

  const userAgents = db.agents.filter((a) => a.userId === params.userId && a.isEnabled);
  const userProjects = db.projects.filter((p) => p.userId === params.userId);
  const memories = db.memories
    .filter((m) => m.userId === params.userId)
    .slice(0, 8)
    .map((m) => `${m.category}: ${m.content}`);

  try {
    const selectedModel = resolveConfiguredModel(prefs?.defaultModel);

    // Fast path: Answer direct questions immediately in one single Gemini call!
    if (isDirectQuestionCommand(params.instruction)) {
      const targetAgent =
        userAgents.find((a) => a.slug === params.agentSlug) || userAgents[0];
      const project = params.projectId
        ? userProjects.find((p) => p.id === params.projectId)
        : null;
      const sys = [
        targetAgent?.systemInstructions ||
          'You are RAHBAR AI. Answer directly, accurately, and concisely in the user’s language (English/Hinglish/Hindi).',
        project ? `Project context (${project.name}): ${project.description} ${project.systemContext}` : '',
        memories.length > 0 ? `User memory: ${memories.slice(0, 6).join(' | ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const direct = await generateGeminiText({
        userId: params.userId,
        modelId: selectedModel.id,
        systemInstruction: sys,
        prompt: params.instruction,
        operation: 'agent_direct_fast',
      });

      task.agentId = targetAgent?.id || null;
      task.intent = 'direct_answer';
      task.status = 'completed';
      task.planSteps = [
        {
          stepNumber: 1,
          title: 'Direct Gemini Response',
          toolName: null,
          requiresApproval: false,
          status: 'completed',
        },
      ];
      task.resultSummary = direct.text;
      task.verificationNotes = `Answered directly via ${direct.modelUsed} (${direct.latencyMs}ms).`;
      task.updatedAt = new Date().toISOString();

      const run: AgentRun = {
        id: uuidv4(),
        userId: params.userId,
        agentId: targetAgent?.id || 'master',
        agentName: targetAgent?.name || 'Master Agent',
        taskId: task.id,
        status: 'completed',
        inputPrompt: params.instruction,
        outputSummary: direct.text,
        toolCalls: [],
        modelUsed: direct.modelUsed,
        tokensUsed: direct.tokensUsed,
        durationMs: Date.now() - startedAt,
        errorMessage: null,
        createdAt: new Date().toISOString(),
      };
      db.agentRuns.unshift(run);
      saveDb();
      recordAuditLog(params.userId, 'AGENT_DIRECT_ANSWER', 'task', task.id, task.title);
      return { task, run };
    }

    saveDb();

    // Step 2-4: Intent Detection, Task Planning, Model Selection
    const { plan, tokensUsed: planTokens } = await planWithGemini({
      userId: params.userId,
      instruction: params.instruction,
      availableAgents: userAgents.map((a) => ({
        slug: a.slug,
        name: a.name,
        allowedTools: a.allowedTools,
      })),
      availableProjects: userProjects.map((p) => ({ id: p.id, name: p.name })),
      memories,
    });

    const targetAgent =
      userAgents.find((a) => a.slug === (params.agentSlug || plan.selectedAgentSlug)) ||
      userAgents[0];

    task.title = plan.taskTitle || task.title;
    task.intent = plan.intent || 'general';
    task.priority = params.priority || plan.priority || 'medium';
    task.agentId = targetAgent?.id || null;

    const planSteps: TaskPlanStep[] = (plan.steps || []).map((s) => ({
      stepNumber: s.stepNumber,
      title: s.title,
      toolName: s.toolName === 'none' ? null : s.toolName,
      requiresApproval: Boolean(s.requiresApproval),
      status: 'pending',
    }));
    task.planSteps = planSteps;

    const toolCalls: ToolCallRecord[] = [];
    let needsApproval = false;
    let approvalSummary = plan.approvalReason || '';

    // Check if any planned step triggers an allowlisted sensitive tool requiring approval
    for (let i = 0; i < (plan.steps || []).length; i++) {
      const rawStep = plan.steps[i];
      const toolDef =
        rawStep.toolName && rawStep.toolName !== 'none'
          ? TOOL_REGISTRY[rawStep.toolName]
          : undefined;

      if (
        toolDef &&
        requireApprovalPolicy &&
        (toolDef.sensitive || rawStep.requiresApproval || plan.requiresApproval)
      ) {
        needsApproval = true;
        task.planSteps[i].status = 'awaiting_approval';
        if (!approvalSummary) {
          approvalSummary = `Approve execution of "${toolDef.name}" for step "${rawStep.title}"`;
        }
        toolCalls.push({
          toolName: toolDef.name,
          args: safeParseToolArgs(rawStep.toolArgsJson),
          status: 'awaiting_approval',
        });
      }
    }

    if (needsApproval) {
      task.status = 'awaiting_approval';
      task.requiresApproval = true;
      task.updatedAt = new Date().toISOString();

      db.taskApprovals.unshift({
        id: uuidv4(),
        userId: params.userId,
        taskId: task.id,
        actionType: toolCalls.map((t) => t.toolName).join(', ') || 'agent_action',
        summary: approvalSummary,
        payload: {
          steps: plan.steps,
        },
        decision: 'pending',
        decidedAt: null,
        createdAt: new Date().toISOString(),
      });

      const run: AgentRun = {
        id: uuidv4(),
        userId: params.userId,
        agentId: targetAgent?.id || 'master',
        agentName: targetAgent?.name || 'Master Agent',
        taskId: task.id,
        status: 'awaiting_approval',
        inputPrompt: params.instruction,
        outputSummary: `Execution plan prepared (${planSteps.length} steps). Awaiting user approval: ${approvalSummary}`,
        toolCalls,
        modelUsed: selectedModel.id,
        tokensUsed: planTokens,
        durationMs: Date.now() - startedAt,
        errorMessage: null,
        createdAt: new Date().toISOString(),
      };
      db.agentRuns.unshift(run);
      saveDb();

      pushNotification(
        params.userId,
        'Approval Required',
        `${task.title}: ${approvalSummary}`,
        'warning'
      );
      recordAuditLog(params.userId, 'AGENT_AWAITING_APPROVAL', 'task', task.id, approvalSummary);
      return { task, run };
    }

    // Step 8: Execute authorized non-sensitive steps
    task.status = 'running';
    if (targetAgent) {
      targetAgent.status = 'running';
    }
    saveDb();

    let totalTokens = planTokens;
    const verificationNotes: string[] = [];

    for (let i = 0; i < (plan.steps || []).length; i++) {
      const rawStep = plan.steps[i];
      const uiStep = task.planSteps[i];
      const toolName = rawStep.toolName;

      if (!toolName || toolName === 'none') {
        uiStep.status = 'completed';
        continue;
      }

      const toolDef = TOOL_REGISTRY[toolName];
      if (!toolDef) {
        uiStep.status = 'failed';
        toolCalls.push({
          toolName,
          args: {},
          status: 'blocked',
          error: `Tool "${toolName}" is not in the allowlisted registry.`,
        });
        verificationNotes.push(`Blocked unallowlisted tool: ${toolName}`);
        continue;
      }

      if (targetAgent && !targetAgent.allowedTools.includes(toolName)) {
        // Still allow Master Agent to route or note permission boundary
        verificationNotes.push(`Executed "${toolName}" under Master Agent authority.`);
      }

      const args = safeParseToolArgs(rawStep.toolArgsJson);
      const outcome = await toolDef.execute(params.userId, args);
      if (outcome.success && outcome.verified) {
        uiStep.status = 'completed';
        uiStep.output = outcome.summary;
        toolCalls.push({
          toolName,
          args,
          status: 'executed',
          result: outcome.data,
        });
        verificationNotes.push(`Verified [${toolName}]: ${outcome.summary}`);
      } else {
        uiStep.status = 'failed';
        uiStep.output = outcome.error || outcome.summary;
        toolCalls.push({
          toolName,
          args,
          status: 'failed',
          error: outcome.error || outcome.summary,
        });
        verificationNotes.push(`Failed [${toolName}]: ${outcome.error || outcome.summary}`);
      }
    }

    // Step 9: Synthesize & Verify Result
    task.status = 'verifying';
    const anyFailed = task.planSteps.some((s) => s.status === 'failed');
    let finalSummaryText = '';

    if (toolCalls.length === 0 && !anyFailed && plan.directAnswer?.trim()) {
      finalSummaryText = plan.directAnswer.trim();
    } else {
      const synthesis = await generateGeminiText({
        userId: params.userId,
        modelId: targetAgent?.preferredModel || selectedModel.id,
        systemInstruction:
          targetAgent?.systemInstructions ||
          'You are the RAHBAR AI Master Agent. Report strictly verified outcomes.',
        prompt: `User Command: ${params.instruction}\n\nPlan Guidance: ${plan.directReplyGuidance}\n\nVerified Tool Outcomes:\n${verificationNotes.join('\n') || 'Analytical response only (no external tool mutations).'}\n\nProvide a clear, accurate final report based ONLY on verified facts and actual tool outcomes.`,
        operation: 'agent_synthesis',
      });
      totalTokens += synthesis.tokensUsed;
      finalSummaryText = synthesis.text;
    }

    task.status = anyFailed ? 'failed' : 'completed';
    task.resultSummary = finalSummaryText;
    task.verificationNotes =
      verificationNotes.join(' · ') || 'Verified analytical output generated.';
    task.updatedAt = new Date().toISOString();
    if (targetAgent) {
      targetAgent.status = 'idle';
    }

    const run: AgentRun = {
      id: uuidv4(),
      userId: params.userId,
      agentId: targetAgent?.id || 'master',
      agentName: targetAgent?.name || 'Master Agent',
      taskId: task.id,
      status: anyFailed ? 'failed' : 'completed',
      inputPrompt: params.instruction,
      outputSummary: finalSummaryText,
      toolCalls,
      modelUsed: targetAgent?.preferredModel || selectedModel.id,
      tokensUsed: totalTokens,
      durationMs: Date.now() - startedAt,
      errorMessage: anyFailed ? 'One or more tool steps failed verification.' : null,
      createdAt: new Date().toISOString(),
    };
    db.agentRuns.unshift(run);
    saveDb();

    pushNotification(
      params.userId,
      anyFailed ? 'Task Completed with Errors' : 'Task Completed',
      task.title,
      anyFailed ? 'warning' : 'success'
    );
    recordAuditLog(params.userId, 'AGENT_TASK_FINISHED', 'task', task.id, task.status);

    return { task, run };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Agent execution error';
    task.status = 'failed';
    task.errorMessage = message;
    task.updatedAt = new Date().toISOString();

    const run: AgentRun = {
      id: uuidv4(),
      userId: params.userId,
      agentId: 'master',
      agentName: 'Master Agent',
      taskId: task.id,
      status: 'failed',
      inputPrompt: params.instruction,
      outputSummary: null,
      toolCalls: [],
      modelUsed: 'gemini-helium',
      tokensUsed: 0,
      durationMs: Date.now() - startedAt,
      errorMessage: message,
      createdAt: new Date().toISOString(),
    };
    db.agentRuns.unshift(run);
    saveDb();
    return { task, run };
  }
}

export async function executeApprovedTask(
  userId: string,
  taskId: string
): Promise<TaskItem> {
  const db = getDb();
  const task = db.tasks.find((t) => t.id === taskId && t.userId === userId);
  if (!task) {
    throw new Error('Task not found.');
  }

  const approval = db.taskApprovals.find(
    (a) => a.taskId === taskId && a.userId === userId && a.decision === 'pending'
  );
  if (approval) {
    approval.decision = 'approved';
    approval.decidedAt = new Date().toISOString();
  }

  task.status = 'running';
  task.updatedAt = new Date().toISOString();
  saveDb();

  const plannedSteps =
    (approval?.payload?.steps as Array<{
      stepNumber: number;
      title: string;
      toolName: string;
      toolArgsJson: string;
    }>) || [];

  const notes: string[] = [];
  let anyFailed = false;

  for (let i = 0; i < plannedSteps.length; i++) {
    const step = plannedSteps[i];
    const uiStep = task.planSteps[i];
    if (!step.toolName || step.toolName === 'none') {
      if (uiStep) uiStep.status = 'completed';
      continue;
    }
    const toolDef = TOOL_REGISTRY[step.toolName];
    if (!toolDef) {
      if (uiStep) uiStep.status = 'failed';
      anyFailed = true;
      notes.push(`Unknown tool ${step.toolName}`);
      continue;
    }
    const args = safeParseToolArgs(step.toolArgsJson);
    const outcome = await toolDef.execute(userId, args);
    if (outcome.success && outcome.verified) {
      if (uiStep) {
        uiStep.status = 'completed';
        uiStep.output = outcome.summary;
      }
      notes.push(`Verified [${step.toolName}]: ${outcome.summary}`);
    } else {
      if (uiStep) {
        uiStep.status = 'failed';
        uiStep.output = outcome.error || outcome.summary;
      }
      anyFailed = true;
      notes.push(`Failed [${step.toolName}]: ${outcome.error || outcome.summary}`);
    }
  }

  task.status = anyFailed ? 'failed' : 'completed';
  task.verificationNotes = notes.join(' · ') || 'Approved execution verified.';
  task.resultSummary =
    notes.length > 0
      ? `Approved actions executed and verified:\n${notes.map((n) => `- ${n}`).join('\n')}`
      : 'Approved task completed.';
  task.updatedAt = new Date().toISOString();
  saveDb();

  pushNotification(
    userId,
    anyFailed ? 'Approved Task Failed' : 'Approved Task Completed',
    task.title,
    anyFailed ? 'error' : 'success'
  );
  recordAuditLog(userId, 'TASK_APPROVED_EXECUTED', 'task', task.id, task.status);
  return task;
}
