import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck, BriefcaseBusiness, ChevronDown, ExternalLink, MapPin, Search, Wifi } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { matchCareerSkills } from "./matching";
import { loadPagedRows, rankJobsByLocationAndScore, uniqueBySourceExternalId } from "./job-listings";
import { filterJobListings, type JobRegionFilter } from "./job-filters";
import { applicationStatusLabels, type ApplicationStatus } from "./application-status";
import { StudentCareerNavigation } from "./StudentCareerShared";
import { studentApplicationsQueryKey, studentJobSearchApplicationsQueryKey } from "./query-keys";

type PublicJob = Tables<"job_listings">;
type JobSummary = Pick<PublicJob, "id" | "source" | "external_id" | "source_url" | "title" | "company_name" | "company_logo" | "location" | "country" | "is_remote" | "job_type" | "required_skills" | "qualification" | "minimum_experience" | "salary_text" | "published_at">;
type JobDetails = Pick<PublicJob, "id" | "description" | "source_url" | "application_url">;
type StudentIdentity = { id: string };
type ResumeChoice = Pick<Tables<"student_resumes">, "id" | "title" | "target_role">;

const jobSummaryColumns = "id,source,external_id,source_url,title,company_name,company_logo,location,country,is_remote,job_type,required_skills,qualification,minimum_experience,salary_text,published_at";
const joobleMarkets = [
  { code: "us", country: "United States", aliases: ["us", "usa", "united states", "united states of america"] },
  { code: "gb", country: "United Kingdom", aliases: ["gb", "uk", "britain", "united kingdom"] },
  { code: "ca", country: "Canada", aliases: ["ca", "canada"] },
  { code: "au", country: "Australia", aliases: ["au", "australia"] },
  { code: "de", country: "Germany", aliases: ["de", "germany"] },
  { code: "fr", country: "France", aliases: ["fr", "france"] },
  { code: "ae", country: "United Arab Emirates", aliases: ["ae", "uae", "united arab emirates"] },
  { code: "sg", country: "Singapore", aliases: ["sg", "singapore"] },
  { code: "ja", country: "Japan", aliases: ["ja", "jp", "japan"] },
  { code: "in", country: "India", aliases: ["in", "india"] },
] as const;
type JoobleMarketCode = typeof joobleMarkets[number]["code"];
type JoobleSearchInput = { countryCode: JoobleMarketCode; keywords: string; location: string; page: number };
type JoobleSearchResponse = { country: string; page: number; totalCount: number; totalPages: number; storedListings: number };
type JoobleSearchCursor = JoobleSearchInput & Pick<JoobleSearchResponse, "totalCount" | "totalPages">;

function findJoobleMarket(value: string) {
  const normalized = value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return joobleMarkets.find((market) => market.aliases.some((alias) => alias === normalized));
}

function sourceLabel(source: string) {
  if (source === "recruiter") return "Employer posting · reviewed";
  if (source === "jooble") return "Jooble";
  return source === "remotive" ? "Remotive" : "Arbeitnow";
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "Date not supplied";
}

function cleanDescription(value: string) {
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
    .trim();
}

export default function StudentJobSearchPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const regionValue = searchParams.get("region") ?? "all";
  const regions: JobRegionFilter[] = ["all", "europe", "remote", "india", "local", "foreign"];
  const region: JobRegionFilter = regions.includes(regionValue as JobRegionFilter) ? regionValue as JobRegionFilter : "all";
  const jobType = "all";
  const roleFilter = searchParams.get("role") ?? "";
  const locationFilter = searchParams.get("location") ?? "";
  const companyFilter = searchParams.get("company") ?? "";
  const experienceFilter = searchParams.get("experience") ?? "";
  const countryFilter = searchParams.get("country") ?? "";
  const stateFilter = searchParams.get("state") ?? "";
  const cityFilter = searchParams.get("city") ?? "";
  const districtFilter = searchParams.get("district") ?? "";
  const areaFilter = searchParams.get("area") ?? "";
  const skillFilter = searchParams.get("skill") ?? "";
  const qualificationFilter = searchParams.get("qualification") ?? "";
  const salaryMinFilter = searchParams.get("salaryMin") ?? "";
  const salaryMaxFilter = searchParams.get("salaryMax") ?? "";
  const jobTypeFilter = searchParams.get("type") ?? "";
  const workModeFilter = searchParams.get("mode") ?? "all";
  const joobleMarketValue = searchParams.get("joobleMarket") ?? (findJoobleMarket(countryFilter)?.code ?? (region === "india" ? "in" : ""));
  const joobleMarket = joobleMarkets.find((market) => market.code === joobleMarketValue);
  const manualLocal = searchParams.get("near") ?? "";
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [visibleCount, setVisibleCount] = useState(20);
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [joobleCursor, setJoobleCursor] = useState<JoobleSearchCursor | null>(null);
  const [applyingJobId, setApplyingJobId] = useState<string | null>(null);
  const [shareContact, setShareContact] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [recruiterApplicationError, setRecruiterApplicationError] = useState("");

  useEffect(() => {
    let active = true;
    const syncUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (active) setUser(!error && data.user ? { id: data.user.id } : null);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) setUser(null);
      else queueMicrotask(() => { if (active) void syncUser(); });
    });
    void syncUser();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const jobsQuery = useQuery({
    queryKey: ["verified-public-job-listings"],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const data = await loadPagedRows(async (from, to) => {
        const { data: page, error } = await supabase.from("job_listings").select(jobSummaryColumns)
          .eq("is_active", true).eq("approval_status", "approved")
          .order("published_at", { ascending: false, nullsFirst: false }).order("id")
          .range(from, to);
        if (error) throw error;
        return (page ?? []) as JobSummary[];
      });
      return uniqueBySourceExternalId(data);
    },
  });

  const skillsQuery = useQuery({
    queryKey: ["student-career-skills-for-job-match", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skills").select("skill_name,self_assessed_percentage").eq("profile_id", user!.id);
      if (error) throw error;
      return (data ?? []).map((skill) => ({ name: skill.skill_name, level: skill.self_assessed_percentage }));
    },
  });
  const savedJobsQuery = useQuery({
    queryKey: ["student-saved-jobs", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("saved_jobs").select("job_listing_id").eq("profile_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const applicationsQuery = useQuery({
    queryKey: studentJobSearchApplicationsQueryKey(user?.id),
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("job_applications").select("job_listing_id,status").eq("profile_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const resumesQuery = useQuery({
    queryKey: ["student-resume-application-options", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_resumes").select("id,title,target_role").eq("profile_id", user!.id).order("updated_at", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as ResumeChoice[];
    },
  });
  const profileLocationQuery = useQuery({
    queryKey: ["student-job-search-location", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("current_location,preferred_locations").eq("id", user!.id).maybeSingle();
      if (error) throw error;
      return [...new Set([...(data?.preferred_locations ?? []), data?.current_location ?? ""].map((value) => value.trim()).filter(Boolean))];
    },
  });
  const joobleSearchMutation = useMutation({
    mutationFn: async (searchRequest: JoobleSearchInput): Promise<JoobleSearchResponse> => {
      const { data, error } = await supabase.functions.invoke("jooble-job-search", { body: searchRequest });
      if (error) {
        let message = "Jooble could not complete this search. Try again later.";
        const context = (error as { context?: unknown }).context;
        if (context instanceof Response) {
          const responseBody = await context.clone().json().catch(() => null) as { error?: unknown } | null;
          if (typeof responseBody?.error === "string") message = responseBody.error;
        }
        throw new Error(message);
      }
      if (!data || typeof data.totalPages !== "number" || typeof data.totalCount !== "number") {
        throw new Error("Jooble returned an unexpected result. Try again later.");
      }
      return data as JoobleSearchResponse;
    },
    onSuccess: async (response, searchRequest) => {
      setJoobleCursor({ ...searchRequest, totalCount: response.totalCount, totalPages: response.totalPages });
      await queryClient.invalidateQueries({ queryKey: ["verified-public-job-listings"] });
      setVisibleCount((current) => Math.max(current, searchRequest.page * 20));
      toast.success(response.storedListings ? `Added ${response.storedListings} Jooble listings for ${response.country}.` : `No Jooble listings matched this search in ${response.country}.`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Jooble search failed. Try again later."),
  });
  const saveJobMutation = useMutation({
    mutationFn: async ({ jobListingId, saved }: { jobListingId: string; saved: boolean }) => {
      if (!user) throw new Error("Sign in to save jobs.");
      if (saved) {
        const { error } = await supabase.from("saved_jobs").delete().eq("profile_id", user.id).eq("job_listing_id", jobListingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("saved_jobs").insert({ profile_id: user.id, job_listing_id: jobListingId });
        if (error) throw error;
      }
    },
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["student-saved-jobs", user?.id] });
      toast.success(variables.saved ? "Job removed from saved jobs." : "Job saved.");
    },
    onError: () => toast.error("This job could not be saved. Please try again."),
  });
  const markAppliedMutation = useMutation({
    mutationFn: async (jobListingId: string) => {
      if (!user) throw new Error("Sign in to track applications.");
      const { error } = await supabase.from("job_applications").insert({ profile_id: user.id, job_listing_id: jobListingId, status: "applied", applied_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: studentJobSearchApplicationsQueryKey(user?.id) }),
        queryClient.invalidateQueries({ queryKey: studentApplicationsQueryKey(user?.id) }),
      ]);
      toast.success("Application added to your tracker.");
    },
    onError: () => toast.error("This application could not be added. It may already be tracked."),
  });
  const recruiterApplicationMutation = useMutation({
    mutationFn: async (jobListingId: string) => {
      if (!user) throw new Error("Sign in to apply for this job.");
      if (!shareContact) throw new Error("Confirm that the company may receive your application details.");
      const { error } = await supabase.from("job_applications").insert({
        profile_id: user.id,
        job_listing_id: jobListingId,
        status: "applied",
        applied_at: new Date().toISOString(),
        share_contact: true,
        resume_id: selectedResumeId || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: studentJobSearchApplicationsQueryKey(user?.id) }),
        queryClient.invalidateQueries({ queryKey: studentApplicationsQueryKey(user?.id) }),
      ]);
      setApplyingJobId(null);
      setShareContact(false);
      setSelectedResumeId("");
      setRecruiterApplicationError("");
      toast.success("Application submitted. You can track employer updates in My Applications.");
    },
    onError: (error) => setRecruiterApplicationError(error instanceof Error ? error.message : "The application could not be submitted."),
  });

  const setFilter = (key: string, value: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (!value || value === "all") next.delete(key);
    else next.set(key, value);
    return next;
  }, { replace: true });

  const startJoobleSearch = (page: number) => {
    if (!joobleMarket) {
      toast.error("Choose a Jooble country market before searching.");
      return;
    }
    const keywords = search.trim() || roleFilter.trim() || skillFilter.trim() || jobTypeFilter.trim() || "jobs";
    const searchLocation = manualLocal.trim() || cityFilter.trim() || areaFilter.trim() || districtFilter.trim() || stateFilter.trim() || countryFilter.trim() || joobleMarket.country;
    joobleSearchMutation.mutate({ countryCode: joobleMarket.code, keywords, location: searchLocation, page });
  };

  const allJobs = jobsQuery.data ?? [];
  const jobs = useMemo<JobSummary[]>(() => {
    const filtered = filterJobListings<JobSummary>(allJobs, search, region, jobType, {
      role: roleFilter, location: locationFilter, company: companyFilter, experience: experienceFilter,
      country: countryFilter, state: stateFilter, city: cityFilter, district: districtFilter, area: areaFilter,
      skill: skillFilter, qualification: qualificationFilter, salaryMin: salaryMinFilter, salaryMax: salaryMaxFilter,
      jobType: jobTypeFilter, workMode: workModeFilter,
      studentLocation: manualLocal ? [manualLocal] : profileLocationQuery.data ?? [],
    });
    const savedSkills = skillsQuery.data ?? [];
    return rankJobsByLocationAndScore(
      filtered,
      (job) => savedSkills.length ? matchCareerSkills(savedSkills, job.required_skills).matchScore : 0,
      [...(manualLocal ? [manualLocal] : []), ...(profileLocationQuery.data ?? [])],
    );
  }, [allJobs, search, region, jobType, roleFilter, locationFilter, companyFilter, experienceFilter, countryFilter, stateFilter, cityFilter, districtFilter, areaFilter, skillFilter, qualificationFilter, salaryMinFilter, salaryMaxFilter, jobTypeFilter, workModeFilter, manualLocal, profileLocationQuery.data, skillsQuery.data]);
  const visibleJobs = jobs.slice(0, visibleCount);
  const visibleJobIds = visibleJobs.map((job) => job.id);
  const jobDetailsQuery = useQuery({
    queryKey: ["verified-public-job-details", visibleJobIds],
    enabled: visibleJobIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("job_listings").select("id,description,source_url,application_url").in("id", visibleJobIds).eq("is_active", true).eq("approval_status", "approved");
      if (error) throw error;
      return (data ?? []) as JobDetails[];
    },
  });
  const jobDetailsById = new Map((jobDetailsQuery.data ?? []).map((job) => [job.id, job]));
  const jobsWithDetails = visibleJobs.flatMap((job) => {
    const details = jobDetailsById.get(job.id);
    return details ? [{ ...job, ...details } as PublicJob] : [];
  });
  const savedJobIds = new Set((savedJobsQuery.data ?? []).map((row) => row.job_listing_id));
  const applicationsByListing = new Map((applicationsQuery.data ?? []).map((row) => [row.job_listing_id, row.status as ApplicationStatus]));
  useEffect(() => { setVisibleCount(20); setJoobleCursor(null); }, [search, region, jobType, roleFilter, locationFilter, companyFilter, experienceFilter, countryFilter, stateFilter, cityFilter, districtFilter, areaFilter, skillFilter, qualificationFilter, salaryMinFilter, salaryMaxFilter, jobTypeFilter, workModeFilter, manualLocal, joobleMarketValue]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:px-6"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span><div><p className="font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Verified job discovery</p></div></div>
        <StudentCareerNavigation />
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <div><p className="text-sm font-medium text-primary">Verified active feeds + administrator-reviewed company jobs · no sample jobs</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Find Jobs</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Search current listings from verified public feeds and reviewed employers. Preferred locations are prioritized, while other Indian, international, and remote listings remain visible when available. Stored feeds primarily cover Europe, the UK, and remote roles; use the country search below to request Jooble listings where its service is available.</p></div>
        {!user && <Alert><AlertDescription>You can browse without signing in. Sign in and add skills to your Career Profile only if you want a personal skills-match estimate.</AlertDescription></Alert>}

        <Card className="border-border/70 shadow-none"><CardContent className="space-y-4 p-4"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search jobs" className="pl-9" placeholder="Search title, company, location, or skill" value={search} onChange={(event) => setFilter("q", event.target.value)} /></div>
          <select aria-label="Filter job region" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={region} onChange={(event) => setFilter("region", event.target.value)}><option value="all">All locations</option><option value="local">Local / preferred first · include all</option><option value="india">India</option><option value="foreign">International</option><option value="europe">Europe &amp; UK</option><option value="remote">Remote roles</option></select>
          <Input aria-label="Filter job role" placeholder="Job role" value={roleFilter} onChange={(event) => setFilter("role", event.target.value)} />
          <Input aria-label="Filter job location" placeholder="Location" value={locationFilter} onChange={(event) => setFilter("location", event.target.value)} />
          <Input aria-label="Filter company" placeholder="Company" value={companyFilter} onChange={(event) => setFilter("company", event.target.value)} />
          <Input aria-label="Preferred job location" placeholder={`Preferred job location${profileLocationQuery.data?.length ? ` · profile: ${profileLocationQuery.data.join(", ")}` : ""}`} value={manualLocal} onChange={(event) => setFilter("near", event.target.value)} />
          <Input aria-label="Filter experience level" placeholder="Experience level, as listed" value={experienceFilter} onChange={(event) => setFilter("experience", event.target.value)} />
        </div>
        <Collapsible open={advancedFiltersOpen} onOpenChange={setAdvancedFiltersOpen}>
          <CollapsibleTrigger asChild><Button type="button" variant="ghost" className="flex w-full justify-between border-t px-1 pt-3 text-sm"><span>Advanced filters · country, area, skills, pay, qualification, work mode</span><ChevronDown className={`size-4 transition-transform ${advancedFiltersOpen ? "rotate-180" : ""}`} /></Button></CollapsibleTrigger>
          <CollapsibleContent className="pt-3"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Input aria-label="Filter country" placeholder="Country" value={countryFilter} onChange={(event) => setFilter("country", event.target.value)} />
            <Input aria-label="Filter state" placeholder="State / region" value={stateFilter} onChange={(event) => setFilter("state", event.target.value)} />
            <Input aria-label="Filter city" placeholder="City" value={cityFilter} onChange={(event) => setFilter("city", event.target.value)} />
            <Input aria-label="Filter district" placeholder="District" value={districtFilter} onChange={(event) => setFilter("district", event.target.value)} />
            <Input aria-label="Filter local area" placeholder="Local area / neighborhood" value={areaFilter} onChange={(event) => setFilter("area", event.target.value)} />
            <Input aria-label="Filter required skills" placeholder="Required skill (any listed skill)" value={skillFilter} onChange={(event) => setFilter("skill", event.target.value)} />
            <Input aria-label="Filter qualification" placeholder="Qualification, as listed" value={qualificationFilter} onChange={(event) => setFilter("qualification", event.target.value)} />
            <Input aria-label="Filter job type" placeholder="Job type (e.g. full-time, internship)" value={jobTypeFilter} onChange={(event) => setFilter("type", event.target.value)} />
            <select aria-label="Filter work mode" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={workModeFilter} onChange={(event) => setFilter("mode", event.target.value)}><option value="all">Any work mode</option><option value="remote">Remote</option><option value="hybrid">Hybrid (only when stated)</option><option value="onsite">On-site (only when stated)</option></select>
            <div className="rounded-lg border p-3 sm:col-span-2 lg:col-span-3"><div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="jooble-country-market">Search one Jooble country market</Label><select id="jooble-country-market" aria-label="Jooble country market" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={joobleMarketValue} onChange={(event) => setFilter("joobleMarket", event.target.value)}><option value="">Choose a market</option>{joobleMarkets.map((market) => <option key={market.code} value={market.code}>{market.country}</option>)}</select></div>
              <div className="flex flex-col items-start justify-end gap-2"><Button type="button" disabled={!joobleMarket || joobleSearchMutation.isPending} onClick={() => startJoobleSearch(1)}>{joobleSearchMutation.isPending ? "Searching Jooble…" : `Search Jooble${joobleMarket ? ` · ${joobleMarket.country}` : ""}`}</Button><p className="text-xs text-muted-foreground">Uses your search term and location. The visitor's IP and browser details are not forwarded.</p></div>
              <p className="text-xs text-muted-foreground sm:col-span-2">Country searches are available for the enabled markets shown above; other countries require their own Jooble key. Each key allows 100 requests per day on the free plan. Listings and application links come from Jooble; only source-provided qualifications, pay, and work details are shown.</p>
            </div></div>
            <Input aria-label="Minimum listed salary" type="number" min="0" step="any" placeholder="Minimum listed salary amount" value={salaryMinFilter} onChange={(event) => setFilter("salaryMin", event.target.value)} />
            <Input aria-label="Maximum listed salary" type="number" min="0" step="any" placeholder="Maximum listed salary amount" value={salaryMaxFilter} onChange={(event) => setFilter("salaryMax", event.target.value)} />
            <p className="self-center text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">Filters match details supplied by each listing source. Salary values are compared as listed; currencies and pay periods are not converted. Hybrid, on-site, qualification, and experience filters only match when the source provides those details.</p>
          </div></CollapsibleContent>
        </Collapsible>
        </CardContent></Card>
        {region === "local" && <p className="text-xs text-muted-foreground">Nearby/preferred listings rank first; international jobs remain in this view. Matches are based on location names, not distance coordinates.</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><p className="text-muted-foreground">{jobsQuery.isLoading ? "Loading verified listings…" : `${jobs.length} verified ${jobs.length === 1 ? "listing" : "listings"} in this view`}</p><p className="text-xs text-muted-foreground">Public feeds refresh automatically at most every six hours.</p></div>
        {!!skillsQuery.data?.length && <p className="text-xs text-muted-foreground">Best matches from your saved skill ratings appear first; ties use the newest source date.</p>}

        {jobsQuery.isLoading || jobDetailsQuery.isLoading ? <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((item) => <div key={item} className="h-56 animate-pulse rounded-xl border bg-muted/35" />)}</div> : jobsQuery.error || jobDetailsQuery.error ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">Job listings are temporarily unavailable</p><p className="mt-2 text-sm text-muted-foreground">No sample jobs will be shown. Please try again later.</p><Button className="mt-4" variant="outline" onClick={() => void jobsQuery.refetch()}>Try again</Button></CardContent></Card> : !jobs.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">No verified listings match these filters</p><p className="mt-2 text-sm text-muted-foreground">Try another search or clear some filters. Results depend on current verified source coverage and the details each source supplies.</p></CardContent></Card> : (
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">{jobsWithDetails.map((job) => {
            const matchResult = user && job.required_skills.length && skillsQuery.data
              ? matchCareerSkills(skillsQuery.data, job.required_skills)
              : null;
            return <Card key={job.id} className="min-w-0 w-full overflow-hidden border-border/70 shadow-none"><CardHeader className="pb-3"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3">{job.company_logo ? <img src={job.company_logo} alt={`${job.company_name} logo`} className="size-10 rounded-lg border object-contain" loading="lazy" /> : <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span>}<div className="min-w-0"><CardTitle className="break-words text-base leading-6">{job.title}</CardTitle><CardDescription className="mt-1 break-words"><Link to={`/student/companies?company=${encodeURIComponent(job.company_name)}`} className="underline underline-offset-2">{job.company_name}</Link></CardDescription></div></div><div className="flex flex-col items-end gap-1"><Badge variant="secondary">{job.source === "recruiter" ? "Administrator reviewed" : "Verified feed"}</Badge><Badge variant="outline">{sourceLabel(job.source)}</Badge></div></div></CardHeader><CardContent className="min-w-0 space-y-4">
              <div className="flex flex-wrap gap-2">{job.country && <Badge variant="secondary">{job.country}</Badge>}{job.is_remote && <Badge variant="secondary"><Wifi className="mr-1 size-3" />Remote</Badge>}<Badge variant="outline" className="capitalize">{job.job_type?.replace(/_/g, " ") || "Job type not supplied"}</Badge></div>
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4 shrink-0" />{[job.location || "Location not supplied", job.minimum_experience].filter(Boolean).join(" · ")}</p>
              <p className="text-sm"><span className="font-medium">Eligibility / qualification:</span> {job.qualification || "Not supplied by the source"}</p>
              <p className="text-sm font-medium">Salary: {job.salary_text || "Not supplied by the listing source"}</p>
              <p className="line-clamp-4 break-words whitespace-pre-line text-sm leading-6 text-muted-foreground">{cleanDescription(job.description)}</p>
              {job.required_skills.length > 0 && <div><p className="mb-2 text-xs font-medium">Skills listed by the source</p><div className="flex flex-wrap gap-1.5">{job.required_skills.slice(0, 8).map((skill) => <Badge key={skill} variant="secondary" className="font-normal">{skill}</Badge>)}</div></div>}
              {matchResult && <div className="space-y-1.5 rounded-lg bg-muted/25 p-3"><div className="flex justify-between gap-2 text-xs"><span>{matchResult.matchCategory} · based on your self-ratings</span><span>{matchResult.matchScore}%</span></div><Progress value={matchResult.matchScore} className="h-1.5" />{matchResult.missingSkills.length > 0 && <p className="text-xs text-muted-foreground">Skills to improve: {matchResult.missingSkills.slice(0, 5).join(", ")}</p>}</div>}
              {user && skillsQuery.data?.length === 0 && <p className="rounded-lg bg-muted/25 p-3 text-xs text-muted-foreground">Add skills in <Link to="/student/skills" className="font-medium text-primary underline">My Skills</Link> for a match estimate.</p>}
              {!user && <p className="text-xs text-muted-foreground">Sign in and add skills to see a match estimate; browsing does not require an account.</p>}
              {job.source_url && <a className="inline-flex items-center text-sm font-medium text-primary underline" href={job.source_url} target="_blank" rel="noreferrer">View original listing <ExternalLink className="ml-1 size-3.5" /></a>}
              {user ? <div className="flex flex-wrap gap-2 border-t pt-3"><Button type="button" size="sm" variant="outline" disabled={saveJobMutation.isPending || savedJobsQuery.isLoading} onClick={() => saveJobMutation.mutate({ jobListingId: job.id, saved: savedJobIds.has(job.id) })}>{savedJobIds.has(job.id) ? <><BookmarkCheck className="mr-2 size-4" />Saved</> : <><Bookmark className="mr-2 size-4" />Save job</>}</Button>{applicationsByListing.has(job.id) ? <Button asChild size="sm" variant="outline"><Link to="/student/applications">{applicationStatusLabels[applicationsByListing.get(job.id)!]} · View tracker</Link></Button> : job.source !== "recruiter" && <Button type="button" size="sm" variant="outline" disabled={markAppliedMutation.isPending || applicationsQuery.isLoading} onClick={() => markAppliedMutation.mutate(job.id)}>Mark as applied</Button>}</div> : <Button asChild size="sm" variant="outline" className="w-full"><Link to="/student/profile">Sign in to save or track this job</Link></Button>}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs text-muted-foreground"><span>Published {formatDate(job.published_at)}</span><span>Source: {sourceLabel(job.source)}</span></div>
              {job.source === "recruiter" ? (user ? applicationsByListing.has(job.id) ? <Button asChild className="w-full"><Link to="/student/applications">Application submitted · View tracker</Link></Button> : <Button type="button" className="w-full" onClick={() => { setApplyingJobId(job.id); setShareContact(false); setSelectedResumeId(""); setRecruiterApplicationError(""); }}>Apply in DigiLearn AI</Button> : <Button asChild className="w-full"><Link to="/student/login">Sign in to apply in DigiLearn AI</Link></Button>) : <Button asChild className="w-full"><a href={job.application_url} target="_blank" rel="noreferrer">Apply Now <ExternalLink className="ml-2 size-4" /></a></Button>}
              <p className="text-center text-[11px] text-muted-foreground">{job.source === "recruiter" ? "This company posting was reviewed by an administrator. Your application and any resume share are controlled by you." : "Apply on the original provider or employer page; verify eligibility and closing dates there."}</p>
            </CardContent></Card>;
          })}</div>
        )}
        {visibleJobs.length < jobs.length && <div className="flex justify-center"><Button type="button" variant="outline" onClick={() => setVisibleCount((count) => count + 20)}>Load more jobs</Button></div>}
        {joobleCursor && joobleCursor.page < joobleCursor.totalPages && <div className="flex justify-center"><Button type="button" variant="outline" disabled={joobleSearchMutation.isPending} onClick={() => startJoobleSearch(joobleCursor.page + 1)}>{joobleSearchMutation.isPending ? "Loading Jooble results…" : `Load more Jooble results · ${joobleCursor.page + 1} of ${joobleCursor.totalPages}`}</Button></div>}
        {jobs.length > 0 && <p className="text-xs leading-5 text-muted-foreground">Arbeitnow listings link to their original job pages. Remotive results link to Remotive; its public feed can be delayed by 24 hours. Jooble listings link back to Jooble. Visa, work-authorization, relocation, and deadlines appear only when a source supplies them.</p>}
      </main>
      <Dialog open={!!applyingJobId} onOpenChange={(open) => { if (!open) { setApplyingJobId(null); setRecruiterApplicationError(""); } }}>
        <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Apply to {jobsWithDetails.find((job) => job.id === applyingJobId)?.title ?? "this job"}</DialogTitle><DialogDescription>Your name, email, education, and current location will be shared with this company only for this application. Your private application notes remain private.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2"><Label htmlFor="recruiter-application-resume">Resume to share (optional)</Label><select id="recruiter-application-resume" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedResumeId} onChange={(event) => setSelectedResumeId(event.target.value)}><option value="">Do not attach a resume</option>{(resumesQuery.data ?? []).map((resume) => <option key={resume.id} value={resume.id}>{resume.title}{resume.target_role ? ` · ${resume.target_role}` : ""}</option>)}</select>{resumesQuery.error && <p role="alert" className="text-xs text-destructive">Your saved resumes could not be loaded; you can still apply without one.</p>}</div>
            <label className="flex items-start gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={shareContact} onChange={(event) => setShareContact(event.target.checked)} className="mt-0.5 size-4 accent-primary" /><span>I agree to share my name, email, education, and current location with this employer for this application{selectedResumeId ? ", along with the selected resume" : ""}. I understand the employer can update my application status and interview time.</span></label>
            {recruiterApplicationError && <p role="alert" className="text-sm text-destructive">{recruiterApplicationError}</p>}
            <Button type="button" className="w-full" disabled={!shareContact || recruiterApplicationMutation.isPending || resumesQuery.isLoading} onClick={() => applyingJobId && recruiterApplicationMutation.mutate(applyingJobId)}>{recruiterApplicationMutation.isPending ? "Submitting…" : "Submit application"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}