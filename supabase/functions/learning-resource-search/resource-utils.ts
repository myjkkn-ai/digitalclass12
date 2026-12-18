export type ResourceAction = "pdf" | "youtube" | "practice";

export function buildSearchQuery(courseName: string, lessonTitle: string, chapter: string, action: ResourceAction): string {
  const topic = [courseName, lessonTitle, chapter].map((part) => part.trim()).filter(Boolean).join(" ");
  if (action === "pdf") return `Public downloadable PDF notes and study material for ${topic}`;
  if (action === "youtube") return `${topic} tutorial for beginners`;
  return `Practice exercises and questions for ${topic}`;
}

export function safeHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function isDirectPdfUrl(value: string): boolean {
  try {
    return /\.pdf$/i.test(new URL(value).pathname);
  } catch {
    return false;
  }
}

export function getYoutubeVideoId(value: string): string | null {
  if (!safeHttpsUrl(value)) return null;
  const url = new URL(value);
  let id = "";
  if (url.hostname === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] ?? "";
  else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
    id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] ?? "";
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export function formatIsoDuration(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function exaResults(results: unknown, action: "pdf" | "practice") {
  if (!Array.isArray(results)) return [];
  const seen = new Set<string>();
  const mapped: { title: string; url: string; source: string }[] = [];
  for (const result of results) {
    if (!result || typeof result !== "object") continue;
    const row = result as { title?: unknown; url?: unknown };
    if (!safeHttpsUrl(row.url) || (action === "pdf" && !isDirectPdfUrl(row.url))) continue;
    if (seen.has(row.url)) continue;
    seen.add(row.url);
    const parsed = new URL(row.url);
    mapped.push({
      title: typeof row.title === "string" && row.title.trim() ? row.title.trim().slice(0, 240) : action === "pdf" ? "PDF study notes" : "Practice resource",
      url: row.url,
      source: parsed.hostname.replace(/^www\./, ""),
    });
  }
  return mapped;
}