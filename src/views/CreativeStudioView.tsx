import {
  Check,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Mic,
  MicOff,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { StatusLabel } from '../components/common/StatusLabel';
import { LiveVoiceButton } from '../components/live/LiveVoiceButton';
import { useLiveVoice } from '../context/LiveVoiceContext';
import { api, fileToBase64, getAuthHeaders } from '../services/api';
import { CreativeJob } from '../types/rahbar';
import { renderEditedImageToPngDataUrl } from '../utils/canvasImageEditor';

const MODALITY_SUBTYPES: Record<'image' | 'video' | 'audio', string[]> = {
  image: [
    'Image Generation',
    'Poster Design',
    'Thumbnail Design',
    'Icon & Logo',
    'Concept Art',
    'Image Variations',
  ],
  video: [
    'Script to Video',
    'Shorts Generation',
    'Reels Generation',
    'Text to Video',
    'Image to Video',
    'Subtitle Generation',
  ],
  audio: ['Text to Speech', 'Voiceover', 'Audio Transcription', 'Speech to Text'],
};

const TTS_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const;
type TtsVoice = (typeof TTS_VOICES)[number];

export function CreativeStudioView() {
  const {
    startCall,
    isOpen: liveOpen,
    status: liveStatus,
    registerCreativeBridge,
    sendImageToLive,
  } = useLiveVoice();

  const [modality, setModality] = useState<'image' | 'video' | 'audio'>('image');
  const [imageAction, setImageAction] = useState<'generate' | 'edit'>('generate');
  const [editMode, setEditMode] = useState<'photo' | 'vector'>('photo');
  const [subType, setSubType] = useState(MODALITY_SUBTYPES.image[0]);
  const [voice, setVoice] = useState<TtsVoice>('Kore');
  const [prompt, setPrompt] = useState('');

  // Upload source image state for Edit Image mode
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [uploadMimeType, setUploadMimeType] = useState<string>('');
  const [uploadFileName, setUploadFileName] = useState<string>('');

  const [jobs, setJobs] = useState<CreativeJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<CreativeJob | null>(null);

  const [mediaBlobUrl, setMediaBlobUrl] = useState<string | null>(null);
  const [sourceBlobUrl, setSourceBlobUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'svg' | 'png' | 'wav' | null>(null);
  const [previewCompare, setPreviewCompare] = useState<'after' | 'before'>('after');

  const [loadingMedia, setLoadingMedia] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<unknown>(null);

  // Refs so Gemini Live tool callbacks always see freshest state
  const uploadStateRef = useRef({
    dataUrl: uploadPreviewUrl,
    mimeType: uploadMimeType,
    fileName: uploadFileName,
  });
  uploadStateRef.current = {
    dataUrl: uploadPreviewUrl,
    mimeType: uploadMimeType,
    fileName: uploadFileName,
  };
  const selectedJobRef = useRef<CreativeJob | null>(selectedJob);
  selectedJobRef.current = selectedJob;
  const mediaBlobUrlRef = useRef<string | null>(mediaBlobUrl);
  mediaBlobUrlRef.current = mediaBlobUrl;

  const loadJobs = useCallback(async () => {
    try {
      const res = await api.getCreativeJobs();
      setJobs(res.jobs);
      setSelectedJob((prev) => {
        if (!prev) return res.jobs[0] || null;
        return res.jobs.find((j) => j.id === prev.id) || res.jobs[0] || null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load studio jobs.');
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  // Reset compare tab when changing selected job
  useEffect(() => {
    setPreviewCompare('after');
  }, [selectedJob?.id]);

  // Load authenticated output media asset (SVG / PNG / WAV) + optional original source
  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    if (!selectedJob?.outputUrl) {
      setMediaBlobUrl(null);
      setSourceBlobUrl(null);
      setMediaKind(null);
      return;
    }

    const expectedKind: 'svg' | 'png' | 'wav' = selectedJob.outputUrl.includes('type=wav')
      ? 'wav'
      : selectedJob.outputUrl.includes('type=png') || selectedJob.editMode === 'photo'
        ? 'png'
        : 'svg';

    setLoadingMedia(true);
    setMediaBlobUrl(null);
    setSourceBlobUrl(null);
    setMediaKind(expectedKind);

    const fetchAsBlobUrl = async (url: string) => {
      const res = await fetch(url, {
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error('Media asset could not be loaded.');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      createdUrls.push(objUrl);
      return objUrl;
    };

    const loadTask = async () => {
      try {
        const primaryUrl = await fetchAsBlobUrl(selectedJob.outputUrl!);
        if (!active) return;
        setMediaBlobUrl(primaryUrl);

        if (selectedJob.sourceUrl) {
          try {
            const origUrl = await fetchAsBlobUrl(selectedJob.sourceUrl);
            if (!active) return;
            setSourceBlobUrl(origUrl);
          } catch {
            // Optional before preview
          }
        }
      } catch {
        if (!active) return;
        setMediaBlobUrl(null);
        setMediaKind(null);
      } finally {
        if (active) setLoadingMedia(false);
      }
    };

    void loadTask();

    return () => {
      active = false;
      for (const u of createdUrls) URL.revokeObjectURL(u);
    };
  }, [selectedJob?.id, selectedJob?.outputUrl, selectedJob?.sourceUrl, selectedJob?.editMode]);

  const blobUrlToDataUrl = useCallback(async (url: string): Promise<{ dataUrl: string; mimeType: string }> => {
    const res = await fetch(
      url,
      url.startsWith('blob:') || url.startsWith('data:')
        ? undefined
        : { credentials: 'include', headers: getAuthHeaders() }
    );
    if (!res.ok) throw new Error('Failed to load source image for editing.');
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image data.'));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, mimeType: blob.type || 'image/png' };
  }, []);

  const executePhotoEditPipeline = useCallback(
    async (params: {
      sourceBase64: string;
      mimeType: string;
      fileName: string;
      prompt: string;
      mode: 'photo' | 'vector';
    }) => {
      setGenerating(true);
      setError(null);
      setStatusNotice(null);
      try {
        const res = await api.editCreativeImage({
          sourceBase64: params.sourceBase64,
          mimeType: params.mimeType,
          fileName: params.fileName,
          prompt: params.prompt,
          editMode: params.mode,
        });

        let finalJob = res.job;

        // For Photo Edit mode, render high-res edited PNG on Canvas & persist to server
        if (params.mode === 'photo' && res.job.editPlan) {
          const renderedPng = await renderEditedImageToPngDataUrl(
            params.sourceBase64,
            res.job.editPlan
          );
          const saved = await api.saveEditedCreativePng(res.job.id, renderedPng);
          finalJob = saved.job;
        }

        setPrompt('');
        setJobs((prev) => [finalJob, ...prev.filter((j) => j.id !== finalJob.id)]);
        setSelectedJob(finalJob);
        setPreviewCompare('after');
        setStatusNotice(
          params.mode === 'photo'
            ? 'Image edited and saved. Toggle Before / After to compare.'
            : 'Image restyled as vector SVG and saved.'
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Image editing failed.');
      } finally {
        setGenerating(false);
      }
    },
    []
  );

  // Register live voice bridge so Gemini Live can create or edit images by voice
  useEffect(() => {
    registerCreativeBridge({
      createImage: async (spokenPrompt: string, spokenSubType?: string) => {
        setModality('image');
        setImageAction('generate');
        const targetSub = spokenSubType && MODALITY_SUBTYPES.image.includes(spokenSubType)
          ? spokenSubType
          : 'Image Generation';
        setSubType(targetSub);
        setGenerating(true);
        setError(null);
        setStatusNotice(`Creating image from voice: "${spokenPrompt}"`);
        try {
          const res = await api.createCreativeJob({
            modality: 'image',
            subType: targetSub,
            prompt: spokenPrompt,
          });
          setJobs((prev) => [res.job, ...prev]);
          setSelectedJob(res.job);
          setStatusNotice('Image created from your voice request.');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice image generation failed.');
        } finally {
          setGenerating(false);
        }
      },
      editImage: async (spokenPrompt: string, mode?: 'photo' | 'vector') => {
        setModality('image');
        setImageAction('edit');
        const targetMode = mode === 'vector' ? 'vector' : 'photo';
        setEditMode(targetMode);

        // Prefer uploaded image; fallback to currently previewed image in Creative Studio
        let srcDataUrl = uploadStateRef.current.dataUrl;
        let srcMime = uploadStateRef.current.mimeType;
        let srcName = uploadStateRef.current.fileName || 'studio-image.png';

        if (!srcDataUrl && mediaBlobUrlRef.current && selectedJobRef.current?.modality === 'image') {
          try {
            const loaded = await blobUrlToDataUrl(mediaBlobUrlRef.current);
            srcDataUrl = loaded.dataUrl;
            srcMime = loaded.mimeType;
            srcName = `edit-${selectedJobRef.current.id.slice(0, 8)}.png`;
            setUploadPreviewUrl(srcDataUrl);
            setUploadMimeType(srcMime);
            setUploadFileName(srcName);
          } catch {
            // handled below
          }
        }

        if (!srcDataUrl) {
          setError('Please upload or select an image first to edit it by voice.');
          return;
        }

        await executePhotoEditPipeline({
          sourceBase64: srcDataUrl,
          mimeType: srcMime || 'image/png',
          fileName: srcName,
          prompt: spokenPrompt,
          mode: targetMode,
        });
      },
      createAudio: async (text: string) => {
        setModality('audio');
        setSubType('Text to Speech');
        setGenerating(true);
        setError(null);
        try {
          const res = await api.createCreativeJob({
            modality: 'audio',
            subType: 'Text to Speech',
            prompt: text,
            voice,
          });
          setJobs((prev) => [res.job, ...prev]);
          setSelectedJob(res.job);
          setStatusNotice('Speech audio created from your voice request.');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice audio generation failed.');
        } finally {
          setGenerating(false);
        }
      },
      getCurrentImagePreview: () => {
        if (uploadStateRef.current.dataUrl && uploadStateRef.current.mimeType !== 'image/svg+xml') {
          return {
            dataUrl: uploadStateRef.current.dataUrl,
            mimeType: uploadStateRef.current.mimeType || 'image/jpeg',
          };
        }
        return null;
      },
    });
    return () => registerCreativeBridge(null);
  }, [blobUrlToDataUrl, executePhotoEditPipeline, registerCreativeBridge, voice]);

  const handleModalityChange = (next: 'image' | 'video' | 'audio') => {
    setModality(next);
    setSubType(MODALITY_SUBTYPES[next][0]);
    setError(null);
  };

  const handleImageFileSelected = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP, or SVG).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Image must be 10MB or smaller.');
      return;
    }
    try {
      setError(null);
      const dataUrl = await fileToBase64(file);
      setUploadPreviewUrl(dataUrl);
      setUploadMimeType(file.type || 'image/png');
      setUploadFileName(file.name);
      setModality('image');
      setImageAction('edit');
      // If a Gemini Live call is active, immediately let Gemini see the newly uploaded photo!
      if (file.type !== 'image/svg+xml' && liveOpen && (liveStatus === 'connected' || liveStatus === 'speaking')) {
        sendImageToLive(dataUrl, file.type);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load image file.');
    }
  };

  const handleLoadJobIntoEditor = async (job: CreativeJob) => {
    if (!mediaBlobUrl || job.id !== selectedJob?.id) return;
    try {
      setError(null);
      const { dataUrl, mimeType } = await blobUrlToDataUrl(mediaBlobUrl);
      setUploadPreviewUrl(dataUrl);
      setUploadMimeType(mimeType);
      setUploadFileName(`creative-${job.id.slice(0, 8)}.${mimeType.includes('svg') ? 'svg' : 'png'}`);
      setModality('image');
      setImageAction('edit');
      setEditMode('photo');
      setStatusNotice('Image loaded into editor. Type or speak your edit prompt above.');
      if (mimeType !== 'image/svg+xml' && liveOpen && (liveStatus === 'connected' || liveStatus === 'speaking')) {
        sendImageToLive(dataUrl, mimeType);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image into editor.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    if (modality === 'image' && imageAction === 'edit') {
      if (!uploadPreviewUrl) {
        setError('Please upload an image first to edit it.');
        return;
      }
      await executePhotoEditPipeline({
        sourceBase64: uploadPreviewUrl,
        mimeType: uploadMimeType || 'image/png',
        fileName: uploadFileName || 'uploaded-image.png',
        prompt: prompt.trim(),
        mode: editMode,
      });
      return;
    }

    setGenerating(true);
    setError(null);
    setStatusNotice(null);
    try {
      const res = await api.createCreativeJob({
        modality,
        subType,
        prompt: prompt.trim(),
        voice: modality === 'audio' ? voice : undefined,
      });
      setPrompt('');
      setJobs((prev) => [res.job, ...prev]);
      setSelectedJob(res.job);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async (job: CreativeJob) => {
    setRegeneratingId(job.id);
    setError(null);
    setStatusNotice(null);
    try {
      if (job.sourceUrl && job.editMode) {
        const { dataUrl, mimeType } = await blobUrlToDataUrl(sourceBlobUrl || job.sourceUrl);
        await executePhotoEditPipeline({
          sourceBase64: dataUrl,
          mimeType,
          fileName: `edit-${job.id.slice(0, 8)}`,
          prompt: job.prompt,
          mode: job.editMode,
        });
        return;
      }
      const res = await api.regenerateCreativeJob(job.id, {
        voice: job.modality === 'audio' ? voice : undefined,
      });
      setJobs((prev) => prev.map((j) => (j.id === res.job.id ? res.job : j)));
      setSelectedJob({ ...res.job });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate item.');
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    setDeletingId(jobId);
    setError(null);
    setStatusNotice(null);
    try {
      const res = await api.deleteCreativeJob(jobId);
      setJobs((prev) => {
        const next = prev.filter((j) => j.id !== jobId);
        setSelectedJob((curr) => (curr?.id === jobId ? next[0] || null : curr));
        return next;
      });
      setConfirmDeleteId(null);

      if (res.supabaseConfigured && res.supabaseDeleted) {
        setStatusNotice('Deleted from app and Supabase automatically.');
      } else if (res.supabaseConfigured && !res.supabaseDeleted) {
        setStatusNotice(`Deleted locally. Supabase sync warning: ${res.supabaseError || 'check connection'}`);
      } else {
        setStatusNotice('Item deleted from Creative Studio.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item.');
    } finally {
      setDeletingId(null);
    }
  };

  const toggleDictation = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setError('Voice dictation is not supported in this browser. Try Live Voice Call instead.');
      return;
    }
    if (dictating && recognitionRef.current) {
      (recognitionRef.current as { stop: () => void }).stop();
      setDictating(false);
      return;
    }
    const rec = new SpeechCtor();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript || '';
      if (text) setPrompt((prev) => (prev ? `${prev} ${text}` : text));
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    recognitionRef.current = rec;
    setDictating(true);
    rec.start();
  };

  const handleDownloadBrief = (job: CreativeJob) => {
    const blob = new Blob(
      [
        `# ${job.modality.toUpperCase()} - ${job.subType}\n\nPrompt: ${job.prompt}\n\n${job.generatedBrief}`,
      ],
      { type: 'text/markdown;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rahbar-${job.modality}-${job.id.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAsset = (ext: 'svg' | 'png' | 'wav') => {
    if (!mediaBlobUrl || !selectedJob) return;
    const a = document.createElement('a');
    a.href = mediaBlobUrl;
    a.download = `rahbar-${selectedJob.id.slice(0, 8)}.${ext}`;
    a.click();
  };

  const handleExportSvgToPng = async () => {
    if (!mediaBlobUrl || !selectedJob || mediaKind !== 'svg') return;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load SVG for PNG export.'));
        img.src = mediaBlobUrl;
      });
      const targetW = img.naturalWidth > 0 ? Math.max(1024, img.naturalWidth) : 1024;
      const aspect =
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? img.naturalHeight / img.naturalWidth
          : 1;
      const targetH = Math.round(targetW * aspect);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `rahbar-${selectedJob.id.slice(0, 8)}.png`;
      a.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PNG export failed.');
    }
  };

  const showVoicePicker =
    modality === 'audio' && /text to speech|voiceover/i.test(subType);

  const isEditModeActive = modality === 'image' && imageAction === 'edit';
  const isLiveActive = liveOpen && (liveStatus === 'connected' || liveStatus === 'speaking' || liveStatus === 'connecting');

  const primaryButtonLabel = generating
    ? isEditModeActive
      ? 'Editing...'
      : modality === 'image'
        ? 'Rendering...'
        : modality === 'audio' && showVoicePicker
          ? 'Synthesizing...'
          : 'Creating...'
    : isEditModeActive
      ? 'Apply Edit'
      : modality === 'image'
        ? 'Generate Image'
        : modality === 'audio' && showVoicePicker
          ? 'Generate Audio'
          : 'Generate Script';

  const displayedImageUrl =
    previewCompare === 'before' && sourceBlobUrl ? sourceBlobUrl : mediaBlobUrl;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Studio Workspace Controls */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Creative Studio
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Generate vector illustrations, upload &amp; edit your own photos with prompts or Live voice, and synthesize playable WAV speech.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <LiveVoiceButton
              size="sm"
              label="Talk Live"
              active={isLiveActive}
              onClick={() => void startCall({ context: 'creative' })}
              title="Talk live to create or edit images by voice"
            />
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-slate-800">
              {[
                { id: 'image' as const, label: 'Image', Icon: ImageIcon },
                { id: 'video' as const, label: 'Video', Icon: Film },
                { id: 'audio' as const, label: 'Audio', Icon: Mic },
              ].map((tab) => {
                const Icon = tab.Icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleModalityChange(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      modality === tab.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Image Sub-mode Switch: Generate vs Upload & Edit */}
        {modality === 'image' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-slate-800">
              <button
                type="button"
                onClick={() => setImageAction('generate')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  imageAction === 'generate'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Generate New</span>
              </button>
              <button
                type="button"
                onClick={() => setImageAction('edit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  imageAction === 'edit'
                    ? 'bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Upload &amp; Edit</span>
              </button>
            </div>

            {imageAction === 'edit' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Edit style:</span>
                <select
                  aria-label="Image edit style"
                  value={editMode}
                  onChange={(e) => setEditMode(e.target.value as 'photo' | 'vector')}
                  className="pl-3 pr-8 py-1.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
                >
                  <option value="photo">Photo Edit (Keep Original Photo)</option>
                  <option value="vector">Vector Restyle (Redraw as SVG)</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* Image Upload Dropzone when in Edit Mode */}
        {isEditModeActive && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleImageFileSelected(e.dataTransfer.files?.[0]);
            }}
            className="rounded-xl border border-dashed border-slate-700 bg-[#070B14]/80 p-4 flex flex-wrap items-center justify-between gap-4"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                void handleImageFileSelected(e.target.files?.[0]);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />

            {uploadPreviewUrl ? (
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={uploadPreviewUrl}
                  alt={uploadFileName || 'Uploaded image'}
                  className="w-16 h-16 rounded-lg object-cover border border-slate-700 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100 truncate">
                    {uploadFileName || 'Uploaded Image'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Ready to edit — describe changes below or tap Talk Live and speak.
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <div className="w-10 h-10 rounded-lg bg-slate-800/80 flex items-center justify-center text-blue-400 shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-medium text-slate-200">
                    Upload an image to edit
                  </div>
                  <div className="text-[11px] text-slate-500">
                    PNG, JPG, WebP, or SVG (max 10MB). Drag &amp; drop or browse.
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadPreviewUrl ? 'Change Image' : 'Upload Image'}</span>
              </button>
              {uploadPreviewUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setUploadPreviewUrl(null);
                    setUploadFileName('');
                    setUploadMimeType('');
                  }}
                  aria-label="Clear uploaded image"
                  className="p-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-400 hover:text-slate-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Prompt Bar */}
        <form onSubmit={handleSubmit} className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          {!isEditModeActive && (
            <select
              aria-label="Creative format"
              value={subType}
              onChange={(e) => setSubType(e.target.value)}
              className="md:w-48 px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 shrink-0"
            >
              {MODALITY_SUBTYPES[modality].map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}

          {showVoicePicker && (
            <select
              aria-label="TTS voice"
              value={voice}
              onChange={(e) => setVoice(e.target.value as TtsVoice)}
              className="md:w-36 px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 shrink-0"
            >
              {TTS_VOICES.map((v) => (
                <option key={v} value={v}>
                  Voice: {v}
                </option>
              ))}
            </select>
          )}

          <div className="flex-1 flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#070B14] border border-slate-800 focus-within:border-blue-500">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                isEditModeActive
                  ? 'Describe edits (e.g., Warm sunset tone, black & white, crop 1:1, add text "Welcome")...'
                  : modality === 'image'
                    ? 'Describe the image you want to create (e.g., A lush green oak tree at sunset)...'
                    : showVoicePicker
                      ? 'Enter the text to speak aloud...'
                      : `Describe your ${subType.toLowerCase()} concept...`
              }
              required
              className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={toggleDictation}
              aria-label={dictating ? 'Stop dictation' : 'Dictate prompt'}
              title={dictating ? 'Stop dictation' : 'Speak prompt'}
              className={`p-1.5 rounded-md transition-colors shrink-0 ${
                dictating
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={generating || !prompt.trim() || (isEditModeActive && !uploadPreviewUrl)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            {isEditModeActive ? <Wand2 className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
            <span>{primaryButtonLabel}</span>
          </button>
        </form>

        {statusNotice && (
          <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-950/25 text-xs text-emerald-200 flex items-center justify-between gap-2">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-emerald-300/70 hover:text-emerald-200"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
            {error}
          </div>
        )}
      </section>

      {/* Studio History & Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 text-xs font-semibold text-slate-200">
            Generation History ({jobs.length})
          </div>
          <div className="divide-y divide-slate-800/60 max-h-[580px] overflow-y-auto">
            {jobs.length === 0 ? (
              <div className="p-6 text-xs text-slate-400 text-center">
                No studio items created yet.
              </div>
            ) : (
              jobs.map((job) => {
                const isSelected = selectedJob?.id === job.id;
                const isConfirming = confirmDeleteId === job.id;
                return (
                  <div
                    key={job.id}
                    className={`p-3.5 transition-colors ${
                      isSelected ? 'bg-blue-600/10' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedJob(job)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-200 capitalize truncate">
                            {job.modality} · {job.subType}
                          </span>
                          <StatusLabel status={job.status} />
                        </div>
                        <p className="text-xs text-slate-400 truncate mt-1">{job.prompt}</p>
                      </button>

                      {isConfirming ? (
                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          <button
                            type="button"
                            disabled={deletingId === job.id}
                            onClick={() => void handleDeleteJob(job.id)}
                            aria-label="Confirm delete"
                            className="p-1 rounded bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label="Cancel delete"
                            className="p-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(job.id)}
                          aria-label={`Delete ${job.prompt}`}
                          title="Delete item (syncs to Supabase)"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 shrink-0 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        <section className="lg:col-span-8 rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 min-h-[420px]">
          {!selectedJob ? (
            <div className="h-64 flex flex-col items-center justify-center text-xs text-slate-400">
              Select a Creative Studio item to preview, edit, download, or delete.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5 mb-1">
                    <span className="text-xs font-medium text-blue-400 uppercase">
                      {selectedJob.modality} · {selectedJob.subType}
                    </span>
                    <StatusLabel status={selectedJob.status} />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-100 break-words">
                    {selectedJob.prompt}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {mediaBlobUrl && (mediaKind === 'svg' || mediaKind === 'png') && (
                    <button
                      type="button"
                      onClick={() => void handleLoadJobIntoEditor(selectedJob)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-xs font-medium text-blue-200 whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleRegenerate(selectedJob)}
                    disabled={regeneratingId === selectedJob.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        regeneratingId === selectedJob.id ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {regeneratingId === selectedJob.id ? 'Updating...' : 'Regenerate'}
                    </span>
                  </button>

                  {mediaBlobUrl && mediaKind === 'svg' && (
                    <>
                      <button
                        type="button"
                        onClick={handleExportSvgToPng}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PNG</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadAsset('svg')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>SVG</span>
                      </button>
                    </>
                  )}

                  {mediaBlobUrl && mediaKind === 'png' && (
                    <button
                      type="button"
                      onClick={() => handleDownloadAsset('png')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PNG</span>
                    </button>
                  )}

                  {mediaBlobUrl && mediaKind === 'wav' && (
                    <button
                      type="button"
                      onClick={() => handleDownloadAsset('wav')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download WAV</span>
                    </button>
                  )}

                  {!mediaBlobUrl && (
                    <button
                      type="button"
                      onClick={() => handleDownloadBrief(selectedJob)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}

                  {confirmDeleteId === selectedJob.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === selectedJob.id}
                        onClick={() => void handleDeleteJob(selectedJob.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium disabled:opacity-50"
                      >
                        {deletingId === selectedJob.id ? 'Deleting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedJob.id)}
                      aria-label="Delete selected item"
                      title="Delete from app and Supabase"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-950/40 text-xs text-rose-300 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Legacy configuration_required item helper */}
              {selectedJob.status === 'configuration_required' && (
                <div className="p-3.5 rounded-lg border border-blue-500/30 bg-blue-950/25 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-200">
                  <span>
                    This older item was saved as a blueprint only. Click{' '}
                    <strong>Regenerate</strong> to render it directly now.
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRegenerate(selectedJob)}
                    disabled={regeneratingId === selectedJob.id}
                    className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium whitespace-nowrap"
                  >
                    Render Now
                  </button>
                </div>
              )}

              {/* Preview Area */}
              {loadingMedia && (
                <div className="h-64 rounded-xl border border-slate-800 bg-[#070B14] flex items-center justify-center text-xs text-slate-400">
                  Loading rendered preview...
                </div>
              )}

              {!loadingMedia && displayedImageUrl && (mediaKind === 'svg' || mediaKind === 'png') && (
                <div className="rounded-xl border border-slate-800 bg-[#070B14] p-4 space-y-3">
                  {sourceBlobUrl && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        {previewCompare === 'before' ? 'Original Uploaded Image' : 'Edited Result'}
                      </span>
                      <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0B1222] border border-slate-800 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPreviewCompare('before')}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                            previewCompare === 'before'
                              ? 'bg-slate-700 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Before
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewCompare('after')}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                            previewCompare === 'after'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          After
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-center">
                    <img
                      src={displayedImageUrl}
                      alt={selectedJob.prompt}
                      className="max-h-[420px] w-auto rounded-lg object-contain"
                    />
                  </div>
                </div>
              )}

              {/* Live WAV Audio Player */}
              {!loadingMedia && mediaBlobUrl && mediaKind === 'wav' && (
                <div className="rounded-xl border border-slate-800 bg-[#070B14] p-5 space-y-3">
                  <div className="text-xs font-medium text-slate-300">
                    Generated Speech Audio Preview
                  </div>
                  <audio
                    controls
                    src={mediaBlobUrl}
                    className="w-full"
                    aria-label="Generated audio preview"
                  />
                </div>
              )}

              <MarkdownRenderer content={selectedJob.generatedBrief} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
