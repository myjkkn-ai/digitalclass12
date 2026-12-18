import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck, BriefcaseBusiness, ExternalLink, MapPin, Search, Wifi } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { matchCareerSkills } from "./matching";
import { filterJobListings } from "./job-filters";
import { applicationStatusLabels, type ApplicationStatus } from "./application-status";

type PublicJob = Tables<"job_listings">;
type StudentIdentity = { id: string };

const jobColumns = "id,source,external_id,title,company_name,company_logo,location,country,is_remote,job_type,required_skills,qualification,minimum_experience,salary_text,description,source_url,application_url,published_at,visa_sponsorship,work_authorization,relocation_available";

function sourceLabel(source: string) {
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
  const region = searchParams.get("region") ?? "all";
  const jobType = searchParams.get("type") ?? "all";
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [refreshingFeeds, setRefreshingFeeds] = useState(true);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(20);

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
      const { data, error } = await supabase.from("job_listings").select(jobColumns).eq("is_active", true).order("published_at", { ascending: false, nullsFirst: false }).limit(1000);
      if (error) throw error;
      return (data ?? []) as PublicJob[];
    },
  });

  useEffect(() => {
    let active = true;
    void supabase.functions.invoke("career-jobs-refresh", { body: {} }).then(({ data, error }) => {
      if (!active) return;
      const sourceErrors = Array.isArray(data?.sourceErrors) ? data.sourceErrors.filter((item: unknown) => typeof item === "string") : [];
      if (error || sourceErrors.length) setRefreshWarning("A job source is temporarily unavailable. Showing only listings already verified from the feeds.");
      if (data?.refreshed) void queryClient.invalidateQueries({ queryKey: ["verified-public-job-listings"] });
    }).catch(() => {
      if (active) setRefreshWarning("A job source is temporarily unavailable. Showing only listings already verified from the feeds.");
    }).finally(() => {
      if (active) setRefreshingFeeds(false);
    });
    return () => { active = false; };
  }, [queryClient]);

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
    queryKey: ["student-job-applications", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("job_applications").select("job_listing_id,status").eq("profile_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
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
      await queryClient.invalidateQueries({ queryKey: ["student-job-applications", user?.id] });
      toast.success("Application added to your tracker.");
    },
    onError: () => toast.error("This application could not be added. It may already be tracked."),
  });

  const setFilter = (key: string, value: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (!value || value === "all") next.delete(key);
    else next.set(key, value);
    return next;
  }, { replace: true });

  const allJobs = jobsQuery.data ?? [];
  const jobs = useMemo<PublicJob[]>(() => filterJobListings<PublicJob>(allJobs, search, region as "all" | "europe" | "remote", jobType), [allJobs, search, region, jobType]);
  const visibleJobs = jobs.slice(0, visibleCount);
  const savedJobIds = new Set((savedJobsQuery.data ?? []).map((row) => row.job_listing_id));
  const applicationsByListing = new Map((applicationsQuery.data ?? []).map((row) => [row.job_listing_id, row.status as ApplicationStatus]));
  useEffect(() => { setVisibleCount(20); }, [search, region, jobType]);

  const navClass = ({ isActive }: { isActive: boolean }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:px-6"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span><div><p className="font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Verified job discovery</p></div></div>
        <nav aria-label="Student navigation" className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-4 sm:px-6">
          <NavLink to="/student" end className={navClass}>Student Dashboard</NavLink>
          <NavLink to="/student/profile" className={navClass}>Career Profile</NavLink>
          <NavLink to="/student/assessment" className={navClass}>Skill Assessment</NavLink>
          <NavLink to="/student/career-assistant" className={navClass}>Career AI</NavLink>
          <NavLink to="/student/jobs" className={navClass}>Find Jobs</NavLink>
          <NavLink to="/student/applications" className={navClass}>Applications</NavLink>
          <NavLink to="/student/saved-jobs" className={navClass}>Saved Jobs</NavLink>
          <NavLink to="/student/development" className={navClass}>Career Toolkit</NavLink>
          <NavLink to="/courses" className={navClass}>Courses &amp; Lessons</NavLink>
          <NavLink to="/feedback" className={navClass}>Feedback</NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <div><p className="text-sm font-medium text-primary">Real listings · original links · no sample jobs</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Find Jobs</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Browse Europe, UK, and remote opportunities from public job feeds. Current sources do not provide broad India-local or worldwide on-site coverage, so those gaps are shown rather than filled with invented listings.</p></div>
        {!user && <Alert><AlertDescription>You can browse without signing in. Sign in and add skills to your Career Profile only if you want a personal skills-match estimate.</AlertDescription></Alert>}
        {refreshWarning && <Alert variant="destructive"><AlertDescription>{refreshWarning}</AlertDescription></Alert>}

        <Card className="border-border/70 shadow-none"><CardContent className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_190px_190px]">
          <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search jobs" className="pl-9" placeholder="Search title, company, location, or skill" value={search} onChange={(event) => setFilter("q", event.target.value)} /></div>
          <select aria-label="Filter job region" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={region} onChange={(event) => setFilter("region", event.target.value)}><option value="all">All covered regions</option><option value="europe">Europe &amp; UK</option><option value="remote">Remote roles</option></select>
          <select aria-label="Filter job type" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={jobType} onChange={(event) => setFilter("type", event.target.value)}><option value="all">All job types</option><option value="full">Full time</option><option value="part">Part time</option><option value="intern">Internship</option><option value="contract">Contract</option></select>
        </CardContent></Card>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><p className="text-muted-foreground">{jobsQuery.isLoading || (!jobsQuery.data?.length && refreshingFeeds) ? "Checking current public job feeds…" : `${jobs.length} verified ${jobs.length === 1 ? "listing" : "listings"} in this view`}</p><p className="text-xs text-muted-foreground">Feeds refresh at most every six hours.</p></div>

        {jobsQuery.isLoading || (!jobsQuery.data?.length && refreshingFeeds) ? <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((item) => <div key={item} className="h-56 animate-pulse rounded-xl border bg-muted/35" />)}</div> : jobsQuery.error ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">Job listings are temporarily unavailable</p><p className="mt-2 text-sm text-muted-foreground">No sample jobs will be shown. Please try again later.</p><Button className="mt-4" variant="outline" onClick={() => void jobsQuery.refetch()}>Try again</Button></CardContent></Card> : !jobs.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">No verified listings match these filters</p><p className="mt-2 text-sm text-muted-foreground">Try another search or region. India-local opportunities are not included in the connected public feeds yet.</p></CardContent></Card> : (
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">{visibleJobs.map((job) => {
            const matchResult = user && job.required_skills.length && skillsQuery.data
              ? matchCareerSkills(skillsQuery.data, job.required_skills)
              : null;
            return <Card key={job.id} className="min-w-0 w-full overflow-hidden border-border/70 shadow-none"><CardHeader className="pb-3"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3">{job.company_logo ? <img src={job.company_logo} alt={`${job.company_name} logo`} className="size-10 rounded-lg border object-contain" loading="lazy" /> : <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span>}<div className="min-w-0"><CardTitle className="break-words text-base leading-6">{job.title}</CardTitle><CardDescription className="mt-1 break-words">{job.company_name}</CardDescription></div></div><Badge variant="outline">{sourceLabel(job.source)}</Badge></div></CardHeader><CardContent className="min-w-0 space-y-4">
              <div className="flex flex-wrap gap-2">{job.country && <Badge variant="secondary">{job.country}</Badge>}{job.is_remote && <Badge variant="secondary"><Wifi className="mr-1 size-3" />Remote</Badge>}{job.job_type && <Badge variant="outline" className="capitalize">{job.job_type.replace(/_/g, " ")}</Badge>}</div>
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4 shrink-0" />{job.location || "Location not supplied"}</p>
              {job.salary_text && <p className="text-sm font-medium">Salary listed: {job.salary_text}</p>}
              <p className="line-clamp-4 break-words whitespace-pre-line text-sm leading-6 text-muted-foreground">{cleanDescription(job.description)}</p>
              {job.required_skills.length > 0 && <div><p className="mb-2 text-xs font-medium">Skills listed by the source</p><div className="flex flex-wrap gap-1.5">{job.required_skills.slice(0, 8).map((skill) => <Badge key={skill} variant="secondary" className="font-normal">{skill}</Badge>)}</div></div>}
              {matchResult && <div className="space-y-1.5 rounded-lg bg-muted/25 p-3"><div className="flex justify-between gap-2 text-xs"><span>{matchResult.matchCategory} · based on your self-ratings</span><span>{matchResult.matchScore}%</span></div><Progress value={matchResult.matchScore} className="h-1.5" />{matchResult.missingSkills.length > 0 && <p className="text-xs text-muted-foreground">Skills to improve: {matchResult.missingSkills.slice(0, 5).join(", ")}</p>}</div>}
              {user && skillsQuery.data?.length === 0 && <p className="rounded-lg bg-muted/25 p-3 text-xs text-muted-foreground">Add skills in your <Link to="/student/profile" className="font-medium text-primary underline">Career Profile</Link> for a match estimate.</p>}
              {!user && <p className="text-xs text-muted-foreground">Sign in and add skills to see a match estimate; browsing does not require an account.</p>}
              {user ? <div className="flex flex-wrap gap-2 border-t pt-3"><Button type="button" size="sm" variant="outline" disabled={saveJobMutation.isPending || savedJobsQuery.isLoading} onClick={() => saveJobMutation.mutate({ jobListingId: job.id, saved: savedJobIds.has(job.id) })}>{savedJobIds.has(job.id) ? <><BookmarkCheck className="mr-2 size-4" />Saved</> : <><Bookmark className="mr-2 size-4" />Save job</>}</Button>{applicationsByListing.has(job.id) ? <Button asChild size="sm" variant="outline"><Link to="/student/applications">{applicationStatusLabels[applicationsByListing.get(job.id)!]} · View tracker</Link></Button> : <Button type="button" size="sm" variant="outline" disabled={markAppliedMutation.isPending || applicationsQuery.isLoading} onClick={() => markAppliedMutation.mutate(job.id)}>Mark as applied</Button>}</div> : <Button asChild size="sm" variant="outline" className="w-full"><Link to="/student/profile">Sign in to save or track this job</Link></Button>}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs text-muted-foreground"><span>Published {formatDate(job.published_at)}</span><span>Source: {sourceLabel(job.source)}</span></div>
              <Button asChild className="w-full"><a href={job.application_url} target="_blank" rel="noreferrer">View original listing <ExternalLink className="ml-2 size-4" /></a></Button>
              <p className="text-center text-[11px] text-muted-foreground">This opens the original provider listing; verify eligibility and closing dates there.</p>
            </CardContent></Card>;
          })}</div>
        )}
        {visibleJobs.length < jobs.length && <div className="flex justify-center"><Button type="button" variant="outline" onClick={() => setVisibleCount((count) => count + 20)}>Load more jobs</Button></div>}
        {jobs.length > 0 && <p className="text-xs leading-5 text-muted-foreground">Arbeitnow listings link back to the original job page. Remotive listings are marked and linked to Remotive; its public feed can be delayed by 24 hours. Visa, work-authorization, relocation, and deadline details appear only when a source provides them.</p>}
      </main>
    </div>
  );
}