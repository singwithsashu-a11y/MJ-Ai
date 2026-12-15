export type StudioTab = "chat" | "create" | "edit" | "projects" | "deploy";

export type CreateMode =
  | "script"
  | "storyboard"
  | "caption"
  | "ad_hook"
  | "editing_idea"
  | "strategy";

export type AiEngine = "gemini" | "offline";

export interface BackendHealth {
  ok: boolean;
  backend?: string;
  nodeVersion?: string;
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  geminiConfigured: boolean;
  geminiModel?: string;
  maxUploadMb: number;
  mediaCount?: number;
  projectCount?: number;
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  imageDataUrl?: string;
  replyTo?: string;
  provider?: string;
  model?: string;
  approved?: boolean;
  createdAt: string;
}

export interface ApprovedExample {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  savedAt: string;
}

export interface MediaMetadata {
  duration?: number;
  width?: number;
  height?: number;
  hasAudio?: boolean;
  hasVideo?: boolean;
  formatName?: string;
}

export interface MediaFileItem {
  id: string;
  name: string;
  storedName: string;
  kind: "video" | "audio" | "subtitle";
  size: number;
  metadata: MediaMetadata;
  createdAt: string;
  url: string;
}

export interface EditSettings {
  clips: string[];
  audioId: string;
  subtitlesId: string;
  burnSubtitles: boolean;
  aspect: "9:16" | "16:9" | "1:1";
  resolution: "720" | "1080";
  start: number;
  end: string;
  musicVolume: number;
  outputName: string;
  notes: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  data: EditSettings;
  createdAt: string;
  updatedAt: string;
}

export interface RenderResult {
  id: string;
  url: string;
  filename: string;
  size: number;
}
