import { z } from "npm:zod@4.6.6";

export const JOOBLE_MARKETS = {
  us: { country: "United States", apiHost: "jooble.org", secretName: "JOOBLE_US_API_KEY" },
  gb: { country: "United Kingdom", apiHost: "uk.jooble.org", secretName: "JOOBLE_UK_API_KEY" },
  ca: { country: "Canada", apiHost: "ca.jooble.org", secretName: "JOOBLE_CANADA_API_KEY" },
  au: { country: "Australia", apiHost: "au.jooble.org", secretName: "JOOBLE_AUSTRALIA_API_KEY" },
  de: { country: "Germany", apiHost: "de.jooble.org", secretName: "JOOBLE_GERMANY_API_KEY" },
  fr: { country: "France", apiHost: "fr.jooble.org", secretName: "JOOBLE_FRANCE_API_KEY" },
  ae: { country: "United Arab Emirates", apiHost: "ae.jooble.org", secretName: "JOOBLE_UAE_API_KEY" },
  sg: { country: "Singapore", apiHost: "sg.jooble.org", secretName: "JOOBLE_SINGAPORE_API_KEY" },
  ja: { country: "Japan", apiHost: "ja.jooble.org", secretName: "JOOBLE_JAPAN_API_KEY" },
  in: { country: "India", apiHost: "in.jooble.org", secretName: "JOOBLE_INDIA_API_KEY" },
} as const;

export type JoobleMarketCode = keyof typeof JOOBLE_MARKETS;

export const JoobleSearchRequestSchema = z.object({
  countryCode: z.enum(Object.keys(JOOBLE_MARKETS) as [JoobleMarketCode, ...JoobleMarketCode[]]),
  keywords: z.string().trim().min(1).max(120),
  location: z.string().trim().min(1).max(160),
  page: z.number().int().min(1).max(20).default(1),
}).strict();

const JoobleCompanySchema = z.union([
  z.string().max(240),
  z.object({ name: z.string().max(240).optional(), display_name: z.string().max(240).optional() }).passthrough(),
]);

const JoobleJobSchema = z.object({
  id: z.union([z.string().min(1).max(180), z.number().finite()]),
  title: z.string().trim().min(1).max(240),
  company: JoobleCompanySchema.nullable().optional(),
  location: z.string().max(400).nullable().optional(),
  snippet: z.string().max(100_000).nullable().optional(),
  salary: z.union([z.string().max(240), z.number()]).nullable().optional(),
  type: z.string().max(160).nullable().optional(),
  link: z.string().url().refine((value) => value.startsWith("https://")),
  updated: z.union([z.string().max(100), z.number()]).nullable().optional(),
}).passthrough();

const JoobleResponseSchema = z.object({
  totalCount: z.union([z.number(), z.string()]).optional(),
  jobs: z.array(z.unknown()).max(100),
}).passthrough();

export type JoobleJobListing = {
  source: "jooble";
  external_id: string;
  title: string;
  company_name: string;
  company_logo: null;
  location: string | null;
  country: string;
  is_remote: boolean;
  job_type: string | null;
  required_skills: string[];
  qualification: null;
  minimum_experience: null;
  salary_text: string | null;
  description: string;
  source_url: string;
  application_url: string;
  published_at: null;
  source_updated_at: string | null;
  visa_sponsorship: null;
  work_authorization: null;
  relocation_available: null;
  last_seen_at: string;
  is_active: true;
  approval_status: "approved";
  recruiter_owner_id: null;
  reviewed_by: null;
  reviewed_at: null;
  approval_note: null;
  updated_at: string;
};

export type JoobleSearchResults = {
  totalCount: number;
  receivedCount: number;
  listings: JoobleJobListing[];
};

export function diagnoseJoobleSearchResponse(value: unknown) {
  const parsedResponse = JoobleResponseSchema.safeParse(value);
  if (!parsedResponse.success) return { receivedCount: 0, firstJobFields: [] as string[], firstJobIssues: ["unsupported-response-shape"] };
  const first = parsedResponse.data.jobs[0];
  if (!first || typeof first !== "object" || Array.isArray(first)) {
    return { receivedCount: parsedResponse.data.jobs.length, firstJobFields: [] as string[], firstJobIssues: ["first-job-is-not-an-object"] };
  }
  const fields = Object.keys(first as Record<string, unknown>).slice(0, 40);
  const parsedJob = JoobleJobSchema.safeParse(first);
  return {
    receivedCount: parsedResponse.data.jobs.length,
    firstJobFields: fields,
    firstJobIssues: parsedJob.success ? [] : parsedJob.error.issues.map((issue) => `${issue.path.join(".") || "job"}:${issue.code}`),
  };
}

function companyName(value: z.infer<typeof JoobleCompanySchema> | null | undefined): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (!value) return null;
  return value.name?.trim() || value.display_name?.trim() || null;
}

function plainText(value: string): string {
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

function sourceUpdatedAt(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function parseJoobleSearchResults(
  value: unknown,
  countryCode: JoobleMarketCode,
  nowIso: string,
): JoobleSearchResults | null {
  const parsedResponse = JoobleResponseSchema.safeParse(value);
  if (!parsedResponse.success) return null;

  const market = JOOBLE_MARKETS[countryCode];
  const seenSourcePages = new Set<string>();
  const listings = parsedResponse.data.jobs.flatMap((rawJob): JoobleJobListing[] => {
    const parsedJob = JoobleJobSchema.safeParse(rawJob);
    if (!parsedJob.success) return [];

    const job = parsedJob.data;
    const employer = companyName(job.company);
    if (!employer || !job.title.trim()) return [];

    const sourceUrl = new URL(job.link);
    const sourcePage = `${sourceUrl.hostname.toLocaleLowerCase()}${sourceUrl.pathname.replace(/\/+$/, "") || "/"}`;
    const externalId = `${countryCode}:${sourcePage}`;
    if (externalId.length > 240) return [];
    if (seenSourcePages.has(externalId)) return [];
    seenSourcePages.add(externalId);
    const location = job.location?.trim() || null;
    const jobType = job.type?.trim() || null;
    const searchableWorkMode = [job.title, location, jobType].filter(Boolean).join(" ");
    const salary = job.salary === null || job.salary === undefined ? null : String(job.salary).trim() || null;
    const description = plainText(job.snippet ?? "");

    return [{
      source: "jooble",
      external_id: externalId,
      title: job.title.trim(),
      company_name: employer.slice(0, 240),
      company_logo: null,
      location,
      country: market.country,
      is_remote: /\b(remote|work from home|telecommute)\b/i.test(searchableWorkMode),
      job_type: jobType,
      required_skills: [],
      qualification: null,
      minimum_experience: null,
      salary_text: salary?.slice(0, 240) ?? null,
      description,
      source_url: job.link,
      application_url: job.link,
      published_at: null,
      source_updated_at: sourceUpdatedAt(job.updated),
      visa_sponsorship: null,
      work_authorization: null,
      relocation_available: null,
      last_seen_at: nowIso,
      is_active: true,
      approval_status: "approved",
      recruiter_owner_id: null,
      reviewed_by: null,
      reviewed_at: null,
      approval_note: null,
      updated_at: nowIso,
    }];
  });

  const reportedTotal = Number(parsedResponse.data.totalCount ?? listings.length);
  return {
    totalCount: Number.isFinite(reportedTotal) && reportedTotal >= 0 ? Math.max(reportedTotal, listings.length) : listings.length,
    receivedCount: parsedResponse.data.jobs.length,
    listings,
  };
}