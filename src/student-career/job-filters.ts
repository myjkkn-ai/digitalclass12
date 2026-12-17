import type { Tables } from "@/integrations/supabase/types";

type FilterableListing = Pick<Tables<"job_listings">, "title" | "company_name" | "location" | "country" | "is_remote" | "job_type" | "required_skills">;
export type JobRegionFilter = "all" | "europe" | "remote";

export function filterJobListings<T extends FilterableListing>(jobs: T[], query: string, region: JobRegionFilter, jobType: string): T[] {
  const needle = query.trim().toLocaleLowerCase();
  return jobs.filter((job) => {
    const inRegion = region === "all" || (region === "europe" ? job.country === "Europe" || job.country === "United Kingdom" : job.is_remote);
    const inType = jobType === "all" || Boolean(job.job_type?.toLocaleLowerCase().includes(jobType.toLocaleLowerCase()));
    const inSearch = !needle || [job.title, job.company_name, job.location, job.country, ...job.required_skills].some((value) => value?.toLocaleLowerCase().includes(needle));
    return inRegion && inType && inSearch;
  });
}