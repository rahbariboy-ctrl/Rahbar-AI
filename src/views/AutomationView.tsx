import {
  Check,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  ScheduleType,
  ScheduledTask,
  TaskApproval,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../types/rahbar';

const STATUS_FILTERS: Array<{ value: 'all' | TaskStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'awaiting_approval', label: 'Awaiting Approval' },
  { value: 'running', label: 'Running' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function AutomationView() {
  const { profile, refreshNotifications } = useAuth();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [scheduled, setScheduled] = useState<ScheduledTask[]>([]);
  const [approvals, setApprovals] = useState<TaskApproval[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [loading, setLoading] = useState(true);

  // Schedule form
  const [title, setTitle] = useState('');
  const [instruction, setInstruction] = useState('');
  const [scheduleType, setScheduleType] = useState<ScheduleType>('daily');
  const [cronExpression, setCronExpression] = useState('0 9 * * *');
  const [timezone, setTimezone] = useState(profile?.timezone || 'UTC');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTasksOverview();
      setTasks(res.tasks);
      setScheduled(res.scheduledTasks);
      setApprovals(res.approvals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load automation overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !instruction.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await api.createScheduledTask({
        title: title.trim(),
        instruction: instruction.trim(),
        scheduleType,
        cronExpression: scheduleType === 'custom' ? cronExpression : null,
        timezone,
        priority,
      });
      setTitle('');
      setInstruction('');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create scheduled task.');
    } finally {
      setCreating(false);
    }
  };

  const handleApprove = async (taskId: string) => {
    try {
      setError(null);
      await api.approveTask(taskId);
      await Promise.all([loadOverview(), refreshNotifications()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve task.');
    }
  };

  const handleReject = async (taskId: string) => {
    try {
      setError(null);
      await api.rejectTask(taskId);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject task.');
    }
  };

  const handleCancel = async (taskId: string) => {
    try {
      setError(null);
      await api.cancelTask(taskId);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel task.');
    }
  };

  const handleRetry = async (taskId: string) => {
    try {
      setError(null);
      await api.retryTask(taskId);
      await Promise.all([loadOverview(), refreshNotifications()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retry task.');
    }
  };

  const pendingApprovals = approvals.filter((a) => a.decision === 'pending');
  const filteredTasks =
    statusFilter === 'all' ? tasks : tasks.filter((t) => t.status === statusFilter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Pending Approval Gate */}
      {pendingApprovals.length > 0 && (
        <section className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-5">
          <h2 className="font-display text-base font-semibold text-amber-300 mb-3">
            Pending Action Approvals ({pendingApprovals.length})
          </h2>
          <div className="space-y-3">
            {pendingApprovals.map((app) => (
              <div
                key={app.id}
                className="rounded-lg border border-slate-800 bg-[#0B1222] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-amber-400 mb-1">
                    {app.actionType}
                  </div>
                  <div className="text-sm text-slate-100 font-medium">{app.summary}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleReject(app.taskId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApprove(app.taskId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve & Execute</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Automation Scheduler Builder */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Schedule Background Automation
            </h2>
            <p className="text-xs text-slate-400">
              Executed server-side by the background task worker regardless of whether your browser is open.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateSchedule} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Routine title (e.g., Daily AI Briefing)"
            required
            className="md:col-span-4 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100 placeholder-slate-500"
          />
          <select
            value={scheduleType}
            onChange={(e) => setScheduleType(e.target.value as ScheduleType)}
            className="md:col-span-2 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
          >
            <option value="once">One-time</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="custom">Custom Cron</option>
          </select>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="md:col-span-2 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
          >
            <option value="UTC">UTC</option>
            <option value="America/Los_Angeles">America/Los_Angeles</option>
            <option value="America/New_York">America/New_York</option>
            <option value="Europe/London">Europe/London</option>
            <option value="Asia/Kolkata">Asia/Kolkata</option>
            <option value="Asia/Tokyo">Asia/Tokyo</option>
          </select>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="md:col-span-2 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
          >
            <option value="low">Priority: Low</option>
            <option value="medium">Priority: Medium</option>
            <option value="high">Priority: High</option>
            <option value="critical">Priority: Critical</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? 'Scheduling...' : 'Add Schedule'}</span>
          </button>

          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Automation instruction for Master Agent..."
            required
            className={`${
              scheduleType === 'custom' ? 'md:col-span-9' : 'md:col-span-12'
            } px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100 placeholder-slate-500`}
          />
          {scheduleType === 'custom' && (
            <input
              type="text"
              value={cronExpression}
              onChange={(e) => setCronExpression(e.target.value)}
              placeholder="Cron (e.g., 0 9 * * *)"
              className="md:col-span-3 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs font-mono text-slate-100"
            />
          )}
        </form>
      </section>

      {/* Active Scheduled Jobs */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Scheduled Jobs ({scheduled.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-800/70">
          {scheduled.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No scheduled routines configured yet.
            </div>
          ) : (
            scheduled.map((job) => (
              <div
                key={job.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {job.title}
                    </span>
                    <StatusLabel status={job.isPaused ? 'paused' : 'scheduled'} />
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{job.instruction}</p>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                    {job.scheduleType} · {job.timezone} · Runs: {job.runCount} · Next:{' '}
                    {job.nextRunAt ? new Date(job.nextRunAt).toLocaleString() : 'Stopped'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        setError(null);
                        await api.toggleScheduledTask(job.id);
                        await loadOverview();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Failed to update schedule.');
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                  >
                    {job.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span>{job.isPaused ? 'Resume' : 'Pause'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        setError(null);
                        await api.deleteScheduledTask(job.id);
                        await loadOverview();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Failed to delete schedule.');
                      }
                    }}
                    className="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-rose-400"
                    aria-label="Delete schedule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Task Queue */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Task Queue & Execution History
          </h3>
          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#070B14] border border-slate-800">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === f.value
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-800/70">
          {loading ? (
            <div className="p-6 text-xs text-slate-400">Loading tasks...</div>
          ) : filteredTasks.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No tasks match this filter.
            </div>
          ) : (
            filteredTasks.map((task) => (
              <div key={task.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-100">{task.title}</div>
                    <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                      <StatusLabel status={task.status} />
                      <span aria-hidden="true">·</span>
                      <span>Intent: {task.intent}</span>
                      <span aria-hidden="true">·</span>
                      <span>Priority: {task.priority}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {task.status === 'awaiting_approval' && (
                      <button
                        type="button"
                        onClick={() => handleApprove(task.id)}
                        className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                      >
                        Approve
                      </button>
                    )}
                    {['created', 'planning', 'scheduled', 'awaiting_approval'].includes(
                      task.status
                    ) && (
                      <button
                        type="button"
                        onClick={() => handleCancel(task.id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    )}
                    {['failed', 'cancelled'].includes(task.status) && (
                      <button
                        type="button"
                        onClick={() => handleRetry(task.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                </div>

                {task.planSteps.length > 0 && (
                  <div className="pt-2 flex flex-wrap gap-3 text-xs text-slate-400">
                    {task.planSteps.map((s) => (
                      <span key={s.stepNumber}>
                        {s.stepNumber}. {s.title} ({s.status})
                      </span>
                    ))}
                  </div>
                )}

                {task.resultSummary && (
                  <div className="p-3 rounded-lg bg-[#070B14] border border-slate-800/80 text-xs text-slate-300 whitespace-pre-wrap">
                    {task.resultSummary}
                  </div>
                )}
                {task.verificationNotes && (
                  <div className="text-[11px] font-mono text-slate-500">
                    Verification: {task.verificationNotes}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
