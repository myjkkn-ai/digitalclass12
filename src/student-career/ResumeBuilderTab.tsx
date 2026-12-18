import { useEffect, useMemo, useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { ExternalLink, FileText, LoaderCircle, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { makeResumeContent, resumeContentSchema, type ResumeContent } from "./development";
import { downloadResumePdf } from "./resume-pdf";

type ResumeRow = Tables<"student_resumes">;
type ResumeReview = {
  overall: string;
  strengths: string[];
  improvements: string[];
  evidenceGaps: string[];
  suggestedBullets: string[];
  atsChecks: Array<{ label: string; passed: boolean; detail: string }>;
  atsChecklistScore?: number;
  jobTarget?: { id: string; title: string; companyName: string } | null;
  jobAlignment?: { matchSummary: string; matchedRequirements: string[]; gaps: string[]; tailoredSummary: string; suggestedBullets: string[] } | null;
};
type ResumeDraft = { title: string; targetRole: string; templateKey: "classic" | "modern" | "compact"; content: ResumeContent };
const resumeSteps = ["Personal details", "Education & skills", "Experience & projects", "Additional details"];
const emptyDraft: ResumeDraft = { title: "", targetRole: "", templateKey: "classic", content: { fullName: "", email: "", phone: "", location: "", profilePhotoUrl: "", linkedinUrl: "", githubUrl: "", portfolioUrl: "", summary: "", education: [], skills: [], experience: "", achievements: [], workshops: [], languagesKnown: [], extraActivities: [], projects: [], certifications: [] } };
const resumeReviewSchema = z.object({
  overall: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  evidenceGaps: z.array(z.string()),
  suggestedBullets: z.array(z.string()),
  atsChecks: z.array(z.object({ label: z.string(), passed: z.boolean(), detail: z.string() })),
  atsChecklistScore: z.number().int().min(0).max(100).optional(),
  jobTarget: z.object({ id: z.string(), title: z.string(), companyName: z.string() }).nullable().optional(),
  jobAlignment: z.object({
    matchSummary: z.string(),
    matchedRequirements: z.array(z.string()),
    gaps: z.array(z.string()),
    tailoredSummary: z.string(),
    suggestedBullets: z.array(z.string()),
  }).nullable().optional(),
});

function contentFromRow(value: unknown): ResumeContent {
  const parsed = resumeContentSchema.safeParse(value);
  return parsed.success ? parsed.data : emptyDraft.content;
}

function reviewFromRow(value: unknown): ResumeReview | null {
  const parsed = resumeReviewSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function resumeJson(row: ResumeRow): ResumeDraft {
  return {
    title: row.title,
    targetRole: row.target_role,
    templateKey: row.template_key === "modern" || row.template_key === "compact" ? row.template_key : "classic",
    content: contentFromRow(row.content),
  };
}

function safeLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch { return ""; }
}

export default function ResumeBuilderTab({ profileId, email }: { profileId: string; email: string }) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<ResumeDraft>(emptyDraft);
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState("");
  const [activeStep, setActiveStep] = useState(0);
  const [targetJobListingId, setTargetJobListingId] = useState("");

  const resumesQuery = useQuery({
    queryKey: ["student-resume-versions", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("student_resumes").select("*").eq("profile_id", profileId).order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ResumeRow[];
    },
  });
  const profileQuery = useQuery({
    queryKey: ["student-resume-profile", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("display_name,avatar_url,phone_number,current_location,linkedin_url,github_url,portfolio_url,career_objective,college_name,degree,department,graduation_year,gpa_value").eq("id", profileId).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your saved profile could not be found.");
      return data;
    },
  });
  const skillsQuery = useQuery({ queryKey: ["student-resume-skills", profileId], queryFn: async () => {
    const { data, error } = await supabase.from("student_skills").select("skill_name").eq("profile_id", profileId).order("skill_name");
    if (error) throw error;
    return data ?? [];
  } });
  const projectsQuery = useQuery({ queryKey: ["student-resume-projects", profileId], queryFn: async () => {
    const { data, error } = await supabase.from("student_projects").select("title,role,description,technologies,repository_url,demo_url").eq("profile_id", profileId).order("updated_at", { ascending: false }).limit(30);
    if (error) throw error;
    return data ?? [];
  } });
  const certificationsQuery = useQuery({ queryKey: ["student-resume-certifications", profileId], queryFn: async () => {
    const { data, error } = await supabase.from("student_certifications").select("title,issuing_organization,issued_on,credential_url").eq("profile_id", profileId).order("updated_at", { ascending: false }).limit(30);
    if (error) throw error;
    return data ?? [];
  } });
  const targetJobsQuery = useQuery({
    queryKey: ["student-resume-target-jobs", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("job_listings")
        .select("id,title,company_name,location,country,required_skills,source")
        .eq("is_active", true)
        .eq("approval_status", "approved")
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("id")
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const rows = resumesQuery.data ?? [];
  const selectedResume = useMemo(() => rows.find((row) => row.id === selectedId) ?? rows[0] ?? null, [rows, selectedId]);
  useEffect(() => {
    if (!selectedResume || isDirty) return;
    setSelectedId(selectedResume.id);
    setDraft(resumeJson(selectedResume));
  }, [selectedResume, isDirty]);

  const createResumeMutation = useMutation({
    mutationFn: async () => {
      if (!profileQuery.data || skillsQuery.data === undefined || projectsQuery.data === undefined || certificationsQuery.data === undefined) throw new Error("Wait for your profile details to finish loading.");
      const content = { ...makeResumeContent({ profile: profileQuery.data, email, skills: skillsQuery.data, projects: projectsQuery.data, certifications: certificationsQuery.data }), profilePhotoUrl: profileQuery.data.avatar_url ?? "", achievements: [], workshops: [], languagesKnown: [], extraActivities: [] };
      const { data, error } = await supabase.from("student_resumes").insert({
        profile_id: profileId,
        title: `${profileQuery.data.display_name || "Resume"} · version ${rows.length + 1}`,
        target_role: "",
        template_key: "classic",
        content,
      }).select("*").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("The resume version was not created. Please try again.");
      return data as ResumeRow;
    },
    onSuccess: async (row) => {
      setSelectedId(row.id); setDraft(resumeJson(row)); setIsDirty(false); setFormError("");
      await queryClient.invalidateQueries({ queryKey: ["student-resume-versions", profileId] });
      toast.success("A new resume version is ready to edit.");
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : "A resume version could not be created."),
  });
  const saveResumeMutation = useMutation({
    mutationFn: async () => {
      if (!selectedResume) throw new Error("Create or choose a resume version first.");
      const title = draft.title.trim();
      if (!title || title.length > 160) throw new Error("Enter a resume title between 1 and 160 characters.");
      if (draft.targetRole.length > 160) throw new Error("Target role must be 160 characters or fewer.");
      if (!draft.content.fullName.trim()) throw new Error("Enter your full name before saving the resume.");
      if (!z.string().email().safeParse(draft.content.email.trim()).success) throw new Error("Enter a valid email address before saving the resume.");
      const content = resumeContentSchema.safeParse(draft.content);
      if (!content.success) throw new Error(content.error.issues[0]?.message ?? "Check your resume details.");
      const { data, error } = await supabase.from("student_resumes").update({ title, target_role: draft.targetRole.trim(), template_key: draft.templateKey, content: content.data, updated_at: new Date().toISOString() }).eq("id", selectedResume.id).eq("profile_id", profileId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("The resume was not saved. Please try again.");
    },
    onSuccess: async () => {
      setIsDirty(false); setFormError("");
      await queryClient.invalidateQueries({ queryKey: ["student-resume-versions", profileId] });
      toast.success("Resume version saved.");
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : "The resume could not be saved."),
  });
  const deleteResumeMutation = useMutation({
    mutationFn: async () => {
      if (!selectedResume) return;
      const { error } = await supabase.from("student_resumes").delete().eq("id", selectedResume.id).eq("profile_id", profileId);
      if (error) throw error;
    },
    onSuccess: async () => {
      setSelectedId(""); setDraft(emptyDraft); setIsDirty(false);
      await queryClient.invalidateQueries({ queryKey: ["student-resume-versions", profileId] });
      toast.success("Resume version deleted.");
    },
    onError: () => toast.error("The resume version could not be deleted."),
  });
  const reviewMutation = useMutation({
    mutationFn: async () => {
      if (!selectedResume || isDirty) throw new Error("Save this resume version before requesting feedback.");
      const { data, error } = await supabase.functions.invoke("student-resume-review", { body: { resumeId: selectedResume.id, ...(targetJobListingId ? { jobListingId: targetJobListingId } : {}) } });
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const responseText = await error.context.text().catch(() => "");
          try {
            const responseBody: unknown = JSON.parse(responseText);
            if (responseBody && typeof responseBody === "object" && "error" in responseBody && typeof responseBody.error === "string") throw new Error(responseBody.error);
          } catch (parseError) {
            if (parseError instanceof Error && parseError.message !== "Unexpected end of JSON input") throw parseError;
          }
        }
        throw error;
      }
      const parsed = resumeReviewSchema.safeParse(data?.analysis);
      if (!parsed.success) throw new Error("Resume feedback could not be validated. Please try again later.");
      return parsed.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["student-resume-versions", profileId] });
      toast.success("Resume feedback is ready.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Resume feedback is temporarily unavailable."),
  });

  const updateDraft = (patch: Partial<ResumeDraft>) => { setDraft((current) => ({ ...current, ...patch })); setIsDirty(true); };
  const updateContent = (patch: Partial<ResumeContent>) => { setDraft((current) => ({ ...current, content: { ...current.content, ...patch } })); setIsDirty(true); };
  const updateProject = (index: number, patch: Partial<ResumeContent["projects"][number]>) => updateContent({ projects: draft.content.projects.map((project, itemIndex) => itemIndex === index ? { ...project, ...patch } : project) });
  const updateCertification = (index: number, patch: Partial<ResumeContent["certifications"][number]>) => updateContent({ certifications: draft.content.certifications.map((certification, itemIndex) => itemIndex === index ? { ...certification, ...patch } : certification) });
  const updateTextList = (key: "achievements" | "workshops" | "languagesKnown" | "extraActivities", value: string) => updateContent({ [key]: [...new Set(value.split("\n").map((item) => item.trim()).filter(Boolean))].slice(0, 30) });
  const downloadPdf = () => {
    if (!draft.content.fullName.trim() || !z.string().email().safeParse(draft.content.email.trim()).success) {
      setFormError("Enter your full name and a valid email address before downloading the resume.");
      setActiveStep(0);
      return;
    }
    try {
      downloadResumePdf(draft);
      toast.success("Resume PDF download started.");
    } catch {
      toast.error("The resume PDF could not be created. Please try again.");
    }
  };
  const switchResume = (id: string) => {
    if (isDirty && !window.confirm("Discard unsaved changes before switching resume versions?")) return;
    setIsDirty(false); setSelectedId(id);
    const next = rows.find((row) => row.id === id);
    setDraft(next ? resumeJson(next) : emptyDraft);
  };
  const savedAnalysis = selectedResume ? reviewFromRow(selectedResume.analysis) : null;
  const format = draft.templateKey;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-muted-foreground">Build multiple role-specific versions from your real profile and records.</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Resume Builder</h2></div><Button type="button" onClick={() => createResumeMutation.mutate()} disabled={createResumeMutation.isPending || profileQuery.isLoading || skillsQuery.isLoading || projectsQuery.isLoading || certificationsQuery.isLoading}><Plus className="mr-2 size-4" />{createResumeMutation.isPending ? "Creating…" : "Start from my profile"}</Button></div>
      <Card className="border-border/70 shadow-none"><CardContent className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_220px_auto_auto] md:items-end">
        <div className="space-y-2"><Label htmlFor="resume-version">Saved versions</Label><select id="resume-version" aria-label="Saved resume versions" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedResume?.id ?? ""} onChange={(event) => switchResume(event.target.value)} disabled={!rows.length}><option value="">{rows.length ? "Choose a resume" : "No saved versions yet"}</option>{rows.map((row) => <option key={row.id} value={row.id}>{row.title}{row.target_role ? ` · ${row.target_role}` : ""}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="resume-template">Template</Label><select id="resume-template" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.templateKey} disabled={!selectedResume} onChange={(event) => updateDraft({ templateKey: event.target.value as ResumeDraft["templateKey"] })}><option value="classic">Classic ATS</option><option value="modern">Modern</option><option value="compact">Compact</option></select></div>
        <Button type="button" variant="outline" disabled={!selectedResume || saveResumeMutation.isPending} onClick={() => saveResumeMutation.mutate()}><Save className="mr-2 size-4" />{saveResumeMutation.isPending ? "Saving…" : isDirty ? "Save changes" : "Saved"}</Button>
        <Button type="button" variant="outline" disabled={!selectedResume || deleteResumeMutation.isPending} onClick={() => { if (window.confirm(`Delete the resume version “${draft.title}”?`)) deleteResumeMutation.mutate(); }}><Trash2 className="mr-2 size-4" />Delete</Button>
        <div className="space-y-2 md:col-span-4"><Label htmlFor="resume-target-job">Optional approved active job</Label><select id="resume-target-job" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={targetJobListingId} disabled={!selectedResume || reviewMutation.isPending} onChange={(event) => setTargetJobListingId(event.target.value)}><option value="">General resume feedback</option>{(targetJobsQuery.data ?? []).map((job) => <option key={job.id} value={job.id}>{job.title} · {job.company_name}{job.location ? ` · ${job.location}` : ""}</option>)}</select><p className="text-xs text-muted-foreground">Job-specific suggestions compare your saved resume with current approved listings and never add unsupported claims.</p>{targetJobsQuery.isError && <p role="status" className="text-xs text-amber-700">Active listings could not be loaded; general resume feedback is still available.</p>}</div>
      </CardContent></Card>

      {!selectedResume ? <Card className="border-dashed shadow-none"><CardContent className="p-10 text-center"><FileText className="mx-auto size-7 text-muted-foreground" /><p className="mt-3 font-medium">No resume versions yet</p><p className="mt-1 text-sm text-muted-foreground">Start with your saved profile, then edit the version for a specific role.</p></CardContent></Card> : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.9fr)]">
          <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Resume details</CardTitle><CardDescription>Complete the four steps, review the live preview, then save or download your resume.</CardDescription></CardHeader><CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="resume-title">Resume version name</Label><Input id="resume-title" maxLength={160} value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} placeholder="e.g. Junior analyst resume" /></div><div className="space-y-2"><Label htmlFor="resume-target-role">Target role</Label><Input id="resume-target-role" maxLength={160} value={draft.targetRole} onChange={(event) => updateDraft({ targetRole: event.target.value })} placeholder="e.g. Junior analyst" /></div></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Resume steps">{resumeSteps.map((step, index) => <button key={step} type="button" role="tab" aria-selected={activeStep === index} onClick={() => setActiveStep(index)} className={`min-h-10 rounded-lg border px-2 text-xs font-medium transition-colors sm:text-sm ${activeStep === index ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent"}`}>{index + 1}. {step}</button>)}</div>
            <p className="text-xs text-muted-foreground">Step {activeStep + 1} of {resumeSteps.length}</p>
            {activeStep === 0 && <section className="space-y-4" aria-label="Personal details">
              <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="resume-name">Full name *</Label><Input id="resume-name" maxLength={100} value={draft.content.fullName} onChange={(event) => updateContent({ fullName: event.target.value })} /></div><div className="space-y-2"><Label htmlFor="resume-email">Email address *</Label><Input id="resume-email" type="email" maxLength={254} value={draft.content.email} onChange={(event) => updateContent({ email: event.target.value })} /></div><div className="space-y-2"><Label htmlFor="resume-phone">Mobile number</Label><Input id="resume-phone" maxLength={40} value={draft.content.phone} onChange={(event) => updateContent({ phone: event.target.value })} /></div><div className="space-y-2"><Label htmlFor="resume-location">Current location</Label><Input id="resume-location" maxLength={200} value={draft.content.location} onChange={(event) => updateContent({ location: event.target.value })} /></div><div className="space-y-2 sm:col-span-2"><Label htmlFor="resume-photo">Profile photo URL (optional)</Label><Input id="resume-photo" type="url" value={draft.content.profilePhotoUrl} onChange={(event) => updateContent({ profilePhotoUrl: event.target.value })} placeholder="https://…" /></div><div className="space-y-2"><Label htmlFor="resume-linkedin">LinkedIn profile</Label><Input id="resume-linkedin" type="url" value={draft.content.linkedinUrl} onChange={(event) => updateContent({ linkedinUrl: event.target.value })} placeholder="https://…" /></div><div className="space-y-2"><Label htmlFor="resume-github">GitHub link</Label><Input id="resume-github" type="url" value={draft.content.githubUrl} onChange={(event) => updateContent({ githubUrl: event.target.value })} placeholder="https://…" /></div><div className="space-y-2 sm:col-span-2"><Label htmlFor="resume-portfolio">Portfolio link</Label><Input id="resume-portfolio" type="url" value={draft.content.portfolioUrl} onChange={(event) => updateContent({ portfolioUrl: event.target.value })} placeholder="https://…" /></div></div>
              <div className="space-y-2"><Label htmlFor="resume-summary">Career objective / professional summary</Label><Textarea id="resume-summary" rows={4} maxLength={1800} value={draft.content.summary} onChange={(event) => updateContent({ summary: event.target.value })} placeholder="Write a concise summary using only experience and skills you can support." /></div>
            </section>}
            {activeStep === 1 && <section className="space-y-4" aria-label="Education and skills">
              <div className="space-y-2"><Label htmlFor="resume-education">Educational qualifications (one entry per line)</Label><Textarea id="resume-education" rows={6} value={draft.content.education.join("\n")} onChange={(event) => updateContent({ education: event.target.value.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 8) })} placeholder="Degree · department · college · passing year · CGPA or percentage" /><p className="text-xs text-muted-foreground">Add multiple qualifications, one per line.</p></div>
              <div className="space-y-2"><Label htmlFor="resume-skills">Technical skills, languages, soft skills, tools</Label><Textarea id="resume-skills" rows={5} value={draft.content.skills.join(", ")} onChange={(event) => updateContent({ skills: [...new Set(event.target.value.split(",").map((skill) => skill.trim()).filter(Boolean))].slice(0, 60) })} placeholder="Python, SQL, communication, Excel" /></div>
            </section>}
            {activeStep === 2 && <section className="space-y-5" aria-label="Experience and projects">
              <div className="space-y-2"><Label htmlFor="resume-experience">Internships and work experience</Label><Textarea id="resume-experience" rows={7} maxLength={5000} value={draft.content.experience} onChange={(event) => updateContent({ experience: event.target.value })} placeholder="For each role, include company, title, duration, and responsibilities. Only include details you can verify." /></div>
              <div className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Projects</h3><Button type="button" size="sm" variant="outline" onClick={() => updateContent({ projects: [...draft.content.projects, { title: "", role: "", description: "", technologies: [], repositoryUrl: "", demoUrl: "" }].slice(0, 30) })}><Plus className="mr-2 size-4" />Add project</Button></div>{draft.content.projects.map((project, index) => <div key={`resume-project-${index}`} className="space-y-3 rounded-lg border p-3"><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={`resume-project-title-${index}`}>Project title</Label><Input id={`resume-project-title-${index}`} value={project.title} onChange={(event) => updateProject(index, { title: event.target.value })} /></div><div className="space-y-2"><Label htmlFor={`resume-project-role-${index}`}>Role</Label><Input id={`resume-project-role-${index}`} value={project.role} onChange={(event) => updateProject(index, { role: event.target.value })} /></div></div><div className="space-y-2"><Label htmlFor={`resume-project-description-${index}`}>Description and duration</Label><Textarea id={`resume-project-description-${index}`} rows={3} value={project.description} onChange={(event) => updateProject(index, { description: event.target.value })} /></div><div className="space-y-2"><Label htmlFor={`resume-project-tech-${index}`}>Technologies (comma-separated)</Label><Input id={`resume-project-tech-${index}`} value={project.technologies.join(", ")} onChange={(event) => updateProject(index, { technologies: [...new Set(event.target.value.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 20) })} /></div><div className="flex justify-end"><Button type="button" size="sm" variant="ghost" onClick={() => updateContent({ projects: draft.content.projects.filter((_, itemIndex) => itemIndex !== index) })}>Remove project</Button></div></div>)}</div>
              <div className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Certifications</h3><Button type="button" size="sm" variant="outline" onClick={() => updateContent({ certifications: [...draft.content.certifications, { title: "", issuer: "", issuedOn: "", credentialUrl: "" }].slice(0, 30) })}><Plus className="mr-2 size-4" />Add certification</Button></div>{draft.content.certifications.map((certification, index) => <div key={`resume-certification-${index}`} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={`resume-cert-title-${index}`}>Certification title</Label><Input id={`resume-cert-title-${index}`} value={certification.title} onChange={(event) => updateCertification(index, { title: event.target.value })} /></div><div className="space-y-2"><Label htmlFor={`resume-cert-issuer-${index}`}>Issuing organization</Label><Input id={`resume-cert-issuer-${index}`} value={certification.issuer} onChange={(event) => updateCertification(index, { issuer: event.target.value })} /></div><div className="space-y-2"><Label htmlFor={`resume-cert-date-${index}`}>Date issued</Label><Input id={`resume-cert-date-${index}`} type="date" value={certification.issuedOn} onChange={(event) => updateCertification(index, { issuedOn: event.target.value })} /></div><div className="space-y-2"><Label htmlFor={`resume-cert-url-${index}`}>Credential link</Label><Input id={`resume-cert-url-${index}`} type="url" value={certification.credentialUrl} onChange={(event) => updateCertification(index, { credentialUrl: event.target.value })} /></div><div className="flex justify-end sm:col-span-2"><Button type="button" size="sm" variant="ghost" onClick={() => updateContent({ certifications: draft.content.certifications.filter((_, itemIndex) => itemIndex !== index) })}>Remove certification</Button></div></div>)}</div>
            </section>}
            {activeStep === 3 && <section className="space-y-4" aria-label="Additional details">
              <div className="space-y-2"><Label htmlFor="resume-achievements">Achievements (one per line)</Label><Textarea id="resume-achievements" rows={3} value={draft.content.achievements.join("\n")} onChange={(event) => updateTextList("achievements", event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="resume-workshops">Workshops (one per line)</Label><Textarea id="resume-workshops" rows={3} value={draft.content.workshops.join("\n")} onChange={(event) => updateTextList("workshops", event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="resume-languages">Languages known (one per line)</Label><Textarea id="resume-languages" rows={2} value={draft.content.languagesKnown.join("\n")} onChange={(event) => updateTextList("languagesKnown", event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="resume-activities">Extra activities (one per line)</Label><Textarea id="resume-activities" rows={3} value={draft.content.extraActivities.join("\n")} onChange={(event) => updateTextList("extraActivities", event.target.value)} /></div>
            </section>}
            {formError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{formError}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4"><div className="flex gap-2"><Button type="button" variant="outline" disabled={activeStep === 0} onClick={() => setActiveStep((step) => Math.max(0, step - 1))}>Previous</Button><Button type="button" variant="outline" disabled={activeStep === resumeSteps.length - 1} onClick={() => setActiveStep((step) => Math.min(resumeSteps.length - 1, step + 1))}>Next step</Button></div><div className="flex flex-wrap gap-2"><Button type="button" disabled={saveResumeMutation.isPending} onClick={() => saveResumeMutation.mutate()}><Save className="mr-2 size-4" />{saveResumeMutation.isPending ? "Saving…" : isDirty ? "Save resume" : "Saved"}</Button><Button type="button" variant="outline" disabled={reviewMutation.isPending || isDirty} onClick={() => reviewMutation.mutate()}>{reviewMutation.isPending ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}{reviewMutation.isPending ? "Reviewing…" : targetJobListingId ? "Optimize for selected job" : "AI resume feedback"}</Button><Button type="button" variant="outline" onClick={downloadPdf}><FileText className="mr-2 size-4" />Download PDF</Button></div></div>
            <p className="text-xs leading-5 text-muted-foreground">AI feedback reviews the saved resume version and does not verify credentials. PDF download uses the details currently shown in the preview.</p>
          </CardContent></Card>

          <div className="space-y-4">
            <section className={`resume-print resume-template-${format} rounded-xl border bg-card p-6 shadow-sm sm:p-8`} data-testid="resume-preview" aria-label="Resume preview">
              <div className="flex items-start gap-4 border-b pb-4"><div className="min-w-0 flex-1"><h2 className="break-words text-2xl font-bold tracking-tight">{draft.content.fullName || "Your name"}</h2><p className="mt-1 break-words text-sm text-muted-foreground">{[draft.content.email, draft.content.phone, draft.content.location].filter(Boolean).join(" · ")}</p><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">{[["LinkedIn", draft.content.linkedinUrl], ["GitHub", draft.content.githubUrl], ["Portfolio", draft.content.portfolioUrl]].filter(([, url]) => url).map(([label, url]) => <a key={label} className="inline-flex items-center text-primary underline" href={safeLink(url as string)} target="_blank" rel="noreferrer">{label}<ExternalLink className="ml-1 size-3" /></a>)}</div>{draft.targetRole && <p className="mt-3 text-sm font-semibold">{draft.targetRole}</p>}</div>{safeLink(draft.content.profilePhotoUrl) && <img src={safeLink(draft.content.profilePhotoUrl)} alt={`${draft.content.fullName || "Student"} profile`} loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-full border object-cover" />}</div>
              {draft.content.summary && <ResumeSection title="Professional Summary"><p className="whitespace-pre-wrap text-sm leading-6">{draft.content.summary}</p></ResumeSection>}
              {draft.content.skills.length > 0 && <ResumeSection title="Skills"><div className="flex flex-wrap gap-1.5">{draft.content.skills.map((skill) => <Badge key={skill} variant="secondary" className="resume-skill-badge font-normal">{skill}</Badge>)}</div></ResumeSection>}
              {draft.content.experience && <ResumeSection title="Experience"><p className="whitespace-pre-wrap text-sm leading-6">{draft.content.experience}</p></ResumeSection>}
              {draft.content.education.length > 0 && <ResumeSection title="Education"><ul className="space-y-1 text-sm">{draft.content.education.map((entry) => <li key={entry}>{entry}</li>)}</ul></ResumeSection>}
              {draft.content.projects.length > 0 && <ResumeSection title="Projects"><div className="space-y-3">{draft.content.projects.map((project, index) => <div key={`${project.title}-${index}`}><p className="font-semibold">{project.title}{project.role ? ` · ${project.role}` : ""}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-5">{project.description}</p>{project.technologies.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{project.technologies.join(" · ")}</p>}</div>)}</div></ResumeSection>}
              {draft.content.certifications.length > 0 && <ResumeSection title="Certifications"><ul className="space-y-2">{draft.content.certifications.map((certification, index) => <li key={`${certification.title}-${index}`} className="text-sm"><span className="font-medium">{certification.title}</span> · {certification.issuer}{certification.issuedOn ? ` · ${certification.issuedOn.slice(0, 4)}` : ""}</li>)}</ul></ResumeSection>}
              {draft.content.achievements.length > 0 && <ResumeSection title="Achievements"><ul className="list-disc space-y-1 pl-5 text-sm">{draft.content.achievements.map((item) => <li key={item}>{item}</li>)}</ul></ResumeSection>}
              {draft.content.workshops.length > 0 && <ResumeSection title="Workshops"><ul className="list-disc space-y-1 pl-5 text-sm">{draft.content.workshops.map((item) => <li key={item}>{item}</li>)}</ul></ResumeSection>}
              {draft.content.languagesKnown.length > 0 && <ResumeSection title="Languages"><p className="text-sm">{draft.content.languagesKnown.join(", ")}</p></ResumeSection>}
              {draft.content.extraActivities.length > 0 && <ResumeSection title="Additional Activities"><ul className="list-disc space-y-1 pl-5 text-sm">{draft.content.extraActivities.map((item) => <li key={item}>{item}</li>)}</ul></ResumeSection>}
              {!draft.content.summary && !draft.content.skills.length && !draft.content.experience && !draft.content.education.length && !draft.content.projects.length && !draft.content.certifications.length && !draft.content.achievements.length && !draft.content.workshops.length && !draft.content.languagesKnown.length && !draft.content.extraActivities.length && <p className="py-10 text-center text-sm text-muted-foreground">Add resume details to see your preview.</p>}
            </section>
            {reviewMutation.isPending && <Card className="border-border/70 shadow-none"><CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin text-primary" />Reviewing the saved resume. Please keep this page open until it finishes.</CardContent></Card>}
            {savedAnalysis && <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Sparkles className="size-4 text-primary" />AI resume feedback</CardTitle><CardDescription>Suggestions are based on this saved version; verify every statement before using it.</CardDescription></CardHeader><CardContent className="space-y-4"><p className="text-sm leading-6">{savedAnalysis.overall}</p>{savedAnalysis.atsChecklistScore !== undefined && <div className="rounded-lg border bg-muted/20 p-3"><p className="text-xs text-muted-foreground">ATS-friendly checklist coverage · not a real ATS scan</p><p className="text-2xl font-semibold">{savedAnalysis.atsChecklistScore}<span className="text-sm font-normal text-muted-foreground"> / 100</span></p></div>}{savedAnalysis.jobTarget && savedAnalysis.jobAlignment && <section className="space-y-3 rounded-lg border bg-primary/5 p-4"><div><h3 className="font-semibold">Tailored for {savedAnalysis.jobTarget.title} · {savedAnalysis.jobTarget.companyName}</h3><p className="mt-1 text-sm text-muted-foreground">{savedAnalysis.jobAlignment.matchSummary}</p></div><ReviewList title="Requirements supported by your resume" items={savedAnalysis.jobAlignment.matchedRequirements} /><ReviewList title="Gaps to address honestly" items={savedAnalysis.jobAlignment.gaps} /><div><h4 className="text-sm font-semibold">Suggested tailored summary</h4><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{savedAnalysis.jobAlignment.tailoredSummary}</p></div><ReviewList title="Fact-preserving bullet suggestions" items={savedAnalysis.jobAlignment.suggestedBullets} /></section>}<ReviewList title="Strengths" items={savedAnalysis.strengths} /><ReviewList title="Suggested improvements" items={savedAnalysis.improvements} /><ReviewList title="Evidence gaps to fill" items={savedAnalysis.evidenceGaps} /><ReviewList title="Possible bullet rewrites" items={savedAnalysis.suggestedBullets} /><div className="space-y-2"><h3 className="text-sm font-semibold">ATS-friendly checks</h3>{savedAnalysis.atsChecks.map((check) => <div key={check.label} className="flex items-start gap-2 text-xs"><span aria-label={check.passed ? "Looks present" : "Needs attention"} className={check.passed ? "text-primary" : "text-muted-foreground"}>{check.passed ? "✓" : "•"}</span><p><span className="font-medium">{check.label}:</span> {check.detail}</p></div>)}</div></CardContent></Card>}
          </div>
        </div>
      )}
    </div>
  );
}

function ResumeSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="resume-section mt-5 space-y-2"><h3 className="border-b pb-1 text-xs font-bold uppercase tracking-[.14em] text-primary">{title}</h3>{children}</section>;
}

function ReviewList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return <section className="space-y-1.5"><h3 className="text-sm font-semibold">{title}</h3><ul className="list-disc space-y-1 pl-5 text-sm leading-5 text-muted-foreground">{items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></section>;
}
