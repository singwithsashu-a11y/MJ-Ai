const API_BASE_KEY = "mj-ai-custom-backend-url";

export function getSavedApiBase(): string {
  try {
    return (localStorage.getItem(API_BASE_KEY) || "").trim().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function setSavedApiBase(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, "");
  try {
    if (cleaned) {
      localStorage.setItem(API_BASE_KEY, cleaned);
    } else {
      localStorage.removeItem(API_BASE_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
  return cleaned;
}

export function resolveApiUrl(path: string, customBase?: string): string {
  const base = (customBase !== undefined ? customBase : getSavedApiBase()).replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  customBase?: string
): Promise<T> {
  const response = await fetch(resolveApiUrl(path, customBase), options);
  const payload = (await response.json().catch(() => ({}))) as { error?: string; detail?: string };
  if (!response.ok) {
    throw new Error(payload.error || payload.detail || `Server responded with HTTP ${response.status}`);
  }
  return payload as T;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "—";
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, "0")}s` : `${secs}s`;
}
