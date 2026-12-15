import React, { useCallback, useEffect, useState } from "react";
import { ChatView } from "./components/ChatView";
import { CreateView } from "./components/CreateView";
import { DeployGuideView } from "./components/DeployGuideView";
import { EditView } from "./components/EditView";
import { ProjectsView } from "./components/ProjectsView";
import { apiFetch, getSavedApiBase, setSavedApiBase } from "./lib/api";
import type {
  AiEngine,
  ApprovedExample,
  BackendHealth,
  ChatMessageItem,
  CreateMode,
  EditSettings,
  MediaFileItem,
  ProjectItem,
  StudioTab,
} from "./types";

const CHAT_STORAGE_KEY = "mj-ai-chat-history-v2";
const LEARNING_STORAGE_KEY = "mj-ai-approved-examples-v2";

function loadStorageArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

const DEFAULT_EDIT_SETTINGS: EditSettings = {
  clips: [],
  audioId: "",
  subtitlesId: "",
  burnSubtitles: false,
  aspect: "9:16",
  resolution: "720",
  start: 0,
  end: "",
  musicVolume: 25,
  outputName: "mj-ai-video",
  notes: "",
};

const NAV_ITEMS: Array<{ id: StudioTab; label: string }> = [
  { id: "chat", label: "Chat" },
  { id: "create", label: "Create" },
  { id: "edit", label: "Edit Video" },
  { id: "projects", label: "Projects" },
  { id: "deploy", label: "Deploy Guide" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>("chat");
  const [backendBase, setBackendBase] = useState<string>(() => getSavedApiBase());
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [healthError, setHealthError] = useState<string>("");
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);

  const [engine, setEngine] = useState<AiEngine>("gemini");
  const [messages, setMessages] = useState<ChatMessageItem[]>(() =>
    loadStorageArray<ChatMessageItem>(CHAT_STORAGE_KEY)
  );
  const [approvedExamples, setApprovedExamples] = useState<ApprovedExample[]>(() =>
    loadStorageArray<ApprovedExample>(LEARNING_STORAGE_KEY)
  );

  const [createPrompt, setCreatePrompt] = useState("");
  const [createMode, setCreateMode] = useState<CreateMode>("script");

  const [mediaFiles, setMediaFiles] = useState<MediaFileItem[]>([]);
  const [editSettings, setEditSettings] = useState<EditSettings>(DEFAULT_EDIT_SETTINGS);
  const [projects, setProjects] = useState<ProjectItem[]>([]);

  useEffect(() => {
    try {
      const compact = messages.slice(-30).map(({ imageDataUrl: _omit, ...rest }) => rest);
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore browser quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(LEARNING_STORAGE_KEY, JSON.stringify(approvedExamples.slice(-500)));
    } catch {
      // Ignore browser quota errors
    }
  }, [approvedExamples]);

  const refreshHealth = useCallback(
    async (baseOverride?: string) => {
      const targetBase = baseOverride !== undefined ? baseOverride : backendBase;
      setCheckingHealth(true);
      try {
        const data = await apiFetch<BackendHealth>("/api/health", {}, targetBase);
        setHealth(data);
        setHealthError("");
      } catch (err) {
        setHealth(null);
        setHealthError(err instanceof Error ? err.message : "Could not reach backend.");
      } finally {
        setCheckingHealth(false);
      }
    },
    [backendBase]
  );

  const refreshMedia = useCallback(
    async (baseOverride?: string) => {
      const targetBase = baseOverride !== undefined ? baseOverride : backendBase;
      try {
        const data = await apiFetch<{ files: MediaFileItem[] }>("/api/media", {}, targetBase);
        setMediaFiles(data.files || []);
      } catch {
        // Handled by health banner
      }
    },
    [backendBase]
  );

  const refreshProjects = useCallback(
    async (baseOverride?: string) => {
      const targetBase = baseOverride !== undefined ? baseOverride : backendBase;
      try {
        const data = await apiFetch<{ projects: ProjectItem[] }>("/api/projects", {}, targetBase);
        setProjects(data.projects || []);
      } catch {
        // Handled by health banner
      }
    },
    [backendBase]
  );

  useEffect(() => {
    void refreshHealth();
    void refreshMedia();
    void refreshProjects();
  }, [refreshHealth, refreshMedia, refreshProjects]);

  const handleSaveBackendBase = async (url: string) => {
    const saved = setSavedApiBase(url);
    setBackendBase(saved);
    await Promise.all([refreshHealth(saved), refreshMedia(saved), refreshProjects(saved)]);
  };

  const handleApproveExample = (index: number) => {
    const assistantMsg = messages[index];
    if (!assistantMsg || assistantMsg.role !== "assistant" || !assistantMsg.replyTo) return;
    const prevUser = [...messages.slice(0, index)].reverse().find((m) => m.role === "user");
    if (!prevUser) return;

    setMessages((prev) =>
      prev.map((item, i) => (i === index ? { ...item, approved: true } : item))
    );
    setApprovedExamples((prev) => [
      ...prev,
      {
        messages: [
          { role: "user", content: prevUser.content },
          { role: "assistant", content: assistantMsg.content },
        ],
        savedAt: new Date().toISOString(),
      },
    ]);
  };

  const handleExportLearning = () => {
    if (!approvedExamples.length) return;
    const jsonl = approvedExamples
      .map((row) => JSON.stringify({ messages: row.messages }))
      .join("\n")
      .concat("\n");
    const blob = new Blob([jsonl], { type: "application/jsonl;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mj-ai-approved-learning.jsonl";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleClearChatMemory = () => {
    setMessages([]);
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleClearApprovedExamples = () => {
    setApprovedExamples([]);
    try {
      localStorage.removeItem(LEARNING_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleSendToCreate = (content: string) => {
    setCreatePrompt(`${content}\n\nTurn this concept into a practical scene-by-scene storyboard.`);
    setCreateMode("storyboard");
    setActiveTab("create");
  };

  const handleUseAsEditNotes = (notes: string) => {
    setEditSettings((prev) => ({ ...prev, notes }));
    setActiveTab("edit");
  };

  const handleContinueInChat = (text: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: text,
        createdAt: new Date().toISOString(),
      },
    ]);
    setActiveTab("chat");
  };

  const handleLoadProject = (project: ProjectItem) => {
    setEditSettings(project.data);
    setActiveTab("edit");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D12] text-slate-100">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0D12]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors"
          >
            MJ AI Studio
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav aria-label="Workspace navigation" className="hidden md:flex items-center gap-7">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeTab === item.id
                    ? "text-white border-amber-500"
                    : "text-slate-400 border-transparent hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === "edit" ? "deploy" : "edit")}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === "edit" ? "Backend Setup" : "Open Editor"}
            </button>
          </div>
        </div>

        {/* Mobile horizontal nav */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-white/10 px-4 py-2 flex items-center gap-4 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 ${
                activeTab === item.id ? "text-amber-400" : "text-slate-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {activeTab === "chat" && (
          <ChatView
            messages={messages}
            setMessages={setMessages}
            approvedExamples={approvedExamples}
            onApproveExample={handleApproveExample}
            onExportLearning={handleExportLearning}
            onClearMemory={handleClearChatMemory}
            onSendToCreate={handleSendToCreate}
            engine={engine}
            setEngine={setEngine}
            backendBase={backendBase}
          />
        )}

        {activeTab === "create" && (
          <CreateView
            prompt={createPrompt}
            setPrompt={setCreatePrompt}
            mode={createMode}
            setMode={setCreateMode}
            engine={engine}
            setEngine={setEngine}
            backendBase={backendBase}
            onUseAsEditNotes={handleUseAsEditNotes}
            onContinueInChat={handleContinueInChat}
          />
        )}

        {activeTab === "edit" && (
          <EditView
            mediaFiles={mediaFiles}
            onRefreshMedia={refreshMedia}
            settings={editSettings}
            setSettings={setEditSettings}
            health={health}
            backendBase={backendBase}
          />
        )}

        {activeTab === "projects" && (
          <ProjectsView
            projects={projects}
            onRefreshProjects={refreshProjects}
            currentSettings={editSettings}
            onLoadProject={handleLoadProject}
            approvedExamples={approvedExamples}
            onExportLearning={handleExportLearning}
            onClearApprovedExamples={handleClearApprovedExamples}
            backendBase={backendBase}
          />
        )}

        {activeTab === "deploy" && (
          <DeployGuideView
            health={health}
            healthError={healthError}
            checkingHealth={checkingHealth}
            onRefreshHealth={refreshHealth}
            backendBase={backendBase}
            onSaveBackendBase={handleSaveBackendBase}
          />
        )}
      </main>

      {/* Clean quiet footer */}
      <footer className="border-t border-white/10 py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>MJ AI Studio</span>
          <span>
            {health?.ok
              ? `Backend connected · FFmpeg ${health.ffmpegAvailable ? "ready" : "unavailable"}`
              : "Open Deploy Guide to verify backend connection"}
          </span>
        </div>
      </footer>
    </div>
  );
}
