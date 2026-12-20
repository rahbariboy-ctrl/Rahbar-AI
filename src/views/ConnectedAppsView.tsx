import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { api } from '../services/api';
import { ConnectedAccount } from '../types/rahbar';

export function ConnectedAppsView() {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getConnectedApps();
      setAccounts(res.accounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to verify connected integrations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const categories: Array<{ key: ConnectedAccount['category']; title: string }> = [
    { key: 'ai', title: 'AI Model Providers (Server Secrets)' },
    { key: 'database', title: 'Database & Cloud Persistence' },
    { key: 'social', title: 'Social Media Publishing Adapters' },
    { key: 'communication', title: 'Communication Channels' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Connected Apps & Server Integrations
          </h2>
          <p className="text-xs text-slate-400">
            Live verification of server-side credentials and OAuth adapters. Unconfigured providers display "Configuration Required" or "Not Connected".
          </p>
        </div>
        <button
          type="button"
          onClick={loadAccounts}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Verify Status</span>
        </button>
      </section>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      {categories.map((cat) => {
        const items = accounts.filter((a) => a.category === cat.key);
        if (items.length === 0) return null;
        return (
          <section key={cat.key} className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-200">
              {cat.title}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((acc) => (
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
                  <div className="pt-2.5 border-t border-slate-800/70 text-[11px] font-mono text-slate-500">
                    Scopes: {acc.scopes.join(', ')}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
