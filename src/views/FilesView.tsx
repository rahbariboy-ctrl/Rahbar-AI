import { Download, Eye, FileText, Search, Trash2, Upload } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, fileToBase64, getAuthHeaders, notifyUnauthorized } from '../services/api';
import { MediaAsset } from '../types/rahbar';

export function FilesView() {
  const [files, setFiles] = useState<MediaAsset[]>([]);
  const [search, setSearch] = useState('');
  const [folder, setFolder] = useState('all');
  const [uploadFolder, setUploadFolder] = useState('documents');
  const [uploading, setUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState<MediaAsset | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    try {
      setError(null);
      const res = await api.getFiles({ q: search || undefined, folder });
      setFiles(res.files);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace files.');
    }
  }, [search, folder]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;

    if (!previewFile) {
      setPreviewUrl(null);
      setPreviewText(null);
      return;
    }

    (async () => {
      setPreviewLoading(true);
      setPreviewUrl(null);
      setPreviewText(null);
      try {
        const res = await fetch(`/api/workspace/files/${previewFile.id}/content`, {
          credentials: 'include',
          headers: getAuthHeaders(),
        });
        if (!res.ok) {
          if (res.status === 401) notifyUnauthorized();
          throw new Error('Failed to load file preview.');
        }
        const blob = await res.blob();
        if (!active) return;
        if (previewFile.mediaKind === 'document') {
          const text = await blob.text();
          if (active) setPreviewText(text.slice(0, 50000));
        } else {
          createdObjectUrl = URL.createObjectURL(blob);
          setPreviewUrl(createdObjectUrl);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to preview file.');
        }
      } finally {
        if (active) setPreviewLoading(false);
      }
    })();

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [previewFile]);

  const handleDownload = async (file: MediaAsset) => {
    try {
      setError(null);
      const res = await fetch(`/api/workspace/files/${file.id}/content`, {
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        if (res.status === 401) notifyUnauthorized();
        throw new Error('Failed to download file.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const base64Data = await fileToBase64(file);
      await api.uploadFile({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        folder: uploadFolder || 'root',
      });
      await loadFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search workspace files..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
            />
          </div>
          <select
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
          >
            <option value="all">All Folders</option>
            <option value="documents">documents</option>
            <option value="commands">commands</option>
            <option value="chat-attachments">chat-attachments</option>
            <option value="root">root</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={uploadFolder}
            onChange={(e) => setUploadFolder(e.target.value)}
            placeholder="Target folder"
            className="w-32 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
          />
          <input ref={fileRef} type="file" onChange={handleUpload} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-800/80 text-xs font-semibold text-slate-200">
            Workspace Files ({files.length})
          </div>
          <div className="divide-y divide-slate-800/70">
            {files.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No files uploaded yet. Upload PDFs, images, audio, or documents above.
              </div>
            ) : (
              files.map((f) => (
                <div
                  key={f.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/30"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100 truncate">
                        {f.fileName}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {f.folder} · {f.mediaKind} · {formatSize(f.sizeBytes)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewFile(f)}
                      className="p-1.5 rounded text-slate-400 hover:text-slate-100"
                      aria-label="Preview file"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(f)}
                      className="p-1.5 rounded text-slate-400 hover:text-slate-100"
                      aria-label="Download file"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteFile(f.id);
                          if (previewFile?.id === f.id) setPreviewFile(null);
                          await loadFiles();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Failed to delete file.');
                        }
                      }}
                      className="p-1.5 rounded text-slate-400 hover:text-rose-400"
                      aria-label="Delete file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 min-h-[340px]">
          <h3 className="font-display text-sm font-semibold text-slate-100 mb-3">
            File Preview
          </h3>
          {!previewFile ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Select a file to preview its contents.
            </div>
          ) : previewLoading ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              Loading preview...
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-xs text-slate-300 font-mono">
                {previewFile.fileName} ({previewFile.mimeType})
              </div>
              {previewFile.mediaKind === 'image' && previewUrl ? (
                <img
                  src={previewUrl}
                  alt={previewFile.fileName}
                  className="max-h-80 w-full object-contain rounded-lg border border-slate-800 bg-[#070B14]"
                />
              ) : previewFile.mediaKind === 'pdf' && previewUrl ? (
                <iframe
                  src={previewUrl}
                  title={previewFile.fileName}
                  className="w-full h-80 rounded-lg border border-slate-800 bg-white"
                />
              ) : previewText !== null ? (
                <pre className="w-full max-h-80 overflow-auto p-3 rounded-lg border border-slate-800 bg-[#070B14] text-xs font-mono text-slate-200 whitespace-pre-wrap">
                  {previewText}
                </pre>
              ) : previewUrl ? (
                <iframe
                  src={previewUrl}
                  title={previewFile.fileName}
                  className="w-full h-72 rounded-lg border border-slate-800 bg-[#070B14]"
                />
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
