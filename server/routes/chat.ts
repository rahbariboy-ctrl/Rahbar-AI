import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { ChatAttachment } from '../../src/types/rahbar.ts';
import {
  buildPartsFromAttachments,
  streamGeminiChat,
  transcribeAudioWithGemini,
} from '../services/ai/geminiAdapter.ts';
import {
  ConfigurationRequiredError,
  getConfiguredModels,
  resolveConfiguredModel,
} from '../services/ai/modelRouter.ts';
import { AuthenticatedRequest, requireAuth } from '../services/auth.ts';
import { getDb, saveDb } from '../services/database.ts';
import { deleteRowsFromSupabaseNow } from '../services/supabaseStore.ts';

const router = express.Router();
router.use(requireAuth);

const createConversationSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  projectId: z.string().nullable().optional(),
  modelId: z.string().optional(),
  memoryEnabled: z.boolean().optional(),
});

const updateConversationSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  projectId: z.string().nullable().optional(),
  modelId: z.string().optional(),
  memoryEnabled: z.boolean().optional(),
});

const streamChatSchema = z.object({
  conversationId: z.string().min(1),
  message: z.string().min(1).max(24000),
  modelId: z.string().optional(),
  regenerateFromMessageId: z.string().optional(),
  attachmentIds: z.array(z.string()).optional().default([]),
});

const transcribeSchema = z.object({
  base64Audio: z.string().min(20).max(15_000_000),
  mimeType: z.string().min(5).max(80).default('audio/webm'),
  languageHint: z.string().max(24).optional(),
});

router.get('/models', (_req, res) => {
  res.json({ models: getConfiguredModels() });
});

router.post('/transcribe', async (req: AuthenticatedRequest, res) => {
  const parsed = transcribeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid audio payload is required.' });
  }
  try {
    const result = await transcribeAudioWithGemini({
      userId: req.user!.id,
      base64Audio: parsed.data.base64Audio,
      mimeType: parsed.data.mimeType,
      languageHint: parsed.data.languageHint,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Audio transcription failed.',
    });
  }
});

router.get('/conversations', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const projectId = req.query.projectId as string | undefined;
  const search = ((req.query.q as string) || '').trim().toLowerCase();

  let list = db.conversations.filter((c) => c.userId === req.user!.id);
  if (projectId) {
    list = list.filter((c) => c.projectId === projectId);
  }
  if (search) {
    list = list.filter((c) => c.title.toLowerCase().includes(search));
  }
  list.sort(
    (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  );
  res.json({ conversations: list });
});

router.post('/conversations', (req: AuthenticatedRequest, res) => {
  const parsed = createConversationSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid conversation payload.' });
  }
  const db = getDb();
  const now = new Date().toISOString();
  const prefs = db.preferences.find((p) => p.userId === req.user!.id);
  const conv = {
    id: uuidv4(),
    userId: req.user!.id,
    projectId: parsed.data.projectId ?? null,
    title: parsed.data.title || 'New Conversation',
    modelId: parsed.data.modelId || prefs?.defaultModel || 'gemini-helium',
    memoryEnabled: parsed.data.memoryEnabled ?? prefs?.memoryEnabled ?? true,
    lastMessageAt: now,
    createdAt: now,
    updatedAt: now,
  };
  db.conversations.unshift(conv);
  saveDb();
  res.status(201).json({ conversation: conv });
});

router.get('/conversations/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const conv = db.conversations.find(
    (c) => c.id === req.params.id && c.userId === req.user!.id
  );
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  const messages = db.messages
    .filter((m) => m.conversationId === conv.id && m.userId === req.user!.id)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  res.json({ conversation: conv, messages });
});

router.patch('/conversations/:id', (req: AuthenticatedRequest, res) => {
  const parsed = updateConversationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid update payload.' });
  }
  const db = getDb();
  const conv = db.conversations.find(
    (c) => c.id === req.params.id && c.userId === req.user!.id
  );
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  Object.assign(conv, parsed.data, { updatedAt: new Date().toISOString() });
  saveDb();
  res.json({ conversation: conv });
});

router.delete('/conversations/:id', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const idx = db.conversations.findIndex(
    (c) => c.id === req.params.id && c.userId === req.user!.id
  );
  if (idx === -1) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  const convId = req.params.id;
  const removedMsgIds = db.messages
    .filter((m) => m.conversationId === convId)
    .map((m) => m.id);
  db.conversations.splice(idx, 1);
  db.messages = db.messages.filter((m) => m.conversationId !== convId);
  saveDb();

  if (removedMsgIds.length > 0) {
    await deleteRowsFromSupabaseNow('messages', removedMsgIds);
  }
  const supaConv = await deleteRowsFromSupabaseNow('conversations', [convId]);
  res.json({
    ok: true,
    supabaseConfigured: supaConv.configured,
    supabaseDeleted: supaConv.deleted,
    supabaseError: supaConv.error,
  });
});

router.post('/stream', async (req: AuthenticatedRequest, res) => {
  const parsed = streamChatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid chat request.' });
  }

  const db = getDb();
  const conv = db.conversations.find(
    (c) => c.id === parsed.data.conversationId && c.userId === req.user!.id
  );
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }

  let selectedModel;
  try {
    selectedModel = resolveConfiguredModel(parsed.data.modelId || conv.modelId);
  } catch (err) {
    if (err instanceof ConfigurationRequiredError) {
      return res.status(422).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Model routing failed.' });
  }

  // Handle regenerate mode: remove target assistant message if regenerating
  if (parsed.data.regenerateFromMessageId) {
    db.messages = db.messages.filter(
      (m) =>
        !(
          m.id === parsed.data.regenerateFromMessageId &&
          m.conversationId === conv.id &&
          m.userId === req.user!.id &&
          m.role === 'assistant'
        )
    );
  }

  // Build attachments from uploaded media assets
  const attachedAssets = db.mediaAssets.filter(
    (a) => a.userId === req.user!.id && parsed.data.attachmentIds.includes(a.id)
  );
  const chatAttachments: ChatAttachment[] = attachedAssets.map((a) => ({
    id: uuidv4(),
    fileName: a.fileName,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    fileAssetId: a.id,
  }));

  // Save user message (unless regenerating the preceding turn)
  if (!parsed.data.regenerateFromMessageId) {
    const userMsg = {
      id: uuidv4(),
      conversationId: conv.id,
      userId: req.user!.id,
      role: 'user' as const,
      content: parsed.data.message,
      attachments: chatAttachments,
      tokensUsed: 0,
      latencyMs: 0,
      createdAt: new Date().toISOString(),
    };
    db.messages.push(userMsg);

    if (conv.title === 'New Conversation') {
      conv.title = parsed.data.message.slice(0, 64).trim() || 'New Conversation';
    }
    conv.lastMessageAt = userMsg.createdAt;
    conv.updatedAt = userMsg.createdAt;
    saveDb();
  }

  // Gather prior conversation turns for context
  const allConvMsgs = db.messages
    .filter((m) => m.conversationId === conv.id && m.userId === req.user!.id)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  conv.modelId = selectedModel.id;
  const historyMsgs = allConvMsgs.slice(0, -1);

  const history = historyMsgs.slice(-30).map((m) => ({
    role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
    parts: [{ text: m.content }],
  }));

  const project = conv.projectId
    ? db.projects.find((p) => p.id === conv.projectId && p.userId === req.user!.id)
    : null;
  const userMemories = conv.memoryEnabled
    ? db.memories
        .filter((m) => m.userId === req.user!.id)
        .slice(0, 12)
        .map((m) => `- [${m.category}] ${m.content}`)
    : [];

  const systemInstruction = [
    `You are RAHBAR AI ("One Agent. Multiple Intelligence. One Workspace. Complete Control."), a sharp, reliable Personal AI Operating System assistant for ${req.user!.fullName}.`,
    `Be accurate, structured, and transparent. Never fabricate external actions or claim unverified integrations succeeded.`,
    project ? `Active Project Context (${project.name}): ${project.description} ${project.systemContext}` : '',
    userMemories.length > 0 ? `User Workspace Memory:\n${userMemories.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const userParts = buildPartsFromAttachments(
    parsed.data.message,
    attachedAssets.map((a) => ({
      fileName: a.fileName,
      mimeType: a.mimeType,
      storagePath: a.storagePath,
    }))
  );

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const assistantMsgId = uuidv4();
    res.write(
      `data: ${JSON.stringify({
        type: 'meta',
        messageId: assistantMsgId,
        modelId: selectedModel.id,
        conversationTitle: conv.title,
      })}\n\n`
    );

    const { fullText, inputTokens, outputTokens, latencyMs, modelUsed } = await streamGeminiChat({
      userId: req.user!.id,
      modelId: selectedModel.id,
      systemInstruction,
      history,
      userParts,
      signal: abortController.signal,
      onChunk: (textChunk) => {
        if (!res.writableEnded && !abortController.signal.aborted) {
          res.write(`data: ${JSON.stringify({ type: 'chunk', text: textChunk })}\n\n`);
        }
      },
    });

    if (!fullText && !abortController.signal.aborted) {
      throw new Error('Model returned an empty response. Please try again.');
    }

    const finalContent = fullText
      ? abortController.signal.aborted
        ? `${fullText}\n\n*[Generation stopped]*`
        : fullText
      : '[Generation stopped]';

    const assistantMsg = {
      id: assistantMsgId,
      conversationId: conv.id,
      userId: req.user!.id,
      role: 'assistant' as const,
      content: finalContent,
      modelId: modelUsed || selectedModel.id,
      provider: 'gemini' as const,
      attachments: [],
      tokensUsed: inputTokens + outputTokens,
      latencyMs,
      createdAt: new Date().toISOString(),
    };
    db.messages.push(assistantMsg);
    conv.lastMessageAt = assistantMsg.createdAt;
    conv.updatedAt = assistantMsg.createdAt;
    saveDb();

    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          message: assistantMsg,
        })}\n\n`
      );
      res.end();
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Streaming failed.';
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: message })}\n\n`);
      res.end();
    }
  }
});

export default router;
