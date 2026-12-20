import {
  Check,
  Copy,
  Edit3,
  FileText,
  History,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { LiveVoiceButton } from '../components/live/LiveVoiceButton';
import { useLiveVoice } from '../context/LiveVoiceContext';
import { api, fileToBase64, getAuthHeaders, notifyUnauthorized } from '../services/api';
import {
  ChatMessage,
  ConfiguredModelInfo,
  Conversation,
  MediaAsset,
  Project,
} from '../types/rahbar';

interface AiChatViewProps {
  initialConversationId?: string | null;
  initialPrompt?: { text: string; attachmentIds?: string[] } | null;
  onConsumeInitialPrompt?: () => void;
}

export function AiChatView({
  initialConversationId,
  initialPrompt,
  onConsumeInitialPrompt,
}: AiChatViewProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [models, setModels] = useState<ConfiguredModelInfo[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [inputText, setInputText] = useState('');
  const [selectedModel, setSelectedModel] = useState('gemini-3.5-flash-lite');
  const [attachedAssets, setAttachedAssets] = useState<MediaAsset[]>([]);
  const [uploading, setUploading] = useState(false);

  const [streaming, setStreaming] = useState(false);
  const [streamBuffer, setStreamBuffer] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const { startCall, isOpen: liveOpen, status: liveStatus } = useLiveVoice();

  const abortRef = useRef<AbortController | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<unknown>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamBuffer]);

  const loadSidebarData = useCallback(async () => {
    try {
      const [convRes, modRes, projRes] = await Promise.all([
        api.getConversations({
          q: searchQuery || undefined,
          projectId: projectFilter !== 'all' ? projectFilter : undefined,
        }),
        api.getModels(),
        api.getProjects(),
      ]);
      setConversations(convRes.conversations);
      setModels(modRes.models);
      setProjects(projRes.projects);
      if (modRes.models.length > 0 && !modRes.models.some((m) => m.id === selectedModel)) {
        setSelectedModel(modRes.models[0].id);
      }
      return convRes.conversations;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chat workspace.');
      return [];
    }
  }, [searchQuery, projectFilter, selectedModel]);

  const openConversation = useCallback(async (id: string) => {
    try {
      setError(null);
      const detail = await api.getConversationDetail(id);
      setActiveConv(detail.conversation);
      activeConvIdRef.current = detail.conversation.id;
      try {
        window.localStorage.setItem('rahbar_last_conv_id', detail.conversation.id);
      } catch {
        // ignore storage errors
      }
      setMessages(detail.messages);
      setSelectedModel(detail.conversation.modelId || 'gemini-helium');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversation.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const list = await loadSidebarData();
      if (!active) return;
      if (initialConversationId) {
        await openConversation(initialConversationId);
      } else if (list.length > 0 && !activeConvIdRef.current) {
        let savedId: string | null = null;
        try {
          savedId = window.localStorage.getItem('rahbar_last_conv_id');
        } catch {
          savedId = null;
        }
        const preferred = savedId ? list.find((c) => c.id === savedId) : undefined;
        await openConversation(preferred ? preferred.id : list[0].id);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialConversationId]);

  const handleNewConversation = useCallback(async () => {
    try {
      setError(null);
      const res = await api.createConversation({
        projectId: projectFilter !== 'all' ? projectFilter : null,
        modelId: selectedModel,
      });
      setActiveConv(res.conversation);
      activeConvIdRef.current = res.conversation.id;
      try {
        window.localStorage.setItem('rahbar_last_conv_id', res.conversation.id);
      } catch {
        // ignore storage errors
      }
      setMessages([]);
      setMobileHistoryOpen(false);
      await loadSidebarData();
      return res.conversation;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create conversation.');
      throw err;
    }
  }, [projectFilter, selectedModel, loadSidebarData]);

  const sendStreamRequest = useCallback(
    async (params: {
      conversationId: string;
      messageText: string;
      regenerateFromMessageId?: string;
      attachmentIds?: string[];
    }) => {
      setStreaming(true);
      setStreamBuffer('');
      setError(null);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch('/api/chat/stream', {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          signal: controller.signal,
          body: JSON.stringify({
            conversationId: params.conversationId,
            message: params.messageText,
            modelId: selectedModel,
            regenerateFromMessageId: params.regenerateFromMessageId,
            attachmentIds: params.attachmentIds || [],
          }),
        });

        if (!res.ok || !res.body) {
          if (res.status === 401) {
            notifyUnauthorized();
          }
          const errPayload = await res.json().catch(() => ({ error: 'Stream failed' }));
          throw new Error(errPayload.error || 'Chat streaming failed.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const block of lines) {
            const dataLine = block
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            const jsonStr = dataLine.slice(6).trim();
            if (!jsonStr) continue;
            const event = JSON.parse(jsonStr);
            if (event.type === 'chunk') {
              accumulated += event.text;
              setStreamBuffer(accumulated);
            } else if (event.type === 'error') {
              throw new Error(event.error);
            } else if (event.type === 'done') {
              await openConversation(params.conversationId);
              await loadSidebarData();
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Streaming failed.');
        } else {
          await openConversation(params.conversationId);
        }
      } finally {
        setStreaming(false);
        setStreamBuffer('');
        abortRef.current = null;
      }
    },
    [selectedModel, openConversation, loadSidebarData]
  );

  // Handle search & project filters cleanly
  useEffect(() => {
    loadSidebarData();
  }, [searchQuery, projectFilter, loadSidebarData]);

  // Handle prompt forwarded from Home Dashboard
  useEffect(() => {
    if (!initialPrompt) return;
    (async () => {
      try {
        const conv = await handleNewConversation();
        onConsumeInitialPrompt?.();
        await sendStreamRequest({
          conversationId: conv.id,
          messageText: initialPrompt.text,
          attachmentIds: initialPrompt.attachmentIds || [],
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to start conversation.');
      }
    })();
  }, [initialPrompt, handleNewConversation, onConsumeInitialPrompt, sendStreamRequest]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!inputText.trim() && attachedAssets.length === 0) || streaming) return;

    try {
      let targetConvId = activeConvIdRef.current || activeConv?.id || null;
      let targetConvUserId = activeConv?.userId || '';
      if (!targetConvId) {
        const created = await handleNewConversation();
        targetConvId = created.id;
        targetConvUserId = created.userId;
      }

      const promptToSend = inputText.trim() || 'Analyze the attached file.';
      const attIds = attachedAssets.map((a) => a.id);

      // Optimistically show user message in the same active chat
      const tempUserMsg: ChatMessage = {
        id: `temp-${Date.now()}`,
        conversationId: targetConvId,
        userId: targetConvUserId,
        role: 'user',
        content: promptToSend,
        attachments: attachedAssets.map((a) => ({
          id: a.id,
          fileName: a.fileName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          fileAssetId: a.id,
        })),
        tokensUsed: 0,
        latencyMs: 0,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, tempUserMsg]);
      setInputText('');
      setAttachedAssets([]);

      await sendStreamRequest({
        conversationId: targetConvId,
        messageText: promptToSend,
        attachmentIds: attIds,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRegenerate = async (assistantMessage: ChatMessage) => {
    if (!activeConv || streaming) return;
    const idx = messages.findIndex((m) => m.id === assistantMessage.id);
    const precedingUser = [...messages.slice(0, idx)]
      .reverse()
      .find((m) => m.role === 'user');
    if (!precedingUser) return;

    setMessages((prev) => prev.filter((m) => m.id !== assistantMessage.id));
    await sendStreamRequest({
      conversationId: activeConv.id,
      messageText: precedingUser.content,
      regenerateFromMessageId: assistantMessage.id,
    });
  };

  const handleRenameSubmit = async (id: string) => {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    try {
      setError(null);
      await api.updateConversation(id, { title: renameValue.trim() });
      setRenamingId(null);
      await loadSidebarData();
      if (activeConv?.id === id) {
        setActiveConv((prev) => (prev ? { ...prev, title: renameValue.trim() } : null));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename conversation.');
    }
  };

  const handleDeleteConv = async (id: string) => {
    try {
      setError(null);
      await api.deleteConversation(id);
      const remaining = await loadSidebarData();
      if (activeConv?.id === id) {
        if (remaining.length > 0) {
          await openConversation(remaining[0].id);
        } else {
          setActiveConv(null);
          activeConvIdRef.current = null;
          try {
            window.localStorage.removeItem('rahbar_last_conv_id');
          } catch {
            // ignore storage errors
          }
          setMessages([]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const base64Data = await fileToBase64(file);
      const res = await api.uploadFile({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        folder: 'chat-attachments',
        projectId: activeConv?.projectId || null,
      });
      setAttachedAssets((prev) => [...prev, res.file]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Attachment upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setError('Clipboard write is not permitted in this browser context.');
    }
  };

  const toggleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setError('Voice dictation is not supported in this browser.');
      return;
    }

    if (listening && recognitionRef.current) {
      (recognitionRef.current as { stop: () => void }).stop();
      setListening(false);
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const renderSidebarContent = () => (
    <>
      <div className="p-3 border-b border-slate-800/80 space-y-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleNewConversation().catch(() => {})}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Conversation</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileHistoryOpen(false)}
            className="md:hidden p-2 rounded-lg border border-slate-800 text-slate-400 hover:text-white"
            aria-label="Close conversation history"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/50">
        {conversations.length === 0 ? (
          <div className="p-4 text-xs text-slate-500 text-center">
            No conversations found.
          </div>
        ) : (
          conversations.map((conv) => {
            const isSelected = activeConv?.id === conv.id;
            return (
              <div
                key={conv.id}
                className={`group px-3 py-2.5 transition-colors ${
                  isSelected ? 'bg-blue-600/10' : 'hover:bg-slate-800/40'
                }`}
              >
                {renamingId === conv.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameSubmit(conv.id);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      autoFocus
                      className="flex-1 px-2 py-1 rounded bg-[#070B14] border border-blue-500 text-xs text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(conv.id)}
                      className="p-1 text-emerald-400"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        openConversation(conv.id);
                        setMobileHistoryOpen(false);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div
                        className={`text-xs font-medium truncate ${
                          isSelected ? 'text-blue-300' : 'text-slate-200'
                        }`}
                      >
                        {conv.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono truncate">
                        {conv.modelId}
                      </div>
                    </button>
                    <div className="flex md:hidden md:group-hover:flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(conv.id);
                          setRenameValue(conv.title);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-100"
                        aria-label="Rename conversation"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteConv(conv.id)}
                        className="p-1 text-slate-400 hover:text-rose-400"
                        aria-label="Delete conversation"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <div className="h-[calc(100vh-3.5rem)] pb-14 lg:pb-0 flex overflow-hidden relative">
      {/* Desktop Conversation Sidebar */}
      <aside className="hidden md:flex w-72 shrink-0 flex-col border-r border-slate-800/80 bg-[#090F1D]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Conversation History Drawer */}
      {mobileHistoryOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileHistoryOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full flex flex-col border-r border-slate-800 bg-[#090F1D]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Chat Pane */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#070B14]">
        {/* Chat Controls Header */}
        <div className="px-4 py-2.5 border-b border-slate-800/80 bg-[#0B1222]/60 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <select
              value={selectedModel}
              onChange={async (e) => {
                const nextModel = e.target.value;
                setSelectedModel(nextModel);
                if (activeConv) {
                  try {
                    await api.updateConversation(activeConv.id, { modelId: nextModel });
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to switch model.');
                  }
                }
              }}
              aria-label="Select configured AI model"
              className="max-w-[210px] sm:max-w-none truncate px-3 py-1.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs font-medium text-slate-200 focus:outline-none focus:border-blue-500"
            >
              {models.length === 0 ? (
                <option value="">No AI Provider Configured</option>
              ) : (
                models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.providerName} · {m.label}
                  </option>
                ))
              )}
            </select>

            {activeConv && (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeConv.memoryEnabled}
                  onChange={async (e) => {
                    try {
                      const updated = await api.updateConversation(activeConv.id, {
                        memoryEnabled: e.target.checked,
                      });
                      setActiveConv(updated.conversation);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to update memory.');
                    }
                  }}
                  className="rounded border-slate-700 bg-[#070B14] text-blue-600"
                />
                <span>Chat Memory</span>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-[#070B14] text-slate-200 text-xs font-medium"
            >
              <History className="w-3.5 h-3.5" />
              <span>History</span>
            </button>
            <button
              type="button"
              onClick={() => handleNewConversation().catch(() => {})}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-6">
          {messages.length === 0 && !streaming && (
            <div className="max-w-xl mx-auto mt-12 text-center">
              <h2 className="font-display text-xl font-semibold text-slate-100 mb-2">
                RAHBAR AI Conversational Workspace
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Streaming responses powered by configured server-side AI providers. Attach files or images, link to projects, and maintain persistent memory.
              </p>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`max-w-3xl mx-auto flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`rounded-2xl px-4 py-3 max-w-[92%] sm:max-w-[85%] ${
                  msg.role === 'user'
                    ? 'bg-blue-600/15 border border-blue-500/30 text-slate-100'
                    : 'bg-[#0B1222] border border-slate-800/90 text-slate-100 w-full'
                }`}
              >
                {msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {msg.attachments.map((att) => (
                      <span
                        key={att.id}
                        className="inline-flex items-center gap-1.5 text-xs text-blue-300 bg-slate-900/80 px-2 py-1 rounded"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{att.fileName}</span>
                      </span>
                    ))}
                  </div>
                )}

                {msg.role === 'assistant' ? (
                  <MarkdownRenderer content={msg.content} />
                ) : (
                  <div className="text-sm whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </div>
                )}

                {msg.role === 'assistant' && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
                    <div className="font-mono tabular-nums">
                      {msg.modelId} · {msg.tokensUsed} tokens · {msg.latencyMs}ms
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-100 transition-colors"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerate(msg)}
                        disabled={streaming}
                        className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-100 disabled:opacity-40 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Regenerate</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {streaming && (
            <div className="max-w-3xl mx-auto">
              <div className="rounded-2xl px-4 py-3 bg-[#0B1222] border border-blue-500/30 text-slate-100">
                {streamBuffer ? (
                  <MarkdownRenderer content={streamBuffer} />
                ) : (
                  <span className="text-xs text-slate-400">Generating response...</span>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="max-w-3xl mx-auto p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="px-4 sm:px-8 py-3.5 border-t border-slate-800/80 bg-[#090F1D]"
        >
          <div className="max-w-3xl mx-auto rounded-xl border border-slate-700/80 bg-[#070B14] p-2.5">
            {attachedAssets.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2 pb-2 border-b border-slate-800">
                {attachedAssets.map((a) => (
                  <div
                    key={a.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 text-xs text-slate-200"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-400" />
                    <span className="truncate max-w-[160px]">{a.fileName}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachedAssets((prev) => prev.filter((item) => item.id !== a.id))
                      }
                    >
                      <X className="w-3.5 h-3.5 text-slate-400 hover:text-white" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading || streaming}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors shrink-0"
                aria-label="Attach file or image"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <textarea
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  uploading
                    ? 'Uploading attachment...'
                    : 'Message RAHBAR AI... (Shift+Enter for newline)'
                }
                className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 resize-none py-2 min-h-[38px] max-h-32 focus:outline-none"
              />

              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={streaming}
                className={`p-2 rounded-lg transition-colors shrink-0 ${
                  listening
                    ? 'text-rose-400 bg-rose-950/50'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                }`}
                aria-label={listening ? 'Stop voice dictation' : 'Voice dictation'}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <LiveVoiceButton
                size="sm"
                active={liveOpen && (liveStatus === 'connected' || liveStatus === 'speaking' || liveStatus === 'connecting')}
                onClick={() => void startCall({ context: 'chat' })}
                title="Talk Live with RAHBAR AI"
              />

              {streaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputText.trim() && attachedAssets.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
