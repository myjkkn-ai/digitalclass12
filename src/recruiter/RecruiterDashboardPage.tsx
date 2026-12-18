import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, BriefcaseBusiness, CheckCircle2, FileText, LogOut, MapPin, Pencil, Plus, Search, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json, Tables } from "@/integrations/supabase/types";
import { useAuthSignOut } from "@/hooks/use-auth-sign-out";
import { recruiterJobSchema, type RecruiterJobValues } from "./validation";

type Job = Tables<"job_listings">;
type Candidate = Database["public"]["Functions"]["search_recruiter_candidates"]["Returns"][number];
type Applicant = Database["public"]["Functions"]["list_recruiter_applicants"]["Returns"][number];
type RecruiterResume = Database["public"]["Functions"]["get_recruiter_candidate_resume"]["Returns"][number];
type JobDraft = RecruiterJobValues;

const initialJob: JobDraft = {
  title: "", jobType: "full_time", location: "", country: "India", isRemote: false,
  minimumExperience: "", qualification: "", salaryText: "", requiredSkills: "",
  description: "", workAuthorization: "", visaSponsorship: "", relocationAvailable: "unknown",
};
const applicationStatuses = [
  ["applied", "Applied"], ["under_review", "Under review"], ["shortlisted", "Shortlisted"],
  ["interview_scheduled", "Interview scheduled"], ["selected", "Selected"], ["rejected", "Rejected"],
] as const;

function statusTone(status: string) {
  return status === "approved" ? "default" : status === "rejected" || status === "suspended" ? "destructive" : "secondary";
}

function localDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function prettyStatus(value: string) {
  return value.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase());
}

function jsonObject(value: Json): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, Json | undefined> : {};
}

function readableJson(value: Json | undefined) {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (Array.isArray(value)) return value.map((item) => typeof item === "object" && item !== null ? Object.values(item).filter(Boolean).join(" · ") : String(item)).join("\n");
  if (typeof value === "object") return Object.values(value).filter(Boolean).map(String).join(" · ");
  return String(value);
}

export default function RecruiterDashboardPage() {
  const queryClient = useQueryClient();
  const signOut = useAuthSignOut("/recruiter/login");
  const [searchParams, setSearchParams] = useSearchParams();
  const activeView = searchParams.get("view") === "candidates" ? "candidates" : "jobs";
  const [userId, setUserId] = useState<string | null>(null);
  const [jobDraft, setJobDraft] = useState<JobDraft>(initialJob);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [jobError, setJobError] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [companyDescription, setCompanyDescription] = useState("");
  const [companyLocation, setCompanyLocation] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [companyError, setCompanyError] = useState("");
  const [applicantEdits, setApplicantEdits] = useState<Record<string, { status: string; interviewAt: string }>>({});
  const [resume, setResume] = useState<RecruiterResume | null>(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [resumeError, setResumeError] = useState("");

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (active) setUserId(error ? null : data.user?.id ?? null);
    });
    return () => { active = false; };
  }, []);

  const accountQuery = useQuery({
    queryKey: ["recruiter-account", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("recruiter_accounts").select("*").eq("id", userId!).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your recruiter company profile could not be found.");
      return data;
    },
  });
  const jobsQuery = useQuery({
    queryKey: ["recruiter-jobs", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("job_listings").select("*").eq("recruiter_owner_id", userId!).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Job[];
    },
  });

  useEffect(() => {
    if (!accountQuery.data) return;
    setCompanyName(accountQuery.data.company_name);
    setCompanyWebsite(accountQuery.data.company_website ?? "");
    setCompanyDescription(accountQuery.data.company_description);
    setCompanyLocation(accountQuery.data.company_location);
    setPhoneNumber(accountQuery.data.phone_number);
  }, [accountQuery.data]);

  const applicantJobId = searchParams.get("job") ?? jobsQuery.data?.find((job) => job.approval_status === "approved")?.id ?? "";
  const applicantQuery = useQuery({
    queryKey: ["recruiter-applicants", applicantJobId],
    enabled: activeView === "candidates" && !!applicantJobId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_recruiter_applicants", { p_job_listing_id: applicantJobId });
      if (error) throw error;
      return data ?? [];
    },
  });
  useEffect(() => {
    if (!applicantQuery.data) return;
    setApplicantEdits(Object.fromEntries(applicantQuery.data.map((row) => [row.application_id, { status: row.status, interviewAt: localDateTime(row.interview_at) }])));
  }, [applicantQuery.data]);

  const candidateQueryText = searchParams.get("q") ?? "";
  const candidateSkill = searchParams.get("skill") ?? "";
  const candidateLocation = searchParams.get("location") ?? "";
  const candidatesQuery = useQuery({
    queryKey: ["recruiter-candidates", candidateQueryText, candidateSkill, candidateLocation],
    enabled: activeView === "candidates",
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_recruiter_candidates", {
        p_query: candidateQueryText || null,
        p_skill: candidateSkill || null,
        p_location: candidateLocation || null,
        p_limit: 50,
      });
      if (error) throw error;
      return (data ?? []) as Candidate[];
    },
  });

  const setParam = (key: string, value: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });

  const companyMutation = useMutation({
    mutationFn: async () => {
      if (!userId || !accountQuery.data) throw new Error("Sign in again to update your company profile.");
      if (companyName.trim().length < 2 || companyName.trim().length > 200) throw new Error("Company name must contain 2–200 characters.");
      if (companyWebsite.trim() && !/^https:\/\//i.test(companyWebsite.trim())) throw new Error("Use a secure https:// website address.");
      if (!/^\+?[0-9][0-9 ()-]*$/.test(phoneNumber.trim()) || phoneNumber.replace(/\D/g, "").length < 7) throw new Error("Enter a valid contact number.");
      const { data, error } = await supabase.from("recruiter_accounts").update({
        company_name: companyName.trim(),
        company_website: companyWebsite.trim() || null,
        company_description: companyDescription.trim(),
        company_location: companyLocation.trim(),
        phone_number: phoneNumber.trim(),
      }).eq("id", userId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("The company profile was not saved.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["recruiter-account", userId] });
      const { data } = await supabase.rpc("has_role", { _user_id: userId!, _role: "recruiter" });
      if (data !== true) {
        toast.success("Company changes were saved and sent for administrator review. Recruiter access is paused until approval.");
        window.location.assign("/recruiter/pending");
        return;
      }
      toast.success("Company profile saved.");
    },
    onError: (error) => setCompanyError(error instanceof Error ? error.message : "The company profile could not be saved."),
  });

  const saveJobMutation = useMutation({
    mutationFn: async () => {
      if (!userId || !accountQuery.data || accountQuery.data.status !== "approved") throw new Error("Only approved recruiters can manage job listings.");
      const parsed = recruiterJobSchema.safeParse(jobDraft);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the job details.");
      const now = new Date().toISOString();
      const companySource = accountQuery.data.company_website || `${window.location.origin}/student/jobs`;
      const listing = {
        source: "recruiter",
        external_id: editingJob?.external_id ?? crypto.randomUUID(),
        title: parsed.data.title,
        company_name: accountQuery.data.company_name,
        company_logo: null,
        location: parsed.data.location || null,
        country: parsed.data.country || null,
        is_remote: parsed.data.isRemote,
        job_type: parsed.data.jobType,
        required_skills: [...new Set(parsed.data.requiredSkills.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 30),
        qualification: parsed.data.qualification || null,
        minimum_experience: parsed.data.minimumExperience || null,
        salary_text: parsed.data.salaryText || null,
        description: parsed.data.description,
        source_url: companySource,
        application_url: `${window.location.origin}/student/jobs`,
        published_at: null,
        visa_sponsorship: parsed.data.visaSponsorship || null,
        work_authorization: parsed.data.workAuthorization || null,
        relocation_available: parsed.data.relocationAvailable === "unknown" ? null : parsed.data.relocationAvailable === "yes",
        last_seen_at: now,
        is_active: false,
        recruiter_owner_id: userId,
        approval_status: "pending",
        reviewed_by: null,
        reviewed_at: null,
        approval_note: null,
        updated_at: now,
      };
      if (editingJob) {
        const { data, error } = await supabase.from("job_listings").update(listing).eq("id", editingJob.id).eq("recruiter_owner_id", userId).select("id").maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("This job could not be updated.");
      } else {
        const { error } = await supabase.from("job_listings").insert(listing);
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["recruiter-jobs", userId] });
      setJobDraft(initialJob);
      setEditingJob(null);
      setJobError("");
      toast.success(editingJob ? "Job changes were submitted for administrator review." : "Job submitted for administrator review.");
    },
    onError: (error) => setJobError(error instanceof Error ? error.message : "The job could not be saved."),
  });

  const updateApplicationMutation = useMutation({
    mutationFn: async (input: { applicationId: string; status: string; interviewAt: string }) => {
      const parsedDate = input.interviewAt ? new Date(input.interviewAt) : null;
      const { error } = await supabase.rpc("update_recruiter_application_status", {
        p_application_id: input.applicationId,
        p_status: input.status,
        p_interview_at: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["recruiter-applicants", applicantJobId] });
      toast.success("Applicant status saved. The student has an in-app notification.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The applicant update could not be saved."),
  });

  const openResume = async (profileId: string) => {
    setResume(null);
    setResumeError("");
    setResumeLoading(true);
    const { data, error } = await supabase.rpc("get_recruiter_candidate_resume", { p_profile_id: profileId });
    setResumeLoading(false);
    if (error) { setResumeError("This resume is no longer shared with recruiters."); return; }
    if (!data?.length) { setResumeError("The student has not shared a resume for this profile or application."); return; }
    setResume(data[0] as RecruiterResume);
  };

  const startEditJob = (job: Job) => {
    setEditingJob(job);
    setJobDraft({
      title: job.title,
      jobType: (job.job_type === "part_time" || job.job_type === "internship" || job.job_type === "contract" ? job.job_type : "full_time"),
      location: job.location ?? "",
      country: job.country ?? "",
      isRemote: job.is_remote,
      minimumExperience: job.minimum_experience ?? "",
      qualification: job.qualification ?? "",
      salaryText: job.salary_text ?? "",
      requiredSkills: job.required_skills.join(", "),
      description: job.description,
      workAuthorization: job.work_authorization ?? "",
      visaSponsorship: job.visa_sponsorship ?? "",
      relocationAvailable: job.relocation_available === null ? "unknown" : job.relocation_available ? "yes" : "no",
    });
    setParam("view", "jobs");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const jobs = jobsQuery.data ?? [];
  const applicants = applicantQuery.data ?? [];
  const candidates = candidatesQuery.data ?? [];
  const visibleJob = useMemo(() => jobs.find((job) => job.id === applicantJobId) ?? null, [jobs, applicantJobId]);
  const setJobField = (key: keyof JobDraft, value: string | boolean) => setJobDraft((current) => ({ ...current, [key]: value }));

  if (userId === null) return <main className="grid min-h-screen place-items-center bg-background p-6 text-sm text-muted-foreground">Loading recruiter dashboard…</main>;
  if (accountQuery.isLoading || jobsQuery.isLoading) return <main className="mx-auto max-w-5xl space-y-4 p-6"><div className="h-14 animate-pulse rounded-xl bg-muted/40" /><div className="h-64 animate-pulse rounded-xl bg-muted/40" /></main>;
  if (accountQuery.error || jobsQuery.error || !accountQuery.data) return <main className="mx-auto max-w-3xl p-6"><p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your recruiter workspace could not be loaded. Refresh and try again.</p></main>;

  const account = accountQuery.data;
  const candidateFormSubmit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); };
  return (
    <main className="min-h-screen bg-background px-4 py-6 text-foreground sm:px-6 sm:py-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-5"><Link to="/recruiter/dashboard" className="inline-flex items-center gap-3 font-semibold"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Building2 className="size-5" /></span><span>DigiLearn AI <span className="font-normal text-muted-foreground">/ Recruiter</span></span></Link><div className="flex items-center gap-2"><ThemeModeToggle /><Badge variant={statusTone(account.status)} className="capitalize">{account.status}</Badge><Button variant="outline" size="sm" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Sign out</Button></div></header>
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="flex items-center gap-2 text-sm font-medium text-primary"><ShieldCheck className="size-4" />Administrator-reviewed company workspace</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">{account.company_name}</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Manage approved company details, submit genuine opportunities for review, and work with applicants to your approved jobs.</p></div><div className="flex gap-2"><Button variant={activeView === "jobs" ? "default" : "outline"} onClick={() => setParam("view", "jobs")}><BriefcaseBusiness className="mr-2 size-4" />Jobs</Button><Button variant={activeView === "candidates" ? "default" : "outline"} onClick={() => setParam("view", "candidates")}><Users className="mr-2 size-4" />Candidates</Button></div></div>

        <section className="grid gap-4 sm:grid-cols-3" aria-label="Recruiter summary">
          <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><BriefcaseBusiness className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Your listings</p><p className="text-xl font-semibold">{jobs.length}</p></div></CardContent></Card>
          <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><CheckCircle2 className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Approved jobs</p><p className="text-xl font-semibold">{jobs.filter((job) => job.approval_status === "approved" && job.is_active).length}</p></div></CardContent></Card>
          <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><Users className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Active application list</p><p className="text-xl font-semibold">{applicants.length}</p></div></CardContent></Card>
        </section>

        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Company profile</CardTitle><CardDescription>Changing verified company details pauses recruiter access and sends the account and existing listings back for review.</CardDescription></CardHeader><CardContent><form onSubmit={(event) => { event.preventDefault(); setCompanyError(""); companyMutation.mutate(); }} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="recruiter-company-name">Company name</Label><Input id="recruiter-company-name" maxLength={200} value={companyName} onChange={(event) => setCompanyName(event.target.value)} required /></div>
          <div className="space-y-2"><Label htmlFor="recruiter-company-phone">Contact number</Label><Input id="recruiter-company-phone" type="tel" maxLength={40} value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} required /></div>
          <div className="space-y-2"><Label htmlFor="recruiter-company-website">Company website</Label><Input id="recruiter-company-website" type="url" placeholder="https://example.com" maxLength={2048} value={companyWebsite} onChange={(event) => setCompanyWebsite(event.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="recruiter-company-location">Company location</Label><Input id="recruiter-company-location" maxLength={200} value={companyLocation} onChange={(event) => setCompanyLocation(event.target.value)} /></div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="recruiter-company-description">Company details</Label><Textarea id="recruiter-company-description" rows={3} maxLength={2000} value={companyDescription} onChange={(event) => setCompanyDescription(event.target.value)} /></div>
          {companyError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{companyError}</p>}
          <div className="sm:col-span-2"><Button type="submit" variant="outline" disabled={companyMutation.isPending}>{companyMutation.isPending ? "Saving…" : "Save company profile"}</Button></div>
        </form></CardContent></Card>

        {activeView === "jobs" ? <div className="grid gap-5 xl:grid-cols-[1.05fr_.95fr]">
          <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base">{editingJob ? <Pencil className="size-4 text-primary" /> : <Plus className="size-4 text-primary" />}{editingJob ? "Edit job listing" : "Submit a job listing"}</CardTitle><CardDescription>New or edited jobs remain hidden until an administrator approves them. Only provide current, accurate role details.</CardDescription></CardHeader><CardContent>
            <form onSubmit={(event) => { event.preventDefault(); setJobError(""); saveJobMutation.mutate(); }} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="recruiter-job-title">Job title</Label><Input id="recruiter-job-title" maxLength={160} value={jobDraft.title} onChange={(event) => setJobField("title", event.target.value)} required /></div><div className="space-y-2"><Label htmlFor="recruiter-job-type">Job type</Label><select id="recruiter-job-type" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={jobDraft.jobType} onChange={(event) => setJobField("jobType", event.target.value)}><option value="full_time">Full-time</option><option value="part_time">Part-time</option><option value="internship">Internship</option><option value="contract">Contract</option></select></div>
                <div className="space-y-2"><Label htmlFor="recruiter-job-location">Location</Label><Input id="recruiter-job-location" maxLength={160} placeholder="City or region" value={jobDraft.location} onChange={(event) => setJobField("location", event.target.value)} /></div><div className="space-y-2"><Label htmlFor="recruiter-job-country">Country</Label><Input id="recruiter-job-country" maxLength={100} value={jobDraft.country} onChange={(event) => setJobField("country", event.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="recruiter-job-experience">Minimum experience</Label><Input id="recruiter-job-experience" maxLength={100} placeholder="e.g. 0–1 years" value={jobDraft.minimumExperience} onChange={(event) => setJobField("minimumExperience", event.target.value)} /></div><div className="space-y-2"><Label htmlFor="recruiter-job-qualification">Qualification</Label><Input id="recruiter-job-qualification" maxLength={300} value={jobDraft.qualification} onChange={(event) => setJobField("qualification", event.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="recruiter-job-salary">Salary (as provided by employer)</Label><Input id="recruiter-job-salary" maxLength={160} value={jobDraft.salaryText} onChange={(event) => setJobField("salaryText", event.target.value)} /></div><div className="space-y-2"><Label htmlFor="recruiter-job-skills">Required skills (comma-separated)</Label><Input id="recruiter-job-skills" maxLength={1000} value={jobDraft.requiredSkills} onChange={(event) => setJobField("requiredSkills", event.target.value)} placeholder="SQL, Python, Excel" /></div>
                <div className="space-y-2"><Label htmlFor="recruiter-job-work-auth">Work authorization</Label><Input id="recruiter-job-work-auth" maxLength={300} value={jobDraft.workAuthorization} onChange={(event) => setJobField("workAuthorization", event.target.value)} /></div><div className="space-y-2"><Label htmlFor="recruiter-job-visa">Visa sponsorship</Label><Input id="recruiter-job-visa" maxLength={300} value={jobDraft.visaSponsorship} onChange={(event) => setJobField("visaSponsorship", event.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="recruiter-job-relocation">Relocation</Label><select id="recruiter-job-relocation" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={jobDraft.relocationAvailable} onChange={(event) => setJobField("relocationAvailable", event.target.value)}><option value="unknown">Not specified</option><option value="yes">Available</option><option value="no">Not available</option></select></div>
                <label className="flex min-h-10 items-center gap-2 rounded-md border px-3 text-sm"><input type="checkbox" checked={jobDraft.isRemote} onChange={(event) => setJobField("isRemote", event.target.checked)} className="size-4 accent-primary" />Remote work is available</label>
              </div>
              <div className="space-y-2"><Label htmlFor="recruiter-job-description">Job description</Label><Textarea id="recruiter-job-description" rows={7} maxLength={12000} value={jobDraft.description} onChange={(event) => setJobField("description", event.target.value)} placeholder="Responsibilities, requirements, and how to apply inside DigiLearn AI…" required /></div>
              {jobError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{jobError}</p>}
              <div className="flex flex-wrap gap-2"><Button type="submit" disabled={saveJobMutation.isPending}>{saveJobMutation.isPending ? "Submitting…" : editingJob ? "Save and resubmit for review" : "Submit for administrator review"}</Button>{editingJob && <Button type="button" variant="outline" onClick={() => { setEditingJob(null); setJobDraft(initialJob); }}>Cancel edit</Button>}</div>
            </form>
          </CardContent></Card>
          <section className="space-y-3" aria-label="Your job listings"><div><h2 className="text-xl font-semibold">Your job listings</h2><p className="text-sm text-muted-foreground">{jobs.length} total · pending jobs are not visible to students</p></div>
            {jobsQuery.error ? <p role="alert" className="text-sm text-destructive">Your job list could not be loaded.</p> : jobs.length ? jobs.map((job) => <Card key={job.id} className="border-border/70 shadow-none"><CardContent className="space-y-3 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{job.title}</h3><p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-3.5" />{job.location || (job.is_remote ? "Remote" : "Location not supplied")} · {job.job_type?.replace(/_/g, " ")}</p></div><Badge variant={statusTone(job.approval_status)} className="capitalize">{job.approval_status}</Badge></div>{job.approval_note && <p className="text-xs text-muted-foreground">Review note: {job.approval_note}</p>}<div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => startEditJob(job)}><Pencil className="mr-2 size-3.5" />Edit listing</Button>{job.approval_status === "approved" && <Button size="sm" variant="outline" onClick={() => { setParam("view", "candidates"); setParam("job", job.id); }}>View applicants</Button>}</div></CardContent></Card>) : <Card className="border-dashed shadow-none"><CardContent className="p-7 text-center text-sm text-muted-foreground">No job listings yet. Create a listing to send it for review.</CardContent></Card>}
          </section>
        </div> : <div className="grid gap-5 xl:grid-cols-2">
          <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Users className="size-4 text-primary" />Student applications</CardTitle><CardDescription>Applicant name, email, education, and location appear only after the student explicitly shares them. Their private application notes are never shown here.</CardDescription></CardHeader><CardContent className="space-y-4">
            <div className="space-y-2"><Label htmlFor="recruiter-applicant-job">Approved job</Label><select id="recruiter-applicant-job" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={applicantJobId} onChange={(event) => setParam("job", event.target.value)}><option value="">Choose a job</option>{jobs.filter((job) => job.approval_status === "approved").map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}</select></div>
            {applicantQuery.isLoading ? <div className="h-28 animate-pulse rounded-xl bg-muted/40" /> : applicantQuery.error ? <p role="alert" className="text-sm text-destructive">Applicants could not be loaded for this job.</p> : !applicants.length ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{visibleJob ? "No students have applied and shared their details yet." : "Select one of your approved jobs to review its applicants."}</p> : <div className="space-y-3">{applicants.map((applicant: Applicant) => {
              const draft = applicantEdits[applicant.application_id] ?? { status: applicant.status, interviewAt: localDateTime(applicant.interview_at) };
              return <article key={applicant.application_id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{applicant.student_name}</h3><a href={`mailto:${applicant.student_email}`} className="text-sm text-primary underline">{applicant.student_email}</a><p className="mt-1 text-xs text-muted-foreground">{[applicant.degree, applicant.department, applicant.college_name, applicant.current_location].filter(Boolean).join(" · ") || "Education and location not provided"}</p></div><Badge variant="outline" className="capitalize">{prettyStatus(applicant.status)}</Badge></div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={`recruiter-status-${applicant.application_id}`}>Application status</Label><select id={`recruiter-status-${applicant.application_id}`} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.status} onChange={(event) => setApplicantEdits((current) => ({ ...current, [applicant.application_id]: { ...draft, status: event.target.value } }))}>{applicationStatuses.map(([value, label]) => <option key={value} value={value} disabled={value === "applied"}>{label}</option>)}</select></div><div className="space-y-2"><Label htmlFor={`recruiter-interview-${applicant.application_id}`}>Interview time</Label><Input id={`recruiter-interview-${applicant.application_id}`} type="datetime-local" value={draft.interviewAt} onChange={(event) => setApplicantEdits((current) => ({ ...current, [applicant.application_id]: { ...draft, interviewAt: event.target.value } }))} /></div></div>
                <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" disabled={updateApplicationMutation.isPending || draft.status === "applied"} onClick={() => updateApplicationMutation.mutate({ applicationId: applicant.application_id, status: draft.status, interviewAt: draft.interviewAt })}>Save applicant update</Button>{applicant.resume_shared && <Button size="sm" variant="outline" onClick={() => void openResume(applicant.profile_id)}><FileText className="mr-2 size-4" />View shared resume</Button>}<span className="self-center text-xs text-muted-foreground">Applied {applicant.applied_at ? new Date(applicant.applied_at).toLocaleDateString() : "date not recorded"}</span></div>
              </article>;
            })}</div>}
          </CardContent></Card>

          <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Search className="size-4 text-primary" />Opt-in student discovery</CardTitle><CardDescription>Search only students who switched on recruiter profile discovery. Resume access is a separate student choice.</CardDescription></CardHeader><CardContent className="space-y-4">
            <form onSubmit={candidateFormSubmit} className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="candidate-search">Name, education, or interest</Label><Input id="candidate-search" value={candidateQueryText} onChange={(event) => setParam("q", event.target.value)} placeholder="Search opted-in profiles" /></div><div className="space-y-2"><Label htmlFor="candidate-skill">Skill</Label><Input id="candidate-skill" value={candidateSkill} onChange={(event) => setParam("skill", event.target.value)} placeholder="e.g. SQL" /></div><div className="space-y-2 sm:col-span-2"><Label htmlFor="candidate-location">Location</Label><Input id="candidate-location" value={candidateLocation} onChange={(event) => setParam("location", event.target.value)} placeholder="City or region" /></div></form>
            {candidatesQuery.isLoading ? <div className="h-28 animate-pulse rounded-xl bg-muted/40" /> : candidatesQuery.error ? <Alert variant="destructive"><AlertDescription>Opt-in profiles could not be loaded. Please try again.</AlertDescription></Alert> : !candidates.length ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No opted-in profiles match these filters.</p> : <div className="space-y-3">{candidates.map((candidate: Candidate) => <article key={candidate.profile_id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{candidate.display_name}</h3><a href={`mailto:${candidate.email}`} className="text-sm text-primary underline">{candidate.email}</a></div><span className="text-xs text-muted-foreground">Recruiter discovery enabled</span></div><p className="mt-2 text-sm text-muted-foreground">{[candidate.degree, candidate.department, candidate.college_name, candidate.graduation_year, candidate.current_location].filter(Boolean).join(" · ") || "Education and location not provided"}</p>{candidate.career_objective && <p className="mt-2 line-clamp-3 text-sm">{candidate.career_objective}</p>}{candidate.skills.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{candidate.skills.map((skill) => <Badge key={skill} variant="secondary" className="font-normal">{skill}</Badge>)}</div>}{candidate.resume_available && <Button size="sm" variant="outline" className="mt-3" onClick={() => void openResume(candidate.profile_id)}><FileText className="mr-2 size-4" />View shared resume</Button>}</article>)}</div>}
          </CardContent></Card>
        </div>}
      </div>
      <Dialog open={resumeLoading || !!resume || !!resumeError} onOpenChange={(open) => { if (!open) { setResume(null); setResumeError(""); } }}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>{resume?.title ?? "Shared resume"}</DialogTitle><DialogDescription>{resume?.target_role || "Student-shared resume"} · only visible while the student’s sharing permission remains active</DialogDescription></DialogHeader>
          {resumeLoading ? <div className="h-32 animate-pulse rounded-xl bg-muted/40" /> : resumeError ? <p role="status" className="text-sm text-muted-foreground">{resumeError}</p> : resume && <div className="space-y-4">{(() => { const content = jsonObject(resume.content); return <><section className="rounded-lg bg-muted/30 p-4"><h3 className="font-semibold">{readableJson(content.fullName)}</h3><p className="mt-1 text-sm text-muted-foreground">{[readableJson(content.email), readableJson(content.phone), readableJson(content.location)].filter((item) => item !== "Not provided").join(" · ")}</p></section>{(["summary", "skills", "experience", "education", "projects", "certifications", "achievements", "workshops", "languagesKnown", "extraActivities"] as const).map((key) => { const value = content[key]; if (!value || value === "") return null; const title = key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase()); return <section key={key} className="rounded-lg border p-4"><h3 className="text-sm font-semibold">{title}</h3><p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{readableJson(value)}</p></section>; })}</>; })()}</div>}
        </DialogContent>
      </Dialog>
    </main>
  );
}