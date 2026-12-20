import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { SetupGuideDrawer } from '../components/integrations/SetupGuideDrawer';
import { SupabaseSetupCard } from '../components/integrations/SupabaseSetupCard';
import { api } from '../services/api';
import { ConnectedAccount, IntegrationSetupResponse } from '../types/rahbar';
import {
  buildEnvTemplate,
  CORE_ENV_KEYS,
  getIntegrationGuideByProvider,
  IntegrationGuideEntry,
  summarizeEnvChecklist,
} from '../utils/integrationGuide';

export function ConnectedAppsView() {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [setup, setSetup] = useState<IntegrationSetupResponse | null>(null);
  const [activeGuide, setActiveGuide] = useState<IntegrationGuideEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedEnv, setCopiedEnv] = useState<'core' | 'full' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [appsRes, setupRes] = await Promise.all([
        api.getConnectedApps(),
        api.getIntegrationSetup(),
      ]);
      setAccounts(appsRes.accounts);
      setSetup(setupRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to verify connected integrations.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCopyEnv = async (includeOptional: boolean) => {
    try {
      await navigator.clipboard.writeText(buildEnvTemplate(includeOptional));
      const tag = includeOptional ? 'full' : 'core';
      setCopiedEnv(tag);
      setTimeout(() => setCopiedEnv(null), 1800);
    } catch {
      setError('Clipboard access blocked. Check .env.example in the project root.');
    }
  };

  const envChecklist = setup?.envChecklist || {};
  const coreSummary = summarizeEnvChecklist(envChecklist, CORE_ENV_KEYS);

  const categories: Array<{ key: ConnectedAccount['category']; title: string }> = [
    { key: 'ai', title: 'AI Model Providers (Server Secrets)' },
    { key: 'database', title: 'Database & Cloud Persistence' },
    { key: 'social', title: 'Social Media Publishing Adapters' },
    { key: 'communication', title: 'Communication Channels' },
  ];

  const openGuideFor = (providerKey: string) => {
    const found = getIntegrationGuideByProvider(providerKey);
    if (found) setActiveGuide(found);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Connected Apps & Server Integrations
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live verification of server-side credentials, Supabase PostgreSQL auto-sync, and setup guides showing exactly where to obtain each credential.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openGuideFor('core')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-blue-300 whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Where to Get Keys</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Verify Status</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Supabase Dedicated Hub */}
      <SupabaseSetupCard
        setup={setup}
        onAfterSync={loadAll}
        onOpenGuide={() => openGuideFor('supabase')}
      />

      {/* Core Server Environment Checklist */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Server Environment Checklist ({coreSummary.configured}/{coreSummary.total} configured)
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Boolean presence check only — secret values are never exposed or entered in the browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopyEnv(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200"
            >
              {copiedEnv === 'core' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedEnv === 'core' ? 'Copied Core .env' : 'Copy Core .env'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyEnv(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200"
            >
              {copiedEnv === 'full' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedEnv === 'full' ? 'Copied Full .env' : 'Copy Full .env'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {CORE_ENV_KEYS.map((key) => {
            const set = Boolean(envChecklist[key]);
            const providerKey =
              key === 'GEMINI_API_KEY'
                ? 'gemini'
                : key.startsWith('SUPABASE_')
                  ? 'supabase'
                  : 'core';
            return (
              <div
                key={key}
                className="rounded-lg border border-slate-800/80 bg-[#070B14] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-slate-200 truncate">
                    {key}
                  </div>
                  <button
                    type="button"
                    onClick={() => openGuideFor(providerKey)}
                    className="text-[11px] text-blue-400 hover:text-blue-300 mt-0.5"
                  >
                    Where to find →
                  </button>
                </div>
                {set ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Set</span>
                  </span>
                ) : key === 'SUPABASE_ANON_KEY' ? (
                  <span className="text-[11px] font-medium text-slate-400 shrink-0">
                    Optional
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-amber-400 shrink-0">
                    Missing
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Integration Cards by Category */}
      {categories.map((cat) => {
        const items = accounts.filter((a) => a.category === cat.key);
        if (items.length === 0) return null;
        return (
          <section key={cat.key} className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-200">
              {cat.title}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((acc) => {
                const guide = getIntegrationGuideByProvider(acc.providerKey);
                return (
                  <div
                    key={acc.id}
                    className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          {acc.providerName}
                        </span>
                        <StatusLabel status={acc.status} />
                      </div>
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                        {acc.details}
                      </p>
                    </div>
                    <div className="pt-2.5 border-t border-slate-800/70 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-500 truncate">
                        {acc.scopes.join(', ')}
                      </span>
                      {guide && (
                        <button
                          type="button"
                          onClick={() => setActiveGuide(guide)}
                          className="text-[11px] font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                        >
                          Setup Guide
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <SetupGuideDrawer
        guide={activeGuide}
        envChecklist={envChecklist}
        onClose={() => setActiveGuide(null)}
      />
    </div>
  );
}
