import express from 'express';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { MediaAsset } from '../../src/types/rahbar.ts';
import {
  editImageAsSvgWithGemini,
  generateGeminiText,
  generateSpeechWavWithGemini,
  generateSvgIllustrationWithGemini,
  planImageEditWithGemini,
  runGroundedResearch,
} from '../services/ai/geminiAdapter.ts';
import { AuthenticatedRequest, requireAuth } from '../services/auth.ts';
import {
  getDatabaseSizeBytes,
  getDb,
  recordAuditLog,
  saveDb,
  syncConnectedAccountsForUser,
  UPLOADS_DIR,
} from '../services/database.ts';
import { getEnvConfig } from '../config/env.ts';
import {
  deleteRowsFromSupabaseNow,
  getSupabaseSyncStatus,
  testAndSyncSupabaseNow,
} from '../services/supabaseStore.ts';

const router = express.Router();
router.use(requireAuth);

// ─── Projects ─────────────────────────────────────────────────────────────────

router.get('/projects', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  res.json({ projects: db.projects.filter((p) => p.userId === req.user!.id) });
});

router.post('/projects', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(1000).optional().default(''),
    color: z.string().max(20).optional().default('#3B82F6'),
    systemContext: z.string().max(2000).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid project details.' });
  const db = getDb();
  const now = new Date().toISOString();
  const project = {
    id: uuidv4(),
    userId: req.user!.id,
    ...parsed.data,
    status: 'active' as const,
    createdAt: now,
    updatedAt: now,
  };
  db.projects.unshift(project);
  saveDb();
  res.status(201).json({ project });
});

router.delete('/projects/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const idx = db.projects.findIndex(
    (p) => p.id === req.params.id && p.userId === req.user!.id
  );
  if (idx === -1) return res.status(404).json({ error: 'Project not found.' });
  db.projects.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
});

// ─── Files & Storage ──────────────────────────────────────────────────────────

function classifyMediaKind(mime: string, name: string): MediaAsset['mediaKind'] {
  const lower = name.toLowerCase();
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (
    mime.startsWith('text/') ||
    mime.includes('json') ||
    /\.(md|txt|csv|ts|tsx|js|py|doc|docx)$/i.test(lower)
  ) {
    return 'document';
  }
  return 'other';
}

router.get('/files', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const q = ((req.query.q as string) || '').trim().toLowerCase();
  const folder = req.query.folder as string | undefined;
  let files = db.mediaAssets.filter((f) => f.userId === req.user!.id);
  if (folder && folder !== 'all') files = files.filter((f) => f.folder === folder);
  if (q) files = files.filter((f) => f.fileName.toLowerCase().includes(q));
  res.json({ files });
});

router.post('/files/upload', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    fileName: z.string().min(1).max(240),
    mimeType: z.string().min(1).max(160),
    base64Data: z.string().min(1).max(15_000_000),
    folder: z.string().max(80).optional().default('root'),
    projectId: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid file upload payload (max 10MB).' });
  }

  const cleanBase64 = parsed.data.base64Data.includes(',')
    ? parsed.data.base64Data.split(',')[1]
    : parsed.data.base64Data;
  const buffer = Buffer.from(cleanBase64, 'base64');
  const safeName = parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageFileName = `${uuidv4()}_${safeName}`;
  const fullPath = path.join(UPLOADS_DIR, storageFileName);
  fs.writeFileSync(fullPath, buffer);

  const db = getDb();
  const asset: MediaAsset = {
    id: uuidv4(),
    userId: req.user!.id,
    projectId: parsed.data.projectId ?? null,
    fileName: parsed.data.fileName,
    mimeType: parsed.data.mimeType,
    sizeBytes: buffer.length,
    folder: parsed.data.folder,
    mediaKind: classifyMediaKind(parsed.data.mimeType, parsed.data.fileName),
    storagePath: storageFileName,
    createdAt: new Date().toISOString(),
  };
  db.mediaAssets.unshift(asset);
  saveDb();
  recordAuditLog(req.user!.id, 'FILE_UPLOADED', 'media_asset', asset.id, asset.fileName);
  res.status(201).json({ file: asset });
});

router.get('/files/:id/content', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const asset = db.mediaAssets.find(
    (f) => f.id === req.params.id && f.userId === req.user!.id
  );
  if (!asset) return res.status(404).json({ error: 'File not found.' });
  const fullPath = path.resolve(UPLOADS_DIR, path.basename(asset.storagePath));
  if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'File content missing.' });
  res.setHeader('Content-Type', asset.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${asset.fileName}"`);
  fs.createReadStream(fullPath).pipe(res);
});

router.delete('/files/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const idx = db.mediaAssets.findIndex(
    (f) => f.id === req.params.id && f.userId === req.user!.id
  );
  if (idx === -1) return res.status(404).json({ error: 'File not found.' });
  const [removed] = db.mediaAssets.splice(idx, 1);
  const fullPath = path.resolve(UPLOADS_DIR, path.basename(removed.storagePath));
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  saveDb();
  res.json({ ok: true });
});

// ─── Research Workspace ───────────────────────────────────────────────────────

router.get('/research', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  res.json({
    sessions: db.researchSessions.filter((r) => r.userId === req.user!.id),
  });
});

router.post('/research', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    query: z.string().min(2).max(1500),
    mode: z.enum(['web', 'deep', 'academic', 'document']).default('web'),
    projectId: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Research query required.' });

  try {
    const result = await runGroundedResearch({
      userId: req.user!.id,
      query: parsed.data.query,
      mode: parsed.data.mode,
    });
    const db = getDb();
    const session = {
      id: uuidv4(),
      userId: req.user!.id,
      projectId: parsed.data.projectId ?? null,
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
    res.status(201).json({ session });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Research request failed.',
    });
  }
});

router.patch('/research/:id/notes', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const session = db.researchSessions.find(
    (r) => r.id === req.params.id && r.userId === req.user!.id
  );
  if (!session) return res.status(404).json({ error: 'Research session not found.' });
  session.notes = String(req.body?.notes || '').slice(0, 10000);
  saveDb();
  res.json({ session });
});

// ─── Creative Studio ──────────────────────────────────────────────────────────

router.get('/creative', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  res.json({
    jobs: db.creativeJobs.filter((j) => j.userId === req.user!.id),
  });
});

async function buildCreativeJobOutput(params: {
  userId: string;
  jobId: string;
  modality: 'image' | 'video' | 'audio';
  subType: string;
  prompt: string;
  voice?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
}) {
  if (params.modality === 'image') {
    const rendered = await generateSvgIllustrationWithGemini({
      userId: params.userId,
      subType: params.subType,
      prompt: params.prompt,
    });
    const fileName = `creative_${params.jobId}.svg`;
    fs.writeFileSync(path.join(UPLOADS_DIR, fileName), rendered.svg, 'utf8');
    return {
      generatedBrief: rendered.briefMarkdown,
      status: 'completed' as const,
      providerRequired: `Vector Illustration · ${rendered.modelUsed}`,
      outputUrl: `/api/workspace/creative/${params.jobId}/media?type=svg`,
    };
  }

  if (
    params.modality === 'audio' &&
    /text to speech|voiceover/i.test(params.subType)
  ) {
    const tts = await generateSpeechWavWithGemini({
      userId: params.userId,
      prompt: params.prompt,
      subType: params.subType,
      voice: params.voice,
    });
    const fileName = `creative_${params.jobId}.wav`;
    fs.writeFileSync(path.join(UPLOADS_DIR, fileName), tts.wavBuffer);
    return {
      generatedBrief: `**Rendered Format:** WAV Audio (24kHz Mono 16-bit)  \n**Engine:** \`${tts.modelUsed}\` (Voice: \`${params.voice || 'Kore'}\`)  \n**Size:** ${(tts.wavBuffer.length / 1024).toFixed(1)} KB  \n\n> ${tts.scriptUsed}`,
      status: 'completed' as const,
      providerRequired: `Gemini TTS · ${tts.modelUsed}`,
      outputUrl: `/api/workspace/creative/${params.jobId}/media?type=wav`,
    };
  }

  const { text, modelUsed } = await generateGeminiText({
    userId: params.userId,
    systemInstruction:
      params.modality === 'video'
        ? `You are the RAHBAR Video Production Director for "${params.subType}". Create a concise, ready-to-shoot storyboard with Hook, timed scene table (Timestamp | Visual Shot | Camera Motion | Voiceover | Caption), pacing tips, and editing notes.`
        : `You are the RAHBAR Audio Director for "${params.subType}". Provide a clear, actionable workflow specification and formatted output.`,
    prompt: params.prompt,
    operation: `creative_blueprint_${params.modality}`,
  });

  return {
    generatedBrief: text,
    status: 'completed' as const,
    providerRequired: `Production Script · ${modelUsed}`,
    outputUrl: null,
  };
}

router.post('/creative', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    modality: z.enum(['image', 'video', 'audio']),
    subType: z.string().min(1).max(80),
    prompt: z.string().min(2).max(2000),
    voice: z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Prompt required.' });

  const jobId = uuidv4();
  try {
    const out = await buildCreativeJobOutput({
      userId: req.user!.id,
      jobId,
      modality: parsed.data.modality,
      subType: parsed.data.subType,
      prompt: parsed.data.prompt,
      voice: parsed.data.voice,
    });

    const db = getDb();
    const job = {
      id: jobId,
      userId: req.user!.id,
      modality: parsed.data.modality,
      subType: parsed.data.subType,
      prompt: parsed.data.prompt,
      ...out,
      createdAt: new Date().toISOString(),
    };
    db.creativeJobs.unshift(job);
    saveDb();
    res.status(201).json({ job });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Creative generation failed.',
    });
  }
});

router.post('/creative/:id/regenerate', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const job = db.creativeJobs.find(
    (j) => j.id === req.params.id && j.userId === req.user!.id
  );
  if (!job) return res.status(404).json({ error: 'Creative Studio job not found.' });

  const voiceSchema = z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).optional();
  const voiceParsed = voiceSchema.safeParse(req.body?.voice);

  try {
    const out = await buildCreativeJobOutput({
      userId: req.user!.id,
      jobId: job.id,
      modality: job.modality,
      subType: job.subType,
      prompt: job.prompt,
      voice: voiceParsed.success ? voiceParsed.data : undefined,
    });
    job.generatedBrief = out.generatedBrief;
    job.status = out.status;
    job.providerRequired = out.providerRequired;
    job.outputUrl = out.outputUrl;
    saveDb();
    res.json({ job });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to regenerate item.',
    });
  }
});

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

function findCreativeSourceFile(jobId: string): { filePath: string; mimeType: string } | null {
  const baseId = path.basename(jobId);
  for (const [mime, ext] of Object.entries(ALLOWED_IMAGE_MIME_TO_EXT)) {
    const candidate = path.resolve(UPLOADS_DIR, `creative_${baseId}_src.${ext}`);
    if (fs.existsSync(candidate)) {
      return { filePath: candidate, mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime };
    }
  }
  return null;
}

function removeCreativeFilesForJob(jobId: string) {
  const baseId = path.basename(jobId);
  const candidates = [
    `creative_${baseId}.svg`,
    `creative_${baseId}.wav`,
    `creative_${baseId}.png`,
    `creative_${baseId}.jpg`,
    `creative_${baseId}.webp`,
    `creative_${baseId}_src.png`,
    `creative_${baseId}_src.jpg`,
    `creative_${baseId}_src.webp`,
    `creative_${baseId}_src.svg`,
  ];
  for (const name of candidates) {
    const full = path.resolve(UPLOADS_DIR, name);
    if (fs.existsSync(full)) {
      try {
        fs.unlinkSync(full);
      } catch {
        // Ignore transient unlink errors
      }
    }
  }
}

router.post('/creative/edit-image', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    sourceBase64: z.string().min(20).max(16_000_000),
    mimeType: z.string().min(5).max(60),
    fileName: z.string().max(180).optional().default('uploaded-image'),
    prompt: z.string().min(2).max(2000),
    editMode: z.enum(['photo', 'vector']).optional().default('photo'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid image file and edit prompt are required (max 10MB).' });
  }

  const normalizedMime = parsed.data.mimeType.toLowerCase();
  const ext = ALLOWED_IMAGE_MIME_TO_EXT[normalizedMime];
  if (!ext) {
    return res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPG, WebP, or SVG.' });
  }

  const cleanBase64 = parsed.data.sourceBase64.includes(',')
    ? parsed.data.sourceBase64.split(',')[1]
    : parsed.data.sourceBase64;
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length > 10 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image is too large. Maximum size is 10MB.' });
  }

  const jobId = uuidv4();
  const sourceFileName = `creative_${jobId}_src.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, sourceFileName), buffer);

  try {
    const db = getDb();
    const apiMime = normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime;

    if (parsed.data.editMode === 'vector') {
      const restyled = await editImageAsSvgWithGemini({
        userId: req.user!.id,
        base64Image: cleanBase64,
        mimeType: apiMime,
        prompt: parsed.data.prompt,
      });
      fs.writeFileSync(path.join(UPLOADS_DIR, `creative_${jobId}.svg`), restyled.svg, 'utf8');

      const job = {
        id: jobId,
        userId: req.user!.id,
        modality: 'image' as const,
        subType: 'Image Edit (Vector)',
        prompt: parsed.data.prompt,
        generatedBrief: restyled.briefMarkdown,
        status: 'completed' as const,
        providerRequired: `Vector Edit · ${restyled.modelUsed}`,
        outputUrl: `/api/workspace/creative/${jobId}/media?type=svg`,
        sourceUrl: `/api/workspace/creative/${jobId}/media?variant=source`,
        editMode: 'vector' as const,
        editPlan: null,
        createdAt: new Date().toISOString(),
      };
      db.creativeJobs.unshift(job);
      saveDb();
      return res.status(201).json({ job });
    }

    // Photo Edit mode: Gemini Vision generates precise edit plan JSON; client renders crisp PNG and persists it
    const planned = await planImageEditWithGemini({
      userId: req.user!.id,
      base64Image: cleanBase64,
      mimeType: apiMime,
      prompt: parsed.data.prompt,
    });

    const job = {
      id: jobId,
      userId: req.user!.id,
      modality: 'image' as const,
      subType: 'Image Edit (Photo)',
      prompt: parsed.data.prompt,
      generatedBrief: planned.briefMarkdown,
      status: 'completed' as const,
      providerRequired: `Photo Edit · ${planned.modelUsed}`,
      outputUrl: `/api/workspace/creative/${jobId}/media?variant=source`,
      sourceUrl: `/api/workspace/creative/${jobId}/media?variant=source`,
      editMode: 'photo' as const,
      editPlan: planned.editPlan,
      createdAt: new Date().toISOString(),
    };
    db.creativeJobs.unshift(job);
    saveDb();
    return res.status(201).json({ job });
  } catch (err) {
    removeCreativeFilesForJob(jobId);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Image editing failed.',
    });
  }
});

router.put('/creative/:id/edited-media', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    pngBase64: z.string().min(20).max(18_000_000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid edited PNG payload required.' });
  }

  const db = getDb();
  const job = db.creativeJobs.find(
    (j) => j.id === req.params.id && j.userId === req.user!.id
  );
  if (!job) return res.status(404).json({ error: 'Creative Studio job not found.' });

  const cleanBase64 = parsed.data.pngBase64.includes(',')
    ? parsed.data.pngBase64.split(',')[1]
    : parsed.data.pngBase64;
  const buffer = Buffer.from(cleanBase64, 'base64');
  const outName = `creative_${path.basename(job.id)}.png`;
  fs.writeFileSync(path.join(UPLOADS_DIR, outName), buffer);

  job.outputUrl = `/api/workspace/creative/${job.id}/media?type=png&v=${Date.now()}`;
  job.status = 'completed';
  saveDb();
  return res.json({ job });
});

router.delete('/creative/:id', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const idx = db.creativeJobs.findIndex(
    (j) => j.id === req.params.id && j.userId === req.user!.id
  );
  if (idx === -1) {
    return res.status(404).json({ error: 'Creative Studio item not found.' });
  }
  const [removed] = db.creativeJobs.splice(idx, 1);
  removeCreativeFilesForJob(removed.id);
  saveDb();

  const supaResult = await deleteRowsFromSupabaseNow('creativeJobs', [removed.id]);
  recordAuditLog(
    req.user!.id,
    'CREATIVE_JOB_DELETED',
    'creative_job',
    removed.id,
    removed.prompt.slice(0, 120)
  );
  res.json({
    ok: true,
    supabaseConfigured: supaResult.configured,
    supabaseDeleted: supaResult.deleted,
    supabaseError: supaResult.error,
  });
});

router.get('/creative/:id/media', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const job = db.creativeJobs.find(
    (j) => j.id === req.params.id && j.userId === req.user!.id
  );
  if (!job) return res.status(404).json({ error: 'Media item not found.' });

  const variant = String(req.query.variant || '');
  const requestedType = String(req.query.type || '');
  const baseId = path.basename(job.id);

  if (variant === 'source') {
    const src = findCreativeSourceFile(job.id);
    if (!src) return res.status(404).json({ error: 'Original source image not found.' });
    res.setHeader('Content-Type', src.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (src.mimeType === 'image/svg+xml') {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return fs.createReadStream(src.filePath).pipe(res);
  }

  const pngPath = path.resolve(UPLOADS_DIR, `creative_${baseId}.png`);
  const svgPath = path.resolve(UPLOADS_DIR, `creative_${baseId}.svg`);
  const wavPath = path.resolve(UPLOADS_DIR, `creative_${baseId}.wav`);

  if ((requestedType === 'png' || !requestedType) && fs.existsSync(pngPath)) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return fs.createReadStream(pngPath).pipe(res);
  }
  if ((requestedType === 'svg' || !requestedType) && fs.existsSync(svgPath)) {
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return fs.createReadStream(svgPath).pipe(res);
  }
  if ((requestedType === 'wav' || !requestedType) && fs.existsSync(wavPath)) {
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return fs.createReadStream(wavPath).pipe(res);
  }

  return res.status(404).json({ error: 'Rendered media file not found.' });
});

// ─── Social Media Manager ─────────────────────────────────────────────────────

router.get('/social', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  res.json({
    drafts: db.socialDrafts.filter((d) => d.userId === req.user!.id),
  });
});

router.post('/social/generate', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    platform: z.enum(['youtube', 'instagram', 'facebook', 'whatsapp', 'telegram']),
    topic: z.string().min(2).max(1000),
    scheduledFor: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Topic and platform required.' });

  try {
    const { text } = await generateGeminiText({
      userId: req.user!.id,
      systemInstruction: `You are the RAHBAR Social Media Strategist. Produce a ready-to-review draft for ${parsed.data.platform}. Return JSON with keys: title, caption, hashtags (array of strings without # prefix).`,
      prompt: `Topic: ${parsed.data.topic}`,
      operation: 'social_draft_generation',
    });

    let title = `${parsed.data.platform} Draft`;
    let caption = text;
    let hashtags: string[] = [];
    try {
      const cleaned = text.replace(/```json|```/g, '').trim();
      const obj = JSON.parse(cleaned);
      if (obj.title) title = String(obj.title);
      if (obj.caption) caption = String(obj.caption);
      if (Array.isArray(obj.hashtags)) hashtags = obj.hashtags.map(String);
    } catch {
      // fallback to raw text caption
    }

    const db = getDb();
    const draft = {
      id: uuidv4(),
      userId: req.user!.id,
      platform: parsed.data.platform,
      title,
      caption,
      hashtags,
      scheduledFor: parsed.data.scheduledFor ?? null,
      status: 'awaiting_approval' as const,
      createdAt: new Date().toISOString(),
    };
    db.socialDrafts.unshift(draft);
    saveDb();
    res.status(201).json({ draft });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate social draft.',
    });
  }
});

router.post('/social/:id/publish', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const draft = db.socialDrafts.find(
    (d) => d.id === req.params.id && d.userId === req.user!.id
  );
  if (!draft) return res.status(404).json({ error: 'Draft not found.' });

  const account = db.connectedAccounts.find(
    (a) => a.userId === req.user!.id && a.providerKey === draft.platform
  );
  if (!account || account.status !== 'connected') {
    draft.status = 'not_connected_blocked';
    saveDb();
    return res.status(422).json({
      error: `Not Connected: ${draft.platform} OAuth integration is not connected. Draft approved locally but cannot publish externally until connected.`,
      draft,
    });
  }
  draft.status = 'approved';
  saveDb();
  res.json({ draft });
});

// ─── Communication Center ─────────────────────────────────────────────────────

router.get('/communication', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  res.json({
    contacts: db.verifiedContacts.filter((c) => c.userId === req.user!.id),
    drafts: db.communicationDrafts.filter((d) => d.userId === req.user!.id),
  });
});

router.post('/communication/contacts', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    name: z.string().min(1).max(120),
    channel: z.enum(['email', 'whatsapp', 'telegram']),
    handle: z.string().min(2).max(200),
    isVerified: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid contact payload.' });

  const db = getDb();
  const contact = {
    id: uuidv4(),
    userId: req.user!.id,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  db.verifiedContacts.unshift(contact);
  saveDb();
  res.status(201).json({ contact });
});

router.post('/communication/drafts', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    contactId: z.string().min(1),
    subject: z.string().max(240).optional().default(''),
    promptOrBody: z.string().min(2).max(4000),
    generateWithAi: z.boolean().default(false),
    scheduledFor: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid draft payload.' });

  const db = getDb();
  const contact = db.verifiedContacts.find(
    (c) => c.id === parsed.data.contactId && c.userId === req.user!.id
  );
  if (!contact || !contact.isVerified) {
    return res.status(403).json({
      error: 'Security Policy: Messages can only be drafted for verified contacts.',
    });
  }

  let body = parsed.data.promptOrBody;
  if (parsed.data.generateWithAi) {
    try {
      const aiRes = await generateGeminiText({
        userId: req.user!.id,
        systemInstruction: `Draft a crisp, professional ${contact.channel} message to ${contact.name} (${contact.handle}). Output only the message body.`,
        prompt: parsed.data.promptOrBody,
        operation: 'communication_draft',
      });
      body = aiRes.text;
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate communication draft.',
      });
    }
  }

  const draft = {
    id: uuidv4(),
    userId: req.user!.id,
    contactId: contact.id,
    recipientName: contact.name,
    recipientHandle: contact.handle,
    channel: contact.channel,
    subject: parsed.data.subject || `Message to ${contact.name}`,
    body,
    scheduledFor: parsed.data.scheduledFor ?? null,
    status: 'awaiting_approval' as const,
    createdAt: new Date().toISOString(),
  };
  db.communicationDrafts.unshift(draft);
  saveDb();
  res.status(201).json({ draft });
});

router.post('/communication/drafts/:id/send', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const draft = db.communicationDrafts.find(
    (d) => d.id === req.params.id && d.userId === req.user!.id
  );
  if (!draft) return res.status(404).json({ error: 'Draft not found.' });

  const providerKey = draft.channel === 'email' ? 'gmail' : draft.channel;
  const account = db.connectedAccounts.find(
    (a) => a.userId === req.user!.id && a.providerKey === providerKey
  );
  if (!account || account.status !== 'connected') {
    draft.status = 'not_connected_blocked';
    saveDb();
    return res.status(422).json({
      error: `Not Connected: Official ${draft.channel} API credentials are not configured. Message was not sent.`,
      draft,
    });
  }
  draft.status = 'approved';
  saveDb();
  res.json({ draft });
});

// ─── Memory, Notifications, Connected Apps, Analytics & Audit ────────────────

router.get('/memory', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  res.json({ memories: db.memories.filter((m) => m.userId === req.user!.id) });
});

router.post('/memory', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    category: z.enum(['preference', 'fact', 'workflow', 'context']).default('fact'),
    content: z.string().min(2).max(1000),
    projectId: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Memory content required.' });

  const db = getDb();
  const item = {
    id: uuidv4(),
    userId: req.user!.id,
    projectId: parsed.data.projectId ?? null,
    category: parsed.data.category,
    content: parsed.data.content,
    source: 'user',
    createdAt: new Date().toISOString(),
  };
  db.memories.unshift(item);
  saveDb();
  res.status(201).json({ memory: item });
});

router.delete('/memory/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const idx = db.memories.findIndex(
    (m) => m.id === req.params.id && m.userId === req.user!.id
  );
  if (idx === -1) return res.status(404).json({ error: 'Memory item not found.' });
  db.memories.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
});

router.get('/notifications', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  res.json({
    notifications: db.notifications.filter((n) => n.userId === req.user!.id),
  });
});

router.post('/notifications/read-all', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  for (const n of db.notifications) {
    if (n.userId === req.user!.id) n.isRead = true;
  }
  saveDb();
  res.json({ ok: true });
});

router.get('/connected-apps', (req: AuthenticatedRequest, res) => {
  syncConnectedAccountsForUser(req.user!.id);
  const db = getDb();
  res.json({
    accounts: db.connectedAccounts.filter((a) => a.userId === req.user!.id),
  });
});

router.get('/analytics', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const usage = db.apiUsage.filter((u) => u.userId === req.user!.id);
  const auditLogs = db.auditLogs.filter((l) => l.userId === req.user!.id).slice(0, 100);
  res.json({ usage, auditLogs });
});

router.get('/data/export', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const uid = req.user!.id;
  const exportBundle = {
    exportedAt: new Date().toISOString(),
    profile: db.profiles.find((p) => p.id === uid),
    preferences: db.preferences.find((p) => p.userId === uid),
    projects: db.projects.filter((p) => p.userId === uid),
    conversations: db.conversations.filter((c) => c.userId === uid),
    messages: db.messages.filter((m) => m.userId === uid),
    tasks: db.tasks.filter((t) => t.userId === uid),
    scheduledTasks: db.scheduledTasks.filter((s) => s.userId === uid),
    memories: db.memories.filter((m) => m.userId === uid),
    researchSessions: db.researchSessions.filter((r) => r.userId === uid),
    apiUsage: db.apiUsage.filter((u) => u.userId === uid),
  };
  res.json(exportBundle);
});

router.get('/storage-stats', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const uid = req.user!.id;
  const totalBytes = getDatabaseSizeBytes();
  res.json({
    totalBytes,
    totalKb: Number((totalBytes / 1024).toFixed(2)),
    supabase: getSupabaseSyncStatus(),
    counts: {
      projects: db.projects.filter((x) => x.userId === uid).length,
      conversations: db.conversations.filter((x) => x.userId === uid).length,
      messages: db.messages.filter((x) => x.userId === uid).length,
      agents: db.agents.filter((x) => x.userId === uid).length,
      agentRuns: db.agentRuns.filter((x) => x.userId === uid).length,
      tasks: db.tasks.filter((x) => x.userId === uid).length,
      scheduledTasks: db.scheduledTasks.filter((x) => x.userId === uid).length,
      taskApprovals: db.taskApprovals.filter((x) => x.userId === uid).length,
      mediaAssets: db.mediaAssets.filter((x) => x.userId === uid).length,
      memories: db.memories.filter((x) => x.userId === uid).length,
      researchSessions: db.researchSessions.filter((x) => x.userId === uid).length,
      creativeJobs: db.creativeJobs.filter((x) => x.userId === uid).length,
      socialDrafts: db.socialDrafts.filter((x) => x.userId === uid).length,
      verifiedContacts: db.verifiedContacts.filter((x) => x.userId === uid).length,
      communicationDrafts: db.communicationDrafts.filter((x) => x.userId === uid).length,
      notifications: db.notifications.filter((x) => x.userId === uid).length,
      apiUsage: db.apiUsage.filter((x) => x.userId === uid).length,
      auditLogs: db.auditLogs.filter((x) => x.userId === uid).length,
    },
  });
});

router.get('/integrations/setup', (req: AuthenticatedRequest, res) => {
  const cfg = getEnvConfig();
  const db = getDb();
  const uid = req.user!.id;
  const totalBytes = getDatabaseSizeBytes();

  res.json({
    databaseMode: cfg.hasSupabase ? 'supabase_postgresql' : 'local_persistent_store',
    schemaFileName: 'supabase/migrations/002_rahbar_compact_supabase.sql',
    totalBytes,
    totalKb: Number((totalBytes / 1024).toFixed(2)),
    totalTables: 21,
    totalRecordsForUser:
      db.projects.filter((x) => x.userId === uid).length +
      db.conversations.filter((x) => x.userId === uid).length +
      db.messages.filter((x) => x.userId === uid).length +
      db.agents.filter((x) => x.userId === uid).length +
      db.agentRuns.filter((x) => x.userId === uid).length +
      db.tasks.filter((x) => x.userId === uid).length +
      db.scheduledTasks.filter((x) => x.userId === uid).length +
      db.taskApprovals.filter((x) => x.userId === uid).length +
      db.mediaAssets.filter((x) => x.userId === uid).length +
      db.memories.filter((x) => x.userId === uid).length +
      db.researchSessions.filter((x) => x.userId === uid).length +
      db.creativeJobs.filter((x) => x.userId === uid).length +
      db.socialDrafts.filter((x) => x.userId === uid).length +
      db.verifiedContacts.filter((x) => x.userId === uid).length +
      db.communicationDrafts.filter((x) => x.userId === uid).length +
      db.notifications.filter((x) => x.userId === uid).length +
      db.apiUsage.filter((x) => x.userId === uid).length +
      db.auditLogs.filter((x) => x.userId === uid).length,
    supabase: getSupabaseSyncStatus(),
    envChecklist: {
      GEMINI_API_KEY: cfg.hasGemini,
      SUPABASE_URL: cfg.hasSupabaseUrl,
      SUPABASE_ANON_KEY: cfg.hasSupabaseAnonKey,
      SUPABASE_SERVICE_ROLE_KEY: cfg.hasSupabaseServiceKey,
      SESSION_SECRET: cfg.hasCustomSessionSecret,
      APP_URL: cfg.hasAppUrl,
      OPENAI_API_KEY: false,
      ANTHROPIC_API_KEY: false,
      PERPLEXITY_API_KEY: false,
    },
  });
});

router.get('/supabase-schema', (_req: AuthenticatedRequest, res) => {
  const schemaPath = path.resolve(
    process.cwd(),
    'supabase',
    'migrations',
    '002_rahbar_compact_supabase.sql'
  );
  if (!fs.existsSync(schemaPath)) {
    return res.status(404).json({ error: 'Compact Supabase SQL schema file not found.' });
  }
  const sql = fs.readFileSync(schemaPath, 'utf8');
  res.json({
    fileName: '002_rahbar_compact_supabase.sql',
    tableCount: 21,
    sizeBytes: Buffer.byteLength(sql, 'utf8'),
    sql,
  });
});

router.post('/supabase/sync', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const result = await testAndSyncSupabaseNow(db);
  syncConnectedAccountsForUser(req.user!.id);
  recordAuditLog(
    req.user!.id,
    result.ok ? 'SUPABASE_SYNC_OK' : 'SUPABASE_SYNC_CHECK_FAILED',
    'integration',
    'supabase',
    result.message.slice(0, 200)
  );
  res.status(result.ok ? 200 : 422).json(result);
});

export default router;
