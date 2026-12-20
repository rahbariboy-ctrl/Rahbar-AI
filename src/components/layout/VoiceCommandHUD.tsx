import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Mic,
  Radio,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useVoiceCommands } from '../../context/VoiceCommandContext';
import {
  COMMAND_EXAMPLES,
  VOICE_LANGUAGE_OPTIONS,
  VoiceLanguageCode,
} from '../../services/voiceCommandRouter';

const BAR_WEIGHTS = [0.45, 0.78, 1, 0.85, 0.55];

export function VoiceCommandHUD() {
  const {
    mode,
    status,
    engine,
    hasWebSpeech,
    transcript,
    interimTranscript,
    audioLevel,
    spokenFeedback,
    language,
    helpOpen,
    lastResult,
    error,
    commandHistory,
    stopListening,
    startListening,
    toggleHandsFree,
    setSpokenFeedback,
    setLanguage,
    setHelpOpen,
    dismissHUD,
    runSampleCommand,
  } = useVoiceCommands();

  const shouldShow = status !== 'idle' || helpOpen || Boolean(lastResult) || Boolean(error);
  if (!shouldShow) return null;

  const isListening = status === 'listening' || status === 'recording';
  const isBusy = status === 'transcribing' || status === 'executing';

  const statusLabel = (() => {
    if (status === 'recording') return 'Recording (Gemini)...';
    if (status === 'transcribing') return 'Transcribing audio...';
    if (status === 'executing') return 'Running command...';
    if (status === 'listening') {
      return mode === 'hands_free' ? 'Wake mode · Say "Hey Rahbar"' : 'Listening...';
    }
    if (status === 'success') return 'Done';
    if (status === 'error') return 'Voice Error';
    return 'Voice Commands';
  })();

  const groupedCategories = ['Navigation', 'Shell Controls', 'AI Chat', 'Agents'] as const;

  return (
    <div
      className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-2xl flex flex-col gap-2"
      role="status"
      aria-live="polite"
    >
      {/* Collapsible Voice Commands Reference */}
      {helpOpen && (
        <div className="rounded-2xl border border-slate-700/80 bg-[#0B1222]/95 backdrop-blur-md shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800">
            <div>
              <h3 className="text-xs font-semibold text-slate-100">Voice Commands Reference</h3>
              <p className="text-[11px] text-slate-400">
                Click any phrase to run it, or press <span className="font-mono text-slate-300">Alt+M</span> /{' '}
                <span className="font-mono text-slate-300">Ctrl+Shift+V</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70"
              aria-label="Close voice help"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {groupedCategories.map((category) => (
              <div key={category} className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-1">
                  {category}
                </div>
                {COMMAND_EXAMPLES.filter((c) => c.category === category).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void runSampleCommand(item.phrase)}
                    className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-800/80 bg-slate-900/50 hover:bg-slate-800/80 hover:border-blue-500/40 transition-colors"
                  >
                    <div className="text-xs font-medium text-blue-300">"{item.phrase}"</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{item.description}</div>
                  </button>
                ))}
              </div>
            ))}
          </div>

          {commandHistory.length > 0 && (
            <div className="border-t border-slate-800 px-4 py-2 bg-slate-950/40">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Recent Voice Commands
              </div>
              <div className="flex flex-wrap gap-1.5">
                {commandHistory.slice(0, 4).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => void runSampleCommand(entry.phrase)}
                    className="text-[11px] px-2 py-1 rounded-md bg-slate-800/70 hover:bg-slate-700/70 text-slate-300 truncate max-w-[200px]"
                    title={`${entry.phrase} → ${entry.outcome}`}
                  >
                    {entry.phrase}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Floating Voice Bar */}
      <div className="rounded-2xl border border-slate-700/80 bg-[#0B1222]/95 backdrop-blur-md shadow-2xl px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          {/* Status + Live Waveform */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isListening
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                  : isBusy
                  ? 'bg-blue-500/15 border-blue-500/40 text-blue-400'
                  : status === 'error'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                  : 'bg-blue-600/15 border-blue-500/30 text-blue-400'
              }`}
            >
              {isBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : status === 'error' ? (
                <AlertCircle className="w-4 h-4" />
              ) : status === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : isListening ? (
                <div className="flex items-end gap-0.5 h-4" aria-hidden="true">
                  {BAR_WEIGHTS.map((weight, idx) => {
                    const heightPx = Math.max(4, Math.min(16, Math.round(4 + (audioLevel / 100) * 12 * weight)));
                    return (
                      <span
                        key={idx}
                        className="w-0.5 rounded-full bg-emerald-400 transition-all duration-75"
                        style={{ height: `${heightPx}px` }}
                      />
                    );
                  })}
                </div>
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-100 truncate">{statusLabel}</span>
                {isListening && (
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 shrink-0">
                    {engine === 'webspeech' ? 'Live' : 'Gemini'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                {error ? (
                  <span className="text-rose-300">{error}</span>
                ) : interimTranscript ? (
                  <span className="italic text-slate-400">{interimTranscript}</span>
                ) : lastResult ? (
                  <span>
                    <strong className="font-medium text-slate-100">{lastResult.title}</strong>
                    {lastResult.summary ? ` · ${lastResult.summary}` : ''}
                  </span>
                ) : transcript ? (
                  transcript
                ) : (
                  <span className="text-slate-500">
                    Try "Open Research", "Ask chat ...", or "Tell coding agent ..."
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-1 shrink-0">
            {lastResult?.actionLabel && lastResult.onAction && (
              <button
                type="button"
                onClick={lastResult.onAction}
                className="mr-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium transition-colors whitespace-nowrap"
              >
                {lastResult.actionLabel}
              </button>
            )}

            {hasWebSpeech && (
              <button
                type="button"
                onClick={toggleHandsFree}
                title={mode === 'hands_free' ? 'Disable wake-word hands-free mode' : 'Enable hands-free wake mode ("Hey Rahbar")'}
                aria-label="Toggle hands-free wake mode"
                className={`p-1.5 rounded-lg transition-colors ${
                  mode === 'hands_free'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSpokenFeedback(!spokenFeedback)}
              title={spokenFeedback ? 'Mute spoken confirmations' : 'Enable spoken confirmations'}
              aria-label="Toggle spoken feedback"
              className={`p-1.5 rounded-lg transition-colors ${
                spokenFeedback
                  ? 'text-blue-300 hover:bg-slate-800/70'
                  : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800/70'
              }`}
            >
              {spokenFeedback ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as VoiceLanguageCode)}
              aria-label="Voice recognition language"
              className="hidden sm:block bg-slate-900/90 border border-slate-700/80 rounded-lg px-1.5 py-1 text-[11px] font-mono text-slate-300 focus:outline-none focus:border-blue-500"
            >
              {VOICE_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setHelpOpen(!helpOpen)}
              title="Voice commands reference"
              aria-label="Voice commands help"
              className={`p-1.5 rounded-lg transition-colors ${
                helpOpen
                  ? 'bg-blue-500/20 text-blue-300'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            {isListening ? (
              <button
                type="button"
                onClick={stopListening}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-medium transition-colors"
                aria-label={status === 'recording' ? 'Stop and transcribe' : 'Stop listening'}
              >
                <Square className="w-3 h-3 fill-current" />
                <span className="hidden sm:inline">
                  {status === 'recording' ? 'Transcribe' : 'Stop'}
                </span>
              </button>
            ) : !isBusy ? (
              <button
                type="button"
                onClick={() => startListening()}
                className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                aria-label="Start listening"
                title="Listen again"
              >
                <Mic className="w-3.5 h-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={dismissHUD}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70"
              aria-label="Close voice command HUD"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
