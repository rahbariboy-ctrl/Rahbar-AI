import { FolderKanban, MessageSquare, Plus, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import { NavSection, Project } from '../types/rahbar';

interface ProjectsViewProps {
  onNavigate: (section: NavSection) => void;
  onStartProjectChat: (projectId: string) => void;
}

export function ProjectsView({ onStartProjectChat }: ProjectsViewProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemContext, setSystemContext] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    try {
      setError(null);
      const res = await api.getProjects();
      setProjects(res.projects);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects.');
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await api.createProject({
        name: name.trim(),
        description: description.trim(),
        systemContext: systemContext.trim(),
      });
      setName('');
      setDescription('');
      setSystemContext('');
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5">
        <h2 className="font-display text-base font-semibold text-slate-100 mb-3">
          Create Workspace Project
        </h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name"
            required
            className="md:col-span-3 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description"
            className="md:col-span-4 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
          />
          <input
            type="text"
            value={systemContext}
            onChange={(e) => setSystemContext(e.target.value)}
            placeholder="AI context instruction for this project"
            className="md:col-span-3 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
          />
          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? 'Creating...' : 'New Project'}</span>
          </button>
        </form>
        {error && (
          <div className="mt-3 p-3 rounded-lg border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
            {error}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderKanban className="w-4 h-4 text-blue-400 shrink-0" />
                  <h3 className="font-display text-sm font-semibold text-slate-100 truncate">
                    {p.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setError(null);
                      await api.deleteProject(p.id);
                      await loadProjects();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to delete project.');
                    }
                  }}
                  className="text-slate-500 hover:text-rose-400"
                  aria-label="Delete project"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                {p.description || 'No description provided.'}
              </p>
              {p.systemContext && (
                <p className="text-[11px] text-slate-500 mt-2 font-mono line-clamp-2">
                  Context: {p.systemContext}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between">
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {new Date(p.createdAt).toLocaleDateString()}
              </span>
              <button
                type="button"
                onClick={() => onStartProjectChat(p.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Open Project Chat</span>
              </button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
