import { Download, Film, Image, Layers, Mic } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { StatusLabel } from '../components/common/StatusLabel';
import { api } from '../services/api';
import { CreativeJob } from '../types/rahbar';

const MODALITY_SUBTYPES: Record<'image' | 'video' | 'audio', string[]> = {
  image: [
    'Image Generation',
    'Image Editing',
    'Poster Design',
    'Thumbnail Design',
    'Background Removal',
    'Image Variations',
  ],
  video: [
    'Text to Video',
    'Image to Video',
    'Script to Video',
    'Shorts Generation',
    'Reels Generation',
    'Subtitle Generation',
    'Video Editing',
  ],
  audio: [
    'Text to Speech',
    'Speech to Text',
    'Audio Transcription',
    'Voiceover',
  ],
};

export function CreativeStudioView() {
  const [modality, setModality] = useState<'image' | 'video' | 'audio'>('image');
  const [subType, setSubType] = useState(MODALITY_SUBTYPES.image[0]);
  const [prompt, setPrompt] = useState('');
  const [jobs, setJobs] = useState<CreativeJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<CreativeJob | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    try {
      setError(null);
      const res = await api.getCreativeJobs();
      setJobs(res.jobs);
      if (!selectedJob && res.jobs.length > 0) {
        setSelectedJob(res.jobs[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load studio jobs.');
    }
  }, [selectedJob]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleModalityChange = (next: 'image' | 'video' | 'audio') => {
    setModality(next);
    setSubType(MODALITY_SUBTYPES[next][0]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await api.createCreativeJob({
        modality,
        subType,
        prompt: prompt.trim(),
      });
      setPrompt('');
      setSelectedJob(res.job);
      await loadJobs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create blueprint.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadBrief = (job: CreativeJob) => {
    const blob = new Blob([`# ${job.modality.toUpperCase()} - ${job.subType}\n\nPrompt: ${job.prompt}\n\n${job.generatedBrief}`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rahbar-${job.modality}-${job.id.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Studio Workspace Tabs */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Creative Studio
            </h2>
            <p className="text-xs text-slate-400">
              Generates production-ready creative blueprints and scripts via Gemini. Direct binary media synthesis requires a configured paid/external media provider.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-slate-800">
            {[
              { id: 'image' as const, label: 'Image', Icon: Image },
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

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <select
            value={subType}
            onChange={(e) => setSubType(e.target.value)}
            className="md:col-span-3 px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
          >
            {MODALITY_SUBTYPES[modality].map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`Describe your ${subType.toLowerCase()} concept...`}
            required
            className="md:col-span-7 px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />

          <button
            type="submit"
            disabled={generating || !prompt.trim()}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{generating ? 'Drafting...' : 'Create Blueprint'}</span>
          </button>
        </form>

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
          <div className="divide-y divide-slate-800/60 max-h-[540px] overflow-y-auto">
            {jobs.length === 0 ? (
              <div className="p-6 text-xs text-slate-400 text-center">
                No studio jobs created yet.
              </div>
            ) : (
              jobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => setSelectedJob(job)}
                  className={`w-full text-left p-3.5 transition-colors ${
                    selectedJob?.id === job.id ? 'bg-blue-600/10' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200 capitalize">
                      {job.modality} · {job.subType}
                    </span>
                    <StatusLabel status={job.status} />
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-1">{job.prompt}</p>
                </button>
              ))
            )}
          </div>
        </aside>

        <section className="lg:col-span-8 rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 min-h-[420px]">
          {!selectedJob ? (
            <div className="h-64 flex flex-col items-center justify-center text-xs text-slate-400">
              Select a Creative Studio item to view its production specification and status.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <div className="flex items-center gap-2.5 mb-1">
                    <span className="text-xs font-medium text-blue-400 uppercase">
                      {selectedJob.modality} · {selectedJob.subType}
                    </span>
                    <StatusLabel status={selectedJob.status} />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {selectedJob.prompt}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadBrief(selectedJob)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Blueprint</span>
                </button>
              </div>

              <div className="p-3 rounded-lg border border-amber-500/25 bg-amber-950/15 text-xs text-amber-200">
                Media Renderer Status: <strong>{selectedJob.providerRequired}</strong> is not enabled for direct binary rendering. Below is the complete AI production specification generated by Gemini.
              </div>

              <MarkdownRenderer content={selectedJob.generatedBrief} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
