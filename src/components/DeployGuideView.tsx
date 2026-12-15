import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  RefreshCw,
  Server,
  Terminal,
  UploadCloud,
} from "lucide-react";
import type { BackendHealth } from "../types";

interface DeployGuideViewProps {
  health: BackendHealth | null;
  healthError: string;
  checkingHealth: boolean;
  onRefreshHealth: () => Promise<void>;
  backendBase: string;
  onSaveBackendBase: (url: string) => Promise<void>;
}

type GuideTab = "github" | "builtin" | "render" | "cpanel";

function CodeSnippet({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="bg-[#0B0D12] border border-white/10 rounded-lg overflow-hidden">
      <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-amber-300 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="p-3.5 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

export function DeployGuideView({
  health,
  healthError,
  checkingHealth,
  onRefreshHealth,
  backendBase,
  onSaveBackendBase,
}: DeployGuideViewProps) {
  const [activeGuide, setActiveGuide] = useState<GuideTab>("render");
  const [urlInput, setUrlInput] = useState(backendBase);
  const [urlError, setUrlError] = useState("");
  const [savingUrl, setSavingUrl] = useState(false);

  const handleConnect = async () => {
    const cleaned = urlInput.trim().replace(/\/+$/, "");
    if (cleaned && !cleaned.startsWith("https://") && !cleaned.startsWith("http://")) {
      setUrlError("Backend URL must start with https:// or http:// (or leave blank for built-in server).");
      return;
    }
    setUrlError("");
    setSavingUrl(true);
    try {
      await onSaveBackendBase(cleaned);
    } finally {
      setSavingUrl(false);
    }
  };

  const handleResetBuiltIn = async () => {
    setUrlInput("");
    setUrlError("");
    setSavingUrl(true);
    try {
      await onSaveBackendBase("");
    } finally {
      setSavingUrl(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="max-w-3xl space-y-2">
        <p className="text-xs font-medium text-amber-400 tracking-wide">
          Backend Connection & Server Deployment Guide
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
          Backend kaha se connect hoga, kaise upload aur run karein.
        </h1>
        <p className="text-sm text-slate-400 leading-relaxed">
          Complete step-by-step roadmap for your repo{" "}
          <span className="font-mono text-slate-200">singwithsashu-a11y/Ai-video-free.git</span> — covering the built-in Express server running right now, Render.com free hosting, and Namecheap cPanel / VPS upload.
        </p>
      </div>

      {/* Live Backend Diagnostics + Connector */}
      <section className="bg-[#12151E] border border-white/10 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">Live Backend Connection Status</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Active endpoint:{" "}
              <span className="font-mono text-slate-200">
                {backendBase ? `${backendBase}/api/*` : "Built-in Same-Origin Server (/api/*)"}
              </span>
            </p>
          </div>
          <button
            type="button"
            disabled={checkingHealth}
            onClick={() => void onRefreshHealth()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#181C28] hover:bg-[#22283A] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin" : ""}`} />
            Test Backend
          </button>
        </div>

        {healthError ? (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-lg flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-200 space-y-1">
              <p className="font-semibold">Backend unreachable: {healthError}</p>
              <p className="text-rose-300/80">
                Click &ldquo;Use Built-In Server&rdquo; below to immediately reconnect to the active Express backend.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-white/10 pt-5">
            <div>
              <p className="text-xs text-slate-400">API Server</p>
              <p className="text-sm font-semibold text-white mt-1 flex items-center gap-1.5">
                {health?.ok ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Connected ({health.backend || "Active"})
                  </>
                ) : (
                  "Checking…"
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">FFmpeg / FFprobe</p>
              <p className="text-sm font-semibold text-white mt-1 flex items-center gap-1.5">
                {health?.ffmpegAvailable ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Installed & Ready
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-amber-400" />
                    Missing on host
                  </>
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Gemini AI Engine</p>
              <p className="text-sm font-semibold text-white mt-1 flex items-center gap-1.5">
                {health?.geminiConfigured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Ready ({health.geminiModel || "gemini-4-hydrogen"})
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-amber-400" />
                    Offline template active
                  </>
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Upload Limit</p>
              <p className="text-sm font-semibold font-mono tabular-nums text-white mt-1">
                {health?.maxUploadMb || 150} MB per file
              </p>
            </div>
          </div>
        )}

        {/* Optional External Backend URL Switcher */}
        <div className="pt-5 border-t border-white/10 space-y-3">
          <label htmlFor="backend-url" className="block text-xs font-medium text-slate-300">
            Optional: Connect External Render / cPanel Backend URL (Leave blank to use Built-In Server)
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="backend-url"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://mj-ai-video-free.onrender.com (leave empty for built-in)"
              className="flex-1 bg-[#0B0D12] text-sm font-mono text-slate-100 placeholder:text-slate-600 border border-white/10 rounded-lg px-3.5 py-2.5 focus:border-amber-500/60 focus:outline-none"
            />
            <button
              type="button"
              disabled={savingUrl}
              onClick={() => void handleConnect()}
              className="px-4 py-2.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap"
            >
              Save & Test URL
            </button>
            {backendBase && (
              <button
                type="button"
                disabled={savingUrl}
                onClick={() => void handleResetBuiltIn()}
                className="px-4 py-2.5 text-xs font-medium text-slate-200 bg-[#181C28] hover:bg-[#22283A] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
              >
                Use Built-In Server
              </button>
            )}
          </div>
          {urlError && <p className="text-xs text-rose-400">{urlError}</p>}
        </div>
      </section>

      {/* Step-by-Step Deployment Tabs */}
      <section className="bg-[#12151E] border border-white/10 rounded-xl overflow-hidden">
        <div className="p-3 border-b border-white/10 bg-[#0E1118] flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveGuide("render")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeGuide === "render"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            1. Render.com Free (Best for GitHub)
          </button>
          <button
            type="button"
            onClick={() => setActiveGuide("cpanel")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeGuide === "cpanel"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            2. Namecheap cPanel / VPS Upload
          </button>
          <button
            type="button"
            onClick={() => setActiveGuide("github")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeGuide === "github"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            3. GitHub Connect & Push
          </button>
          <button
            type="button"
            onClick={() => setActiveGuide("builtin")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeGuide === "builtin"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            4. Built-In Node Backend (Active Now)
          </button>
        </div>

        <div className="p-6 space-y-6 text-sm text-slate-300 leading-relaxed">
          {activeGuide === "render" && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Render.com pe Backend kaise deploy aur connect karein (Recommended)
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Aapke GitHub repo <span className="font-mono text-slate-200">Ai-video-free</span> mein pehle se <span className="font-mono text-slate-200">render.yaml</span> aur FastAPI backend मौजूद hai — Render par manually file upload nahi karni padti, seedha GitHub repo connect hota hai.
                </p>
              </div>

              <ol className="space-y-4 list-decimal list-inside text-sm text-slate-300">
                <li>
                  <strong className="text-white">Render.com par login karein:</strong> GitHub account se sign in karein aur <strong className="text-white">New + → Blueprint</strong> (ya <strong className="text-white">Web Service</strong>) select karein.
                </li>
                <li>
                  <strong className="text-white">GitHub repo connect karein:</strong> <span className="font-mono text-amber-300">singwithsashu-a11y/Ai-video-free</span> select karein. Render automatically <span className="font-mono">render.yaml</span> read kar lega.
                </li>
                <li>
                  <strong className="text-white">Build & Start commands verify karein:</strong> Agar manual Web Service bana rahe hain toh neeche diye commands dalein:
                </li>
              </ol>

              <CodeSnippet
                label="Render Build & Start Commands (Python FastAPI repo)"
                code={`# Build Command:
pip install -r requirements.txt

# Start Command:
uvicorn app.main:app --host 0.0.0.0 --port $PORT`}
              />

              <CodeSnippet
                label="Render Environment Variables (Settings → Environment)"
                code={`PYTHON_VERSION=3.11.9
MAX_UPLOAD_MB=100
STUDIO_CORS_ORIGINS=https://singwithsashu-a11y.github.io,https://mjai.in,https://www.mjai.in
# Cloud AI ke liye (server secrets mein daalein, frontend mein kabhi nahi):
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=your_server_api_key
AI_MODEL=gpt-4o-mini`}
              />

              <p className="text-xs text-slate-400">
                Deploy complete hone ke baad Render aapko ek HTTPS URL dega (jaise{" "}
                <span className="font-mono text-slate-200">https://mj-ai-video-free.onrender.com</span>).
                Check karein <span className="font-mono">/api/health</span> open karke, fir wahi URL upar <strong className="text-white">Backend URL</strong> box mein save karein.
              </p>
            </div>
          )}

          {activeGuide === "cpanel" && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Namecheap cPanel / Linux VPS par Backend files kaise upload & run karein
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Agar aap apna khud ka hosting server (Namecheap cPanel ya Ubuntu VPS) use kar rahe hain, toh sirf GitHub Pages se backend nahi chalega — backend files server ke application root folder mein upload karni hongi.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-200">Kaunsi Backend Files Server par Upload karni hain:</p>
                <CodeSnippet
                  label="Required Server Files & Folders"
                  code={`mj-ai-studio/          # Application root (public_html ke bahar rakhein)
├── app/               # main.py, chat_api.py, mj_ai.py, local_ai.py
├── static/            # Frontend files (index.html, app.js, style.css)
├── storage/           # Writable folder (uploads/ aur outputs/ ke liye)
├── passenger_wsgi.py  # cPanel Passenger entry file (callable: application)
├── requirements.txt   # Python packages list
└── .env               # Server environment variables`}
                />
              </div>

              <ol className="space-y-3 list-decimal list-inside text-sm text-slate-300">
                <li>
                  <strong className="text-white">cPanel → File Manager</strong> (ya FTP/Git) se upar wali sabhi files <span className="font-mono">mj-ai-studio</span> folder mein upload/extract karein.
                </li>
                <li>
                  <strong className="text-white">cPanel → Setup Python App</strong> open karein → Python 3.11+ select karein → Application root: <span className="font-mono">mj-ai-studio</span> → Startup file: <span className="font-mono">passenger_wsgi.py</span> → Entry point: <span className="font-mono">application</span>.
                </li>
                <li>
                  Virtual environment activate karke terminal mein packages install karein aur app restart karein:
                </li>
              </ol>

              <CodeSnippet
                label="cPanel Terminal / VPS Run Commands"
                code={`# 1. Dependencies install karein
pip install -r requirements.txt

# 2. Check karein server par ffmpeg installed hai ya nahi
ffmpeg -version && ffprobe -version

# 3. VPS par direct run karne ke liye (cPanel mein Passenger automatically run karta hai):
uvicorn app.main:app --host 0.0.0.0 --port 8000`}
              />

              <p className="text-xs text-amber-300/90">
                Note: Shared hosting (Namecheap basic plan) par kai baar FFmpeg binary ya long video rendering blocked hoti hai. Agar FFmpeg missing aaye, toh Render.com ya Ubuntu VPS (jahan <span className="font-mono">sudo apt install ffmpeg</span> chal sake) best rehta hai.
              </p>
            </div>
          )}

          {activeGuide === "github" && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Is Updated Workspace ko apne GitHub Repo mein kaise push karein
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Security ki wajah se AI chat se seedha aapke GitHub account mein login nahi kar sakta — aap 1 click mein GitHub connect karke push kar sakte hain.
                </p>
              </div>

              <ol className="space-y-3 list-decimal list-inside text-sm text-slate-300">
                <li>
                  <strong className="text-white">Option A (Easiest — AI Studio Toolbar):</strong> Top-right toolbar mein <strong className="text-white">GitHub icon</strong> par click karein, apna GitHub account authorize karein, aur repository <span className="font-mono text-amber-300">singwithsashu-a11y/Ai-video-free</span> select karke push kar dein.
                </li>
                <li>
                  <strong className="text-white">Option B (Download ZIP & Local Git Push):</strong> Project download karke apne PC/Termux par ye commands chalayein:
                </li>
              </ol>

              <CodeSnippet
                label="Push updated files to GitHub from your computer"
                code={`git clone https://github.com/singwithsashu-a11y/Ai-video-free.git
cd Ai-video-free
# Updated files yahan copy karein, fir:
git add .
git commit -m "Update MJ AI Studio with Node Express backend, Gemini AI and FFmpeg"
git push origin main`}
              />
            </div>
          )}

          {activeGuide === "builtin" && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Built-In Express + Vite Full-Stack Server (Abhi Live Chal Raha Hai)
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Is app mein frontend aur backend dono ek hi Node.js server (<span className="font-mono text-slate-200">server.ts</span>) par port 3000 se chal rahe hain — isliye koi alag backend URL paste karne ki zarurat nahi hai.
                </p>
              </div>

              <CodeSnippet
                label="How this updated full-stack app runs locally or on Cloud Run / Render Node"
                code={`# 1. Install packages
npm install

# 2. Development mode (Express API + Vite frontend on port 3000)
npm run dev

# 3. Production build & start
npm run build
NODE_ENV=production npm start`}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-300 pt-2">
                <div className="p-4 bg-[#0B0D12] border border-white/10 rounded-lg space-y-1.5">
                  <p className="font-semibold text-white">API Routes Included in server.ts</p>
                  <p className="font-mono text-slate-400">GET  /api/health</p>
                  <p className="font-mono text-slate-400">POST /api/chat  (Gemini Vision + Text)</p>
                  <p className="font-mono text-slate-400">POST /api/create (6 Creative Modes)</p>
                  <p className="font-mono text-slate-400">POST /api/upload (Multer + FFprobe)</p>
                  <p className="font-mono text-slate-400">POST /api/render (FFmpeg MP4 Export)</p>
                  <p className="font-mono text-slate-400">CRUD /api/projects</p>
                </div>
                <div className="p-4 bg-[#0B0D12] border border-white/10 rounded-lg space-y-1.5">
                  <p className="font-semibold text-white">Automatic Connection</p>
                  <p className="text-slate-400 leading-relaxed">
                    Frontend automatically <span className="font-mono text-slate-200">/api/*</span> par call karta hai. Jab aap AI Studio mein is app ko publish karte hain, toh frontend + Express backend + FFmpeg sab saath deploy ho jaate hain.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
