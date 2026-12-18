import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const RefreshRequestSchema = z.object({}).strict();
const ArbeitnowJobSchema = z.object({
  slug: z.string().min(1).max(240),
  title: z.string().min(1).max(240),
  company_name: z.string().min(1).max(240),
  location: z.string().max(400).optional().nullable(),
  remote: z.boolean().optional().default(false),
  url: z.string().url().refine((value) => value.startsWith("https://")),
  created_at: z.number().optional().nullable(),
  description: z.string().max(100_000),
  tags: z.array(z.string().max(100)).max(100).optional().default([]),
  job_types: z.array(z.string().max(100)).max(20).optional().default([]),
}).passthrough();
const ArbeitnowResponseSchema = z.object({ data: z.array(ArbeitnowJobSchema).max(1000) }).passthrough();

const RemotiveJobSchema = z.object({
  id: z.union([z.number(), z.string()]),
  title: z.string().min(1).max(240),
  company_name: z.string().min(1).max(240),
  company_logo: z.string().url().optional().nullable(),
  candidate_required_location: z.string().max(400).optional().nullable(),
  category: z.string().max(160).optional().nullable(),
  job_type: z.string().max(100).optional().nullable(),
  url: z.string().url().refine((value) => value.startsWith("https://")),
  publication_date: z.string().optional().nullable(),
  salary: z.string().max(240).optional().nullable(),
  description: z.string().max(100_000),
  tags: z.array(z.string().max(100)).max(100).optional().default([]),
}).passthrough();
const RemotiveResponseSchema = z.object({ jobs: z.array(RemotiveJobSchema).max(5000) }).passthrough();

type JobRow = {
  source: "arbeitnow" | "remotive";
  external_id: string;
  title: string;
  company_name: string;
  company_logo: string | null;
  location: string | null;
  country: string | null;
  is_remote: boolean;
  job_type: string | null;
  required_skills: string[];
  qualification: null;
  minimum_experience: null;
  salary_text: string | null;
  description: string;
  source_url: string;
  application_url: string;
  published_at: string | null;
  source_updated_at: null;
  visa_sponsorship: null;
  work_authorization: null;
  relocation_available: null;
  last_seen_at: string;
  is_active: true;
  updated_at: string;
};

function jsonResponse(body: Record<string, unknown>, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Access-Control-Allow-Origin": origin ?? "*",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      Vary: "Origin",
    },
  });
}

function plainText(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(p|li|h[1-6]|div|section|ul|ol)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\t ]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 40_000);
}

function validRecentDate(value: Date | null) {
  if (!value || Number.isNaN(value.getTime())) return null;
  const ageMs = Date.now() - value.getTime();
  if (ageMs < -24 * 60 * 60 * 1000 || ageMs > 120 * 24 * 60 * 60 * 1000) return null;
  return value.toISOString();
}

async function fetchJson(url: string) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Provider returned ${response.status}.`);
  return await response.json();
}

function mapArbeitnowJob(job: z.infer<typeof ArbeitnowJobSchema>, now: string, country: "Europe" | "United Kingdom"): JobRow | null {
  const publishedAt = job.created_at ? validRecentDate(new Date(job.created_at * 1000)) : null;
  if (!publishedAt) return null;
  return {
    source: "arbeitnow",
    external_id: `${country.toLowerCase().replace(/ /g, "-")}:${job.slug}`,
    title: job.title.trim(),
    company_name: job.company_name.trim(),
    company_logo: null,
    location: job.location?.trim() || "Europe",
    country,
    is_remote: job.remote,
    job_type: job.job_types[0] ?? null,
    required_skills: [...new Set(job.tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 40),
    qualification: null,
    minimum_experience: null,
    salary_text: null,
    description: plainText(job.description),
    source_url: job.url,
    application_url: job.url,
    published_at: publishedAt,
    source_updated_at: null,
    visa_sponsorship: null,
    work_authorization: null,
    relocation_available: null,
    last_seen_at: now,
    is_active: true,
    updated_at: now,
  };
}

function mapRemotiveJob(job: z.infer<typeof RemotiveJobSchema>, now: string): JobRow | null {
  const publishedAt = job.publication_date ? validRecentDate(new Date(job.publication_date)) : null;
  if (!publishedAt) return null;
  return {
    source: "remotive",
    external_id: String(job.id),
    title: job.title.trim(),
    company_name: job.company_name.trim(),
    company_logo: job.company_logo?.startsWith("https://") ? job.company_logo : null,
    location: job.candidate_required_location?.trim() || "Remote — location eligibility not specified",
    country: null,
    is_remote: true,
    job_type: job.job_type ?? job.category ?? null,
    required_skills: [...new Set(job.tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 40),
    qualification: null,
    minimum_experience: null,
    salary_text: job.salary?.trim() || null,
    description: plainText(job.description),
    source_url: job.url,
    application_url: job.url,
    published_at: publishedAt,
    source_updated_at: null,
    visa_sponsorship: null,
    work_authorization: null,
    relocation_available: null,
    last_seen_at: now,
    is_active: true,
    updated_at: now,
  };
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website is not allowed to refresh the public job feed." }, 403, origin);
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);
  const cronAuthFailure = authenticateCronRequest(request);
  if (cronAuthFailure?.status === 401) return jsonResponse({ refreshed: false, sourceErrors: [] }, 200, origin);
  if (cronAuthFailure) return jsonResponse({ error: "The job feed refresh service is unavailable." }, cronAuthFailure.status, origin);
  const parsed = RefreshRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ error: "Some request details were invalid." }, 400, origin);

  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!cloudUrl || !serviceKey) return jsonResponse({ error: "The job feed refresh service is unavailable." }, 503, origin);

  const service = createClient(cloudUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const now = new Date();
  const nowIso = now.toISOString();
  const nextAllowed = new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString();
  try {
    const { data: claim, error: claimError } = await service.from("job_feed_refresh_state")
      .update({ next_refresh_after: nextAllowed, last_attempt_at: nowIso, last_error: null })
      .eq("id", 1)
      .lte("next_refresh_after", nowIso)
      .select("id")
      .maybeSingle();
    if (claimError) throw new Error("The job feed refresh window could not be checked.");
    if (!claim) {
      const { data: state } = await service.from("job_feed_refresh_state").select("next_refresh_after,last_success_at").eq("id", 1).maybeSingle();
      return jsonResponse({ refreshed: false, nextRefreshAt: state?.next_refresh_after ?? null, lastSuccessAt: state?.last_success_at ?? null }, 200, origin);
    }

    const refreshArbeitnowRegion = async (feedUrl: string, country: "Europe" | "United Kingdom") => {
      const raw = await fetchJson(feedUrl);
      const parsedFeed = ArbeitnowResponseSchema.safeParse(raw);
      if (!parsedFeed.success) throw new Error("Arbeitnow returned an unexpected response format.");
      const jobs = parsedFeed.data.data.map((job) => mapArbeitnowJob(job, nowIso, country)).filter((job): job is JobRow => !!job);
      const { error } = jobs.length ? await service.from("job_listings").upsert(jobs, { onConflict: "source,external_id" }) : { error: null };
      if (error) throw new Error("Arbeitnow listings could not be saved.");
      const { error: staleError } = await service.from("job_listings").update({ is_active: false, updated_at: nowIso }).eq("source", "arbeitnow").eq("country", country).lt("last_seen_at", new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString());
      if (staleError) throw new Error("Old Arbeitnow listings could not be retired.");
      return jobs.length;
    };

    const providers = await Promise.allSettled([
      refreshArbeitnowRegion("https://www.arbeitnow.com/api/job-board-api?page=1", "Europe"),
      refreshArbeitnowRegion("https://www.arbeitnow.co.uk/api/job-board-api?page=1", "United Kingdom"),
      (async () => {
        const raw = await fetchJson("https://remotive.com/api/remote-jobs?limit=100");
        const parsedFeed = RemotiveResponseSchema.safeParse(raw);
        if (!parsedFeed.success) throw new Error("Remotive returned an unexpected response format.");
        const jobs = parsedFeed.data.jobs.map((job) => mapRemotiveJob(job, nowIso)).filter((job): job is JobRow => !!job);
        const { error } = jobs.length ? await service.from("job_listings").upsert(jobs, { onConflict: "source,external_id" }) : { error: null };
        if (error) throw new Error("Remotive listings could not be saved.");
        const { error: staleError } = await service.from("job_listings").update({ is_active: false, updated_at: nowIso }).eq("source", "remotive").lt("last_seen_at", new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString());
        if (staleError) throw new Error("Old Remotive listings could not be retired.");
        return jobs.length;
      })(),
    ]);

    const counts: Record<string, number> = {};
    const errors: string[] = [];
    providers.forEach((result, index) => {
      const source = ["Arbeitnow Europe", "Arbeitnow UK", "Remotive remote"][index];
      if (result.status === "fulfilled") counts[source] = result.value;
      else {
        errors.push(source);
        console.error(`${source} job refresh failed:`, result.reason instanceof Error ? result.reason.message : "Unknown provider error");
      }
    });
    const succeeded = Object.keys(counts).length > 0;
    const { error: stateError } = await service.from("job_feed_refresh_state").update({
      last_success_at: succeeded ? nowIso : undefined,
      last_error: errors.length ? errors.join(", ") : null,
    }).eq("id", 1);
    if (stateError) console.error("Job feed refresh status could not be saved.");
    return jsonResponse({ refreshed: succeeded, counts, sourceErrors: errors, nextRefreshAt: nextAllowed }, 200, origin);
  } catch (error) {
    console.error("Scheduled job feed refresh failed:", error instanceof Error ? error.message : "Unknown error");
    await service.from("job_feed_refresh_state").update({ last_error: "Job providers could not be refreshed." }).eq("id", 1);
    return jsonResponse({ refreshed: false, sourceErrors: ["Job providers"], nextRefreshAt: nextAllowed }, 200, origin);
  }
});