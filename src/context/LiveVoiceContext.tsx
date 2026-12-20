import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { getAuthToken } from '../services/api';
import type { NavSection } from '../types/rahbar';

export type LiveCallStatus = 'idle' | 'connecting' | 'connected' | 'speaking' | 'error';
export type LiveVoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export const LIVE_VOICE_OPTIONS: LiveVoiceName[] = [
  'Zephyr',
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
];

export interface LiveTranscriptItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
}

export interface CreativeLiveBridge {
  createImage: (prompt: string, subType?: string) => Promise<void> | void;
  editImage: (prompt: string, editMode?: 'photo' | 'vector') => Promise<void> | void;
  createAudio: (text: string) => Promise<void> | void;
  getCurrentImagePreview?: () => { dataUrl: string; mimeType: string } | null;
}

interface LiveVoiceContextValue {
  status: LiveCallStatus;
  isOpen: boolean;
  muted: boolean;
  voice: LiveVoiceName;
  micLevel: number;
  transcripts: LiveTranscriptItem[];
  error: string | null;
  activeContext: string;
  startCall: (opts?: { context?: string; voice?: LiveVoiceName }) => Promise<void>;
  endCall: () => void;
  toggleMute: () => void;
  setVoice: (voice: LiveVoiceName) => void;
  sendTextToLive: (text: string) => void;
  sendImageToLive: (dataUrl: string, mimeType?: string) => void;
  registerCreativeBridge: (bridge: CreativeLiveBridge | null) => void;
}

const LiveVoiceContext = createContext<LiveVoiceContextValue | null>(null);

function downsampleTo16kPcmBase64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples: Float32Array;
  if (inputSampleRate === targetRate) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetRate;
    const outLength = Math.max(1, Math.round(input.length / ratio));
    samples = new Float32Array(outLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < outLength) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i += 1) {
        accum += input[i];
        count += 1;
      }
      samples[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult += 1;
      offsetBuffer = nextOffsetBuffer;
    }
  }

  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function decodeBase64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i += 1) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

const VALID_SECTIONS = new Set<NavSection>([
  'home',
  'chat',
  'agents',
  'automation',
  'research',
  'creative',
  'social',
  'communication',
  'projects',
  'files',
  'calendar',
  'analytics',
  'connected-apps',
  'settings',
]);

export function LiveVoiceProvider({
  children,
  activeSection,
  onNavigate,
  onSendToChat,
}: {
  children: React.ReactNode;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onSendToChat: (prompt: string) => void;
}) {
  const [status, setStatus] = useState<LiveCallStatus>('idle');
  const [isOpen, setIsOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [voice, setVoiceState] = useState<LiveVoiceName>('Zephyr');
  const [micLevel, setMicLevel] = useState(0);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeContext, setActiveContext] = useState<string>('workspace');

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const speakingTimerRef = useRef<number | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const creativeBridgeRef = useRef<CreativeLiveBridge | null>(null);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const onSendToChatRef = useRef(onSendToChat);
  onSendToChatRef.current = onSendToChat;
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;

  const appendTranscript = useCallback(
    (role: LiveTranscriptItem['role'], text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setTranscripts((prev) => {
        const last = prev[prev.length - 1];
        // Merge incremental streaming transcript fragments of same role
        if (last && last.role === role && role !== 'system') {
          const joined =
            last.text.endsWith(' ') || clean.startsWith(' ') || clean.startsWith('.') || clean.startsWith(',')
              ? `${last.text}${clean}`
              : `${last.text} ${clean}`;
          return [
            ...prev.slice(0, -1),
            { ...last, text: joined },
          ];
        }
        return [
          ...prev.slice(-24),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role,
            text: clean,
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ];
      });
    },
    []
  );

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const cleanupResources = useCallback(() => {
    if (speakingTimerRef.current !== null) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    stopPlaybackQueue();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setMicLevel(0);
  }, [stopPlaybackQueue]);

  const endCall = useCallback(() => {
    cleanupResources();
    setStatus('idle');
    setIsOpen(false);
    setMuted(false);
    setError(null);
  }, [cleanupResources]);

  const playAudioChunk = useCallback((base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    try {
      const float32 = decodeBase64PcmToFloat32(base64Pcm);
      if (float32.length === 0) return;
      const buffer = outCtx.createBuffer(1, float32.length, 24000);
      buffer.getChannelData(0).set(float32);

      const src = outCtx.createBufferSource();
      src.buffer = buffer;
      src.connect(outCtx.destination);

      const startAt = Math.max(outCtx.currentTime + 0.02, nextStartTimeRef.current);
      src.start(startAt);
      nextStartTimeRef.current = startAt + buffer.duration;
      activeSourcesRef.current.add(src);
      setStatus('speaking');

      src.onended = () => {
        activeSourcesRef.current.delete(src);
        if (activeSourcesRef.current.size === 0) {
          if (speakingTimerRef.current !== null) {
            window.clearTimeout(speakingTimerRef.current);
          }
          speakingTimerRef.current = window.setTimeout(() => {
            setStatus((prev) => (prev === 'speaking' ? 'connected' : prev));
          }, 220);
        }
      };
    } catch {
      // Ignore malformed audio frame
    }
  }, []);

  const handleToolAction = useCallback(
    async (name: string, args: Record<string, unknown>) => {
      if (name === 'navigate_workspace') {
        const sec = String(args.section || '').toLowerCase() as NavSection;
        if (VALID_SECTIONS.has(sec)) {
          onNavigateRef.current(sec);
          appendTranscript('system', `Opened ${sec}`);
        }
        return;
      }

      if (name === 'send_chat_message') {
        const prompt = String(args.prompt || '').trim();
        if (prompt) {
          onSendToChatRef.current(prompt);
          appendTranscript('system', `Sent to AI Chat: "${prompt}"`);
        }
        return;
      }

      if (name === 'create_creative_image') {
        const prompt = String(args.prompt || '').trim();
        const subType = typeof args.subType === 'string' ? args.subType : undefined;
        if (!prompt) return;
        onNavigateRef.current('creative');
        appendTranscript('system', `Generating image: "${prompt}"`);
        // Wait a tick if Creative Studio just mounted
        window.setTimeout(() => {
          void creativeBridgeRef.current?.createImage(prompt, subType);
        }, 120);
        return;
      }

      if (name === 'edit_creative_image') {
        const prompt = String(args.prompt || '').trim();
        const editMode = args.editMode === 'vector' ? 'vector' : 'photo';
        if (!prompt) return;
        onNavigateRef.current('creative');
        appendTranscript('system', `Editing image: "${prompt}"`);
        window.setTimeout(() => {
          void creativeBridgeRef.current?.editImage(prompt, editMode);
        }, 120);
        return;
      }

      if (name === 'create_creative_audio') {
        const text = String(args.text || '').trim();
        if (!text) return;
        onNavigateRef.current('creative');
        appendTranscript('system', `Generating voice audio...`);
        window.setTimeout(() => {
          void creativeBridgeRef.current?.createAudio(text);
        }, 120);
      }
    },
    [appendTranscript]
  );

  const sendImageToLive = useCallback((dataUrl: string, mimeType = 'image/jpeg') => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          image: dataUrl,
          mimeType,
        })
      );
    }
  }, []);

  const sendTextToLive = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || wsRef.current?.readyState !== WebSocket.OPEN) return;
      wsRef.current.send(JSON.stringify({ text: clean }));
      appendTranscript('user', clean);
    },
    [appendTranscript]
  );

  const startCall = useCallback(
    async (opts?: { context?: string; voice?: LiveVoiceName }) => {
      cleanupResources();
      const targetVoice = opts?.voice || voice;
      const targetCtx = opts?.context || activeSectionRef.current;
      setActiveContext(targetCtx);
      setVoiceState(targetVoice);
      setTranscripts([]);
      setError(null);
      setMuted(false);
      setIsOpen(true);
      setStatus('connecting');

      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Microphone access is not available in this browser.');
        setStatus('error');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) {
          throw new Error('Web Audio API is not supported.');
        }

        // Capture mic at browser's natural rate and downsample cleanly to 16kHz PCM
        const inputCtx = new AudioCtx();
        inputCtxRef.current = inputCtx;
        await inputCtx.resume().catch(() => {});

        // Separate 24kHz playback context for Gemini Live audio output
        const outputCtx = new AudioCtx({ sampleRate: 24000 });
        outputCtxRef.current = outputCtx;
        await outputCtx.resume().catch(() => {});
        nextStartTimeRef.current = outputCtx.currentTime;

        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const token = getAuthToken();
        const qs = new URLSearchParams({
          voice: targetVoice,
          context: targetCtx,
        });
        if (token) qs.set('token', token);
        const ws = new WebSocket(`${proto}//${window.location.host}/api/live?${qs.toString()}`);
        wsRef.current = ws;

        ws.onopen = () => {
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (ev) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const channel = ev.inputBuffer.getChannelData(0);

            // Compute simple RMS meter for orb animation
            let sum = 0;
            for (let i = 0; i < channel.length; i += 8) {
              sum += channel[i] * channel[i];
            }
            const rms = Math.sqrt(sum / (channel.length / 8));
            setMicLevel(mutedRef.current ? 0 : Math.min(100, Math.round(rms * 320)));

            if (mutedRef.current) return;
            const pcmBase64 = downsampleTo16kPcmBase64(channel, inputCtx.sampleRate);
            ws.send(JSON.stringify({ audio: pcmBase64 }));
          };

          source.connect(processor);
          processor.connect(inputCtx.destination);
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as {
              type: string;
              status?: string;
              data?: string;
              text?: string;
              message?: string;
              name?: string;
              args?: Record<string, unknown>;
            };

            if (msg.type === 'status' && msg.status === 'connected') {
              setStatus('connected');
              // If Creative Studio currently has an image ready, share a frame so Gemini Live can see it!
              const imgCtx = creativeBridgeRef.current?.getCurrentImagePreview?.();
              if (imgCtx?.dataUrl) {
                ws.send(
                  JSON.stringify({
                    image: imgCtx.dataUrl,
                    mimeType: imgCtx.mimeType,
                  })
                );
              }
            } else if (msg.type === 'audio' && msg.data) {
              playAudioChunk(msg.data);
            } else if (msg.type === 'interrupted') {
              stopPlaybackQueue();
              setStatus('connected');
            } else if (msg.type === 'input_transcript' && msg.text) {
              appendTranscript('user', msg.text);
            } else if (msg.type === 'output_transcript' && msg.text) {
              appendTranscript('assistant', msg.text);
            } else if (msg.type === 'tool_action' && msg.name) {
              void handleToolAction(msg.name, msg.args || {});
            } else if (msg.type === 'error') {
              setError(msg.message || 'Live voice call error.');
              setStatus('error');
            } else if (msg.type === 'status' && msg.status === 'closed') {
              setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
            }
          } catch {
            // Ignore malformed event
          }
        };

        ws.onerror = () => {
          setError('Unable to connect to Gemini Live voice service.');
          setStatus('error');
        };

        ws.onclose = (ev) => {
          if (ev.code === 1006 || ev.code === 1011) {
            setError((prev) => prev || ev.reason || 'Live call disconnected.');
            setStatus('error');
          }
        };
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission denied. Please allow microphone access to start a Live call.'
            : err instanceof Error
              ? err.message
              : 'Failed to start Live voice call.';
        setError(msg);
        setStatus('error');
      }
    },
    [appendTranscript, cleanupResources, handleToolAction, playAudioChunk, stopPlaybackQueue, voice]
  );

  // Keep server context informed when user switches tabs during an active call
  useEffect(() => {
    setActiveContext(activeSection);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'context_update',
          context: activeSection,
        })
      );
    }
  }, [activeSection]);

  useEffect(() => {
    return () => {
      cleanupResources();
    };
  }, [cleanupResources]);

  const toggleMute = useCallback(() => {
    setMuted((m) => !m);
  }, []);

  const setVoice = useCallback((next: LiveVoiceName) => {
    setVoiceState(next);
  }, []);

  const registerCreativeBridge = useCallback((bridge: CreativeLiveBridge | null) => {
    creativeBridgeRef.current = bridge;
  }, []);

  return (
    <LiveVoiceContext.Provider
      value={{
        status,
        isOpen,
        muted,
        voice,
        micLevel,
        transcripts,
        error,
        activeContext,
        startCall,
        endCall,
        toggleMute,
        setVoice,
        sendTextToLive,
        sendImageToLive,
        registerCreativeBridge,
      }}
    >
      {children}
    </LiveVoiceContext.Provider>
  );
}

export function useLiveVoice() {
  const ctx = useContext(LiveVoiceContext);
  if (!ctx) throw new Error('useLiveVoice must be used inside LiveVoiceProvider');
  return ctx;
}
