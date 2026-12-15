import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Music,
  Play,
  Subtitles,
  Trash2,
  Upload,
} from "lucide-react";
import { apiFetch, formatBytes, formatDuration, resolveApiUrl } from "../lib/api";
import type { BackendHealth, EditSettings, MediaFileItem, RenderResult } from "../types";

interface EditViewProps {
  mediaFiles: MediaFileItem[];
  onRefreshMedia: () => Promise<void>;
  settings: EditSettings;
  setSettings: React.Dispatch<React.SetStateAction<EditSettings>>;
  health: BackendHealth | null;
  backendBase: string;
}

export function EditView({
  mediaFiles,
  onRefreshMedia,
  settings,
  setSettings,
  health,
  backendBase,
}: EditViewProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState("");
  const [renderResult, setRenderResult] = useState<RenderResult | null>(null);
  const [previewMedia, setPreviewMedia] = useState<MediaFileItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const videos = mediaFiles.filter((f) => f.kind === "video");
  const audios = mediaFiles.filter((f) => f.kind === "audio");
  const subtitles = mediaFiles.filter((f) => f.kind === "subtitle");

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;

    setUploading(true);
    setUploadError("");
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        const uploaded = await apiFetch<MediaFileItem>(
          "/api/upload",
          { method: "POST", body: formData },
          backendBase
        );
        if (uploaded.kind === "video") {
          setSettings((prev) => ({
            ...prev,
            clips: prev.clips.includes(uploaded.id) ? prev.clips : [...prev.clips, uploaded.id],
          }));
        } else if (uploaded.kind === "audio") {
          setSettings((prev) => ({ ...prev, audioId: uploaded.id }));
        } else if (uploaded.kind === "subtitle") {
          setSettings((prev) => ({ ...prev, subtitlesId: uploaded.id }));
        }
      }
      await onRefreshMedia();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMedia = async (id: string) => {
    try {
      await apiFetch(`/api/media/${encodeURIComponent(id)}`, { method: "DELETE" }, backendBase);
      setSettings((prev) => ({
        ...prev,
        clips: prev.clips.filter((c) => c !== id),
        audioId: prev.audioId === id ? "" : prev.audioId,
        subtitlesId: prev.subtitlesId === id ? "" : prev.subtitlesId,
      }));
      if (previewMedia?.id === id) setPreviewMedia(null);
      await onRefreshMedia();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const toggleClip = (id: string) => {
    setSettings((prev) => ({
      ...prev,
      clips: prev.clips.includes(id)
        ? prev.clips.filter((c) => c !== id)
        : [...prev.clips, id],
    }));
  };

  const handleRender = async () => {
    if (settings.clips.length === 0) {
      setRenderError("Upload and select at least one video clip first.");
      return;
    }
    if (settings.burnSubtitles && !settings.subtitlesId) {
      setRenderError("Choose an SRT subtitle file before enabling subtitle burn-in.");
      return;
    }

    setRendering(true);
    setRenderError("");
    setRenderResult(null);

    try {
      const payload = {
        files: settings.clips,
        start: Number(settings.start || 0),
        end: settings.end.trim() === "" ? null : Number(settings.end),
        aspect: settings.aspect,
        resolution: settings.resolution,
        audioId: settings.audioId || null,
        subtitlesId: settings.subtitlesId || null,
        burnSubtitles: settings.burnSubtitles,
        musicVolume: settings.musicVolume / 100,
        outputName: settings.outputName || "my-video",
      };

      const data = await apiFetch<RenderResult>(
        "/api/render",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        backendBase
      );
      setRenderResult(data);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : "Rendering failed.");
    } finally {
      setRendering(false);
    }
  };

  const ffmpegReady = health?.ffmpegAvailable ?? false;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-amber-400 tracking-wide">FFmpeg Timeline & Export</p>
          <h1 className="text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
            Combine clips, mix soundtrack, and render MP4.
          </h1>
          <p className="text-sm text-slate-400">
            Real server-side FFmpeg pipeline connected to your Express backend at <span className="font-mono text-slate-300">/api/render</span>.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {ffmpegReady ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              FFmpeg ready · Max {health?.maxUploadMb || 150} MB/file
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
              <AlertCircle className="w-4 h-4" />
              FFmpeg status pending — check Deploy Guide
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Media Library */}
        <section className="lg:col-span-5 bg-[#12151E] border border-white/10 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">01. Media Library</h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {mediaFiles.length} uploaded file{mediaFiles.length === 1 ? "" : "s"}
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="video/*,audio/*,.srt"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {uploading ? "Uploading…" : "Upload Media"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-6 px-4 border border-dashed border-white/15 hover:border-amber-500/50 bg-[#0B0D12] rounded-lg text-center transition-colors"
          >
            <p className="text-sm font-medium text-slate-200">Select video, audio, or SRT files</p>
            <p className="text-xs text-slate-500 mt-1">
              MP4, MOV, MKV, WEBM · MP3, WAV, M4A · SRT subtitles
            </p>
          </button>

          {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}

          {mediaFiles.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border-t border-white/10">
              No media uploaded yet. Upload your first video clip to unlock clip assembly and MP4 export.
            </div>
          ) : (
            <div className="divide-y divide-white/10 border-t border-white/10 max-h-[360px] overflow-y-auto">
              {mediaFiles.map((file) => {
                const isSelectedClip = settings.clips.includes(file.id);
                return (
                  <div
                    key={file.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {file.kind === "video" ? (
                          <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        ) : file.kind === "audio" ? (
                          <Music className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        ) : (
                          <Subtitles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewMedia(file)}
                          className="text-sm font-medium text-slate-100 hover:text-amber-300 truncate text-left"
                        >
                          {file.name}
                        </button>
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 tabular-nums">
                        <span className="capitalize">{file.kind}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(file.size)}</span>
                        {file.metadata?.duration ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatDuration(file.metadata.duration)}</span>
                          </>
                        ) : null}
                        {file.metadata?.width && file.metadata?.height ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {file.metadata.width}×{file.metadata.height}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {file.kind === "video" && (
                        <button
                          type="button"
                          onClick={() => toggleClip(file.id)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                            isSelectedClip
                              ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                              : "bg-[#181C28] border-white/10 text-slate-300 hover:text-white"
                          }`}
                        >
                          {isSelectedClip ? `Clip #${settings.clips.indexOf(file.id) + 1}` : "Include"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteMedia(file.id)}
                        aria-label={`Remove ${file.name}`}
                        className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {previewMedia && previewMedia.kind !== "subtitle" && (
            <div className="pt-4 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="truncate">Preview: {previewMedia.name}</span>
                <button
                  type="button"
                  onClick={() => setPreviewMedia(null)}
                  className="text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              {previewMedia.kind === "video" ? (
                <video
                  controls
                  src={resolveApiUrl(previewMedia.url, backendBase)}
                  className="w-full max-h-52 rounded-lg bg-black border border-white/10"
                />
              ) : (
                <audio
                  controls
                  src={resolveApiUrl(previewMedia.url, backendBase)}
                  className="w-full"
                />
              )}
            </div>
          )}
        </section>

        {/* Right: Timeline & Render Export */}
        <section className="lg:col-span-7 bg-[#12151E] border border-white/10 rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-white">02. Render Settings</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Selected clips ({settings.clips.length}) are normalized, joined in order, and exported as H.264 MP4.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Aspect Ratio</label>
              <select
                value={settings.aspect}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    aspect: e.target.value as EditSettings["aspect"],
                  }))
                }
                className="w-full bg-[#0B0D12] text-sm text-slate-100 border border-white/10 rounded-lg px-3 py-2.5 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="9:16">9:16 — Reels / Shorts</option>
                <option value="16:9">16:9 — YouTube Landscape</option>
                <option value="1:1">1:1 — Square Feed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Resolution</label>
              <select
                value={settings.resolution}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    resolution: e.target.value as EditSettings["resolution"],
                  }))
                }
                className="w-full bg-[#0B0D12] text-sm text-slate-100 border border-white/10 rounded-lg px-3 py-2.5 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="720">720p — Faster Export</option>
                <option value="1080">1080p — Full HD</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Trim Start (seconds, single clip)
              </label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={settings.start}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, start: Number(e.target.value || 0) }))
                }
                className="w-full bg-[#0B0D12] text-sm font-mono tabular-nums text-slate-100 border border-white/10 rounded-lg px-3 py-2.5 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Trim End (blank = full length)
              </label>
              <input
                type="number"
                min={0}
                step={0.1}
                placeholder="Full length"
                value={settings.end}
                onChange={(e) => setSettings((prev) => ({ ...prev, end: e.target.value }))}
                className="w-full bg-[#0B0D12] text-sm font-mono tabular-nums text-slate-100 placeholder:text-slate-600 border border-white/10 rounded-lg px-3 py-2.5 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Background Audio</label>
              <select
                value={settings.audioId}
                onChange={(e) => setSettings((prev) => ({ ...prev, audioId: e.target.value }))}
                className="w-full bg-[#0B0D12] text-sm text-slate-100 border border-white/10 rounded-lg px-3 py-2.5 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="">Keep original video audio only</option>
                {audios.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Subtitle File (.srt)</label>
              <select
                value={settings.subtitlesId}
                onChange={(e) => setSettings((prev) => ({ ...prev, subtitlesId: e.target.value }))}
                className="w-full bg-[#0B0D12] text-sm text-slate-100 border border-white/10 rounded-lg px-3 py-2.5 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="">No subtitles</option>
                {subtitles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                <span>Music Mix Volume</span>
                <span className="font-mono tabular-nums text-amber-300">{settings.musicVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.musicVolume}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, musicVolume: Number(e.target.value) }))
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Output Filename</label>
              <input
                type="text"
                maxLength={70}
                value={settings.outputName}
                onChange={(e) => setSettings((prev) => ({ ...prev, outputName: e.target.value }))}
                className="w-full bg-[#0B0D12] text-sm text-slate-100 border border-white/10 rounded-lg px-3 py-2 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.burnSubtitles}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, burnSubtitles: e.target.checked }))
              }
              className="w-4 h-4 accent-amber-500 rounded"
            />
            Burn SRT subtitles directly into video frames
          </label>

          {settings.notes && (
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <label className="block text-xs font-medium text-slate-400">
                Linked Script / Edit Notes
              </label>
              <textarea
                rows={4}
                value={settings.notes}
                onChange={(e) => setSettings((prev) => ({ ...prev, notes: e.target.value }))}
                className="w-full bg-[#0B0D12] text-xs text-slate-300 border border-white/10 rounded-lg p-3 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-white/10">
            <div className="text-xs text-slate-400">
              {videos.length === 0
                ? "Upload at least 1 video clip on the left to enable export."
                : `${settings.clips.length} of ${videos.length} clip(s) queued for render.`}
            </div>
            <button
              type="button"
              disabled={rendering || settings.clips.length === 0}
              onClick={() => void handleRender()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
            >
              {rendering ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {rendering ? "Rendering MP4…" : "Render MP4"}
            </button>
          </div>

          {renderError && <p className="text-xs text-rose-400">{renderError}</p>}

          {renderResult && (
            <div className="p-4 bg-[#0B0D12] border border-emerald-500/30 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-medium text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Render complete · {formatBytes(renderResult.size)}
                  </span>
                </div>
                <a
                  href={`${resolveApiUrl(renderResult.url, backendBase)}?name=${encodeURIComponent(renderResult.filename)}`}
                  download={renderResult.filename}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-md transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download {renderResult.filename}
                </a>
              </div>
              <video
                controls
                src={resolveApiUrl(renderResult.url, backendBase)}
                className="w-full max-h-72 rounded-lg bg-black border border-white/10"
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
