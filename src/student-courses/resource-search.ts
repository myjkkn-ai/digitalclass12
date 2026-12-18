export { youtubeVideoId } from "@/lib/learning-resource-links";

export type ResourceAction = "pdf" | "youtube" | "practice";

export type LearningResourceResult = {
  title: string;
  url: string;
  source: string;
  videoId?: string;
  thumbnailUrl?: string | null;
  channelName?: string | null;
  duration?: string | null;
  embeddable?: boolean;
};

export function buildLessonResourceQuery(courseName: string, lessonTitle: string, chapter: string, action: ResourceAction) {
  const context = [courseName, lessonTitle, chapter].map((part) => part.trim()).filter(Boolean).join(" ");
  if (action === "pdf") return `${context} PDF notes study material`;
  if (action === "youtube") return `${context} tutorial for beginners`;
  return `${context} practice questions exercises`;
}

export function formatVideoDuration(isoDuration: string | null | undefined): string | null {
  if (!isoDuration) return null;
  const match = isoDuration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  if (hours) return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function pdfViewerUrl(value: string): string {
  const url = new URL(value);
  if (url.hostname === "drive.google.com") {
    const fileId = url.pathname.match(/^\/file\/d\/([^/]+)/)?.[1] ?? url.searchParams.get("id");
    if (fileId) return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
  }
  if (/\.pdf$/i.test(url.pathname)) return value;
  return `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(value)}`;
}