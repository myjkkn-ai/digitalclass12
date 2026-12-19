import { useMemo } from "react";
import { BriefcaseBusiness, ExternalLink, MapPin, Search, Wifi } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { filterJobListings, type JobRegionFilter } from "./job-filters";
import { loadPagedRows, uniqueBySourceExternalId } from "./job-listings";
import { StudentCareerPage, useStudentAccount } from "./StudentCareerShared";

type CompanyJob = Pick<Tables<"job_listings">, "id" | "source" | "external_id" | "title" | "company_name" | "company_logo" | "location" | "country" | "is_remote" | "required_skills" | "minimum_experience" | "description" | "source_url" | "application_url" | "published_at" | "job_type">;
const jobFields = "id,source,external_id,title,company_name,company_logo,location,country,is_remote,required_skills,minimum_experience,description,source_url,application_url,published_at,job_type";

function regionLabel(region: string) {
  if (region === "india") return "India";
  if (region === "local") return "Local / Nearby";
  if (region === "foreign") return "Foreign Countries";
  return "All Regions";
}

export default function StudentCompanyProfilesPage() {
  const { account } = useStudentAccount();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const region = (searchParams.get("region") ?? "all") as JobRegionFilter;
  const local = searchParams.get("near") ?? "";
  const selectedCompany = searchParams.get("company") ?? "";
  const jobsQuery = useQuery({
    queryKey: ["company-profile-active-jobs"],
    queryFn: async () => {
      const rows = await loadPagedRows(async (from, to) => {
        const { data, error } = await supabase.from("job_listings").select(jobFields)
          .eq("is_active", true).eq("approval_status", "approved")
          .order("company_name").order("title").order("id").range(from, to);
        if (error) throw error;
        return (data ?? []) as CompanyJob[];
      });
      return uniqueBySourceExternalId(rows);
    },
  });
  const profileQuery = useQuery({
    queryKey: ["student-career-location", account?.id],
    enabled: !!account,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("current_location").eq("id", account!.id).maybeSingle();
      if (error) throw error;
      return data?.current_location ?? "";
    },
  });
  const localLocation = local || profileQuery.data || "";
  const filteredJobs = useMemo(() => filterJobListings(jobsQuery.data ?? [], search, region, "all", { company: selectedCompany || undefined, studentLocation: localLocation }), [jobsQuery.data, search, region, selectedCompany, localLocation]);
  const companies = useMemo(() => {
    const grouped = new Map<string, CompanyJob[]>();
    for (const job of filteredJobs) grouped.set(job.company_name, [...(grouped.get(job.company_name) ?? []), job]);
    return [...grouped.entries()].map(([name, jobs]) => ({ name, jobs, logo: jobs.find((job) => job.company_logo)?.company_logo ?? null, locations: [...new Set(jobs.map((job) => [job.location, job.country, job.is_remote ? "Remote" : ""].filter(Boolean).join(" · ")).filter(Boolean))] })).sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredJobs]);
  const setFilter = (key: string, value: string) => setSearchParams((current) => { const next = new URLSearchParams(current); if (!value || (key === "region" && value === "all")) next.delete(key); else next.set(key, value); return next; }, { replace: true });

  const selected = selectedCompany ? companies.find((company) => company.name === selectedCompany) : null;
  const companyList = selectedCompany ? (selected ? [selected] : []) : companies;

  return <StudentCareerPage title="Company Profiles" description="Explore company names, locations, and approved current openings from verified feeds and administrator-reviewed employers. Company descriptions and websites are shown only when the source provides them." account={account}>
    <Card className="border-border/70 shadow-none"><CardContent className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_220px_minmax(0,1fr)]">
      <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search companies or jobs" className="pl-9" placeholder="Search company or role" value={search} onChange={(event) => setFilter("q", event.target.value)} /></div>
      <select aria-label="Filter company job locations" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={region} onChange={(event) => setFilter("region", event.target.value)}><option value="all">All Regions</option><option value="india">India</option><option value="local">Local / Nearby</option><option value="foreign">Foreign Countries</option></select>
      <Input aria-label="Local city or area" placeholder={`City for local search${profileQuery.data ? ` · profile: ${profileQuery.data}` : ""}`} value={local} onChange={(event) => setFilter("near", event.target.value)} />
    </CardContent></Card>
    {region === "local" && <p className="text-xs leading-5 text-muted-foreground">Local matches use the city or area text in your profile or the field above. Current listings do not provide coordinates for distance-based searches.</p>}
    {jobsQuery.isLoading || (region === "local" && account && profileQuery.isLoading) ? <div className="h-40 animate-pulse rounded-xl border bg-muted/40" /> : jobsQuery.error || profileQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Company listings could not be loaded.</p> : !companyList.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">No companies in {regionLabel(region)} for these filters</p><p className="mt-2 text-sm text-muted-foreground">Only active, administrator-approved listings from verified feeds and reviewed employers are shown. Stored feed coverage primarily includes Europe, the UK, and remote roles; Find Jobs can request additional country listings from Jooble when available. Company biographies appear only when a source provides them.</p>{selectedCompany && <Button type="button" variant="outline" className="mt-4" onClick={() => setFilter("company", "")}>Back to all companies</Button>}</CardContent></Card> : <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><p className="text-muted-foreground">{selected ? "Company profile" : `${companies.length} companies from current job listings`}</p><Badge variant="outline">{regionLabel(region)}</Badge></div>
      <section className="grid gap-4 lg:grid-cols-2" aria-label={selected ? `${selected.name} profile and active jobs` : "Company profiles"}>
        {companyList.map((company) => <Card key={company.name} className="border-border/70 shadow-none"><CardHeader><div className="flex items-start gap-3">{company.logo ? <img src={company.logo} alt={`${company.name} logo`} className="size-12 rounded-lg border object-contain" /> : <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span>}<div className="min-w-0"><CardTitle className="break-words">{company.name}</CardTitle><CardDescription className="mt-1">{company.jobs.length} active listed {company.jobs.length === 1 ? "role" : "roles"}</CardDescription></div></div></CardHeader><CardContent className="space-y-4">
          <div><p className="text-sm font-medium">Company information</p><p className="mt-1 text-sm leading-5 text-muted-foreground">A company description and standalone website were not supplied by the connected job feed. The role descriptions and source links below are the available source information.</p></div>
          <div><p className="flex items-center gap-1.5 text-xs font-medium"><MapPin className="size-3.5" />Listed locations</p><div className="mt-2 flex flex-wrap gap-1.5">{company.locations.length ? company.locations.map((place) => <Badge variant="outline" key={place}>{place}</Badge>) : <span className="text-xs text-muted-foreground">Not supplied</span>}</div></div>
          <div className="space-y-3 border-t pt-3"><h3 className="text-sm font-semibold">Current approved jobs</h3>{company.jobs.map((job) => <article key={job.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-medium">{job.title}</h4><p className="mt-1 text-xs text-muted-foreground">{[job.location, job.country, job.is_remote ? "Remote" : "", job.minimum_experience].filter(Boolean).join(" · ") || "Location or experience not supplied"}</p></div><Badge variant="secondary">{job.source === "recruiter" ? "Administrator reviewed" : "Verified feed"}</Badge></div>{job.required_skills.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Skills: {job.required_skills.join(", ")}</p>}<p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-muted-foreground">{job.description.replace(/<[^>]*>/g, " ")}</p><div className="mt-3 flex flex-wrap gap-2"><Button asChild size="sm"><a href={job.application_url} target="_blank" rel="noreferrer">Apply Now <ExternalLink className="ml-2 size-3.5" /></a></Button>{job.source_url && <Button asChild size="sm" variant="outline"><a href={job.source_url} target="_blank" rel="noreferrer">Original listing <ExternalLink className="ml-2 size-3.5" /></a></Button>}</div></article>)}</div>
          {!selected && <Button asChild variant="outline" className="w-full"><Link to={`/student/companies?${new URLSearchParams({ ...(search ? { q: search } : {}), ...(region !== "all" ? { region } : {}), ...(local ? { near: local } : {}), company: company.name }).toString()}`}>View company profile</Link></Button>}
          {selected && <Button type="button" variant="ghost" className="w-full" onClick={() => setFilter("company", "")}>Back to all companies</Button>}
        </CardContent></Card>)}
      </section>
    </>}
  </StudentCareerPage>;
}