import {
  ArrowUpRight,
  Bot,
  Clock,
  FileText,
  Globe,
  Layers,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { LiveVoiceButton } from '../components/live/LiveVoiceButton';
import { useAuth } from '../context/AuthContext';
import { useLiveVoice } from '../context/LiveVoiceContext';
import { api, fileToBase64 } from '../services/api';
import {
  ApiUsageRecord,
  Conversation,
  CreativeJob,
  MediaAsset,
  NavSection,
  ScheduledTask,
  TaskItem,
} from '../types/rahbar';

interface HomeDashboardProps {
  onNavigate: (section: NavSection) => void;
  onOpenChatWithPrompt: (prompt: string, attachmentIds?: string[]) => void;
  onOpenConversation: (conversationId: string) => void;
}

export function HomeDashboard({
  onNavigate,
  onOpenChatWithPrompt,
  onOpenConversation,
}: HomeDashboardProps) {
  const { profile, capabilities, notifications, refreshNotifications } = useAuth();
  const { startCall, isOpen: liveOpen, status: liveStatus } = useLiveVoice();
  const [command, setCommand] = useState('');
  const [executing, setExecuting] = useState(false);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<MediaAsset[]>([]);
  const [uploading, setUploading] = useState(false);
  const [listening, setListening] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [scheduledTasks, setScheduledTasks] = useState<ScheduledTask[]>([]);
  const [usage, setUsage] = useState<ApiUsageRecord[]>([]);
  const [creativeJobs, setCreativeJobs] = useState<CreativeJob[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<unknown>(null);

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    try {
      const [convRes, taskRes, analyticsRes, creativeRes] = await Promise.all([
        api.getConversations(),
        api.getTasksOverview(),
        api.getAnalytics(),
        api.getCreativeJobs(),
      ]);
      setConversations(convRes.conversations);
      setTasks(taskRes.tasks);
      setScheduledTasks(taskRes.scheduledTasks);
      setUsage(analyticsRes.usage);
      setCreativeJobs(creativeRes.jobs);
    } catch {
      // handled per section
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setCommandError(null);
    try {
      const base64Data = await fileToBase64(file);
      const res = await api.uploadFile({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        folder: 'commands',
      });
      setAttachedFiles((prev) => [...prev, res.file]);
    } catch (err) {
      setCommandError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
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
      setCommandError('Voice dictation is not supported in this browser.');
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
      setCommand((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleRunMasterAgent = async () => {
    if (!command.trim()) return;
    setExecuting(true);
    setCommandError(null);
    try {
      await api.orchestrate({ instruction: command.trim() });
      setCommand('');
      setAttachedFiles([]);
      await Promise.all([loadDashboard(), refreshNotifications()]);
    } catch (err) {
      setCommandError(err instanceof Error ? err.message : 'Command execution failed.');
    } finally {
      setExecuting(false);
    }
  };

  const handleSendToChat = () => {
    if (!command.trim() && attachedFiles.length === 0) return;
    onOpenChatWithPrompt(
      command.trim() || 'Analyze the attached file.',
      attachedFiles.map((f) => f.id)
    );
  };

  const handleApprove = async (taskId: string) => {
    try {
      setCommandError(null);
      await api.approveTask(taskId);
      await Promise.all([loadDashboard(), refreshNotifications()]);
    } catch (err) {
      setCommandError(err instanceof Error ? err.message : 'Approval execution failed.');
    }
  };

  const activeTasks = tasks.filter((t) =>
    ['created', 'planning', 'running', 'verifying', 'awaiting_approval'].includes(t.status)
  );
  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const totalTokens = usage.reduce((acc, u) => acc + u.totalTokens, 0);
  const totalCost = usage.reduce((acc, u) => acc + u.estimatedCostUsd, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Welcome + Command Hero */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0B1222] p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <p className="text-xs text-slate-400 mb-1">
              Welcome back, {profile?.fullName} · {profile?.timezone || 'UTC'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
              Command Your Personal AI OS
            </h2>
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {capabilities?.configuredModels.length || 0} active AI model
            {(capabilities?.configuredModels.length || 0) === 1 ? '' : 's'}
          </div>
        </div>

        {/* Main Command Input */}
        <div className="rounded-xl border border-slate-700/80 bg-[#070B14] p-3.5 focus-within:border-blue-500/80 transition-colors">
          <textarea
            rows={3}
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                handleRunMasterAgent();
              }
            }}
            placeholder="Ask RAHBAR AI to do anything... (e.g., 'Research enterprise AI agent architectures and save key notes' or 'Create a project for Q4 Launch')"
            className="w-full bg-transparent text-sm sm:text-base text-slate-100 placeholder-slate-500 resize-none focus:outline-none"
          />

          {attachedFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2 pt-2 border-t border-slate-800/80">
              {attachedFiles.map((file) => (
                <div
                  key={file.id}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-800/80 text-xs text-slate-200"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-400" />
                  <span className="truncate max-w-[180px]">{file.fileName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachedFiles((prev) => prev.filter((f) => f.id !== file.id))
                    }
                    className="text-slate-400 hover:text-white"
                    aria-label="Remove attachment"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 pt-3 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileAttach}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0E1629] hover:bg-slate-800 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Attach File'}</span>
              </button>
              <button
                type="button"
                onClick={toggleVoiceInput}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  listening
                    ? 'border-rose-500/50 bg-rose-950/40 text-rose-300'
                    : 'border-slate-800 bg-[#0E1629] hover:bg-slate-800 text-slate-300'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{listening ? 'Stop Voice' : 'Voice Input'}</span>
              </button>
              <LiveVoiceButton
                size="sm"
                label="Live Call"
                active={liveOpen && (liveStatus === 'connected' || liveStatus === 'speaking' || liveStatus === 'connecting')}
                onClick={() => void startCall({ context: 'home' })}
                title="Start Live Voice Call"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSendToChat}
                disabled={executing || (!command.trim() && attachedFiles.length === 0)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Open in Chat</span>
              </button>
              <button
                type="button"
                onClick={handleRunMasterAgent}
                disabled={executing || !command.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{executing ? 'Planning & Executing...' : 'Execute via Master Agent'}</span>
              </button>
            </div>
          </div>
        </div>

        {commandError && (
          <div className="mt-3 p-3 rounded-lg border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
            {commandError}
          </div>
        )}

        {/* Quick Action Shortcuts */}
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            { label: 'New AI Chat', icon: MessageSquare, action: () => onNavigate('chat') },
            { label: 'Grounded Web Research', icon: Globe, action: () => onNavigate('research') },
            { label: 'Schedule Automation', icon: Clock, action: () => onNavigate('automation') },
            { label: 'Creative Blueprint', icon: Layers, action: () => onNavigate('creative') },
            { label: 'Inspect 10 Agents', icon: Bot, action: () => onNavigate('agents') },
          ].map((shortcut) => {
            const Icon = shortcut.icon;
            return (
              <button
                key={shortcut.label}
                type="button"
                onClick={shortcut.action}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800/90 bg-[#0E1629]/70 hover:bg-slate-800/80 text-xs text-slate-300 transition-colors whitespace-nowrap"
              >
                <Icon className="w-3.5 h-3.5 text-blue-400" />
                <span>{shortcut.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4-Column Operational KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('automation')}
          className="text-left rounded-xl border border-slate-800/90 bg-[#0B1222] p-4 hover:border-slate-700 transition-colors"
        >
          <div className="text-xs text-slate-400 mb-1">Active & Pending Tasks</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {activeTasks.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {tasks.filter((t) => t.status === 'awaiting_approval').length} awaiting approval
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('automation')}
          className="text-left rounded-xl border border-slate-800/90 bg-[#0B1222] p-4 hover:border-slate-700 transition-colors"
        >
          <div className="text-xs text-slate-400 mb-1">Scheduled Routines</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {scheduledTasks.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {scheduledTasks.filter((s) => !s.isPaused).length} active background jobs
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('automation')}
          className="text-left rounded-xl border border-slate-800/90 bg-[#0B1222] p-4 hover:border-slate-700 transition-colors"
        >
          <div className="text-xs text-slate-400 mb-1">Completed Tasks</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {completedTasks.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Verified server execution</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className="text-left rounded-xl border border-slate-800/90 bg-[#0B1222] p-4 hover:border-slate-700 transition-colors"
        >
          <div className="text-xs text-slate-400 mb-1">API Token Usage</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {totalTokens.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Est. ${totalCost.toFixed(4)} · {usage.length} calls
          </div>
        </button>
      </section>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Columns: Tasks & Recent Conversations */}
        <div className="lg:col-span-7 space-y-6">
          {/* Task Queue Preview */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Recent Agent Tasks & Approvals
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('automation')}
                className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>View Queue</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-800/70">
              {loadingData ? (
                <div className="p-5 text-xs text-slate-400">Loading tasks...</div>
              ) : tasks.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No orchestrated tasks yet. Enter a command above to run the Master AI Agent.
                </div>
              ) : (
                tasks.slice(0, 5).map((task) => (
                  <div key={task.id} className="p-4 flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-100 truncate">
                        {task.title}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                        <StatusLabel status={task.status} />
                        <span aria-hidden="true">·</span>
                        <span>Priority: {task.priority}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(task.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      {task.resultSummary && (
                        <p className="mt-2 text-xs text-slate-300 line-clamp-2">
                          {task.resultSummary}
                        </p>
                      )}
                    </div>
                    {task.status === 'awaiting_approval' && (
                      <button
                        type="button"
                        onClick={() => handleApprove(task.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 text-xs font-medium whitespace-nowrap shrink-0"
                      >
                        Approve
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Recent Conversations */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Recent Conversations
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Open Chat</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-800/70">
              {conversations.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No conversations yet. Start a conversation from the command box or AI Chat.
                </div>
              ) : (
                conversations.slice(0, 5).map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onOpenConversation(conv.id)}
                    className="w-full text-left px-5 py-3.5 hover:bg-slate-800/35 transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-100 truncate">
                        {conv.title}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                        <span className="font-mono">{conv.modelId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(conv.lastMessageAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right 5 Columns: Connected AI Models, Creative Studio, Notifications */}
        <div className="lg:col-span-5 space-y-6">
          {/* AI Model Providers Status */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                AI Model Providers
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('connected-apps')}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                Manage
              </button>
            </div>
            <div className="divide-y divide-slate-800/70">
              {(capabilities?.providers || []).map((p) => (
                <div
                  key={p.key}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <span className="text-sm text-slate-200">{p.name}</span>
                  <StatusLabel
                    status={p.configured ? 'connected' : 'configuration_required'}
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Recent Creative Studio Blueprints */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Recent Creative Studio Jobs
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('creative')}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                Open Studio
              </button>
            </div>
            <div className="divide-y divide-slate-800/70">
              {creativeJobs.length === 0 ? (
                <div className="p-5 text-xs text-slate-400 text-center">
                  No generated creative briefs yet.
                </div>
              ) : (
                creativeJobs.slice(0, 3).map((job) => (
                  <div key={job.id} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-200 capitalize">
                        {job.modality} · {job.subType}
                      </span>
                      <StatusLabel status={job.status} />
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-1">{job.prompt}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Recent Notifications */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Workspace Activity
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {notifications.length} total
              </span>
            </div>
            <div className="divide-y divide-slate-800/70">
              {notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="px-5 py-3 text-xs">
                  <div className="font-medium text-slate-200 flex items-center gap-1.5">
                    {n.severity === 'warning' ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    )}
                    <span>{n.title}</span>
                  </div>
                  <p className="text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
