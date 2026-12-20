import { Download, LogOut, Plug, Plus, Save, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { MemoryItem, NavSection } from '../types/rahbar';

interface SettingsViewProps {
  onNavigate?: (section: NavSection) => void;
}

export function SettingsView({ onNavigate }: SettingsViewProps) {
  const {
    profile,
    preferences,
    capabilities,
    signOut,
    setProfileState,
    setPreferencesState,
  } = useAuth();

  const [tab, setTab] = useState<
    'profile' | 'ai' | 'memory' | 'permissions' | 'data'
  >('profile');

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [timezone, setTimezone] = useState(profile?.timezone || 'UTC');
  const [language, setLanguage] = useState(profile?.language || 'en');
  const [theme, setTheme] = useState<'dark' | 'midnight' | 'light'>(
    preferences?.theme || 'dark'
  );
  const [defaultModel, setDefaultModel] = useState(
    preferences?.defaultModel || 'gemini-helium'
  );
  const [requireApproval, setRequireApproval] = useState(
    preferences?.requireApprovalForExternal ?? true
  );
  const [memoryEnabled, setMemoryEnabled] = useState(
    preferences?.memoryEnabled ?? true
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    preferences?.notificationsEnabled ?? true
  );

  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [newMemory, setNewMemory] = useState('');
  const [newMemoryCat, setNewMemoryCat] =
    useState<MemoryItem['category']>('preference');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getMemories()
      .then((res) => setMemories(res.memories))
      .catch(() => {
        // Handled globally if unauthorized
      });
  }, []);

  const handleSaveProfileAndPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const [profRes, prefRes] = await Promise.all([
        api.updateProfile({ fullName, timezone, language }),
        api.updatePreferences({
          theme,
          defaultModel,
          requireApprovalForExternal: requireApproval,
          memoryEnabled,
          notificationsEnabled,
        }),
      ]);
      setProfileState(profRes.profile);
      setPreferencesState(prefRes.preferences);
      setSavedNotice('Settings saved.');
      setTimeout(() => setSavedNotice(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemory.trim()) return;
    setError(null);
    try {
      const res = await api.addMemory({
        category: newMemoryCat,
        content: newMemory.trim(),
      });
      setMemories((prev) => [res.memory, ...prev]);
      setNewMemory('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add memory.');
    }
  };

  const handleExport = async () => {
    setError(null);
    try {
      const bundle = await api.exportWorkspaceData();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rahbar-ai-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
          {error}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0B1222] border border-slate-800/90 w-fit">
        {[
          { id: 'profile' as const, label: 'Profile & Appearance' },
          { id: 'ai' as const, label: 'AI Models & Providers' },
          { id: 'memory' as const, label: 'Memory' },
          { id: 'permissions' as const, label: 'Permissions & Notifications' },
          { id: 'data' as const, label: 'Security & Data' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(tab === 'profile' || tab === 'permissions') && (
        <form
          onSubmit={handleSaveProfileAndPrefs}
          className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-6 space-y-5"
        >
          {tab === 'profile' ? (
            <>
              <div className="flex items-center gap-4">
                <img
                  src={profile?.avatarUrl || '/src/assets/images/avatar_rahbar_user_1794837240179.jpg'}
                  alt={profile?.fullName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-xl object-cover border border-slate-700"
                />
                <div>
                  <div className="text-sm font-semibold text-slate-100">
                    {profile?.fullName}
                  </div>
                  <div className="text-xs text-slate-400">{profile?.email}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
                  >
                    <option value="en">English</option>
                    <option value="ur">Urdu</option>
                    <option value="ar">Arabic</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Timezone
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
                  >
                    <option value="UTC">UTC</option>
                    <option value="America/Los_Angeles">America/Los_Angeles</option>
                    <option value="America/New_York">America/New_York</option>
                    <option value="Europe/London">Europe/London</option>
                    <option value="Asia/Kolkata">Asia/Kolkata</option>
                    <option value="Asia/Dubai">Asia/Dubai</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Appearance Theme
                  </label>
                  <select
                    value={theme}
                    onChange={(e) =>
                      setTheme(e.target.value as 'dark' | 'midnight' | 'light')
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
                  >
                    <option value="dark">Deep Navy (Default)</option>
                    <option value="midnight">Charcoal Midnight</option>
                  </select>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-[#070B14] text-blue-600"
                />
                <div>
                  <div className="text-sm font-medium text-slate-100">
                    Require Approval Before Sensitive Actions
                  </div>
                  <div className="text-xs text-slate-400">
                    Master Agent pauses at awaiting_approval before creating schedules, social drafts, or outbound messages.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={memoryEnabled}
                  onChange={(e) => setMemoryEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-[#070B14] text-blue-600"
                />
                <div>
                  <div className="text-sm font-medium text-slate-100">
                    Enable Persistent Workspace Memory
                  </div>
                  <div className="text-xs text-slate-400">
                    Inject saved preferences and context facts into chat and agent planning prompts.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-[#070B14] text-blue-600"
                />
                <div>
                  <div className="text-sm font-medium text-slate-100">
                    Workspace Notifications
                  </div>
                  <div className="text-xs text-slate-400">
                    Alert when background tasks complete, fail, or await approval.
                  </div>
                </div>
              </label>
            </div>
          )}

          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
            <span className="text-xs text-emerald-400">{savedNotice || ''}</span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      )}

      {tab === 'ai' && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              AI Models & Server Provider Status
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              API secrets are managed strictly on the server via environment secrets—never stored in browser state or client source code.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Default Workspace Model
            </label>
            <div className="flex gap-3">
              <select
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                className="flex-1 max-w-sm px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
              >
                {(capabilities?.configuredModels || []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.providerName} · {m.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={async () => {
                  try {
                    setError(null);
                    const res = await api.updatePreferences({ defaultModel });
                    setPreferencesState(res.preferences);
                    setSavedNotice('Default model updated.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to update default model.');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
              >
                Update Default
              </button>
            </div>
            {savedNotice && <div className="text-xs text-emerald-400 mt-2">{savedNotice}</div>}
          </div>

          <div className="divide-y divide-slate-800/70 border border-slate-800/80 rounded-lg">
            {(capabilities?.providers || []).map((p) => (
              <div key={p.key} className="px-4 py-3 flex items-center justify-between">
                <span className="text-sm text-slate-200">{p.name}</span>
                <StatusLabel
                  status={p.configured ? 'connected' : 'configuration_required'}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'memory' && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Persistent AI Memory
          </h2>
          <form onSubmit={handleAddMemory} className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={newMemoryCat}
              onChange={(e) => setNewMemoryCat(e.target.value as MemoryItem['category'])}
              className="px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
            >
              <option value="preference">Preference</option>
              <option value="fact">Fact</option>
              <option value="workflow">Workflow</option>
              <option value="context">Context</option>
            </select>
            <input
              type="text"
              value={newMemory}
              onChange={(e) => setNewMemory(e.target.value)}
              placeholder="Add persistent instruction or fact for RAHBAR AI..."
              className="flex-1 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Memory</span>
            </button>
          </form>

          <div className="divide-y divide-slate-800/70">
            {memories.length === 0 ? (
              <div className="py-6 text-xs text-slate-400 text-center">
                No memory items stored yet.
              </div>
            ) : (
              memories.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-mono text-blue-400 mr-2">
                      [{m.category}]
                    </span>
                    <span className="text-xs text-slate-200">{m.content}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        setError(null);
                        await api.deleteMemory(m.id);
                        setMemories((prev) => prev.filter((item) => item.id !== m.id));
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Failed to delete memory.');
                      }
                    }}
                    className="p-1 text-slate-500 hover:text-rose-400"
                    aria-label="Delete memory"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === 'data' && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Security, Storage & Data Management
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Persistence mode:{' '}
              <span className="font-mono text-slate-200">{capabilities?.databaseMode}</span>. Compact 21-table schema migration for Supabase PostgreSQL + RLS is bundled in{' '}
              <span className="font-mono text-slate-300">supabase/migrations/002_rahbar_compact_supabase.sql</span>.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('connected-apps')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white"
              >
                <Plug className="w-3.5 h-3.5" />
                <span>Open Supabase & Integration Setup</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-100"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Workspace JSON</span>
            </button>

            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-500/40 bg-rose-950/30 hover:bg-rose-950/50 text-xs font-medium text-rose-300"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
