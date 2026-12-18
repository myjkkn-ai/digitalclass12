import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, ExternalLink, LogOut, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { applicationStatusLabels, APPLICATION_STATUSES, type ApplicationStatus } from "./application-status";
import { StudentCareerNavigation } from "./StudentCareerShared";
import { studentApplicationsQueryKey } from "./query-keys";
import { useAuthSignOut } from "@/hooks/use-auth-sign-out";

type StudentIdentity = { id: string; email: string | null };
type ApplicationRow = Tables<"job_applications">;
type SavedJobRow = Tables<"saved_jobs">;
type JobInfo = Pick<Tables<"job_listings">, "id" | "title" | "company_name" | "location" | "source" | "application_url" | "is_active" | "published_at">;
type TrackedApplication = { application: ApplicationRow; job: JobInfo | null };
type SavedJob = { saved: SavedJobRow; job: JobInfo | null };
type Draft = { status: ApplicationStatus; interviewAt: string; notes: string };

function sourceLabel(source: string) { return source === "remotive" ? "Remotive" : "Arbeitnow"; }
function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

async function loadJobInfo(ids: string[]) {
  if (!ids.length) return new Map<string, JobInfo>();
  const { data, error } = await supabase.from("job_listings").select("id,title,company_name,location,source,application_url,is_active,published_at").in("id", ids);
  if (error) throw error;
  return new Map((data ?? []).map((job) => [job.id, job as JobInfo]));
}

export default function StudentJobApplicationsPage() {
  const signOut = useAuthSignOut("/student/login");
  const queryClient = useQueryClient();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedView = searchParams.get("view") ?? (location.pathname.endsWith("/saved-jobs") ? "saved" : "applications");
  const statusFilter = searchParams.get("status") ?? "all";
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  useEffect(() => {
    let active = true;
    const syncUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      setUser(!error && data.user ? { id: data.user.id, email: data.user.email ?? null } : null);
      setSessionLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) { setUser(null); setSessionLoading(false); }
      else queueMicrotask(() => { if (active) void syncUser(); });
    });
    void syncUser();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const applicationsQuery = useQuery({
    queryKey: studentApplicationsQueryKey(user?.id),
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("job_applications").select("*").eq("profile_id", user!.id).order("updated_at", { ascending: false });
      if (error) throw error;
      const rows = data ?? [];
      const jobsById = await loadJobInfo([...new Set(rows.map((row) => row.job_listing_id))]);
      return rows.map((application) => ({ application, job: jobsById.get(application.job_listing_id) ?? null }));
    },
  });

  const savedJobsQuery = useQuery({
    queryKey: ["student-saved-jobs", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("saved_jobs").select("*").eq("profile_id", user!.id).order("created_at", { ascending: false });
      if (error) throw error;
      const rows = data ?? [];
      const jobsById = await loadJobInfo([...new Set(rows.map((row) => row.job_listing_id))]);
      return rows.map((saved) => ({ saved, job: jobsById.get(saved.job_listing_id) ?? null }));
    },
  });

  useEffect(() => {
    if (applicationsQuery.data) setDrafts(Object.fromEntries(applicationsQuery.data.map(({ application }) => [application.id, {
      status: application.status as ApplicationStatus,
      interviewAt: toLocalDateTime(application.interview_at),
      notes: application.notes,
    }])));
  }, [applicationsQuery.data]);

  const updateApplicationMutation = useMutation({
    mutationFn: async ({ id, draft, source }: { id: string; draft: Draft; source: string | null }) => {
      if (!user) throw new Error("Sign in again to update your tracker.");
      const employerControlled = source === "recruiter";
      const changes = employerControlled
        ? { notes: draft.notes.trim(), updated_at: new Date().toISOString() }
        : {
          status: draft.status,
          interview_at: draft.interviewAt ? new Date(draft.interviewAt).toISOString() : null,
          notes: draft.notes.trim(),
          updated_at: new Date().toISOString(),
        };
      const { error } = await supabase.from("job_applications").update(changes).eq("id", id).eq("profile_id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: studentApplicationsQueryKey(user?.id) }); toast.success("Application updated."); },
    onError: () => toast.error("Your application details could not be saved."),
  });

  const withdrawSharingMutation = useMutation({
    mutationFn: async (application: ApplicationRow) => {
      if (!user) throw new Error("Sign in again to update application sharing.");
      const { data, error } = await supabase.from("job_applications")
        .update({ share_contact: false, resume_id: null, updated_at: new Date().toISOString() })
        .eq("id", application.id)
        .eq("profile_id", user.id)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("That application is no longer available.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: studentApplicationsQueryKey(user?.id) });
      await queryClient.invalidateQueries({ queryKey: ["recruiter-applicants"] });
      toast.success("Your contact and resume sharing were withdrawn from this application.");
    },
    onError: () => toast.error("Application sharing could not be withdrawn."),
  });

  const deleteApplicationMutation = useMutation({
    mutationFn: async (application: ApplicationRow) => {
      if (!user) throw new Error("Sign in again to update your tracker.");
      const { error } = await supabase.from("job_applications").delete().eq("id", application.id).eq("profile_id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: studentApplicationsQueryKey(user?.id) }); toast.success("Application removed from your tracker."); },
    onError: () => toast.error("The application could not be removed."),
  });

  const deleteSavedJobMutation = useMutation({
    mutationFn: async (saved: SavedJobRow) => {
      if (!user) throw new Error("Sign in again to manage saved jobs.");
      const { error } = await supabase.from("saved_jobs").delete().eq("id", saved.id).eq("profile_id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["student-saved-jobs", user?.id] }); toast.success("Job removed from saved jobs."); },
    onError: () => toast.error("The saved job could not be removed."),
  });

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (signingIn) return;
    setSigningIn(true); setSignInError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSigningIn(false);
    if (error) setSignInError("We couldn’t sign you in. Check your email and password, or create a student account.");
    else setPassword("");
  };

  const updateDraft = (applicationId: string, key: keyof Draft, value: string) => setDrafts((current) => ({
    ...current,
    [applicationId]: { ...current[applicationId], [key]: value },
  }));

  const setStatusFilter = (value: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (value === "all") next.delete("status");
    else next.set("status", value);
    return next;
  }, { replace: true });

  const applications = applicationsQuery.data ?? [];
  const savedJobs = savedJobsQuery.data ?? [];
  const filteredApplications = useMemo(() => statusFilter === "all" ? applications : applications.filter(({ application }) => application.status === statusFilter), [applications, statusFilter]);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span><div><p className="font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Job applications</p></div></div>{user && <div className="flex items-center gap-3"><span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">{user.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></div>}</div>
        <StudentCareerNavigation />
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-medium text-primary">Keep your next steps in one place</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Saved jobs &amp; applications</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Track real listings you saved or applied to. Update each application stage, interview date, and private notes.</p></div><Button asChild variant="outline"><Link to="/student/jobs">Browse verified jobs</Link></Button></div>

        {sessionLoading ? <div className="h-40 animate-pulse rounded-xl border bg-muted/40" /> : !user ? <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>Sign in to your student account</CardTitle><CardDescription>Your saved jobs and application notes are private to your account.</CardDescription></CardHeader><CardContent className="space-y-4"><form onSubmit={(event) => void signIn(event)} className="space-y-4"><div className="space-y-2"><Label htmlFor="applications-email">Email address</Label><Input id="applications-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="applications-password">Password</Label><Input id="applications-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>{signInError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{signInError}</p>}<Button type="submit" className="w-full" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</Button></form><p className="text-center text-sm text-muted-foreground">New to DigiLearn? <Link to="/student/register" className="font-medium text-primary underline">Create a student account</Link></p></CardContent></Card> : applicationsQuery.isLoading || savedJobsQuery.isLoading ? <div className="h-40 animate-pulse rounded-xl border bg-muted/40" /> : applicationsQuery.error || savedJobsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your job tracker could not be loaded. Please try again.</p> : (
          <div className="space-y-8">
            {selectedView !== "saved" && <section aria-labelledby="applications-heading" className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="applications-heading" className="text-xl font-semibold">Applications</h2><p className="mt-1 text-sm text-muted-foreground">{applications.length} tracked {applications.length === 1 ? "application" : "applications"}</p></div><select aria-label="Filter application status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">All statuses</option>{APPLICATION_STATUSES.map((status) => <option key={status} value={status}>{applicationStatusLabels[status]}</option>)}</select></div>
              {!filteredApplications.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">No applications in this view</p><p className="mt-2 text-sm text-muted-foreground">Mark a verified listing as applied to begin tracking it.</p><Button asChild className="mt-4" variant="outline"><Link to="/student/jobs">Find jobs</Link></Button></CardContent></Card> : <div className="grid gap-4 lg:grid-cols-2">{filteredApplications.map(({ application, job }) => {
                const draft = drafts[application.id] ?? { status: application.status as ApplicationStatus, interviewAt: toLocalDateTime(application.interview_at), notes: application.notes };
                return <Card key={application.id} className="min-w-0 border-border/70 shadow-none"><CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><CardTitle className="break-words text-base">{job?.title ?? "Listing no longer available"}</CardTitle><CardDescription className="mt-1">{job?.company_name ?? "Original details were removed by the source"}{job?.location ? ` · ${job.location}` : ""}</CardDescription></div><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{applicationStatusLabels[application.status as ApplicationStatus] ?? application.status}</span></div></CardHeader><CardContent className="space-y-4">
                  {job && !job.is_active && <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">This listing is no longer in the current feed. Use the original link to confirm it is still open.</p>}
                  <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={`application-status-${application.id}`}>Application status</Label><select id={`application-status-${application.id}`} disabled={job?.source === "recruiter"} value={draft.status} onChange={(event) => updateDraft(application.id, "status", event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{APPLICATION_STATUSES.map((status) => <option key={status} value={status}>{applicationStatusLabels[status]}</option>)}</select></div><div className="space-y-2"><Label htmlFor={`application-interview-${application.id}`}>Interview date (optional)</Label><Input id={`application-interview-${application.id}`} type="datetime-local" disabled={job?.source === "recruiter"} value={draft.interviewAt} onChange={(event) => updateDraft(application.id, "interviewAt", event.target.value)} /></div></div>
                  {job?.source === "recruiter" && <p className="text-xs text-muted-foreground">The employer controls this application status and any interview time. Your notes remain private.</p>}
                  <div className="space-y-2"><Label htmlFor={`application-notes-${application.id}`}>Private notes</Label><Textarea id={`application-notes-${application.id}`} maxLength={3000} rows={3} value={draft.notes} onChange={(event) => updateDraft(application.id, "notes", event.target.value)} placeholder="Next steps, contact details, or interview preparation…" /></div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><span className="text-xs text-muted-foreground">Applied {application.applied_at ? new Date(application.applied_at).toLocaleDateString() : "date not recorded"}</span><div className="flex flex-wrap gap-2"><Button type="button" size="sm" disabled={updateApplicationMutation.isPending} onClick={() => updateApplicationMutation.mutate({ id: application.id, draft, source: job?.source ?? null })}><Save className="mr-2 size-4" />{job?.source === "recruiter" ? "Save private notes" : "Save"}</Button>{job?.source === "recruiter" && application.share_contact && <Button type="button" size="sm" variant="outline" disabled={withdrawSharingMutation.isPending} onClick={() => { if (window.confirm("Withdraw the contact and resume details you shared with this employer?")) withdrawSharingMutation.mutate(application); }}>Withdraw shared details</Button>}{job?.source !== "recruiter" && job?.application_url && <Button asChild type="button" size="sm" variant="outline"><a href={job.application_url} target="_blank" rel="noreferrer">Original listing <ExternalLink className="ml-2 size-3.5" /></a></Button>}<Button type="button" size="icon" variant="ghost" aria-label={`Remove ${job?.title ?? "application"}`} disabled={deleteApplicationMutation.isPending} onClick={() => { if (window.confirm("Remove this application from your tracker?")) deleteApplicationMutation.mutate(application); }}><Trash2 className="size-4" /></Button></div></div>
                </CardContent></Card>;
              })}</div>}
            </section>}

            {selectedView === "saved" && <section aria-labelledby="saved-jobs-heading" className="space-y-4"><div><h2 id="saved-jobs-heading" className="text-xl font-semibold">Saved jobs</h2><p className="mt-1 text-sm text-muted-foreground">{savedJobs.length} saved {savedJobs.length === 1 ? "job" : "jobs"}</p></div>{!savedJobs.length ? <p className="rounded-xl border border-dashed p-7 text-center text-sm text-muted-foreground">No saved jobs yet. Save a listing from Find Jobs to keep it here.</p> : <div className="divide-y rounded-xl border">{savedJobs.map(({ saved, job }) => <div key={saved.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="break-words text-sm font-medium">{job?.title ?? "Listing no longer available"}</p><p className="mt-1 text-xs text-muted-foreground">{job?.company_name ?? "Job details unavailable"}{job?.location ? ` · ${job.location}` : ""}{job && !job.is_active ? " · No longer in current feed" : ""}</p></div><div className="flex gap-2">{job?.application_url && <Button asChild size="sm" variant="outline"><a href={job.application_url} target="_blank" rel="noreferrer">Original listing <ExternalLink className="ml-2 size-3.5" /></a></Button>}<Button type="button" size="icon" variant="ghost" aria-label={`Remove ${job?.title ?? "saved job"}`} disabled={deleteSavedJobMutation.isPending} onClick={() => { if (window.confirm("Remove this job from your saved list?")) deleteSavedJobMutation.mutate(saved); }}><Trash2 className="size-4" /></Button></div></div>)}</div>}</section>}
          </div>
        )}
      </main>
    </div>
  );
}