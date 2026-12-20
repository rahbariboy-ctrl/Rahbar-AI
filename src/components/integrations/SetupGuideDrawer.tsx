import { Check, Copy, ExternalLink, Shield, X } from 'lucide-react';
import { useState } from 'react';
import { IntegrationGuideEntry } from '../../utils/integrationGuide';

interface SetupGuideDrawerProps {
  guide: IntegrationGuideEntry | null;
  envChecklist: Record<string, boolean>;
  onClose: () => void;
}

export function SetupGuideDrawer({
  guide,
  envChecklist,
  onClose,
}: SetupGuideDrawerProps) {
  const [copiedVar, setCopiedVar] = useState<string | null>(null);

  if (!guide) return null;

  const handleCopyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedVar(key);
      setTimeout(() => setCopiedVar(null), 1500);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${guide.title} Setup Guide`}
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl border border-slate-700 bg-[#0B1222] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              {guide.title}
            </h3>
            <p className="text-xs text-slate-400 mt-1">{guide.summary}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup guide"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Where to find each env var */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
              Required Credentials & Where to Find Them
            </h4>
            {guide.envVars.map((env) => {
              const isConfigured = Boolean(envChecklist[env.key]);
              return (
                <div
                  key={env.key}
                  className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <code className="text-xs font-mono font-semibold text-blue-300">
                        {env.key}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyKey(env.key)}
                        aria-label={`Copy ${env.key}`}
                        className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                      >
                        {copiedVar === env.key ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        isConfigured
                          ? 'text-emerald-400'
                          : env.required
                            ? 'text-amber-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {isConfigured ? 'Configured on server' : env.required ? 'Required' : 'Optional'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {env.whereToFind}
                  </p>
                  <div className="flex items-start gap-1.5 text-[11px] text-slate-400">
                    <Shield className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                    <span>{env.securityNote}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Steps */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
              Connection Steps
            </h4>
            <ol className="space-y-2 list-decimal list-inside text-xs text-slate-300 leading-relaxed">
              {guide.steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-slate-900/40 px-3.5 py-2.5 text-xs text-slate-400">
            {guide.adapterNote}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <a
            href={guide.portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
          >
            <span>{guide.portalLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
