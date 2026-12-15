import React, { useState } from "react";
import { ArrowRight, Check, Copy, Loader2, Sparkles } from "lucide-react";
import { apiFetch } from "../lib/api";
import type { AiEngine, CreateMode } from "../types";

interface CreateViewProps {
  prompt: string;
  setPrompt: (value: string) => void;
  mode: CreateMode;
  setMode: (mode: CreateMode) => void;
  engine: AiEngine;
  setEngine: (engine: AiEngine) => void;
  backendBase: string;
  onUseAsEditNotes: (notes: string) => void;
  onContinueInChat: (text: string) => void;
}

const MODES: Array<{ id: CreateMode; label: string; desc: string }> = [
  { id: "script", label: "Video Script", desc: "Hook, visuals, narration, and CTA" },
  { id: "storyboard", label: "Storyboard", desc: "Scene table with camera framing" },
  { id: "caption", label: "Captions", desc: "5 captions + hashtags" },
  { id: "ad_hook", label: "Ad Hooks", desc: "5 ad hooks + 30s script" },
  { id: "editing_idea", label: "Edit Plan", desc: "Timestamped cuts, pacing & audio" },
  { id: "strategy", label: "Strategy", desc: "Retention & posting blueprint" },
];

export function CreateView({
  prompt,
  setPrompt,
  mode,
  setMode,
  engine,
  setEngine,
  backendBase,
  onUseAsEditNotes,
  onContinueInChat,
}: CreateViewProps) {
  const [result, setResult] = useState("");
  const [meta, setMeta] = useState<{ provider: string; model: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setErrorMsg("Describe your video idea before generating.");
      return;
    }
    setLoading(true);
    setErrorMsg("");
    try {
      const data = await apiFetch<{ text: string; provider: string; model: string }>(
        "/api/create",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: trimmed, mode, provider: engine }),
        },
        backendBase
      );
      setResult(data.text);
      setMeta({ provider: data.provider, model: data.model });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg("Clipboard write blocked in this browser.");
    }
  };

  return (
    <div className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-medium text-amber-400 tracking-wide">From Idea to Blueprint</p>
        <h1 className="text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
          Generate production-ready scripts and storyboards.
        </h1>
        <p className="text-sm text-slate-400">
          Choose an output format and describe your target duration, language, tone, and visual style.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Brief controls */}
        <section className="lg:col-span-5 bg-[#12151E] border border-white/10 rounded-xl p-6 space-y-6">
          <div className="space-y-2">
            <label htmlFor="create-brief" className="block text-sm font-medium text-slate-200">
              Creative Brief
            </label>
            <textarea
              id="create-brief"
              rows={6}
              maxLength={12000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Example: 30-second Hinglish Reels documentary about street chai makers at 5 AM, warm cinematic tone, 5 scenes with voiceover and ambient sound…"
              className="w-full bg-[#0B0D12] text-sm text-slate-100 placeholder:text-slate-500 border border-white/10 focus:border-amber-500/60 focus:outline-none rounded-lg p-3.5"
            />
          </div>

          <div className="space-y-2.5">
            <span className="block text-sm font-medium text-slate-200">Output Format</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    mode === m.id
                      ? "bg-amber-500/15 border-amber-500/60 text-white"
                      : "bg-[#0B0D12] border-white/10 text-slate-300 hover:border-white/20"
                  }`}
                >
                  <div className="text-xs font-semibold">{m.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="flex items-center gap-1 p-1 bg-[#0B0D12] border border-white/10 rounded-lg">
              <button
                type="button"
                onClick={() => setEngine("gemini")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  engine === "gemini"
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Gemini AI
              </button>
              <button
                type="button"
                onClick={() => setEngine("offline")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  engine === "offline"
                    ? "bg-slate-200 text-slate-950"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Offline
              </button>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? "Generating…" : "Generate Plan"}
            </button>
          </div>

          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
        </section>

        {/* Right: Output workspace */}
        <section className="lg:col-span-7 bg-[#12151E] border border-white/10 rounded-xl p-6 flex flex-col min-h-[480px]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div>
              <h2 className="text-base font-semibold text-white">Generated Output</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {meta ? `${meta.provider} · ${meta.model}` : "Ready to generate"}
              </p>
            </div>

            {result && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#181C28] hover:bg-[#22283A] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={() => onUseAsEditNotes(result)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#181C28] hover:bg-[#22283A] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
                >
                  Use as Edit Notes
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onContinueInChat(result)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-lg transition-colors whitespace-nowrap"
                >
                  Refine in Chat
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 pt-4">
            {loading ? (
              <div className="space-y-3 py-6">
                <div className="h-4 bg-white/5 rounded w-3/4 animate-pulse" />
                <div className="h-4 bg-white/5 rounded w-full animate-pulse" />
                <div className="h-4 bg-white/5 rounded w-5/6 animate-pulse" />
                <div className="h-4 bg-white/5 rounded w-2/3 animate-pulse" />
              </div>
            ) : result ? (
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-200 max-h-[520px] overflow-y-auto pr-2">
                {result}
              </pre>
            ) : (
              <div className="h-full flex flex-col justify-center py-12 text-center max-w-md mx-auto space-y-2">
                <p className="text-sm font-medium text-slate-300">No blueprint generated yet</p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Write your topic on the left, select Script, Storyboard, Captions, or Edit Plan, and click Generate Plan.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
