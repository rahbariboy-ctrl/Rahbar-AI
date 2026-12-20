import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import {
  mapLanguageToSpeechLocale,
  normalizeVoiceLanguage,
  parseVoiceCommand,
  VoiceCommandEngine,
  VoiceLanguageCode,
} from '../services/voiceCommandRouter';
import type { NavSection } from '../types/rahbar';
import { useAuth } from './AuthContext';

export type VoiceMode = 'push_to_talk' | 'hands_free';
export type VoiceStatus =
  | 'idle'
  | 'listening'
  | 'recording'
  | 'transcribing'
  | 'executing'
  | 'success'
  | 'error';

export interface VoiceActionResult {
  title: string;
  summary: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface VoiceCommandHistoryItem {
  id: string;
  phrase: string;
  outcome: string;
  timestamp: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getPreferredAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) || 'audio/webm';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export interface VoiceCommandHandlers {
  onNavigate: (section: NavSection) => void;
  onNewChat: (prompt?: string) => void | Promise<void>;
  onOpenChatWithPrompt: (text: string) => void;
  onToggleSidebar: (action: 'toggle' | 'collapse' | 'expand') => void;
  onScrollMain: (direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onMarkNotificationsRead: () => void | Promise<void>;
}

interface VoiceCommandContextValue {
  mode: VoiceMode;
  status: VoiceStatus;
  engine: VoiceCommandEngine;
  hasWebSpeech: boolean;
  transcript: string;
  interimTranscript: string;
  audioLevel: number;
  spokenFeedback: boolean;
  language: VoiceLanguageCode;
  helpOpen: boolean;
  lastResult: VoiceActionResult | null;
  error: string | null;
  commandHistory: VoiceCommandHistoryItem[];
  startListening: (overrideMode?: VoiceMode) => void;
  stopListening: () => void;
  toggleListening: () => void;
  setMode: (mode: VoiceMode) => void;
  toggleHandsFree: () => void;
  setSpokenFeedback: (enabled: boolean) => void;
  setLanguage: (lang: VoiceLanguageCode) => void;
  setHelpOpen: (open: boolean) => void;
  dismissHUD: () => void;
  runSampleCommand: (phrase: string) => Promise<void>;
}

const VoiceCommandContext = createContext<VoiceCommandContextValue | null>(null);

export function VoiceCommandProvider({
  children,
  handlers,
}: {
  children: React.ReactNode;
  handlers: VoiceCommandHandlers;
}) {
  const { profile, refreshNotifications } = useAuth();
  const hasWebSpeech = Boolean(getSpeechRecognitionCtor());

  const [mode, setModeState] = useState<VoiceMode>('push_to_talk');
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [engine, setEngine] = useState<VoiceCommandEngine>(hasWebSpeech ? 'webspeech' : 'gemini');
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [spokenFeedback, setSpokenFeedback] = useState(true);
  const [language, setLanguage] = useState<VoiceLanguageCode>(() =>
    normalizeVoiceLanguage(profile?.language)
  );
  const [helpOpen, setHelpOpen] = useState(false);
  const [lastResult, setLastResult] = useState<VoiceActionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [commandHistory, setCommandHistory] = useState<VoiceCommandHistoryItem[]>([]);

  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const modeRef = useRef<VoiceMode>(mode);
  modeRef.current = mode;

  const languageRef = useRef<VoiceLanguageCode>(language);
  languageRef.current = language;

  const spokenFeedbackRef = useRef(spokenFeedback);
  spokenFeedbackRef.current = spokenFeedback;

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const manualStopRef = useRef(false);
  const executingRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const autoClearTimerRef = useRef<number | null>(null);
  const errorCooldownRef = useRef(false);
  const lastSpokenCmdRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const startWebSpeechRef = useRef<((targetMode: VoiceMode) => void) | null>(null);

  useEffect(() => {
    if (profile?.language) {
      setLanguage(normalizeVoiceLanguage(profile.language));
    }
  }, [profile?.language]);

  const clearTimers = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (autoClearTimerRef.current !== null) {
      window.clearTimeout(autoClearTimerRef.current);
      autoClearTimerRef.current = null;
    }
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (analyserRafRef.current !== null) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const startAudioMeter = useCallback((existingStream?: MediaStream) => {
    const setup = (stream: MediaStream) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.7;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!audioCtxRef.current) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            sum += data[i];
          }
          const avg = sum / data.length;
          const level = Math.min(100, Math.round((avg / 110) * 100));
          setAudioLevel(level);
          analyserRafRef.current = requestAnimationFrame(tick);
        };
        analyserRafRef.current = requestAnimationFrame(tick);
      } catch {
        // Ignore meter errors if AudioContext is restricted
      }
    };

    if (existingStream) {
      setup(existingStream);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) return;
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (manualStopRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        setup(stream);
      })
      .catch(() => {
        // Recognition can still proceed without waveform meter
      });
  }, []);

  const speak = useCallback((text: string) => {
    if (!spokenFeedbackRef.current) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = mapLanguageToSpeechLocale(languageRef.current);
      utterance.rate = 1.05;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis restrictions
    }
  }, []);

  const recordHistory = useCallback((phrase: string, outcome: string) => {
    setCommandHistory((prev) =>
      [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          phrase,
          outcome,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ].slice(0, 8)
    );
  }, []);

  const scheduleAutoClear = useCallback((delayMs = 5500) => {
    if (autoClearTimerRef.current !== null) {
      window.clearTimeout(autoClearTimerRef.current);
    }
    autoClearTimerRef.current = window.setTimeout(() => {
      if (modeRef.current === 'hands_free' && !manualStopRef.current) {
        setStatus('listening');
        setLastResult(null);
      } else {
        setStatus((prev) => (prev === 'success' ? 'idle' : prev));
      }
    }, delayMs);
  }, []);

  const stopAllCapture = useCallback(() => {
    manualStopRef.current = true;
    clearTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    stopAudioMeter();
    setInterimTranscript('');
  }, [clearTimers, stopAudioMeter]);

  const stopListening = useCallback(() => {
    if (
      engine === 'gemini' &&
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      // Let MediaRecorder.onstop trigger transcription
      manualStopRef.current = true;
      mediaRecorderRef.current.stop();
      setInterimTranscript('');
      return;
    }
    stopAllCapture();
    setStatus('idle');
  }, [engine, stopAllCapture]);

  const executeVoiceText = useCallback(
    async (rawText: string, source: 'live' | 'manual' = 'live') => {
      const cleaned = rawText.trim();
      if (!cleaned) return;

      // Guard against duplicate final events fired close together
      const now = Date.now();
      if (
        source === 'live' &&
        lastSpokenCmdRef.current.text.toLowerCase() === cleaned.toLowerCase() &&
        now - lastSpokenCmdRef.current.at < 1800
      ) {
        return;
      }
      lastSpokenCmdRef.current = { text: cleaned, at: now };

      const requireWake = source === 'live' && modeRef.current === 'hands_free';
      const parsed = parseVoiceCommand(cleaned, { requireWakePhrase: requireWake });

      if (parsed.type === 'unknown') {
        if (source === 'manual' || !requireWake) {
          setError(`Didn't match a command: "${cleaned}". Say "voice help" to see examples.`);
          setStatus('error');
        }
        return;
      }

      setTranscript(cleaned);
      setInterimTranscript('');
      setError(null);

      if (parsed.type === 'stop_listening') {
        stopAllCapture();
        setLastResult({ title: 'Voice stopped', summary: 'Microphone paused.' });
        setStatus('idle');
        recordHistory(cleaned, 'Stopped listening');
        speak('Microphone off.');
        return;
      }

      if (parsed.type === 'open_help') {
        setHelpOpen(true);
        setLastResult({ title: 'Voice commands ready', summary: 'Select any example or speak naturally.' });
        setStatus(modeRef.current === 'hands_free' && !manualStopRef.current ? 'listening' : 'success');
        recordHistory(cleaned, 'Opened help');
        return;
      }

      if (parsed.type === 'navigate') {
        handlersRef.current.onNavigate(parsed.section);
        setLastResult({ title: `Opened ${parsed.label}`, summary: `"${cleaned}"` });
        setStatus('success');
        recordHistory(cleaned, `Opened ${parsed.label}`);
        speak(`Opening ${parsed.label}.`);
        scheduleAutoClear(3500);
        return;
      }

      if (parsed.type === 'new_chat') {
        await handlersRef.current.onNewChat(parsed.prompt);
        setLastResult({
          title: 'Started new chat',
          summary: parsed.prompt ? `Prompt: ${parsed.prompt}` : 'AI Chat workspace ready.',
        });
        setStatus('success');
        recordHistory(cleaned, 'New chat');
        speak('Starting a new chat.');
        scheduleAutoClear(3500);
        return;
      }

      if (parsed.type === 'toggle_sidebar') {
        handlersRef.current.onToggleSidebar(parsed.action);
        const label =
          parsed.action === 'collapse'
            ? 'Sidebar collapsed'
            : parsed.action === 'expand'
            ? 'Sidebar expanded'
            : 'Sidebar toggled';
        setLastResult({ title: label, summary: `"${cleaned}"` });
        setStatus('success');
        recordHistory(cleaned, label);
        speak(`${label}.`);
        scheduleAutoClear(2800);
        return;
      }

      if (parsed.type === 'mark_notifications_read') {
        try {
          await handlersRef.current.onMarkNotificationsRead();
          setLastResult({ title: 'Notifications cleared', summary: 'All notifications marked as read.' });
          setStatus('success');
          recordHistory(cleaned, 'Cleared notifications');
          speak('All notifications marked as read.');
          scheduleAutoClear(3500);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to mark notifications read.');
          setStatus('error');
        }
        return;
      }

      if (parsed.type === 'scroll') {
        handlersRef.current.onScrollMain(parsed.direction);
        setLastResult({ title: `Scrolled ${parsed.direction}`, summary: `"${cleaned}"` });
        setStatus('success');
        recordHistory(cleaned, `Scrolled ${parsed.direction}`);
        scheduleAutoClear(2200);
        return;
      }

      if (parsed.type === 'send_to_chat') {
        handlersRef.current.onOpenChatWithPrompt(parsed.prompt);
        setLastResult({
          title: 'Sent to AI Chat',
          summary: parsed.prompt,
        });
        setStatus('success');
        recordHistory(cleaned, 'Sent to AI Chat');
        speak('Sending to AI Chat.');
        scheduleAutoClear(4000);
        return;
      }

      if (parsed.type === 'orchestrate_agent') {
        if (executingRef.current) return;
        executingRef.current = true;
        setStatus('executing');
        setLastResult({
          title: `Dispatching to ${parsed.agentLabel}`,
          summary: parsed.instruction,
        });
        try {
          const response = await api.orchestrate({
            instruction: parsed.instruction,
            agentSlug: parsed.agentSlug,
          });
          await refreshNotifications();
          const summary =
            response.task.resultSummary ||
            response.run?.outputSummary ||
            `Task "${response.task.title}" status: ${response.task.status.replace(/_/g, ' ')}.`;
          const targetSection: NavSection =
            response.task.status === 'awaiting_approval' ? 'projects' : 'agents';
          setLastResult({
            title: `${parsed.agentLabel}: ${response.task.status.replace(/_/g, ' ')}`,
            summary,
            actionLabel: targetSection === 'projects' ? 'View Queue' : 'Open Agents',
            onAction: () => handlersRef.current.onNavigate(targetSection),
          });
          setStatus('success');
          recordHistory(cleaned, `${parsed.agentLabel} (${response.task.status})`);
          speak(`${parsed.agentLabel} finished: ${response.task.title}.`);
          scheduleAutoClear(7500);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Agent command failed.';
          setError(msg);
          setStatus('error');
          recordHistory(cleaned, 'Error');
          speak('Sorry, the agent command failed.');
        } finally {
          executingRef.current = false;
        }
      }
    },
    [recordHistory, refreshNotifications, scheduleAutoClear, speak, stopAllCapture]
  );

  const startGeminiRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser.');
      setStatus('error');
      return;
    }

    stopAllCapture();
    manualStopRef.current = false;
    setEngine('gemini');
    setError(null);
    setLastResult(null);
    setTranscript('');
    setInterimTranscript('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      startAudioMeter(stream);

      const mimeType = getPreferredAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          mediaChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        stopAudioMeter();
        setError('Audio recording error occurred.');
        setStatus('error');
      };

      recorder.onstop = async () => {
        const chunks = mediaChunksRef.current;
        mediaChunksRef.current = [];
        mediaRecorderRef.current = null;
        stopAudioMeter();

        if (chunks.length === 0) {
          setStatus('idle');
          return;
        }

        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 400) {
          setError('Recording was too short. Hold and speak a command.');
          setStatus('error');
          return;
        }

        setStatus('transcribing');
        try {
          const base64Audio = await blobToBase64(blob);
          const { transcript: text } = await api.transcribeAudio({
            base64Audio,
            mimeType: blob.type || mimeType,
            languageHint: languageRef.current,
          });
          if (!text.trim()) {
            setError('No speech detected. Try speaking closer to the microphone.');
            setStatus('error');
            return;
          }
          setTranscript(text.trim());
          await executeVoiceText(text.trim(), 'live');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Transcription failed.');
          setStatus('error');
        }
      };

      recorder.start();
      setStatus('recording');
    } catch (err) {
      stopAudioMeter();
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone access denied. Allow mic permission in your browser.'
          : 'Could not access microphone.';
      setError(msg);
      setStatus('error');
    }
  }, [executeVoiceText, startAudioMeter, stopAllCapture, stopAudioMeter]);

  const startWebSpeech = useCallback(
    (targetMode: VoiceMode) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        startGeminiRecording();
        return;
      }

      stopAllCapture();
      manualStopRef.current = false;
      errorCooldownRef.current = false;
      setEngine('webspeech');
      setError(null);
      setTranscript('');
      setInterimTranscript('');

      const recognition = new Ctor();
      recognition.continuous = targetMode === 'hands_free';
      recognition.interimResults = true;
      recognition.lang = mapLanguageToSpeechLocale(languageRef.current);
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        setStatus('listening');
        startAudioMeter();
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += piece;
          } else {
            interim += piece;
          }
        }
        if (interim.trim()) {
          setInterimTranscript(interim.trim());
        }
        if (finalText.trim()) {
          setTranscript(finalText.trim());
          setInterimTranscript('');
          void executeVoiceText(finalText.trim(), 'live');
        }
      };

      recognition.onerror = (event) => {
        const errCode = event.error;
        if (errCode === 'no-speech' || errCode === 'aborted') {
          return;
        }
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          errorCooldownRef.current = true;
          stopAllCapture();
          setError('Microphone permission denied. Allow mic access in your browser.');
          setStatus('error');
          return;
        }
        // On network or audio-capture errors in Web Speech, smoothly offer/fallback to Gemini recording
        if (errCode === 'network' && targetMode === 'push_to_talk') {
          errorCooldownRef.current = true;
          void startGeminiRecording();
          return;
        }
        errorCooldownRef.current = true;
        setError(`Speech recognition error: ${errCode}`);
        setStatus('error');
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (manualStopRef.current || errorCooldownRef.current) {
          stopAudioMeter();
          return;
        }
        if (modeRef.current === 'hands_free') {
          restartTimerRef.current = window.setTimeout(() => {
            if (!manualStopRef.current && modeRef.current === 'hands_free') {
              startWebSpeechRef.current?.('hands_free');
            }
          }, 350);
          return;
        }
        stopAudioMeter();
        setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
      };

      try {
        recognition.start();
      } catch {
        void startGeminiRecording();
      }
    },
    [executeVoiceText, startAudioMeter, startGeminiRecording, stopAllCapture, stopAudioMeter]
  );

  useEffect(() => {
    startWebSpeechRef.current = startWebSpeech;
  }, [startWebSpeech]);

  const startListening = useCallback(
    (overrideMode?: VoiceMode) => {
      const targetMode = overrideMode ?? modeRef.current;
      if (overrideMode) {
        setModeState(overrideMode);
        modeRef.current = overrideMode;
      }
      setLastResult(null);
      if (hasWebSpeech) {
        startWebSpeech(targetMode);
      } else {
        void startGeminiRecording();
      }
    },
    [hasWebSpeech, startGeminiRecording, startWebSpeech]
  );

  const toggleListening = useCallback(() => {
    if (status === 'listening' || status === 'recording') {
      stopListening();
    } else if (status !== 'transcribing' && status !== 'executing') {
      startListening();
    }
  }, [startListening, status, stopListening]);

  const setMode = useCallback(
    (nextMode: VoiceMode) => {
      setModeState(nextMode);
      modeRef.current = nextMode;
      if (status === 'listening') {
        startListening(nextMode);
      }
    },
    [startListening, status]
  );

  const toggleHandsFree = useCallback(() => {
    const next: VoiceMode = modeRef.current === 'hands_free' ? 'push_to_talk' : 'hands_free';
    setMode(next);
  }, [setMode]);

  const dismissHUD = useCallback(() => {
    stopAllCapture();
    setHelpOpen(false);
    setLastResult(null);
    setError(null);
    setTranscript('');
    setInterimTranscript('');
    setStatus('idle');
  }, [stopAllCapture]);

  const runSampleCommand = useCallback(
    async (phrase: string) => {
      setHelpOpen(false);
      await executeVoiceText(phrase, 'manual');
    },
    [executeVoiceText]
  );

  // Global keyboard shortcuts: Alt+M or Ctrl/Cmd+Shift+V
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isAltM = event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'm';
      const isModShiftV =
        (event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'v';
      if (isAltM || isModShiftV) {
        event.preventDefault();
        toggleListening();
      } else if (event.key === 'Escape' && (status === 'listening' || status === 'recording' || helpOpen)) {
        dismissHUD();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissHUD, helpOpen, status, toggleListening]);

  useEffect(() => {
    return () => {
      stopAllCapture();
    };
  }, [stopAllCapture]);

  return (
    <VoiceCommandContext.Provider
      value={{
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
        startListening,
        stopListening,
        toggleListening,
        setMode,
        toggleHandsFree,
        setSpokenFeedback,
        setLanguage,
        setHelpOpen,
        dismissHUD,
        runSampleCommand,
      }}
    >
      {children}
    </VoiceCommandContext.Provider>
  );
}

export function useVoiceCommands() {
  const ctx = useContext(VoiceCommandContext);
  if (!ctx) throw new Error('useVoiceCommands must be used within VoiceCommandProvider');
  return ctx;
}
