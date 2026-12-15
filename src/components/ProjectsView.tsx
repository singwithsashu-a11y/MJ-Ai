import React, { useState } from "react";
import { Download, FolderOpen, Loader2, Save, Trash2 } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { ApprovedExample, EditSettings, ProjectItem } from "../types";

interface ProjectsViewProps {
  projects: ProjectItem[];
  onRefreshProjects: () => Promise<void>;
  currentSettings: EditSettings;
  onLoadProject: (project: ProjectItem) => void;
  approvedExamples: ApprovedExample[];
  onExportLearning: () => void;
  onClearApprovedExamples: () => void;
  backendBase: string;
}

export function ProjectsView({
  projects,
  onRefreshProjects,
  currentSettings,
  onLoadProject,
  approvedExamples,
  onExportLearning,
  onClearApprovedExamples,
  backendBase,
}: ProjectsViewProps) {
  const [projectName, setProjectName] = useState("My Reels Project");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const handleSave = async () => {
    const trimmed = projectName.trim();
    if (!trimmed) {
      setErrorMsg("Enter a project name first.");
      return;
    }
    setSaving(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await apiFetch<ProjectItem>(
        "/api/projects",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed, data: currentSettings }),
        },
        backendBase
      );
      setStatusMsg(`Saved "${trimmed}" to backend storage.`);
      await onRefreshProjects();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save project.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    setErrorMsg("");
    try {
      await apiFetch(`/api/projects/${encodeURIComponent(id)}`, { method: "DELETE" }, backendBase);
      setStatusMsg(`Deleted "${name}".`);
      await onRefreshProjects();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not delete project.");
    }
  };

  return (
    <div className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-medium text-amber-400 tracking-wide">Workspace Archive</p>
        <h1 className="text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
          Saved projects and learning dataset.
        </h1>
        <p className="text-sm text-slate-400">
          Store your current Edit Video timeline settings on the backend server and export approved chat examples as JSONL.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Saved Projects */}
        <section className="lg:col-span-7 bg-[#12151E] border border-white/10 rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-white">01. Server-Saved Projects</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Snapshots include selected clips, soundtrack, aspect ratio, resolution, trim points, and script notes.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              maxLength={100}
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Project name"
              className="flex-1 bg-[#0B0D12] text-sm text-slate-100 border border-white/10 rounded-lg px-3.5 py-2.5 focus:border-amber-500/60 focus:outline-none"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Current Edit
            </button>
          </div>

          {statusMsg && <p className="text-xs text-emerald-400">{statusMsg}</p>}
          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}

          {projects.length === 0 ? (
            <div className="py-10 text-center border-t border-white/10 text-xs text-slate-500">
              No projects saved on the server yet. Save your current Edit Video settings above.
            </div>
          ) : (
            <div className="divide-y divide-white/10 border-t border-white/10">
              {projects.map((project) => (
                <div key={project.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-100 truncate">{project.name}</h3>
                    <p className="text-xs text-slate-400 mt-1 tabular-nums">
                      {project.data.aspect} · {project.data.resolution}p · {project.data.clips.length} clip(s) · Updated{" "}
                      {new Date(project.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadProject(project)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#181C28] hover:bg-[#22283A] border border-white/10 rounded-lg transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Load into Editor
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(project.id, project.name)}
                      aria-label={`Delete ${project.name}`}
                      className="p-2 text-slate-500 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Approved Learning Examples */}
        <section className="lg:col-span-5 bg-[#12151E] border border-white/10 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-white">02. Training Examples (JSONL)</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Curated chat pairs approved from the Chat workspace for future LoRA fine-tuning.
            </p>
          </div>

          <div className="py-4 border-y border-white/10 flex items-center justify-between">
            <span className="text-sm text-slate-300">Approved Examples Stored Locally</span>
            <span className="text-2xl font-bold font-mono tabular-nums text-white">
              {approvedExamples.length}
            </span>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Use &ldquo;Save as training example&rdquo; under any high-quality reply in Chat. Export as JSONL and review before running your Colab or LoRA training script.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportLearning}
              disabled={approvedExamples.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSONL File
            </button>
            <button
              type="button"
              onClick={onClearApprovedExamples}
              disabled={approvedExamples.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-300 hover:text-rose-300 bg-[#181C28] border border-white/10 disabled:opacity-40 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Examples
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
