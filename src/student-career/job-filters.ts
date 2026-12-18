import type { Tables } from "@/integrations/supabase/types";

type FilterableListing = Pick<Tables<"job_listings">, "title" | "company_name" | "location" | "country" | "is_remote" | "job_type" | "required_skills" | "minimum_experience">;
export type JobRegionFilter = "all" | "europe" | "remote" | "india" | "local" | "foreign";

export type JobTextFilters = { role?: string; location?: string; company?: string; experience?: string; studentLocation?: string };

function includesFilter(values: Array<string | null>, filter: string | undefined) {
  const needle = filter?.trim().toLocaleLowerCase() ?? "";
  return !needle || values.some((value) => value?.toLocaleLowerCase().includes(needle));
}

function matchesExperience(value: string | null, filter: string | undefined) {
  const needle = filter?.trim().toLocaleLowerCase() ?? "";
  return !needle || Boolean(value?.toLocaleLowerCase().includes(needle));
}

export function filterJobListings<T extends FilterableListing>(jobs: T[], query: string, region: JobRegionFilter, jobType: string, filters: JobTextFilters = {}): T[] {
  const needle = query.trim().toLocaleLowerCase();
  return jobs.filter((job) => {
    const country = job.country?.trim().toLocaleLowerCase() ?? "";
    const localLocation = filters.studentLocation?.trim().toLocaleLowerCase() ?? "";
    const listingLocation = [job.location, job.country].filter(Boolean).join(" ").toLocaleLowerCase();
    const inRegion = region === "all"
      || (region === "europe" && (country === "europe" || country === "united kingdom"))
      || (region === "remote" && job.is_remote)
      || (region === "india" && (country === "india" || listingLocation.includes("india")))
      || (region === "local" && !!localLocation && !job.is_remote && listingLocation.includes(localLocation))
      || (region === "foreign" && country !== "india" && (!!country || job.is_remote));
    const inType = jobType === "all" || Boolean(job.job_type?.toLocaleLowerCase().includes(jobType.toLocaleLowerCase()));
    const inSearch = !needle || [job.title, job.company_name, job.location, job.country, ...job.required_skills].some((value) => value?.toLocaleLowerCase().includes(needle));
    return inRegion && inType && inSearch
      && includesFilter([job.title], filters.role)
      && includesFilter([job.location, job.country], filters.location)
      && includesFilter([job.company_name], filters.company)
      && matchesExperience(job.minimum_experience, filters.experience);
  });
}