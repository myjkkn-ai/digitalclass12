import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";
import { getCurrentAccountActivity } from "../_shared/account-access.ts";
import { buildSearchQuery, exaResults, formatIsoDuration, getYoutubeVideoId, safeHttpsUrl } from "./resource-utils.ts";

const RequestSchema = z.object({
  lessonId: z.string().uuid(),
  action: z.enum(["pdf", "youtube", "practice"]),
}).strict();

const EXA_GATEWAY_URL = "https://connector-gateway.lovable.dev/exa/search";
const YOUTUBE_API_BASE = "https://youtube.googleapis.com/youtube/v3";

type ResourceItem = {
  title: string;
  url: string;
  source: string;
  videoId?: string;
  thumbnailUrl?: string | null;
  channelName?: string | null;
  duration?: string | null;
  embeddable?: boolean;
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function sourceFromUrl(value: string) {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "Learning resource";
  }
}

function makeCustomPdf(url: string | null, title: string): ResourceItem | null {
  if (!url || !safeHttpsUrl(url)) return null;
  return { title: `${title} · administrator resource`, url, source: sourceFromUrl(url) };
}

function makeCustomVideo(url: string | null, title: string): ResourceItem | null {
  if (!url) return null;
  const videoId = getYoutubeVideoId(url);
  if (!videoId) return null;
  return { title, url, source: "YouTube", videoId, embeddable: false };
}

async function searchExa(query: string, action: "pdf" | "practice") {
  const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");
  const connectionKey = Deno.env.get("EXA_CONNECTION_KEY");
  if (!lovableApiKey || !connectionKey) return { unavailable: true as const, results: [] as ResourceItem[] };

  const response = await fetch(EXA_GATEWAY_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableApiKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, type: "auto", numResults: 10, contents: { highlights: true } }),
  });
  if (!response.ok) {
    const details = (await response.text().catch(() => "")).slice(0, 500);
    console.error(`Exa search failed (${response.status}): ${details}`);
    return { unavailable: false as const, error: true as const, status: response.status, results: [] as ResourceItem[] };
  }
  const payload = await response.json().catch(() => null);
  return { unavailable: false as const, error: false as const, results: exaResults(payload?.results, action) as ResourceItem[] };
}

type YoutubeDetails = {
  title?: string;
  channelName?: string;
  thumbnailUrl?: string | null;
  duration?: string | null;
  embeddable?: boolean;
};

async function youtubeDetails(apiKey: string, videoIds: string[]): Promise<Map<string, YoutubeDetails> | null> {
  if (!videoIds.length) return new Map();
  const url = new URL(`${YOUTUBE_API_BASE}/videos`);
  url.searchParams.set("part", "snippet,contentDetails,status");
  url.searchParams.set("id", videoIds.join(","));
  url.searchParams.set("key", apiKey);
  const response = await fetch(url);
  if (!response.ok) {
    const details = (await response.text().catch(() => "")).slice(0, 500);
    console.error(`YouTube video details failed (${response.status}): ${details}`);
    return null;
  }
  const payload = await response.json().catch(() => null);
  const rows = Array.isArray(payload?.items) ? payload.items : [];
  const details = new Map<string, YoutubeDetails>();
  for (const row of rows) {
    if (typeof row?.id !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(row.id)) continue;
    const thumbnail = row.snippet?.thumbnails?.high?.url ?? row.snippet?.thumbnails?.medium?.url ?? row.snippet?.thumbnails?.default?.url;
    details.set(row.id, {
      title: typeof row.snippet?.title === "string" ? row.snippet.title.slice(0, 240) : undefined,
      channelName: typeof row.snippet?.channelTitle === "string" ? row.snippet.channelTitle.slice(0, 160) : undefined,
      thumbnailUrl: safeHttpsUrl(thumbnail) ? thumbnail : null,
      duration: formatIsoDuration(row.contentDetails?.duration),
      embeddable: row.status?.embeddable === true,
    });
  }
  return details;
}

async function searchYoutube(query: string, apiKey: string) {
  const url = new URL(`${YOUTUBE_API_BASE}/search`);
  url.searchParams.set("part", "snippet");
  url.searchParams.set("q", query);
  url.searchParams.set("type", "video");
  url.searchParams.set("maxResults", "8");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("safeSearch", "moderate");
  url.searchParams.set("key", apiKey);
  const response = await fetch(url);
  if (!response.ok) {
    const details = (await response.text().catch(() => "")).slice(0, 500);
    console.error(`YouTube search failed (${response.status}): ${details}`);
    return null;
  }
  const payload = await response.json().catch(() => null);
  const rawItems: unknown[] = Array.isArray(payload?.items) ? payload.items : [];
  type YoutubeCandidate = { videoId: string; title: string; channelName: string; thumbnailUrl: string | null };
  const candidates: YoutubeCandidate[] = rawItems.flatMap((value: unknown): YoutubeCandidate[] => {
    if (!value || typeof value !== "object") return [];
    const item = value as Record<string, any>;
    const id = item.id?.videoId;
    const snippet = item.snippet;
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(id) || typeof snippet?.title !== "string") return [];
    const thumbnail = snippet.thumbnails?.high?.url ?? snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url;
    return [{ videoId: id, title: snippet.title.slice(0, 240), channelName: typeof snippet.channelTitle === "string" ? snippet.channelTitle.slice(0, 160) : "YouTube", thumbnailUrl: safeHttpsUrl(thumbnail) ? thumbnail : null }];
  });
  const detailMap = await youtubeDetails(apiKey, candidates.map((item) => item.videoId));
  const results: ResourceItem[] = candidates.flatMap((item) => {
    const detail = detailMap?.get(item.videoId);
    if (detailMap && !detail) return [];
    return [{
      title: detail?.title ?? item.title,
      url: `https://www.youtube.com/watch?v=${item.videoId}`,
      source: detail?.channelName ?? item.channelName,
      videoId: item.videoId,
      thumbnailUrl: detail?.thumbnailUrl ?? item.thumbnailUrl,
      duration: detail?.duration ?? null,
      embeddable: detail ? detail.embeddable === true : true,
    }];
  });
  return results;
}

async function enrichCustomVideo(video: ResourceItem, apiKey: string | undefined): Promise<ResourceItem> {
  if (!apiKey || !video.videoId) return video;
  const details = await youtubeDetails(apiKey, [video.videoId]);
  const detail = details?.get(video.videoId);
  if (!detail) return video;
  return {
    ...video,
    title: detail.title ?? video.title,
    source: detail.channelName ?? video.source,
    thumbnailUrl: detail.thumbnailUrl ?? null,
    duration: detail.duration ?? null,
    embeddable: detail.embeddable === true,
  };
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405);

  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ error: "Choose a lesson resource to search." }, 400);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
  if (!token) return jsonResponse({ error: "Sign in to search learning resources." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return jsonResponse({ error: "Resource search is temporarily unavailable." }, 503);

  try {
    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: identity, error: identityError } = await caller.auth.getUser(token);
    if (identityError || !identity.user) return jsonResponse({ error: "Sign in to search learning resources." }, 401);

    const accountActivity = await getCurrentAccountActivity(() => caller.rpc("is_current_user_active"));
    if (accountActivity === "unavailable") return jsonResponse({ error: "Your account access could not be verified." }, 503);
    if (accountActivity !== "active") return jsonResponse({ error: "An active account is required to search learning resources." }, 403);

    const service = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: lesson, error: lessonError } = await service
      .from("study_materials")
      .select("id, subject_id, title, chapter, description, is_published, pdf_resource_url, youtube_video_url, resource_search_mode")
      .eq("id", parsed.data.lessonId)
      .eq("is_published", true)
      .maybeSingle();
    if (lessonError) return jsonResponse({ error: "The lesson could not be verified." }, 503);
    if (!lesson) return jsonResponse({ error: "This lesson is not available." }, 404);

    const { data: course, error: courseError } = await service
      .from("subjects")
      .select("name, is_published")
      .eq("id", lesson.subject_id)
      .eq("is_published", true)
      .maybeSingle();
    if (courseError) return jsonResponse({ error: "The course could not be verified." }, 503);
    if (!course) return jsonResponse({ error: "This lesson is not available." }, 404);

    const action = parsed.data.action;
    const searchQuery = buildSearchQuery(course.name, lesson.title, lesson.chapter ?? "", action);
    const manualPdf = makeCustomPdf(lesson.pdf_resource_url, lesson.title);
    const manualVideo = makeCustomVideo(lesson.youtube_video_url, lesson.title);
    const isManual = lesson.resource_search_mode === "manual";

    if (action === "pdf") {
      if (isManual) return jsonResponse({ results: manualPdf ? [manualPdf] : [] });
      const searched = await searchExa(searchQuery, "pdf");
      if (searched.unavailable) {
        return manualPdf
          ? jsonResponse({ results: [manualPdf], note: "Showing the administrator resource; automatic PDF search is not enabled yet." })
          : jsonResponse({ error: "Automatic PDF search is not enabled for this project yet." }, 503);
      }
      if (searched.error) {
        return manualPdf
          ? jsonResponse({ results: [manualPdf], note: "Automatic search is unavailable; showing the administrator resource." })
          : jsonResponse({ error: "PDF search is temporarily unavailable. Try again later." }, 502);
      }
      const results = [...(manualPdf ? [manualPdf] : []), ...searched.results];
      return jsonResponse({ results: results.filter((item, index) => results.findIndex((candidate) => candidate.url === item.url) === index) });
    }

    if (action === "practice") {
      const searched = await searchExa(searchQuery, "practice");
      if (searched.unavailable) return jsonResponse({ error: "Practice search is not enabled for this project yet." }, 503);
      if (searched.error) return jsonResponse({ error: "Practice search is temporarily unavailable. Try again later." }, 502);
      return jsonResponse({ results: searched.results });
    }

    const youtubeApiKey = Deno.env.get("YOUTUBE_DATA_API_KEY");
    if (isManual) {
      if (!manualVideo) return jsonResponse({ results: [] });
      return jsonResponse({ results: [await enrichCustomVideo(manualVideo, youtubeApiKey)] });
    }
    if (!youtubeApiKey) {
      return manualVideo
        ? jsonResponse({ results: [manualVideo], note: "Add a YouTube API key to load channel, duration, and embedding details." })
        : jsonResponse({ error: "YouTube search is not configured for this project yet." }, 503);
    }
    const searchedVideos = await searchYoutube(searchQuery, youtubeApiKey);
    if (!searchedVideos) {
      return manualVideo
        ? jsonResponse({ results: [manualVideo], note: "YouTube search is unavailable; showing the administrator resource." })
        : jsonResponse({ error: "YouTube search is temporarily unavailable. Try again later." }, 502);
    }
    const results = [...(manualVideo ? [await enrichCustomVideo(manualVideo, youtubeApiKey)] : []), ...searchedVideos];
    return jsonResponse({ results: results.filter((item, index) => results.findIndex((candidate) => candidate.videoId === item.videoId) === index) });
  } catch {
    return jsonResponse({ error: "Learning resources could not be loaded. Please try again." }, 503);
  }
});