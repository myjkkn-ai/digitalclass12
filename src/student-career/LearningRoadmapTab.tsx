import { useMemo, useState } from "react";
import { ExternalLink, GraduationCap, LoaderCircle, Map, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { buildRoadmapStepDrafts } from "./development";

type Job = Pick<Tables<"job_listings">, "id" | "title" | "company_name" | "source_url" | "required_skills" | "is_remote" | "country" | "location">;
type Roadmap = Tables<"student_learning_roadmaps">;
type RoadmapStep = Tables<"student_learning_roadmap_steps">;
const statusLabels: Record<RoadmapStep["status"], string> = { not_started: "Not started", in_progress: "In progress", completed: "Completed" };

export default function LearningRoadmapTab({ profileId }: { profileId: string }) {
  const queryClient = useQueryClient();
  const [jobSearch, setJobSearch] = useState("");
  const [selectedJobId, setSelectedJobId] = useState("");
  const [roadmapError, setRoadmapError] = useState("");
  const jobsQuery = useQuery({
    queryKey: ["student-roadmap-active-jobs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("job_listings").select("id,title,company_name,source_url,required_skills,is_remote,country,location").eq("is_active", true).order("published_at", { ascending: false, nullsFirst: false }).order("id").limit(1000);
      if (error) throw error;
      return (data ?? []) as Job[];
    },
  });
  const skillsQuery = useQuery({
    queryKey: ["student-roadmap-skills", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skills").select("skill_name,self_assessed_percentage").eq("profile_id", profileId).order("skill_name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const roadmapsQuery = useQuery({
    queryKey: ["student-learning-roadmaps", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("student_learning_roadmaps").select("*").eq("profile_id", profileId).order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Roadmap[];
    },
  });
  const roadmapIds = (roadmapsQuery.data ?? []).map((row) => row.id);
  const stepsQuery = useQuery({
    queryKey: ["student-learning-roadmap-steps", profileId, roadmapIds.join(",")],
    enabled: roadmapIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_learning_roadmap_steps").select("*").eq("profile_id", profileId).in("roadmap_id", roadmapIds).order("position");
      if (error) throw error;
      return (data ?? []) as RoadmapStep[];
    },
  });
  const jobs = jobsQuery.data ?? [];
  const selectedJob = jobs.find((job) => job.id === selectedJobId) ?? null;
  const matchingJobs = useMemo(() => {
    const search = jobSearch.trim().toLocaleLowerCase();
    return jobs.filter((job) => !search || [job.title, job.company_name, job.country, job.location, ...job.required_skills].some((value) => value?.toLocaleLowerCase().includes(search))).slice(0, 100);
  }, [jobs, jobSearch]);
  const steps = stepsQuery.data ?? [];

  const createRoadmapMutation = useMutation({
    mutationFn: async () => {
      if (!selectedJob) throw new Error("Choose a real job listing first.");
      const drafts = buildRoadmapStepDrafts(selectedJob.required_skills, skillsQuery.data ?? []);
      if (!drafts.length) throw new Error("No missing skill gaps were identified from this listing’s supplied skill terms and your self-ratings.");
      const { data: roadmap, error: roadmapErrorFromDb } = await supabase.from("student_learning_roadmaps").insert({
        profile_id: profileId,
        target_job_listing_id: selectedJob.id,
        target_job_title: selectedJob.title,
        target_company_name: selectedJob.company_name,
        target_job_source_url: selectedJob.source_url,
      }).select("id").maybeSingle();
      if (roadmapErrorFromDb) throw roadmapErrorFromDb;
      if (!roadmap) throw new Error("The learning plan could not be saved. Please try again.");
      const { error: stepsError } = await supabase.from("student_learning_roadmap_steps").insert(drafts.map((step) => ({
        position: step.position,
        skill_name: step.skillName,
        resource_title: step.resourceTitle,
        resource_url: step.resourceUrl,
        practice_project: step.practiceProject,
        roadmap_id: roadmap.id,
        profile_id: profileId,
        status: "not_started",
      })));
      if (stepsError) {
        await supabase.from("student_learning_roadmaps").delete().eq("id", roadmap.id).eq("profile_id", profileId);
        throw stepsError;
      }
      return roadmap.id;
    },
    onSuccess: async () => {
      setRoadmapError("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["student-learning-roadmaps", profileId] }),
        queryClient.invalidateQueries({ queryKey: ["student-learning-roadmap-steps", profileId] }),
      ]);
      toast.success("Job-focused learning plan saved.");
    },
    onError: (error) => setRoadmapError(error instanceof Error ? error.message : "The learning plan could not be created."),
  });
  const updateStepMutation = useMutation({
    mutationFn: async ({ step, status }: { step: RoadmapStep; status: RoadmapStep["status"] }) => {
      const { error } = await supabase.from("student_learning_roadmap_steps").update({ status, updated_at: new Date().toISOString() }).eq("id", step.id).eq("profile_id", profileId);
      if (error) throw error;
      const { error: parentError } = await supabase.from("student_learning_roadmaps").update({ updated_at: new Date().toISOString() }).eq("id", step.roadmap_id).eq("profile_id", profileId);
      if (parentError) throw parentError;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["student-learning-roadmaps", profileId] }),
        queryClient.invalidateQueries({ queryKey: ["student-learning-roadmap-steps", profileId] }),
      ]);
    },
    onError: () => toast.error("The learning step status could not be saved."),
  });
  const deleteRoadmapMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("student_learning_roadmaps").delete().eq("id", id).eq("profile_id", profileId);
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["student-learning-roadmaps", profileId] }),
        queryClient.invalidateQueries({ queryKey: ["student-learning-roadmap-steps", profileId] }),
      ]);
      toast.success("Learning plan removed.");
    },
    onError: () => toast.error("The learning plan could not be removed."),
  });

  return (
    <div className="space-y-6">
      <div><p className="text-sm text-muted-foreground">Turn skills from real active listings into a trackable practice plan.</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Job-focused Learning Plans</h2></div>
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Map className="size-4 text-primary" />Create a plan from a job</CardTitle><CardDescription>Skill gaps are calculated transparently from the listing’s required skills and your self-ratings. They are not a hiring eligibility decision.</CardDescription></CardHeader><CardContent className="space-y-4">
        {jobsQuery.error || skillsQuery.error ? <p role="alert" className="text-sm text-destructive">Current job requirements or your skill ratings could not be loaded. Try refreshing the page.</p> : null}
        {jobsQuery.isLoading || skillsQuery.isLoading ? <div className="h-20 animate-pulse rounded-lg bg-muted/40" /> : jobs.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No verified active job listings are available right now. No sample jobs are used.</p> : <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
          <div className="space-y-2"><Label htmlFor="roadmap-job-search">Find a job listing</Label><Input id="roadmap-job-search" value={jobSearch} onChange={(event) => setJobSearch(event.target.value)} placeholder="Search role, company, or skill" /></div>
          <div className="space-y-2"><Label htmlFor="roadmap-job">Target listing</Label><select id="roadmap-job" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedJobId} onChange={(event) => { setSelectedJobId(event.target.value); setRoadmapError(""); }}><option value="">Choose a verified listing</option>{matchingJobs.map((job) => <option key={job.id} value={job.id}>{job.title} · {job.company_name}</option>)}</select></div>
          <Button type="button" disabled={!selectedJob || createRoadmapMutation.isPending} onClick={() => createRoadmapMutation.mutate()}>{createRoadmapMutation.isPending ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <GraduationCap className="mr-2 size-4" />}{createRoadmapMutation.isPending ? "Building…" : "Create plan"}</Button>
        </div>}
        {selectedJob && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted/25 p-3 text-xs text-muted-foreground"><span className="font-medium text-foreground">{selectedJob.title} · {selectedJob.company_name}</span><span>{[selectedJob.location, selectedJob.country, selectedJob.is_remote ? "Remote" : ""].filter(Boolean).join(" · ")}</span>{selectedJob.source_url && <a className="inline-flex items-center text-primary underline" href={selectedJob.source_url} target="_blank" rel="noreferrer">Original listing <ExternalLink className="ml-1 size-3" /></a>}</div>}
        {roadmapError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{roadmapError}</p>}
      </CardContent></Card>

      <section aria-labelledby="saved-learning-plans" className="space-y-4"><div><h3 id="saved-learning-plans" className="text-lg font-semibold">Saved learning plans</h3><p className="text-sm text-muted-foreground">Plans stay in your private account and track your progress.</p></div>
        {roadmapsQuery.isLoading || stepsQuery.isLoading ? <div className="h-32 animate-pulse rounded-xl bg-muted/40" /> : roadmapsQuery.error || stepsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your saved learning plans could not be loaded.</p> : !roadmapsQuery.data?.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><GraduationCap className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 font-medium">No learning plans yet</p><p className="mt-1 text-sm text-muted-foreground">Choose a live listing above to create a private, role-specific plan.</p></CardContent></Card> : roadmapsQuery.data.map((roadmap) => {
          const items = steps.filter((step) => step.roadmap_id === roadmap.id);
          const completed = items.filter((step) => step.status === "completed").length;
          const progress = items.length ? Math.round((completed / items.length) * 100) : 0;
          return <Card key={roadmap.id} className="border-border/70 shadow-none"><CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><CardTitle className="break-words text-base">{roadmap.target_job_title}</CardTitle><CardDescription className="mt-1">{roadmap.target_company_name || "Saved job listing"} · {items.length} skill {items.length === 1 ? "step" : "steps"}</CardDescription></div><Button type="button" variant="ghost" size="icon" aria-label={`Delete learning plan for ${roadmap.target_job_title}`} disabled={deleteRoadmapMutation.isPending} onClick={() => { if (window.confirm(`Delete the learning plan for “${roadmap.target_job_title}”?`)) deleteRoadmapMutation.mutate(roadmap.id); }}><Trash2 className="size-4" /></Button></div><div className="flex items-center gap-3 pt-1"><Progress value={progress} className="h-2" /><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{progress}%</span></div>{roadmap.target_job_source_url && <a className="inline-flex w-fit items-center text-xs text-primary underline" href={roadmap.target_job_source_url} target="_blank" rel="noreferrer">Check original requirements <ExternalLink className="ml-1 size-3" /></a>}</CardHeader><CardContent className="space-y-3">
            {!items.length ? <p className="text-sm text-muted-foreground">This saved plan has no remaining steps.</p> : items.map((step) => <article key={step.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h4 className="font-medium">{step.position}. {step.skill_name}</h4><Badge variant="outline" className="font-normal">{statusLabels[step.status]}</Badge></div>{step.resource_title && step.resource_url ? <a className="mt-2 inline-flex items-center text-sm text-primary underline" href={step.resource_url} target="_blank" rel="noreferrer">{step.resource_title}<ExternalLink className="ml-1 size-3" /></a> : <p className="mt-2 text-sm text-muted-foreground">No vetted link is mapped for this exact skill yet; choose a trusted official resource before you begin.</p>}<p className="mt-2 text-sm leading-5 text-muted-foreground">Practice: {step.practice_project}</p></div><div className="w-full sm:w-40"><Label className="sr-only" htmlFor={`roadmap-step-status-${step.id}`}>Status for {step.skill_name}</Label><select id={`roadmap-step-status-${step.id}`} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs" value={step.status} disabled={updateStepMutation.isPending} onChange={(event) => updateStepMutation.mutate({ step, status: event.target.value as RoadmapStep["status"] })}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></div></div></article>)}
          </CardContent></Card>;
        })}
      </section>
      <p className="text-xs leading-5 text-muted-foreground">A saved plan reflects the job data available when it was created. Always recheck the original employer listing. Your self-ratings are not verified credentials.</p>
    </div>
  );
}