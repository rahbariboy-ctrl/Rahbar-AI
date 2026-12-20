import { useEffect, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { api } from '../services/api';
import { ApiUsageRecord, AuditLogEntry } from '../types/rahbar';

export function AnalyticsView() {
  const [usage, setUsage] = useState<ApiUsageRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setError(null);
        const res = await api.getAnalytics();
        setUsage(res.usage);
        setAuditLogs(res.auditLogs);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load analytics.');
      }
    })();
  }, []);

  const totalTokens = usage.reduce((acc, u) => acc + u.totalTokens, 0);
  const totalCost = usage.reduce((acc, u) => acc + u.estimatedCostUsd, 0);
  const avgLatency =
    usage.length > 0
      ? Math.round(usage.reduce((acc, u) => acc + u.latencyMs, 0) / usage.length)
      : 0;
  const successRate =
    usage.length > 0
      ? Math.round(
          (usage.filter((u) => u.status === 'success').length / usage.length) * 100
        )
      : 100;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
          {error}
        </div>
      )}
      {/* KPI Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-4">
          <div className="text-xs text-slate-400 mb-1">Total API Calls</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {usage.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-4">
          <div className="text-xs text-slate-400 mb-1">Total Tokens</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {totalTokens.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-4">
          <div className="text-xs text-slate-400 mb-1">Estimated Cost</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
            ${totalCost.toFixed(4)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-4">
          <div className="text-xs text-slate-400 mb-1">Avg Latency / Success</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {avgLatency}ms · {successRate}%
          </div>
        </div>
      </section>

      {/* API Usage Ledger */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            AI Request & Token Ledger
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#080E1A] text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="px-4 py-2.5 font-medium">Operation</th>
                <th className="px-4 py-2.5 font-medium">Model</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Tokens</th>
                <th className="px-4 py-2.5 font-medium text-right">Latency</th>
                <th className="px-4 py-2.5 font-medium text-right">Cost (USD)</th>
                <th className="px-4 py-2.5 font-medium text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {usage.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    No AI API requests recorded yet.
                  </td>
                </tr>
              ) : (
                usage.slice(0, 50).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 text-slate-200">{row.operation}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-300">{row.modelId}</td>
                    <td className="px-4 py-2.5">
                      <StatusLabel status={row.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-200">
                      {row.totalTokens.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                      {row.latencyMs}ms
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      ${row.estimatedCostUsd.toFixed(6)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Security Audit Log */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Security & Audit Trail
          </h3>
        </div>
        <div className="divide-y divide-slate-800/70 max-h-72 overflow-y-auto">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-mono text-blue-300 mr-2">{log.action}</span>
                <span className="text-slate-300">{log.details}</span>
              </div>
              <span className="font-mono tabular-nums text-slate-500">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
