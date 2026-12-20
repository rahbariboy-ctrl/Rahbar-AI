import { Bot, Play, Save, Shield, Wrench } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { AgentConfig, AgentRun, ConfiguredModelInfo } from '../types/rahbar';

export function AgentsView() {
  const { refreshNotifications } = useAuth();
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [tools, setTools] = useState<
    Array<{ name: string; description: string; sensitive: boolean }>
  >([]);
  const [models, setModels] = useState<ConfiguredModelInfo[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<AgentConfig | null>(null);
  const [editInstructions, setEditInstructions] = useState('');
  const [editModel, setEditModel] = useState('gemini-helium');

  const [command, setCommand] = useState('');
  const [delegateSlug, setDelegateSlug] = useState('');
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [agentRes, modelRes] = await Promise.all([api.getAgents(), api.getModels()]);
      setAgents(agentRes.agents);
      setRuns(agentRes.runs);
      setTools(agentRes.tools);
      setModels(modelRes.models);
      if (!selectedAgent && agentRes.agents.length > 0) {
        setSelectedAgent(agentRes.agents[0]);
        setEditInstructions(agentRes.agents[0].systemInstructions);
        setEditModel(agentRes.agents[0].preferredModel);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agents.');
    }
  }, [selectedAgent]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelectAgent = (agent: AgentConfig) => {
    setSelectedAgent(agent);
    setEditInstructions(agent.systemInstructions);
    setEditModel(agent.preferredModel);
  };

  const handleSaveAgent = async () => {
    if (!selectedAgent) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateAgent(selectedAgent.id, {
        systemInstructions: editInstructions,
        preferredModel: editModel,
      });
      setSelectedAgent(res.agent);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save agent.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAgent = async (agent: AgentConfig) => {
    try {
      await api.updateAgent(agent.id, { isEnabled: !agent.isEnabled });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle agent.');
    }
  };

  const handleOrchestrate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;
    setRunning(true);
    setError(null);
    try {
      await api.orchestrate({
        instruction: command.trim(),
        agentSlug: delegateSlug || undefined,
      });
      setCommand('');
      await Promise.all([loadData(), refreshNotifications()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Orchestration failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Master AI Agent Command Panel */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Master AI Agent Orchestrator
            </h2>
            <p className="text-xs text-slate-400">
              Detects intent, decomposes tasks, routes models, executes allowlisted tools, and verifies outputs.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {tools.length} allowlisted tools
          </span>
        </div>

        <form onSubmit={handleOrchestrate} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Issue an agentic instruction (e.g., 'Research 2026 edge AI benchmarks and store key takeaways in memory')..."
            className="md:col-span-7 px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <select
            value={delegateSlug}
            onChange={(e) => setDelegateSlug(e.target.value)}
            className="md:col-span-3 px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="">Auto-Route via Master Agent</option>
            {agents.map((a) => (
              <option key={a.id} value={a.slug}>
                Delegate: {a.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={running || !command.trim()}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Running...' : 'Run Agent'}</span>
          </button>
        </form>

        {error && (
          <div className="mt-3 p-3 rounded-lg border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
            {error}
          </div>
        )}
      </section>

      {/* Specialized Agents Grid + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {agents.map((agent) => {
            const isSelected = selectedAgent?.id === agent.id;
            return (
              <div
                key={agent.id}
                onClick={() => handleSelectAgent(agent)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSelectAgent(agent);
                }}
                className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-blue-500/50 bg-blue-950/20'
                    : 'border-slate-800/90 bg-[#0B1222] hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bot className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="font-display text-sm font-semibold text-slate-100 truncate">
                      {agent.name}
                    </span>
                  </div>
                  <StatusLabel status={agent.isEnabled ? agent.status : 'paused'} />
                </div>
                <div className="text-xs text-blue-300/90 mt-1">{agent.specialty}</div>
                <p className="text-xs text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                  {agent.description}
                </p>
                <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-mono">{agent.preferredModel}</span>
                  <span>{agent.allowedTools.length} tools</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Inspector */}
        <div className="lg:col-span-5 space-y-6">
          {selectedAgent && (
            <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {selectedAgent.name}
                  </h3>
                  <p className="text-xs text-slate-400">{selectedAgent.specialty}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleAgent(selectedAgent)}
                  className="px-3 py-1 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                >
                  {selectedAgent.isEnabled ? 'Disable' : 'Enable'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Model Configuration
                </label>
                <select
                  value={editModel}
                  onChange={(e) => setEditModel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.providerName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  System Instructions
                </label>
                <textarea
                  rows={4}
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <div className="text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-slate-400" />
                  <span>Allowed Tools</span>
                </div>
                <div className="text-xs text-slate-400 font-mono">
                  {selectedAgent.allowedTools.join(' · ') || 'None'}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveAgent}
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Agent Configuration'}</span>
              </button>
            </section>
          )}

          {/* Tool Registry Security Overview */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5">
            <div className="flex items-center gap-2 mb-3">
              <Shield className="w-4 h-4 text-blue-400" />
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Allowlisted Tool Registry
              </h3>
            </div>
            <div className="space-y-2.5">
              {tools.map((tool) => (
                <div key={tool.name} className="text-xs border-b border-slate-800/60 pb-2 last:border-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-slate-200">{tool.name}</span>
                    <span className={tool.sensitive ? 'text-amber-400' : 'text-slate-500'}>
                      {tool.sensitive ? 'Approval Required' : 'Standard'}
                    </span>
                  </div>
                  <p className="text-slate-400 mt-0.5">{tool.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Run History Table */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Agent Execution History
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#080E1A] text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="px-4 py-2.5 font-medium">Agent</th>
                <th className="px-4 py-2.5 font-medium">Prompt</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Tokens</th>
                <th className="px-4 py-2.5 font-medium text-right">Duration</th>
                <th className="px-4 py-2.5 font-medium text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No agent runs recorded yet.
                  </td>
                </tr>
              ) : (
                runs.map((run) => (
                  <tr key={run.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-medium text-slate-200 whitespace-nowrap">
                      {run.agentName}
                    </td>
                    <td className="px-4 py-2.5 text-slate-300 max-w-md truncate">
                      {run.inputPrompt}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusLabel status={run.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {run.tokensUsed.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                      {run.durationMs}ms
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(run.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
