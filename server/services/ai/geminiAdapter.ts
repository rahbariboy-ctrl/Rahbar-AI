import { GoogleGenAI, Part, ThinkingLevel, Type } from '@google/genai';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ResearchSource } from '../../../src/types/rahbar.ts';
import { getEnvConfig } from '../../config/env.ts';
import { getDb, saveDb, UPLOADS_DIR } from '../database.ts';

let cachedMainAi: { key: string; client: GoogleGenAI } | null = null;
let cachedAudioAi: { key: string; client: GoogleGenAI } | null = null;

function createGeminiClient(): GoogleGenAI {
  const { hasGemini, geminiKey } = getEnvConfig();
  if (!hasGemini) {
    throw new Error(
      'Configuration Required: GEMINI_API_KEY is not configured on the server.'
    );
  }
  if (!cachedMainAi || cachedMainAi.key !== geminiKey) {
    cachedMainAi = {
      key: geminiKey,
      client: new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedMainAi.client;
}

function getAudioGeminiClient(): GoogleGenAI {
  const { hasGemini, geminiKey } = getEnvConfig();
  if (!hasGemini) {
    throw new Error(
      'Configuration Required: GEMINI_API_KEY is not configured on the server.'
    );
  }
  if (!cachedAudioAi || cachedAudioAi.key !== geminiKey) {
    cachedAudioAi = {
      key: geminiKey,
      client: new GoogleGenAI({
        apiKey: geminiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedAudioAi.client;
}

// Ultra-fast, high-availability Gemini-only model fallback order
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_FALLBACK_ORDER = [
  'gemini-3.5-flash-lite',
  'gemini-helium',
] as const;

function buildFallbackChain(preferredModel?: string): string[] {
  const normalized =
    !preferredModel ||
    preferredModel === 'gemini-4-hydrogen' ||
    preferredModel === 'gemini-3.1-flash-lite'
      ? DEFAULT_GEMINI_MODEL
      : preferredModel;
  const seen = new Set<string>();
  const chain: string[] = [];
  for (const m of [normalized, ...GEMINI_FALLBACK_ORDER]) {
    if (m && !seen.has(m)) {
      seen.add(m);
      chain.push(m);
    }
  }
  return chain;
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('404') ||
    msg.includes('not found') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('try again later') ||
    msg.includes('overloaded') ||
    msg.includes('quota') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('fetch failed') ||
    msg.includes('network')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err || 'AI request failed.');
  if (raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('PERMISSION_DENIED')) {
    return new Error(
      'Gemini API key error. Please verify GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return new Error(
      'Gemini quota is briefly busy. Please retry in a second.'
    );
  }
  if (raw.includes('503') || raw.toLowerCase().includes('high demand') || raw.includes('UNAVAILABLE')) {
    return new Error(
      'All Gemini models are momentarily busy. Please send again in a moment.'
    );
  }
  try {
    const parsed = JSON.parse(raw);
    const nestedMsg = parsed?.error?.message || parsed?.message;
    if (typeof nestedMsg === 'string' && nestedMsg.trim()) {
      return new Error(nestedMsg.trim());
    }
  } catch {
    const match = raw.match(/"message"\s*:\s*"([^"]+)"/);
    if (match?.[1]) {
      return new Error(match[1]);
    }
  }
  return err instanceof Error ? err : new Error(raw);
}

function recordUsage(params: {
  userId: string;
  modelId: string;
  operation: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  status: 'success' | 'error';
}) {
  const db = getDb();
  const totalTokens = params.inputTokens + params.outputTokens;
  const estimatedCostUsd = Number(
    ((params.inputTokens * 0.0000001) + (params.outputTokens * 0.0000004)).toFixed(6)
  );
  db.apiUsage.unshift({
    id: uuidv4(),
    userId: params.userId,
    provider: 'gemini',
    modelId: params.modelId,
    operation: params.operation,
    inputTokens: params.inputTokens,
    outputTokens: params.outputTokens,
    totalTokens,
    estimatedCostUsd,
    latencyMs: params.latencyMs,
    status: params.status,
    createdAt: new Date().toISOString(),
  });
  // Keep usage history compact (minimal KB footprint)
  if (db.apiUsage.length > 300) {
    db.apiUsage = db.apiUsage.slice(0, 300);
  }
  saveDb();
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 4));
}

export interface AttachmentPartInput {
  fileName: string;
  mimeType: string;
  storagePath?: string;
  inlineTextPreview?: string;
}

export function buildPartsFromAttachments(
  text: string,
  attachments: AttachmentPartInput[] = []
): Part[] {
  const parts: Part[] = [];
  for (const att of attachments) {
    if (att.storagePath) {
      const fullPath = path.resolve(UPLOADS_DIR, path.basename(att.storagePath));
      if (fs.existsSync(fullPath)) {
        const buffer = fs.readFileSync(fullPath);
        if (
          att.mimeType.startsWith('image/') ||
          att.mimeType === 'application/pdf' ||
          att.mimeType.startsWith('audio/')
        ) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: buffer.toString('base64'),
            },
          });
          continue;
        }
        const content = buffer.toString('utf8').slice(0, 24000);
        parts.push({
          text: `[Attached File: ${att.fileName} (${att.mimeType})]\n\`\`\`\n${content}\n\`\`\``,
        });
        continue;
      }
    }
    if (att.inlineTextPreview) {
      parts.push({
        text: `[Attached File: ${att.fileName}]\n${att.inlineTextPreview.slice(0, 16000)}`,
      });
    }
  }
  if (text.trim()) {
    parts.push({ text });
  }
  return parts;
}

function pickThinkingLevel(modelId: string, complexityHint?: string): ThinkingLevel {
  if (modelId === 'gemini-3.5-flash-lite') {
    return ThinkingLevel.MINIMAL;
  }
  const text = (complexityHint || '').toLowerCase();
  const isDeepPrompt =
    text.length > 900 ||
    /\b(architect entire|deep root[- ]cause|formal proof|full security audit|complete system design)\b/.test(
      text
    );
  // Default to MINIMAL on gemini-helium for instant direct answers
  if (modelId === 'gemini-helium') {
    return isDeepPrompt ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL;
  }
  return ThinkingLevel.LOW;
}

function extractPartText(chunk: {
  text?: string;
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
}): string {
  if (typeof chunk.text === 'string' && chunk.text.length > 0) {
    return chunk.text;
  }
  const parts = chunk.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('');
}

export async function streamGeminiChat(params: {
  userId: string;
  modelId: string;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'model'; parts: Part[] }>;
  userParts: Part[];
  signal?: AbortSignal;
  onChunk: (chunkText: string) => void;
}): Promise<{
  fullText: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  modelUsed: string;
}> {
  const ai = createGeminiClient();
  const startedAt = Date.now();
  const contents = [
    ...params.history,
    { role: 'user' as const, parts: params.userParts },
  ];
  const promptPreview = params.userParts
    .map((p) => ('text' in p && p.text ? p.text : ''))
    .join(' ');

  let fullText = '';
  let inputTokens = estimateTokens(
    params.systemInstruction + JSON.stringify(params.userParts)
  );
  let outputTokens = 0;

  const executeStream = async (activeModelId: string) => {
    const thinkingLevel = pickThinkingLevel(activeModelId, promptPreview);
    const stream = await ai.models.generateContentStream({
      model: activeModelId,
      contents,
      config: {
        systemInstruction: params.systemInstruction,
        thinkingConfig: { thinkingLevel },
      },
    });

    for await (const chunk of stream) {
      if (params.signal?.aborted) {
        break;
      }
      const chunkText = extractPartText(chunk);
      if (chunkText) {
        fullText += chunkText;
        params.onChunk(chunkText);
      }
      if (chunk.usageMetadata) {
        inputTokens = chunk.usageMetadata.promptTokenCount ?? inputTokens;
        outputTokens = chunk.usageMetadata.candidatesTokenCount ?? outputTokens;
      }
    }
  };

  const candidates = buildFallbackChain(params.modelId);
  let usedModel = candidates[0];
  let lastError: unknown = null;

  for (let i = 0; i < candidates.length; i++) {
    usedModel = candidates[i];
    try {
      await executeStream(usedModel);
      if (fullText || params.signal?.aborted) {
        lastError = null;
        break;
      }
      throw new Error('Empty response received from Gemini model.');
    } catch (err) {
      lastError = err;
      if (fullText || params.signal?.aborted) {
        break;
      }
      const retryable = isRetryableGeminiError(err);
      if (!retryable || i === candidates.length - 1) {
        break;
      }
      await sleep(i === 0 ? 120 : 300);
    }
  }

  if (lastError && !fullText && !params.signal?.aborted) {
    recordUsage({
      userId: params.userId,
      modelId: usedModel,
      operation: 'chat_stream',
      inputTokens,
      outputTokens: 0,
      latencyMs: Date.now() - startedAt,
      status: 'error',
    });
    throw formatGeminiError(lastError);
  }

  if (!outputTokens) {
    outputTokens = estimateTokens(fullText);
  }
  const latencyMs = Date.now() - startedAt;
  recordUsage({
    userId: params.userId,
    modelId: usedModel,
    operation: 'chat_stream',
    inputTokens,
    outputTokens,
    latencyMs,
    status: 'success',
  });

  return { fullText, inputTokens, outputTokens, latencyMs, modelUsed: usedModel };
}

export async function generateGeminiText(params: {
  userId: string;
  modelId?: string;
  systemInstruction: string;
  prompt: string;
  operation: string;
}): Promise<{ text: string; tokensUsed: number; latencyMs: number; modelUsed: string }> {
  const ai = createGeminiClient();
  const candidates = buildFallbackChain(params.modelId || DEFAULT_GEMINI_MODEL);
  const startedAt = Date.now();

  let usedModel = candidates[0];
  let lastError: unknown = null;

  for (let i = 0; i < candidates.length; i++) {
    usedModel = candidates[i];
    try {
      const response = await ai.models.generateContent({
        model: usedModel,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          thinkingConfig: {
            thinkingLevel: pickThinkingLevel(usedModel, params.prompt),
          },
        },
      });
      const text = response.text || '';
      const inputTokens =
        response.usageMetadata?.promptTokenCount ?? estimateTokens(params.prompt);
      const outputTokens =
        response.usageMetadata?.candidatesTokenCount ?? estimateTokens(text);
      const latencyMs = Date.now() - startedAt;

      recordUsage({
        userId: params.userId,
        modelId: usedModel,
        operation: params.operation,
        inputTokens,
        outputTokens,
        latencyMs,
        status: 'success',
      });

      return { text, tokensUsed: inputTokens + outputTokens, latencyMs, modelUsed: usedModel };
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err) || i === candidates.length - 1) {
        break;
      }
      await sleep(i === 0 ? 120 : 300);
    }
  }

  recordUsage({
    userId: params.userId,
    modelId: usedModel,
    operation: params.operation,
    inputTokens: estimateTokens(params.prompt),
    outputTokens: 0,
    latencyMs: Date.now() - startedAt,
    status: 'error',
  });
  throw formatGeminiError(lastError);
}

export interface AgentPlanOutput {
  intent: string;
  selectedAgentSlug: string;
  taskTitle: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  requiresApproval: boolean;
  approvalReason: string;
  steps: Array<{
    stepNumber: number;
    title: string;
    toolName: string;
    toolArgsJson: string;
    requiresApproval: boolean;
  }>;
  directReplyGuidance: string;
  directAnswer: string;
}

export async function planWithGemini(params: {
  userId: string;
  instruction: string;
  availableAgents: Array<{ slug: string; name: string; allowedTools: string[] }>;
  availableProjects: Array<{ id: string; name: string }>;
  memories: string[];
}): Promise<{ plan: AgentPlanOutput; tokensUsed: number; modelUsed: string }> {
  const ai = createGeminiClient();
  const candidates = buildFallbackChain(DEFAULT_GEMINI_MODEL);
  const startedAt = Date.now();

  const systemInstruction = `You are the RAHBAR AI Master Agent Planner.
Analyze the user's command and return a fast, deterministic execution plan.
Available specialized agent slugs: ${params.availableAgents.map((a) => `${a.slug} (tools: ${a.allowedTools.join(', ') || 'none'})`).join('; ')}.
Available projects: ${params.availableProjects.map((p) => `${p.name} [id=${p.id}]`).join('; ') || 'none'}.
User memory context: ${params.memories.slice(0, 6).join(' | ') || 'none'}.

Allowlisted tool names ONLY (use "none" if answering directly):
- "none": no external tool mutation needed, answer directly
- "create_project": args {"name": string, "description": string}
- "create_task": args {"title": string, "instruction": string, "priority": "low"|"medium"|"high"|"critical"}
- "schedule_automation": args {"title": string, "instruction": string, "scheduleType": "once"|"daily"|"weekly"|"monthly"|"custom", "cronExpression": string}
- "web_research": args {"query": string, "mode": "web"|"deep"|"academic"}
- "save_memory": args {"category": "preference"|"fact"|"workflow"|"context", "content": string}
- "draft_social_post": args {"platform": "youtube"|"instagram"|"facebook"|"whatsapp"|"telegram", "title": string, "caption": string, "hashtags": string[]}
- "draft_communication": args {"channel": "email"|"whatsapp"|"telegram", "recipientName": string, "recipientHandle": string, "subject": string, "body": string}

Mark requiresApproval=true for external-facing drafts or automation schedules.
When toolName="none", put the complete crisp user-facing answer inside "directAnswer" so no second call is needed.`;

  let usedModel = candidates[0];
  let lastError: unknown = null;

  for (let i = 0; i < candidates.length; i++) {
    usedModel = candidates[i];
    try {
      const response = await ai.models.generateContent({
        model: usedModel,
        contents: `Command: ${params.instruction}`,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: { type: Type.STRING },
              selectedAgentSlug: { type: Type.STRING },
              taskTitle: { type: Type.STRING },
              priority: {
                type: Type.STRING,
                enum: ['low', 'medium', 'high', 'critical'],
              },
              requiresApproval: { type: Type.BOOLEAN },
              approvalReason: { type: Type.STRING },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    toolName: { type: Type.STRING },
                    toolArgsJson: { type: Type.STRING },
                    requiresApproval: { type: Type.BOOLEAN },
                  },
                  required: ['stepNumber', 'title', 'toolName', 'toolArgsJson', 'requiresApproval'],
                },
              },
              directReplyGuidance: { type: Type.STRING },
              directAnswer: { type: Type.STRING },
            },
            required: [
              'intent',
              'selectedAgentSlug',
              'taskTitle',
              'priority',
              'requiresApproval',
              'approvalReason',
              'steps',
              'directReplyGuidance',
              'directAnswer',
            ],
          },
        },
      });

      const raw = (response.text || '{}').trim();
      const parsed = JSON.parse(raw) as AgentPlanOutput;
      const inputTokens =
        response.usageMetadata?.promptTokenCount ?? estimateTokens(params.instruction);
      const outputTokens =
        response.usageMetadata?.candidatesTokenCount ?? estimateTokens(raw);

      recordUsage({
        userId: params.userId,
        modelId: usedModel,
        operation: 'agent_planning',
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - startedAt,
        status: 'success',
      });

      return { plan: parsed, tokensUsed: inputTokens + outputTokens, modelUsed: usedModel };
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err) || i === candidates.length - 1) {
        break;
      }
      await sleep(i === 0 ? 120 : 300);
    }
  }

  recordUsage({
    userId: params.userId,
    modelId: usedModel,
    operation: 'agent_planning',
    inputTokens: estimateTokens(params.instruction),
    outputTokens: 0,
    latencyMs: Date.now() - startedAt,
    status: 'error',
  });
  throw formatGeminiError(lastError);
}

export async function runGroundedResearch(params: {
  userId: string;
  query: string;
  mode: 'web' | 'deep' | 'academic' | 'document';
}): Promise<{
  analysisMarkdown: string;
  sources: ResearchSource[];
  citations: string[];
  modelUsed: string;
  tokensUsed: number;
}> {
  const ai = createGeminiClient();
  const candidates = buildFallbackChain(DEFAULT_GEMINI_MODEL);
  const startedAt = Date.now();

  const systemInstruction = `You are the RAHBAR AI Research Agent operating in ${params.mode} research mode.
CRITICAL RULES:
- Base factual claims strictly on verified retrieved sources.
- Clearly distinguish observed source findings from analytical synthesis.
- Never fabricate URLs, DOI numbers, or academic citations.
- Structure output with Executive Summary, Key Findings, Evidence Notes, and Actionable Takeaways.`;

  const callResearch = async (targetModel: string, withSearch: boolean) =>
    ai.models.generateContent({
      model: targetModel,
      contents: params.query,
      config: {
        systemInstruction: withSearch
          ? systemInstruction
          : `${systemInstruction}\nNote: Live web search quota was temporarily busy; synthesize clearly from verified knowledge and state that live web links were skipped on this run.`,
        thinkingConfig: {
          thinkingLevel:
            params.mode === 'deep' || params.mode === 'academic'
              ? ThinkingLevel.LOW
              : ThinkingLevel.MINIMAL,
        },
        ...(withSearch ? { tools: [{ googleSearch: {} }] } : {}),
      },
    });

  let response = null;
  let usedModel = candidates[0];
  let lastError: unknown = null;

  // Try grounded search across fallback models first, then ungrounded fast Gemini fallback
  const attempts: Array<{ model: string; withSearch: boolean }> = [
    ...candidates.map((m) => ({ model: m, withSearch: true })),
    { model: 'gemini-helium', withSearch: false },
    { model: 'gemini-3.5-flash-lite', withSearch: false },
  ];

  for (let i = 0; i < attempts.length; i++) {
    usedModel = attempts[i].model;
    try {
      response = await callResearch(attempts[i].model, attempts[i].withSearch);
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err) || i === attempts.length - 1) {
        break;
      }
      await sleep(150);
    }
  }

  if (!response) {
    recordUsage({
      userId: params.userId,
      modelId: usedModel,
      operation: `research_${params.mode}`,
      inputTokens: estimateTokens(params.query),
      outputTokens: 0,
      latencyMs: Date.now() - startedAt,
      status: 'error',
    });
    throw formatGeminiError(lastError);
  }

  const analysisMarkdown = response.text || 'No research synthesis returned.';
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seenUris = new Set<string>();
  const sources: ResearchSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title || uri || 'Verified Web Source';
    if (uri && !seenUris.has(uri)) {
      seenUris.add(uri);
      sources.push({ title, uri });
    }
  }

  const citations = sources.map((s, idx) => `[${idx + 1}] ${s.title} — ${s.uri}`);
  const inputTokens =
    response.usageMetadata?.promptTokenCount ?? estimateTokens(params.query);
  const outputTokens =
    response.usageMetadata?.candidatesTokenCount ?? estimateTokens(analysisMarkdown);

  recordUsage({
    userId: params.userId,
    modelId: usedModel,
    operation: `research_${params.mode}`,
    inputTokens,
    outputTokens,
    latencyMs: Date.now() - startedAt,
    status: 'success',
  });

  return {
    analysisMarkdown,
    sources,
    citations,
    modelUsed: usedModel,
    tokensUsed: inputTokens + outputTokens,
  };
}

export async function transcribeAudioWithGemini(params: {
  userId: string;
  base64Audio: string;
  mimeType: string;
  languageHint?: string;
}): Promise<{ transcript: string; modelUsed: string; latencyMs: number }> {
  const audioAi = getAudioGeminiClient();
  const modelId = 'gemini-3.5-transcribe';
  const startedAt = Date.now();
  const cleanBase64 = params.base64Audio.includes(',')
    ? params.base64Audio.split(',')[1]
    : params.base64Audio;

  try {
    const promptText = params.languageHint
      ? `Transcribe this spoken command cleanly and accurately (language hint: ${params.languageHint}). Return only the spoken text with no quotes or commentary.`
      : 'Transcribe this spoken command cleanly and accurately. Return only the spoken text with no quotes or commentary.';

    const interaction = await audioAi.interactions.create({
      model: modelId,
      input: [
        {
          type: 'audio',
          data: cleanBase64,
          mime_type: params.mimeType,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      store: false,
    });

    const transcript = (interaction.output_text || '').trim();
    const latencyMs = Date.now() - startedAt;
    recordUsage({
      userId: params.userId,
      modelId,
      operation: 'voice_transcribe',
      inputTokens: Math.max(10, Math.ceil(cleanBase64.length / 1000)),
      outputTokens: estimateTokens(transcript),
      latencyMs,
      status: 'success',
    });

    return { transcript, modelUsed: modelId, latencyMs };
  } catch (err) {
    recordUsage({
      userId: params.userId,
      modelId,
      operation: 'voice_transcribe',
      inputTokens: Math.max(10, Math.ceil(cleanBase64.length / 1000)),
      outputTokens: 0,
      latencyMs: Date.now() - startedAt,
      status: 'error',
    });
    throw formatGeminiError(err);
  }
}
