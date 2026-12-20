import {
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../../services/api';
import {
  IntegrationSetupResponse,
  SupabaseSchemaResponse,
  SupabaseSyncTestResponse,
} from '../../types/rahbar';
import {
  buildEnvTemplate,
  computeIntegrationReadiness,
} from '../../utils/integrationGuide';
import { StatusLabel } from '../common/StatusLabel';

interface SupabaseSetupCardProps {
  setup: IntegrationSetupResponse | null;
  onAfterSync: () => Promise<void>;
  onOpenGuide: () => void;
}

export function SupabaseSetupCard({
  setup,
  onAfterSync,
  onOpenGuide,
}: SupabaseSetupCardProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SupabaseSyncTestResponse | null>(null);
  const [schemaModal, setSchemaModal] = useState<SupabaseSchemaResponse | null>(null);
  const [loadingSchema, setLoadingSchema] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'sql' | 'env' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const envChecklist = setup?.envChecklist || {};
  const readiness = computeIntegrationReadiness('supabase', envChecklist);
  const syncStatus = setup?.supabase;

  const copyText = async (text: string, tag: 'sql' | 'env') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(tag);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError('Clipboard access blocked. Select and copy manually.');
    }
  };

  const handleTestSync = async () => {
    setSyncing(true);
    setError(null);
    setSyncResult(null);
    try {
      const res = await api.syncSupabaseNow();
      setSyncResult(res);
      await onAfterSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run Supabase sync check.');
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenSchema = async () => {
    setLoadingSchema(true);
    setError(null);
    try {
      const schema = await api.getSupabaseSchema();
      setSchemaModal(schema);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SQL schema.');
    } finally {
      setLoadingSchema(false);
    }
  };

  const handleDownloadSchema = async () => {
    setError(null);
    try {
      const schema = schemaModal || (await api.getSupabaseSchema());
      const blob = new Blob([schema.sql], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = schema.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download SQL schema.');
    }
  };

  const statusBadge = syncStatus?.configured
    ? syncStatus.status === 'error'
      ? 'error'
      : syncStatus.status === 'syncing'
        ? 'running'
        : 'connected'
    : 'configuration_required';

  return (
    <section className="rounded-xl border border-blue-500/25 bg-[#0B1222] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">
                Supabase PostgreSQL Connection Hub
              </h2>
              <StatusLabel status={statusBadge} />
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Connect all 21 RAHBAR AI tables via server-side environment secrets. API keys are never entered in browser forms or stored in client code.
            </p>
          </div>
        </div>

        <a
          href="https://supabase.com/dashboard"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
        >
          <span>Supabase Dashboard</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-800/90 bg-[#070B14] p-3">
          <div className="text-[11px] text-slate-400">Active Storage Mode</div>
          <div className="text-xs font-mono font-medium text-slate-100 mt-1 truncate">
            {setup?.databaseMode === 'supabase_postgresql'
              ? 'Supabase PostgreSQL'
              : 'Local Persistent JSON'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/90 bg-[#070B14] p-3">
          <div className="text-[11px] text-slate-400">Compact Footprint</div>
          <div className="text-xs font-mono font-medium text-slate-100 mt-1 tabular-nums">
            {setup ? `${setup.totalKb} KB · ${setup.totalRecordsForUser} records` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/90 bg-[#070B14] p-3">
          <div className="text-[11px] text-slate-400">Schema Tables</div>
          <div className="text-xs font-mono font-medium text-slate-100 mt-1 tabular-nums">
            {setup?.totalTables ?? 21} tables + RLS
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/90 bg-[#070B14] p-3">
          <div className="text-[11px] text-slate-400">Last Remote Sync</div>
          <div className="text-xs font-mono font-medium text-slate-100 mt-1 truncate">
            {syncStatus?.lastSyncedAt
              ? new Date(syncStatus.lastSyncedAt).toLocaleString()
              : 'Not synced yet'}
          </div>
        </div>
      </div>

      {/* Required Env Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {[
          { key: 'SUPABASE_URL', label: 'Project URL (Required)', required: true },
          { key: 'SUPABASE_SERVICE_ROLE_KEY', label: 'Service Role Key (Required)', required: true },
          { key: 'SUPABASE_ANON_KEY', label: 'Anon Key (Optional)', required: false },
        ].map((item) => {
          const ok = Boolean(envChecklist[item.key]);
          return (
            <div
              key={item.key}
              className="rounded-lg border border-slate-800/90 bg-[#070B14] px-3 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-slate-200 truncate">
                  {item.key}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{item.label}</div>
              </div>
              <span
                className={`text-[11px] font-medium shrink-0 ${
                  ok ? 'text-emerald-400' : item.required ? 'text-amber-400' : 'text-slate-400'
                }`}
              >
                {ok ? 'Set' : item.required ? 'Missing' : 'Optional'}
              </span>
            </div>
          );
        })}
      </div>

      {/* Feedback */}
      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}
      {syncResult && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs ${
            syncResult.ok
              ? 'border-emerald-500/30 bg-emerald-950/25 text-emerald-300'
              : 'border-amber-500/30 bg-amber-950/25 text-amber-200'
          }`}
        >
          <span className="font-medium">{syncResult.message}</span>
          {syncResult.latencyMs > 0 && (
            <span className="ml-2 font-mono opacity-80">({syncResult.latencyMs}ms)</span>
          )}
        </div>
      )}
      {!syncResult && syncStatus?.lastError && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-950/25 px-3.5 py-2.5 text-xs text-rose-300">
          Last sync error: {syncStatus.lastError}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={handleTestSync}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-medium transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Testing & Syncing...' : 'Test & Sync Now'}</span>
        </button>

        <button
          type="button"
          onClick={handleOpenSchema}
          disabled={loadingSchema}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200"
        >
          <FileCode2 className="w-3.5 h-3.5" />
          <span>{loadingSchema ? 'Loading SQL...' : 'View SQL Schema'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadSchema}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download SQL</span>
        </button>

        <button
          type="button"
          onClick={() => copyText(buildEnvTemplate(false), 'env')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200"
        >
          {copiedKey === 'env' ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{copiedKey === 'env' ? 'Copied .env Keys' : 'Copy .env Keys'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenGuide}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-blue-300"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Step-by-Step Setup Guide</span>
        </button>
      </div>

      {!readiness.ready && (
        <p className="text-[11px] text-slate-400">
          Setup needed: run <span className="font-mono text-slate-200">002_rahbar_compact_supabase.sql</span> in Supabase SQL Editor, then configure{' '}
          <span className="font-mono text-amber-300">
            {readiness.missingRequired.join(' & ')}
          </span>{' '}
          in your server environment secrets.
        </p>
      )}

      {/* SQL Schema Modal */}
      {schemaModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Supabase Compact SQL Schema"
        >
          <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-xl border border-slate-700 bg-[#0B1222] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  {schemaModal.fileName}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {schemaModal.tableCount} tables + Row Level Security ·{' '}
                  {(schemaModal.sizeBytes / 1024).toFixed(1)} KB · Paste once into Supabase Dashboard → SQL Editor
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(schemaModal.sql, 'sql')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  {copiedKey === 'sql' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'sql' ? 'Copied SQL' : 'Copy SQL'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSchemaModal(null)}
                  aria-label="Close SQL schema viewer"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto p-4 bg-[#070B14] text-[11px] font-mono text-slate-300 leading-relaxed whitespace-pre">
              {schemaModal.sql}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
