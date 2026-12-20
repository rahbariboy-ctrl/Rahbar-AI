import { Mic, MicOff, PhoneOff, Sparkles } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  LIVE_VOICE_OPTIONS,
  LiveVoiceName,
  useLiveVoice,
} from '../../context/LiveVoiceContext';

const CONTEXT_LABELS: Record<string, string> = {
  home: 'Home Dashboard',
  chat: 'AI Chat',
  creative: 'Creative Studio',
  research: 'Research Lab',
  agents: 'AI Agents',
  automation: 'Automation',
  projects: 'Projects',
  files: 'My Files',
  social: 'Social Media',
  communication: 'Communication',
  'connected-apps': 'Connected Apps',
  analytics: 'Analytics',
  calendar: 'Calendar',
  settings: 'Settings',
};

export function LiveCallOverlay() {
  const {
    isOpen,
    status,
    muted,
    voice,
    micLevel,
    transcripts,
    error,
    activeContext,
    endCall,
    toggleMute,
    setVoice,
    startCall,
  } = useLiveVoice();

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  if (!isOpen) return null;

  const isLive = status === 'connected' || status === 'speaking';
  const isSpeaking = status === 'speaking';
  const orbScale = isSpeaking
    ? 1.12
    : muted
      ? 1
      : 1 + Math.min(0.18, (micLevel / 100) * 0.18);

  const statusText =
    status === 'connecting'
      ? 'Connecting Live...'
      : status === 'speaking'
        ? 'RAHBAR AI is speaking'
        : status === 'connected'
          ? muted
            ? 'Microphone muted'
            : 'Listening — speak naturally'
          : status === 'error'
            ? 'Connection Issue'
            : 'Call Ended';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#04070F]/80 backdrop-blur-xl p-4"
      role="dialog"
      aria-modal="true"
      aria-label="RAHBAR AI Live Voice Call"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-700/70 bg-gradient-to-b from-[#0E172B] via-[#0B1222] to-[#070B14] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isLive
                    ? 'bg-emerald-400 animate-pulse'
                    : status === 'connecting'
                      ? 'bg-sky-400 animate-pulse'
                      : 'bg-rose-400'
                }`}
              />
              <span className="text-xs font-semibold text-slate-100 tracking-wide">
                RAHBAR Live
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Active screen: {CONTEXT_LABELS[activeContext] || activeContext}
            </p>
          </div>

          <select
            aria-label="Live call voice"
            value={voice}
            onChange={(e) => {
              const next = e.target.value as LiveVoiceName;
              setVoice(next);
              if (isLive || status === 'error') {
                void startCall({ context: activeContext, voice: next });
              }
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#070B14] border border-slate-700/80 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
          >
            {LIVE_VOICE_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {/* Center Orb Visualizer */}
        <div className="py-10 px-6 flex flex-col items-center justify-center">
          <div className="relative flex items-center justify-center w-40 h-40">
            <div
              className={`absolute inset-0 rounded-full transition-transform duration-150 ${
                isSpeaking
                  ? 'bg-sky-400/20 blur-xl'
                  : isLive && !muted
                    ? 'bg-blue-500/20 blur-xl'
                    : 'bg-slate-700/15 blur-lg'
              }`}
              style={{ transform: `scale(${orbScale * 1.15})` }}
            />
            <div
              className={`w-28 h-28 rounded-full flex items-center justify-center transition-transform duration-150 border ${
                isSpeaking
                  ? 'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 border-sky-200/60 shadow-[0_0_40px_rgba(56,189,248,0.45)]'
                  : isLive
                    ? 'bg-gradient-to-br from-blue-500 via-sky-500 to-cyan-400 border-blue-200/40 shadow-[0_0_32px_rgba(59,130,246,0.35)]'
                    : status === 'error'
                      ? 'bg-gradient-to-br from-rose-600 to-rose-900 border-rose-300/40'
                      : 'bg-gradient-to-br from-slate-700 to-slate-900 border-slate-600'
              }`}
              style={{ transform: `scale(${orbScale})` }}
            >
              <Sparkles className="w-9 h-9 text-white" />
            </div>
          </div>

          <div className="mt-5 text-sm font-medium text-slate-100">{statusText}</div>
          <p className="text-[11px] text-slate-400 mt-1 text-center max-w-xs">
            Speak in Hindi, Hinglish, or English — ask questions or say &ldquo;ek sunset tree image banao&rdquo; or &ldquo;is photo ko black and white kar do&rdquo;.
          </p>
        </div>

        {/* Live Captions */}
        {error ? (
          <div className="mx-5 mb-4 p-3 rounded-xl border border-rose-500/30 bg-rose-950/35 text-xs text-rose-200">
            {error}
          </div>
        ) : (
          <div className="mx-5 mb-4 rounded-xl border border-slate-800/80 bg-[#070B14]/80 px-3.5 py-2.5 max-h-40 overflow-y-auto space-y-2 text-xs">
            {transcripts.length === 0 ? (
              <p className="text-slate-500 text-center py-2">
                Live transcript will appear here as you speak...
              </p>
            ) : (
              transcripts.map((t) => (
                <div
                  key={t.id}
                  className={`leading-relaxed ${
                    t.role === 'user'
                      ? 'text-sky-200'
                      : t.role === 'system'
                        ? 'text-emerald-300 italic'
                        : 'text-slate-100'
                  }`}
                >
                  <span className="font-semibold text-[10px] uppercase tracking-wider text-slate-500 mr-1.5">
                    {t.role === 'user' ? 'You' : t.role === 'system' ? 'Action' : 'RAHBAR'}
                  </span>
                  {t.text}
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>
        )}

        {/* Controls */}
        <div className="px-6 py-5 border-t border-slate-800/70 flex items-center justify-center gap-5 bg-[#070B14]/60">
          <button
            type="button"
            onClick={toggleMute}
            disabled={!isLive}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${
              muted
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'
            }`}
          >
            {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {status === 'error' && (
            <button
              type="button"
              onClick={() => void startCall({ context: activeContext, voice })}
              className="px-4 h-12 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors"
            >
              Retry Call
            </button>
          )}

          <button
            type="button"
            onClick={endCall}
            aria-label="End live voice call"
            className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-[0_0_24px_rgba(244,63,94,0.35)] transition-colors"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
