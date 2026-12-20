import { BookOpen, ExternalLink, FileSearch, Globe, Save, Search } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { api } from '../services/api';
import { ResearchSession } from '../types/rahbar';

export function ResearchView() {
  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [selected, setSelected] = useState<ResearchSession | null>(null);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<ResearchSession['mode']>('web');
  const [running, setRunning] = useState(false);
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    try {
      const res = await api.getResearchSessions();
      setSessions(res.sessions);
      if (!selected && res.sessions.length > 0) {
        setSelected(res.sessions[0]);
        setNotes(res.sessions[0].notes || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load research sessions.');
    }
  }, [selected]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setRunning(true);
    setError(null);
    try {
      const res = await api.runResearch({ query: query.trim(), mode });
      setQuery('');
      setSelected(res.session);
      setNotes(res.session.notes || '');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research query failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selected) return;
    setSavingNotes(true);
    setError(null);
    try {
      const res = await api.updateResearchNotes(selected.id, notes);
      setSelected(res.session);
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save research notes.');
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Research Query Console */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5">
        <div className="mb-3">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Grounded Research Workspace
          </h2>
          <p className="text-xs text-slate-400">
            Powered by server-side Search Grounding. Verified sources and citations are displayed separately from AI analysis.
          </p>
        </div>

        <form onSubmit={handleRunResearch} className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter research topic, literature query, or fact-checking question..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-slate-800">
            {(['web', 'deep', 'academic', 'document'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  mode === m
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={running || !query.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{running ? 'Researching...' : 'Run Grounded Research'}</span>
          </button>
        </form>

        {error && (
          <div className="mt-3 p-3 rounded-lg border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
            {error}
          </div>
        )}
      </section>

      {/* Split Workspace: History + Analysis + Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Research History */}
        <aside className="lg:col-span-3 rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 text-xs font-semibold text-slate-200">
            Research History ({sessions.length})
          </div>
          <div className="divide-y divide-slate-800/60 max-h-[600px] overflow-y-auto">
            {sessions.length === 0 ? (
              <div className="p-5 text-xs text-slate-400 text-center">
                No research sessions yet.
              </div>
            ) : (
              sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelected(s);
                    setNotes(s.notes || '');
                  }}
                  className={`w-full text-left p-3.5 transition-colors ${
                    selected?.id === s.id ? 'bg-blue-600/10' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <div className="text-xs font-medium text-slate-100 line-clamp-2">
                    {s.query}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 font-mono">
                    <span className="capitalize">{s.mode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{s.sources.length} sources</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Main AI Analysis */}
        <div className="lg:col-span-6 space-y-6">
          <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 min-h-[360px]">
            {!selected ? (
              <div className="h-64 flex flex-col items-center justify-center text-center text-xs text-slate-400">
                <FileSearch className="w-8 h-8 text-slate-600 mb-2" />
                <p>Run a research query to view synthesized analysis and verified sources.</p>
              </div>
            ) : (
              <div>
                <div className="pb-3 mb-4 border-b border-slate-800/80">
                  <div className="text-xs text-blue-400 capitalize mb-1">
                    {selected.mode} Research · {selected.modelUsed}
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {selected.query}
                  </h3>
                </div>
                <MarkdownRenderer content={selected.analysisMarkdown} />
              </div>
            )}
          </section>

          {selected && (
            <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-display text-xs font-semibold text-slate-200">
                  Research Notes
                </h4>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  disabled={savingNotes}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  <Save className="w-3 h-3" />
                  <span>{savingNotes ? 'Saving...' : 'Save Notes'}</span>
                </button>
              </div>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Record personal findings, literature annotations, or report outlines..."
                className="w-full p-3 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </section>
          )}
        </div>

        {/* Verified Sources & Citations (Strictly Separate from AI Analysis) */}
        <aside className="lg:col-span-3 rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center gap-2 text-xs font-semibold text-slate-200">
            <BookOpen className="w-3.5 h-3.5 text-blue-400" />
            <span>Verified Sources</span>
          </div>
          <div className="p-4 space-y-3 max-h-[600px] overflow-y-auto">
            {!selected ? (
              <p className="text-xs text-slate-500">Sources appear here when available.</p>
            ) : selected.sources.length === 0 ? (
              <p className="text-xs text-slate-400">
                No external web grounding sources were returned for this query.
              </p>
            ) : (
              selected.sources.map((src, idx) => (
                <a
                  key={src.uri}
                  href={src.uri}
                  target="_blank"
                  rel="noreferrer"
                  className="block p-3 rounded-lg border border-slate-800 bg-[#070B14] hover:border-blue-500/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200 line-clamp-2">
                      [{idx + 1}] {src.title}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                  </div>
                  <div className="text-[11px] text-blue-400 truncate mt-1 font-mono">
                    {src.uri}
                  </div>
                </a>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
