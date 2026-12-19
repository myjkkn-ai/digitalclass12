import type { Tables } from "@/integrations/supabase/types";
import { isIndianJobLocation } from "./job-listings";

type FilterableListing = Pick<Tables<"job_listings">, "title" | "company_name" | "location" | "country" | "is_remote" | "job_type" | "required_skills" | "minimum_experience">
  & Partial<Pick<Tables<"job_listings">, "qualification" | "salary_text">>;
export type JobRegionFilter = "all" | "europe" | "remote" | "india" | "local" | "foreign";

export type JobTextFilters = {
  role?: string;
  location?: string;
  country?: string;
  state?: string;
  city?: string;
  district?: string;
  area?: string;
  skill?: string;
  company?: string;
  experience?: string;
  qualification?: string;
  salaryMin?: string;
  salaryMax?: string;
  jobType?: string;
  workMode?: string;
  studentLocation?: string | string[];
};

function includesFilter(values: Array<string | null>, filter: string | undefined) {
  const needle = filter?.trim().toLocaleLowerCase() ?? "";
  return !needle || values.some((value) => value?.toLocaleLowerCase().includes(needle));
}

function matchesExperience(value: string | null, filter: string | undefined) {
  const needle = filter?.trim().toLocaleLowerCase() ?? "";
  return !needle || Boolean(value?.toLocaleLowerCase().includes(needle));
}

function normalizedCategory(value: string) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function matchesCategory(value: string | null, filter: string | undefined) {
  const needle = filter?.trim() ?? "";
  return !needle || normalizedCategory(value ?? "").includes(normalizedCategory(needle));
}

function matchesSalaryRange(value: string | null | undefined, minValue: string | undefined, maxValue: string | undefined) {
  const min = minValue?.trim() ? Number(minValue) : null;
  const max = maxValue?.trim() ? Number(maxValue) : null;
  if (min === null && max === null) return true;
  if ((min !== null && (!Number.isFinite(min) || min < 0)) || (max !== null && (!Number.isFinite(max) || max < 0))) return false;
  if (!value) return false;

  const amounts = [...value.matchAll(/\d[\d,]*(?:\.\d+)?\s*[kKmM]?/g)].map(([match]) => {
    const normalized = match.replace(/,/g, "").trim();
    const multiplier = /k$/i.test(normalized) ? 1_000 : /m$/i.test(normalized) ? 1_000_000 : 1;
    return Number(normalized.replace(/[kKmM]$/i, "")) * multiplier;
  }).filter(Number.isFinite);
  if (!amounts.length) return false;
  const lower = Math.min(...amounts);
  const upper = Math.max(...amounts);
  return (min === null || upper >= min) && (max === null || lower <= max);
}

function matchesWorkMode(job: FilterableListing, mode: string | undefined) {
  const normalizedMode = mode?.trim().toLocaleLowerCase() ?? "";
  if (!normalizedMode || normalizedMode === "any" || normalizedMode === "all") return true;
  if (normalizedMode === "remote" && job.is_remote) return true;
  const sourceText = [job.title, job.location, job.job_type].filter(Boolean).join(" ").toLocaleLowerCase();
  if (normalizedMode === "remote") return /\bremote\b/.test(sourceText);
  if (normalizedMode === "hybrid") return /\bhybrid\b/.test(sourceText);
  if (normalizedMode === "onsite") return /\b(on[ -]?site|office[ -]?based)\b/.test(sourceText);
  return false;
}

export function matchesManualLocations(job: { location: string | null; country: string | null }, locations: string[]): boolean {
  const listing = [job.location, job.country].filter(Boolean).join(" ").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (!listing) return false;
  const broadLabels = new Set(["india", "remote", "worldwide"]);
  return locations.some((location) => {
    const normalized = location.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (!normalized) return false;
    if (listing.includes(normalized)) return true;
    return normalized.split(/\s+/).some((part) => part.length > 2 && !broadLabels.has(part) && listing.split(/\s+/).includes(part));
  });
}

export function filterJobListings<T extends FilterableListing>(jobs: T[], query: string, region: JobRegionFilter, jobType: string, filters: JobTextFilters = {}): T[] {
  const needle = query.trim().toLocaleLowerCase();
  return jobs.filter((job) => {
    const country = job.country?.trim().toLocaleLowerCase() ?? "";
    const inRegion = region === "all"
      || (region === "europe" && (country === "europe" || country === "united kingdom"))
      || (region === "remote" && job.is_remote)
      || (region === "india" && isIndianJobLocation(job))
      || region === "local"
      || (region === "foreign" && !isIndianJobLocation(job) && (!!country || job.is_remote));
    const inType = jobType === "all" || Boolean(job.job_type?.toLocaleLowerCase().includes(jobType.toLocaleLowerCase()));
    const inSearch = !needle || [job.title, job.company_name, job.location, job.country, job.job_type, job.qualification, job.salary_text, ...job.required_skills].some((value) => value?.toLocaleLowerCase().includes(needle));
    return inRegion && inType && inSearch
      && includesFilter([job.title], filters.role)
      && includesFilter([job.location, job.country], filters.location)
      && includesFilter([job.country, job.location], filters.country)
      && includesFilter([job.location], filters.state)
      && includesFilter([job.location], filters.city)
      && includesFilter([job.location], filters.district)
      && includesFilter([job.location], filters.area)
      && includesFilter(job.required_skills, filters.skill)
      && includesFilter([job.company_name], filters.company)
      && matchesExperience(job.minimum_experience, filters.experience)
      && includesFilter([job.qualification ?? null], filters.qualification)
      && matchesCategory(job.job_type, filters.jobType)
      && matchesSalaryRange(job.salary_text, filters.salaryMin, filters.salaryMax)
      && matchesWorkMode(job, filters.workMode);
  });
}