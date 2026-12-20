import { Calendar as CalendarIcon, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { api } from '../services/api';
import { ScheduledTask, SocialDraft } from '../types/rahbar';

export function CalendarView() {
  const [scheduled, setScheduled] = useState<ScheduledTask[]>([]);
  const [socialDrafts, setSocialDrafts] = useState<SocialDraft[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setError(null);
        const [taskRes, socialRes] = await Promise.all([
          api.getTasksOverview(),
          api.getSocialDrafts(),
        ]);
        setScheduled(taskRes.scheduledTasks);
        setSocialDrafts(socialRes.drafts.filter((d) => d.scheduledFor));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load calendar events.');
      }
    })();
  }, []);

  const events = [
    ...scheduled.map((s) => ({
      id: s.id,
      kind: 'Automation Routine',
      title: s.title,
      when: s.nextRunAt || s.createdAt,
      status: s.isPaused ? 'paused' : 'scheduled',
      meta: `${s.scheduleType} · ${s.timezone}`,
    })),
    ...socialDrafts.map((d) => ({
      id: d.id,
      kind: `Social (${d.platform})`,
      title: d.title,
      when: d.scheduledFor!,
      status: d.status,
      meta: d.platform,
    })),
  ].sort((a, b) => new Date(a.when).getTime() - new Date(b.when).getTime());

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5">
        <div className="flex items-center gap-2 mb-1">
          <CalendarIcon className="w-4 h-4 text-blue-400" />
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Unified Execution & Publishing Calendar
          </h2>
        </div>
        <p className="text-xs text-slate-400">
          Consolidated timeline of scheduled background automations and planned social media posts.
        </p>
      </section>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
        <div className="divide-y divide-slate-800/70">
          {events.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No scheduled events yet. Create a scheduled routine in Automation or a timed post in Social Media.
            </div>
          ) : (
            events.map((ev) => (
              <div
                key={ev.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs text-blue-400 font-medium mb-0.5">{ev.kind}</div>
                  <div className="text-sm font-medium text-slate-100">{ev.title}</div>
                  <div className="text-xs text-slate-400 mt-1 flex items-center gap-2 font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>{new Date(ev.when).toLocaleString()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ev.meta}</span>
                  </div>
                </div>
                <StatusLabel status={ev.status} />
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
