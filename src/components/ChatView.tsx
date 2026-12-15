import React, { useRef, useState } from "react";
import {
  ArrowUp,
  BookmarkCheck,
  BookmarkPlus,
  Download,
  ImagePlus,
  Loader2,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import type { AiEngine, ApprovedExample, ChatMessageItem } from "../types";

interface ChatViewProps {
  messages: ChatMessageItem[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessageItem[]>>;
  approvedExamples: ApprovedExample[];
  onApproveExample: (index: number) => void;
  onExportLearning: () => void;
  onClearMemory: () => void;
  onSendToCreate: (content: string) => void;
  engine: AiEngine;
  setEngine: (engine: AiEngine) => void;
  backendBase: string;
}

const STARTER_PROMPTS = [
  {
    title: "30s Hinglish Documentary Short",
    prompt: "Create a viral 30-second Hinglish documentary Short about urban night workers with a strong 3-second hook and scene-by-scene shots.",
  },
  {
    title: "Cinematic Music Video Plan",
    prompt: "Help me design a cinematic sad-love music video scene by scene with camera framing, lighting, and color mood.",
  },
  {
    title: "5 High-Retention YouTube Hooks",
    prompt: "Give me 5 original YouTube video ideas with scroll-stopping hooks for tech and creator storytelling.",
  },
];

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read selected image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function ChatView({
  messages,
  setMessages,
  approvedExamples,
  onApproveExample,
  onExportLearning,
  onClearMemory,
  onSendToCreate,
  engine,
  setEngine,
  backendBase,
}: ChatViewProps) {
  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<{ dataUrl: string; name: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const handleImagePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Please select a JPEG, PNG, or WebP image file.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg("Image must be under 15 MB.");
      return;
    }
    try {
      const dataUrl = await compressImage(file);
      setPendingImage({ dataUrl, name: file.name });
      setErrorMsg("");
      setStatusNote(`Attached ${file.name} — ready to send.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not process image.");
    }
  };

  const sendMessage = async () => {
    const trimmed = input.trim();
    if ((!trimmed && !pendingImage) || loading) return;

    if (pendingImage && engine === "offline") {
      setErrorMsg("Offline template mode cannot analyze photos. Switch AI engine to Gemini AI.");
      return;
    }

    const userText = trimmed || "Please analyze this attached frame and suggest visual improvements.";
    const userMsg: ChatMessageItem = {
      id: crypto.randomUUID(),
      role: "user",
      content: userText,
      imageDataUrl: pendingImage?.dataUrl,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setPendingImage(null);
    setErrorMsg("");
    setStatusNote("Generating reply from server…");
    setLoading(true);

    setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);

    try {
      const contextPayload = nextHistory.slice(-14).map((m) => ({
        role: m.role,
        content: m.content,
        ...(m.imageDataUrl ? { imageDataUrl: m.imageDataUrl } : {}),
      }));

      const data = await apiFetch<{ text: string; provider: string; model: string }>(
        "/api/chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: engine,
            mode: "chat",
            messages: contextPayload,
          }),
        },
        backendBase
      );

      const assistantMsg: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.text,
        replyTo: userText,
        provider: data.provider,
        model: data.model,
        approved: false,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setStatusNote(`Reply generated via ${data.provider === "gemini" ? "Gemini AI" : "Offline Template"}.`);
      setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Chat request failed.");
      setStatusNote("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left studio brief column */}
      <aside className="lg:col-span-4 space-y-6">
        <div className="space-y-3">
          <p className="text-xs font-medium text-amber-400 tracking-wide">Creative Copilot</p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Plan, script, and critique in one studio.
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Talk naturally in Hindi, Hinglish, or English. Attach a reference frame for visual feedback, or save strong responses for your JSONL training archive.
          </p>
        </div>

        <div className="border-t border-white/10 pt-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Multilingual Context</h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Remembers your recent conversation in this browser so follow-up revisions stay consistent.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Vision Frame Analysis</h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Attach a screenshot, thumbnail, or storyboard sketch to get lighting, framing, and hook feedback.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Direct Timeline Handoff</h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Send any generated outline straight into Create or Edit Video notes with one click.
            </p>
          </div>
        </div>

        <div className="border-t border-white/10 pt-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Saved learning examples</span>
            <span className="font-mono tabular-nums text-slate-200">{approvedExamples.length}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportLearning}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-[#181C28] hover:bg-[#22283A] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSONL
            </button>
            <button
              type="button"
              onClick={onClearMemory}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-400 hover:text-rose-300 bg-transparent hover:bg-rose-500/10 border border-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Chat
            </button>
          </div>
        </div>
      </aside>

      {/* Main conversation workspace */}
      <section className="lg:col-span-8 bg-[#12151E] border border-white/10 rounded-xl flex flex-col min-h-[620px] max-h-[78vh]">
        <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">Studio Conversation</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {engine === "gemini" ? "Gemini AI (Server-side)" : "Offline Template"}
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="tabular-nums">{messages.length} messages</span>
            </p>
          </div>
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
              Offline Template
            </button>
          </div>
        </div>

        {/* Messages stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 ? (
            <div className="py-10 max-w-xl mx-auto space-y-6">
              <div className="space-y-2">
                <h3 className="text-xl font-semibold text-white">What are we making today?</h3>
                <p className="text-sm text-slate-400">
                  Start with a video concept, paste your rough Hindi or English script, or attach a reference photo.
                </p>
              </div>
              <div className="space-y-2.5">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => setInput(item.prompt)}
                    className="w-full text-left p-4 bg-[#181C28] hover:bg-[#1E2333] border border-white/10 rounded-lg transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-medium text-slate-100 group-hover:text-amber-300 transition-colors">
                        {item.title}
                      </span>
                      <Send className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400 shrink-0" />
                    </div>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{item.prompt}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <article
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-4 py-3.5 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-[#1E2436] text-slate-100 border border-white/10"
                      : "bg-[#0E1118] text-slate-200 border border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-1.5">
                    <span className="font-semibold text-slate-200">
                      {msg.role === "user" ? "You" : "MJ AI"}
                    </span>
                    {msg.model && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{msg.model}</span>
                      </>
                    )}
                  </div>

                  {msg.imageDataUrl && (
                    <img
                      src={msg.imageDataUrl}
                      alt="Attached studio reference"
                      referrerPolicy="no-referrer"
                      className="max-h-56 rounded-lg border border-white/10 mb-3 object-contain bg-black/40"
                    />
                  )}

                  <div className="whitespace-pre-wrap break-words">{msg.content}</div>

                  {msg.role === "assistant" && msg.replyTo && (
                    <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={Boolean(msg.approved)}
                        onClick={() => onApproveExample(idx)}
                        className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                          msg.approved
                            ? "text-emerald-400 cursor-default"
                            : "text-slate-400 hover:text-amber-300"
                        }`}
                      >
                        {msg.approved ? (
                          <BookmarkCheck className="w-3.5 h-3.5" />
                        ) : (
                          <BookmarkPlus className="w-3.5 h-3.5" />
                        )}
                        {msg.approved ? "Saved to examples" : "Save as training example"}
                      </button>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => onSendToCreate(msg.content)}
                        className="text-xs font-medium text-slate-400 hover:text-white transition-colors"
                      >
                        Turn into Storyboard
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <div className="p-4 border-t border-white/10 bg-[#0E1118] rounded-b-xl space-y-3">
          {pendingImage && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 bg-[#181C28] border border-white/10 rounded-lg">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={pendingImage.dataUrl}
                  alt={pendingImage.name}
                  className="w-10 h-10 rounded object-cover border border-white/10 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-100 truncate">{pendingImage.name}</p>
                  <p className="text-xs text-slate-400">Will be sent with your next message</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                aria-label="Remove attached photo"
                className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              rows={2}
              maxLength={12000}
              placeholder="Message MJ AI in Hindi, Hinglish, or English… (Enter to send, Shift+Enter for new line)"
              className="w-full resize-none bg-[#12151E] text-sm text-slate-100 placeholder:text-slate-500 border border-white/10 focus:border-amber-500/60 focus:outline-none rounded-lg px-3.5 py-2.5"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImagePick}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#181C28] hover:bg-[#22283A] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  Attach Photo
                </button>
                <span className="text-xs text-slate-500 hidden sm:inline">
                  {errorMsg ? (
                    <span className="text-rose-400">{errorMsg}</span>
                  ) : (
                    statusNote || "Backend connected at /api/chat"
                  )}
                </span>
              </div>
              <button
                type="button"
                disabled={loading || (!input.trim() && !pendingImage)}
                onClick={() => void sendMessage()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUp className="w-3.5 h-3.5" />}
                {loading ? "Thinking" : "Send"}
              </button>
            </div>
            {errorMsg && <p className="text-xs text-rose-400 sm:hidden">{errorMsg}</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
