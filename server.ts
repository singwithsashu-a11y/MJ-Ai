import "dotenv/config";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT || 3000);
const MAX_UPLOAD_MB = Math.min(500, Math.max(10, Number(process.env.MAX_UPLOAD_MB || 150)));
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

const ROOT_DIR = process.cwd();
const STORAGE_DIR = path.resolve(ROOT_DIR, "storage");
const UPLOADS_DIR = path.resolve(STORAGE_DIR, "uploads");
const OUTPUTS_DIR = path.resolve(STORAGE_DIR, "outputs");
const DB_PATH = path.resolve(STORAGE_DIR, "studio-db.json");

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(OUTPUTS_DIR, { recursive: true });

const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".webm"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a"]);
const SUBTITLE_EXTS = new Set([".srt"]);
const ALLOWED_EXTS = new Set([...VIDEO_EXTS, ...AUDIO_EXTS, ...SUBTITLE_EXTS]);

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const HEX32_RE = /^[a-f0-9]{32}$/;
const FILENAME_RE = /^[a-f0-9]{32}\.[a-z0-9]{2,5}$/;
const OUTPUT_FILENAME_RE = /^[a-f0-9]{32}\.mp4$/;

interface MediaMetadata {
  duration?: number;
  width?: number;
  height?: number;
  hasAudio?: boolean;
  hasVideo?: boolean;
  formatName?: string;
}

interface MediaRecord {
  id: string;
  name: string;
  storedName: string;
  kind: "video" | "audio" | "subtitle";
  size: number;
  metadata: MediaMetadata;
  createdAt: string;
}

interface ProjectData {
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

interface ProjectRecord {
  id: string;
  name: string;
  data: ProjectData;
  createdAt: string;
  updatedAt: string;
}

interface StudioDatabase {
  media: MediaRecord[];
  projects: ProjectRecord[];
}

function loadDb(): StudioDatabase {
  try {
    if (!fs.existsSync(DB_PATH)) {
      return { media: [], projects: [] };
    }
    const raw = fs.readFileSync(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<StudioDatabase>;
    return {
      media: Array.isArray(parsed.media) ? parsed.media : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    };
  } catch {
    return { media: [], projects: [] };
  }
}

let studioDb: StudioDatabase = loadDb();

function persistDb(): void {
  try {
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(studioDb, null, 2), "utf-8");
    fs.renameSync(tmpPath, DB_PATH);
  } catch (err) {
    console.error("Failed to persist studio-db.json:", err);
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const CREATE_SYSTEM_PROMPTS: Record<string, string> = {
  chat: "You are MJ AI Studio, a capable multilingual creative copilot. Match the user's language naturally (including Hindi, Hinglish, and English). Use recent conversation context and answer the latest request directly with concrete, structured, original ideas. For photo questions, describe visible details accurately without inventing facts. Never claim to have rendered or generated media unless a tool actually did so.",
  script:
    "You are a professional short-form video scriptwriter. Match the user's language (Hindi/Hinglish/English). Provide a punchy hook (0-3s), total duration, scene-by-scene visuals, voiceover/dialogue, on-screen text, sound effects/music cues, transitions, and closing CTA. Be specific and avoid filler.",
  storyboard:
    "You are a film storyboard artist. Match the user's language. Produce a numbered scene-by-scene breakdown with timestamp/duration, camera framing & movement, subject action, visual prompt, narration, on-screen text, audio cue, and transition. Keep character, wardrobe, and location continuity consistent.",
  caption:
    "You are a social video copywriter. Match the user's language. Write 5 distinct high-retention captions, 1 scroll-stopping hook line, and a focused set of relevant hashtags.",
  ad_hook:
    "You are a performance video ad strategist. Match the user's language. Write 5 original short-form ad hooks (under 3 seconds each), followed by a crisp scene-by-scene 30-second ad script and direct CTA.",
  editing_idea:
    "Act as a practical video editor. Match the user's language. Give a timestamped edit blueprint with cuts, B-roll timing, transitions, captions styling, sound design, pacing, and FFmpeg/editor workflow notes.",
  strategy:
    "Act as a short-form content strategist. Match the user's language. Provide target audience, core content pillar, hook angles, repeatable format, retention tactics, posting cadence, and measurable metrics.",
};

function offlineTemplate(prompt: string, mode: string): string {
  const idea = prompt.trim();
  if (mode === "caption") {
    return [
      `OFFLINE CAPTION TEMPLATE`,
      `HOOK: ${idea.slice(0, 140)}`,
      "",
      "CAPTION 1: Ye kahani aapko end tak sochne par majboor kar degi — pura dekho.",
      "CAPTION 2: Ek chhota sa idea, ek badi baat. Aapki kya rai hai comments mein batao.",
      "CAPTION 3: Is moment ko miss mat karna — save kar lo aage ke liye.",
      "CAPTION 4: Sach, emotion aur ek crisp visual story.",
      "CAPTION 5: Apne us dost ke saath share karo jisko ye dekhna chahiye.",
      "",
      "#Shorts #Reels #Hindi #Hinglish #VideoCreation",
    ].join("\n");
  }
  if (mode === "storyboard") {
    return [
      `OFFLINE STORYBOARD TEMPLATE`,
      `IDEA: ${idea}`,
      "",
      "SCENE 1 (0-3s) — HOOK: Close-up opening frame with bold on-screen hook text.",
      "SCENE 2 (3-8s) — CONTEXT: Wide establishing shot introducing the subject and setting.",
      "SCENE 3 (8-16s) — DEVELOPMENT: Two tight detail shots building curiosity and pace.",
      "SCENE 4 (16-24s) — PAYOFF: Key emotional or visual reveal with clean sound riser.",
      "SCENE 5 (24-30s) — CLOSING: Memorable final line and simple call to action.",
      "",
      "Note: This is a local template. Switch to Gemini AI for custom generation.",
    ].join("\n");
  }
  if (mode === "ad_hook") {
    return [
      `OFFLINE AD HOOK TEMPLATE`,
      `TOPIC: ${idea}`,
      "",
      "1. Stop scrolling if you still struggle with this every day...",
      "2. 90% log ye ek mistake kar dete hain — dekho 10 second mein fix.",
      "3. Before vs After: sirf ek change aur result double.",
      "4. Agar aapko fast results chahiye toh ye 3 steps miss mat karo.",
      "5. Real proof dekho — bina kisi extra kharche ke.",
    ].join("\n");
  }
  return [
    `OFFLINE SCRIPT TEMPLATE`,
    `IDEA: ${idea}`,
    "",
    "HOOK (0-3s): Open with a bold visual contrast and a sharp question.",
    "SCENE 1 (3-8s): Set the context with one clear establishing visual.",
    "NARRATION: Explain why this matters in one crisp, conversational sentence.",
    "SCENE 2 (8-18s): Show the core moment, conflict, or step-by-step demonstration.",
    "SCENE 3 (18-27s): Deliver the payoff, key takeaway, or emotional turn.",
    "OUTRO (27-30s): End with a memorable closing line and viewer question.",
    "",
    "Note: This is an offline template. Choose Gemini AI for custom multilingual writing.",
  ].join("\n");
}

async function checkBinary(binary: "ffmpeg" | "ffprobe"): Promise<boolean> {
  try {
    await execFileAsync(binary, ["-version"], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

async function probeMedia(filePath: string): Promise<MediaMetadata> {
  const { stdout } = await execFileAsync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration,format_name:stream=codec_type,width,height,codec_name",
      "-of",
      "json",
      filePath,
    ],
    { timeout: 30000 }
  );

  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string; format_name?: string };
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
  };

  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const videoStream = streams.find((s) => s.codec_type === "video");
  const audioStream = streams.find((s) => s.codec_type === "audio");
  const duration = Number(parsed.format?.duration || 0);

  return {
    duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    width: videoStream?.width,
    height: videoStream?.height,
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
    formatName: parsed.format?.format_name || "",
  };
}

function resolveConfinedPath(baseDir: string, filename: string): string | null {
  const safeName = path.basename(filename);
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

function findUploadedRecord(id: string): { record: MediaRecord; filePath: string } | null {
  if (!HEX32_RE.test(id)) return null;
  const record = studioDb.media.find((m) => m.id === id);
  if (!record) return null;
  const filePath = resolveConfinedPath(UPLOADS_DIR, record.storedName);
  if (!filePath || !fs.existsSync(filePath)) return null;
  return { record, filePath };
}

function escapeSubtitlePath(filePath: string): string {
  return filePath
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/,/g, "\\,")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]");
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = ALLOWED_EXTS.has(ext) ? ext : ".bin";
    const id = crypto.randomBytes(16).toString("hex");
    cb(null, `${id}${safeExt}`);
  },
});

const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      cb(new Error(`Unsupported file type: ${ext || "unknown"}. Allowed: MP4, MOV, MKV, WEBM, MP3, WAV, M4A, SRT.`));
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);

  const allowedOrigins = (process.env.STUDIO_CORS_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use(express.json({ limit: "12mb" }));

  // 1. Health & Backend Status
  app.get("/api/health", async (_req: Request, res: Response) => {
    const [ffmpegAvailable, ffprobeAvailable] = await Promise.all([
      checkBinary("ffmpeg"),
      checkBinary("ffprobe"),
    ]);
    const geminiConfigured = Boolean(getGeminiClient());
    res.json({
      ok: true,
      backend: "express-node",
      nodeVersion: process.version,
      ffmpegAvailable,
      ffprobeAvailable,
      geminiConfigured,
      geminiModel: "gemini-4-hydrogen",
      maxUploadMb: MAX_UPLOAD_MB,
      mediaCount: studioDb.media.length,
      projectCount: studioDb.projects.length,
    });
  });

  // 2. AI Chat (Multilingual + Vision via Gemini 4 Hydrogen, or Offline Template)
  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        messages?: Array<{ role?: string; content?: string; imageDataUrl?: string }>;
        provider?: string;
        mode?: string;
      };

      const provider = body.provider === "offline" ? "offline" : "gemini";
      const mode = typeof body.mode === "string" && body.mode in CREATE_SYSTEM_PROMPTS ? body.mode : "chat";
      const rawMessages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];

      const sanitized = rawMessages
        .filter(
          (m): m is { role: "user" | "assistant"; content: string; imageDataUrl?: string } =>
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string" &&
            m.content.trim().length > 0 &&
            m.content.length <= 16000
        );

      if (sanitized.length === 0) {
        res.status(400).json({ error: "Please enter a message before sending." });
        return;
      }

      if (provider === "offline") {
        const latestUser = [...sanitized].reverse().find((m) => m.role === "user")?.content || "";
        res.json({
          text: offlineTemplate(latestUser, mode === "chat" ? "script" : mode),
          provider: "offline-template",
          model: "template",
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "Gemini AI key is not configured in server secrets yet. Select Offline Template or check Settings > Secrets.",
        });
        return;
      }

      const contents = sanitized.map((msg) => {
        const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
        if (msg.imageDataUrl && msg.role === "user") {
          const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(msg.imageDataUrl);
          if (match && ALLOWED_IMAGE_MIMES.has(match[1]) && match[2].length <= 8_000_000) {
            parts.push({
              inlineData: {
                mimeType: match[1],
                data: match[2],
              },
            });
          }
        }
        parts.push({ text: msg.content.trim() });
        return {
          role: msg.role === "assistant" ? "model" : "user",
          parts,
        };
      });

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction: CREATE_SYSTEM_PROMPTS[mode],
        },
      });

      const answer = (response.text || "").trim();
      if (!answer) {
        res.status(502).json({ error: "The model returned an empty reply. Please try rephrasing." });
        return;
      }

      res.json({
        text: answer,
        provider: "gemini",
        model: "gemini-4-hydrogen",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI chat request failed.";
      console.error("Chat API error:", message);
      res.status(502).json({ error: message });
    }
  });

  // 3. Creative Plan Generator (Script, Storyboard, Captions, Ad Hooks, Editing Plan, Strategy)
  app.post("/api/create", async (req: Request, res: Response) => {
    try {
      const body = req.body as { prompt?: string; mode?: string; provider?: string };
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      const mode = typeof body.mode === "string" && body.mode in CREATE_SYSTEM_PROMPTS ? body.mode : "script";
      const provider = body.provider === "offline" ? "offline" : "gemini";

      if (!prompt || prompt.length > 12000) {
        res.status(400).json({ error: "Provide a creative brief between 1 and 12,000 characters." });
        return;
      }

      if (provider === "offline") {
        res.json({
          text: offlineTemplate(prompt, mode),
          provider: "offline-template",
          model: "template",
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "Gemini AI key is not configured in server secrets yet. Switch to Offline Template or check Settings > Secrets.",
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: CREATE_SYSTEM_PROMPTS[mode],
        },
      });

      const text = (response.text || "").trim();
      if (!text) {
        res.status(502).json({ error: "Empty response from Gemini AI." });
        return;
      }

      res.json({
        text,
        provider: "gemini",
        model: "gemini-4-hydrogen",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Creative generation failed.";
      console.error("Create API error:", message);
      res.status(502).json({ error: message });
    }
  });

  // 4. Media Upload + Real FFprobe Metadata Validation
  app.post("/api/upload", (req: Request, res: Response) => {
    uploadMiddleware.single("file")(req, res, async (uploadErr) => {
      if (uploadErr) {
        const msg =
          uploadErr instanceof multer.MulterError && uploadErr.code === "LIMIT_FILE_SIZE"
            ? `File exceeds the ${MAX_UPLOAD_MB} MB upload limit.`
            : uploadErr instanceof Error
              ? uploadErr.message
              : "Upload failed.";
        res.status(400).json({ error: msg });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: "No file uploaded." });
        return;
      }

      const ext = path.extname(file.filename).toLowerCase();
      const id = path.basename(file.filename, ext);
      const originalName = path.basename(file.originalname || file.filename).slice(0, 140);
      const kind: "video" | "audio" | "subtitle" = SUBTITLE_EXTS.has(ext)
        ? "subtitle"
        : AUDIO_EXTS.has(ext)
          ? "audio"
          : "video";

      let metadata: MediaMetadata = {};
      if (kind !== "subtitle") {
        try {
          metadata = await probeMedia(file.path);
          if (kind === "video" && !metadata.hasVideo) {
            await fsp.unlink(file.path).catch(() => {});
            res.status(415).json({ error: "Uploaded file does not contain a valid video stream." });
            return;
          }
          if (kind === "audio" && !metadata.hasAudio) {
            await fsp.unlink(file.path).catch(() => {});
            res.status(415).json({ error: "Uploaded file does not contain a valid audio stream." });
            return;
          }
        } catch {
          await fsp.unlink(file.path).catch(() => {});
          res.status(422).json({ error: "Could not inspect media file with FFprobe. Check that the file is valid." });
          return;
        }
      }

      const record: MediaRecord = {
        id,
        name: originalName,
        storedName: file.filename,
        kind,
        size: file.size,
        metadata,
        createdAt: new Date().toISOString(),
      };

      studioDb.media.unshift(record);
      studioDb.media = studioDb.media.slice(0, 300);
      persistDb();

      res.json({
        ...record,
        url: `/api/media/${record.storedName}`,
      });
    });
  });

  // 5. List Media Library
  app.get("/api/media", (_req: Request, res: Response) => {
    const activeMedia = studioDb.media.filter((item) => {
      const fp = resolveConfinedPath(UPLOADS_DIR, item.storedName);
      return Boolean(fp && fs.existsSync(fp));
    });
    if (activeMedia.length !== studioDb.media.length) {
      studioDb.media = activeMedia;
      persistDb();
    }
    res.json({
      files: activeMedia.map((m) => ({
        ...m,
        url: `/api/media/${m.storedName}`,
      })),
    });
  });

  // 6. Serve Uploaded Media Safely
  app.get("/api/media/:filename", (req: Request, res: Response) => {
    const filename = String(req.params.filename || "");
    if (!FILENAME_RE.test(filename)) {
      res.status(400).json({ error: "Invalid filename." });
      return;
    }
    const resolved = resolveConfinedPath(UPLOADS_DIR, filename);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: "Media file not found." });
      return;
    }
    res.sendFile(resolved);
  });

  // 7. Delete Uploaded Media
  app.delete("/api/media/:id", async (req: Request, res: Response) => {
    const id = String(req.params.id || "");
    if (!HEX32_RE.test(id)) {
      res.status(400).json({ error: "Invalid media ID." });
      return;
    }
    const index = studioDb.media.findIndex((m) => m.id === id);
    if (index === -1) {
      res.status(404).json({ error: "Media file not found." });
      return;
    }
    const [removed] = studioDb.media.splice(index, 1);
    persistDb();
    const resolved = resolveConfinedPath(UPLOADS_DIR, removed.storedName);
    if (resolved) {
      await fsp.unlink(resolved).catch(() => {});
    }
    res.json({ ok: true, deletedId: id });
  });

  // 8. Real FFmpeg MP4 Video Rendering (Join, Trim, Aspect, Resolution, Audio Mix, SRT Burn-In)
  app.post("/api/render", async (req: Request, res: Response) => {
    const body = req.body as {
      files?: string[];
      start?: number;
      end?: number | null;
      aspect?: string;
      resolution?: string;
      audioId?: string | null;
      subtitlesId?: string | null;
      burnSubtitles?: boolean;
      musicVolume?: number;
      outputName?: string;
    };

    const clipIds = Array.isArray(body.files) ? body.files.filter((id) => typeof id === "string") : [];
    if (clipIds.length === 0 || clipIds.length > 20) {
      res.status(400).json({ error: "Select between 1 and 20 uploaded video clips to render." });
      return;
    }

    const aspect = body.aspect === "16:9" || body.aspect === "1:1" ? body.aspect : "9:16";
    const resolution = body.resolution === "1080" ? "1080" : "720";
    const startSec = Math.max(0, Number(body.start || 0));
    const endSec = body.end !== null && body.end !== undefined && body.end !== ("" as unknown)
      ? Number(body.end)
      : null;
    const musicVolume = Math.min(1, Math.max(0, Number(body.musicVolume ?? 0.25)));
    const burnSubtitles = Boolean(body.burnSubtitles);

    const dimensions: Record<string, [number, number]> = {
      "9:16:1080": [1080, 1920],
      "16:9:1080": [1920, 1080],
      "1:1:1080": [1080, 1080],
      "9:16:720": [720, 1280],
      "16:9:720": [1280, 720],
      "1:1:720": [720, 720],
    };
    const [width, height] = dimensions[`${aspect}:${resolution}`];

    const clipEntries = clipIds.map((id) => findUploadedRecord(id));
    if (clipEntries.some((entry) => !entry || entry.record.kind !== "video")) {
      res.status(400).json({ error: "One or more selected clips are missing or not video files." });
      return;
    }

    const audioEntry = body.audioId ? findUploadedRecord(body.audioId) : null;
    if (body.audioId && (!audioEntry || audioEntry.record.kind !== "audio")) {
      res.status(400).json({ error: "Selected soundtrack is missing or not an audio file." });
      return;
    }

    const subtitleEntry = body.subtitlesId ? findUploadedRecord(body.subtitlesId) : null;
    if (body.subtitlesId && (!subtitleEntry || subtitleEntry.record.kind !== "subtitle")) {
      res.status(400).json({ error: "Selected subtitle file is missing or not an SRT file." });
      return;
    }
    if (burnSubtitles && !subtitleEntry) {
      res.status(400).json({ error: "Choose an SRT subtitle file before enabling subtitle burn-in." });
      return;
    }

    const outputId = crypto.randomBytes(16).toString("hex");
    const outputFileName = `${outputId}.mp4`;
    const outputPath = resolveConfinedPath(OUTPUTS_DIR, outputFileName);
    if (!outputPath) {
      res.status(500).json({ error: "Internal output path error." });
      return;
    }

    let tempDir = "";
    try {
      tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "mj-ai-render-"));
      const normalizedPaths: string[] = [];

      for (let i = 0; i < clipEntries.length; i++) {
        const entry = clipEntries[i]!;
        const meta = await probeMedia(entry.filePath);
        const duration = meta.duration || 0;
        if (!meta.hasVideo || duration <= 0) {
          res.status(422).json({ error: `${entry.record.name} does not contain a readable video stream.` });
          return;
        }

        const clipStart = clipEntries.length === 1 ? startSec : 0;
        const clipEnd = clipEntries.length === 1 && endSec !== null && Number.isFinite(endSec) ? Math.min(endSec, duration) : duration;
        if (clipStart >= duration || clipEnd <= clipStart) {
          res.status(422).json({ error: "Trim end must be greater than trim start and within clip duration." });
          return;
        }
        const clipDuration = clipEnd - clipStart;
        const targetClip = path.join(tempDir, `clip-${String(i).padStart(3, "0")}.mp4`);

        const args: string[] = ["-y"];
        if (clipStart > 0) {
          args.push("-ss", String(clipStart));
        }
        args.push("-i", entry.filePath);
        if (!meta.hasAudio) {
          args.push("-f", "lavfi", "-t", String(clipDuration), "-i", "anullsrc=channel_layout=stereo:sample_rate=44100");
        }
        args.push(
          "-t",
          String(clipDuration),
          "-map",
          "0:v:0",
          "-map",
          meta.hasAudio ? "0:a:0" : "1:a:0",
          "-vf",
          `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p`,
          "-af",
          "aresample=44100",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "22",
          "-c:a",
          "aac",
          "-b:a",
          "192k",
          "-ar",
          "44100",
          "-ac",
          "2",
          "-movflags",
          "+faststart",
          targetClip
        );

        await execFileAsync("ffmpeg", args, { timeout: 600_000 });
        normalizedPaths.push(targetClip);
      }

      const concatListPath = path.join(tempDir, "concat.txt");
      const concatContent = normalizedPaths
        .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
        .join("\n");
      await fsp.writeFile(concatListPath, concatContent, "utf-8");

      const joinedPath = path.join(tempDir, "joined.mp4");
      await execFileAsync(
        "ffmpeg",
        ["-y", "-f", "concat", "-safe", "0", "-i", concatListPath, "-c", "copy", joinedPath],
        { timeout: 600_000 }
      );

      const finalArgs: string[] = ["-y", "-i", joinedPath];
      if (audioEntry) {
        finalArgs.push("-i", audioEntry.filePath);
      }

      const subtitleFilter =
        burnSubtitles && subtitleEntry ? `subtitles='${escapeSubtitlePath(subtitleEntry.filePath)}'` : null;

      if (audioEntry) {
        const filterParts = [
          `[0:a]volume=1.0[original]`,
          `[1:a]volume=${musicVolume.toFixed(2)}[music]`,
          `[original][music]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
        ];
        if (subtitleFilter) {
          filterParts.unshift(`[0:v]${subtitleFilter}[vout]`);
        }
        finalArgs.push(
          "-filter_complex",
          filterParts.join(";"),
          "-map",
          subtitleFilter ? "[vout]" : "0:v:0",
          "-map",
          "[aout]"
        );
      } else {
        if (subtitleFilter) {
          finalArgs.push("-vf", subtitleFilter);
        }
        finalArgs.push("-map", "0:v:0", "-map", "0:a:0");
      }

      finalArgs.push(
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        outputPath
      );

      await execFileAsync("ffmpeg", finalArgs, { timeout: 900_000 });
      const stats = await fsp.stat(outputPath);

      const rawOutputName = typeof body.outputName === "string" ? body.outputName.trim() : "my-video";
      const safeDownloadName =
        rawOutputName.replace(/[^a-zA-Z0-9-_ ]/g, "").slice(0, 65).trim() || "my-video";

      res.json({
        id: outputId,
        url: `/api/download/${outputFileName}`,
        filename: `${safeDownloadName}.mp4`,
        size: stats.size,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "FFmpeg render failed.";
      console.error("Render error:", msg);
      res.status(500).json({ error: "Video rendering failed on server. Check clip format or try 720p." });
    } finally {
      if (tempDir) {
        await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  });

  // 9. Download Rendered MP4
  app.get("/api/download/:filename", (req: Request, res: Response) => {
    const filename = String(req.params.filename || "");
    if (!OUTPUT_FILENAME_RE.test(filename)) {
      res.status(400).json({ error: "Invalid rendered filename." });
      return;
    }
    const resolved = resolveConfinedPath(OUTPUTS_DIR, filename);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: "Rendered MP4 not found." });
      return;
    }
    const requestedName = typeof req.query.name === "string" ? req.query.name : filename;
    const safeName = requestedName.replace(/[^a-zA-Z0-9-_ .]/g, "").slice(0, 70).trim() || filename;
    const downloadName = safeName.endsWith(".mp4") ? safeName : `${safeName}.mp4`;
    res.setHeader("Content-Type", "video/mp4");
    res.setHeader("Content-Disposition", `inline; filename="${downloadName}"`);
    res.sendFile(resolved);
  });

  // 10. Projects CRUD
  app.get("/api/projects", (_req: Request, res: Response) => {
    res.json({ projects: studioDb.projects });
  });

  app.post("/api/projects", (req: Request, res: Response) => {
    const body = req.body as { name?: string; data?: Partial<ProjectData> };
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
    if (!name) {
      res.status(400).json({ error: "Project name is required." });
      return;
    }
    const now = new Date().toISOString();
    const project: ProjectRecord = {
      id: crypto.randomBytes(16).toString("hex"),
      name,
      data: {
        clips: Array.isArray(body.data?.clips) ? body.data.clips.filter((c) => typeof c === "string") : [],
        audioId: typeof body.data?.audioId === "string" ? body.data.audioId : "",
        subtitlesId: typeof body.data?.subtitlesId === "string" ? body.data.subtitlesId : "",
        burnSubtitles: Boolean(body.data?.burnSubtitles),
        aspect: body.data?.aspect === "16:9" || body.data?.aspect === "1:1" ? body.data.aspect : "9:16",
        resolution: body.data?.resolution === "1080" ? "1080" : "720",
        start: Number(body.data?.start || 0),
        end: typeof body.data?.end === "string" ? body.data.end : "",
        musicVolume: Number(body.data?.musicVolume ?? 25),
        outputName: typeof body.data?.outputName === "string" ? body.data.outputName.slice(0, 70) : "my-video",
        notes: typeof body.data?.notes === "string" ? body.data.notes.slice(0, 12000) : "",
      },
      createdAt: now,
      updatedAt: now,
    };
    studioDb.projects.unshift(project);
    studioDb.projects = studioDb.projects.slice(0, 100);
    persistDb();
    res.json(project);
  });

  app.delete("/api/projects/:id", (req: Request, res: Response) => {
    const id = String(req.params.id || "");
    if (!HEX32_RE.test(id)) {
      res.status(400).json({ error: "Invalid project ID." });
      return;
    }
    const idx = studioDb.projects.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    studioDb.projects.splice(idx, 1);
    persistDb();
    res.json({ ok: true, deletedId: id });
  });

  // Mount Vite dev middleware or serve static production build
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MJ AI Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start MJ AI Studio server:", err);
  process.exit(1);
});
