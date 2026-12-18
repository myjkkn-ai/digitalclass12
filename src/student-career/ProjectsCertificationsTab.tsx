import { useState, type FormEvent } from "react";
import { Award, ExternalLink, FolderKanban, Pencil, Plus, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { certificationFormSchema, projectFormSchema } from "./development";

type Project = Tables<"student_projects">;
type Certification = Tables<"student_certifications">;
type ProjectForm = { title: string; role: string; description: string; technologies: string; repositoryUrl: string; demoUrl: string; startedOn: string; completedOn: string };
type CertificationForm = { title: string; issuer: string; issuedOn: string; expiresOn: string; credentialUrl: string; relatedSkills: string };
const emptyProject: ProjectForm = { title: "", role: "", description: "", technologies: "", repositoryUrl: "", demoUrl: "", startedOn: "", completedOn: "" };
const emptyCertification: CertificationForm = { title: "", issuer: "", issuedOn: "", expiresOn: "", credentialUrl: "", relatedSkills: "" };
const commaList = (value: string) => [...new Set(value.split(",").map((entry) => entry.trim()).filter(Boolean))].slice(0, 20);
const dateInput = (value: string | null) => value ? value.slice(0, 10) : "";

type ProjectsCertificationsMode = "projects" | "certificates" | "all";

export default function ProjectsCertificationsTab({ profileId, mode = "projects" }: { profileId: string; mode?: ProjectsCertificationsMode }) {
  const queryClient = useQueryClient();
  const [project, setProject] = useState<ProjectForm>(emptyProject);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectError, setProjectError] = useState("");
  const [certification, setCertification] = useState<CertificationForm>(emptyCertification);
  const [editingCertificationId, setEditingCertificationId] = useState<string | null>(null);
  const [certificationError, setCertificationError] = useState("");

  const projectsQuery = useQuery({
    queryKey: ["student-projects", profileId],
    enabled: mode !== "certificates",
    queryFn: async () => {
      const { data, error } = await supabase.from("student_projects").select("*").eq("profile_id", profileId).order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Project[];
    },
  });
  const certificationsQuery = useQuery({
    queryKey: ["student-certifications", profileId],
    enabled: mode !== "projects",
    queryFn: async () => {
      const { data, error } = await supabase.from("student_certifications").select("*").eq("profile_id", profileId).order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Certification[];
    },
  });

  const saveProjectMutation = useMutation({
    mutationFn: async (value: ProjectForm) => {
      const parsed = projectFormSchema.safeParse(value);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the project details.");
      const details = parsed.data;
      const payload = {
        title: details.title,
        role: details.role || null,
        description: details.description,
        technologies: commaList(details.technologies),
        repository_url: details.repositoryUrl || null,
        demo_url: details.demoUrl || null,
        started_on: details.startedOn || null,
        completed_on: details.completedOn || null,
        updated_at: new Date().toISOString(),
      };
      const result = editingProjectId
        ? await supabase.from("student_projects").update(payload).eq("id", editingProjectId).eq("profile_id", profileId).select("id").maybeSingle()
        : await supabase.from("student_projects").insert({ ...payload, profile_id: profileId }).select("id").maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw new Error("The project was not saved. Please try again.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["student-projects", profileId] });
      setProject(emptyProject); setEditingProjectId(null); setProjectError("");
      toast.success(editingProjectId ? "Project updated." : "Project added.");
    },
    onError: (error) => setProjectError(error instanceof Error ? error.message : "The project could not be saved."),
  });
  const deleteProjectMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("student_projects").delete().eq("id", id).eq("profile_id", profileId);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["student-projects", profileId] }); toast.success("Project removed."); },
    onError: () => toast.error("The project could not be removed."),
  });
  const saveCertificationMutation = useMutation({
    mutationFn: async (value: CertificationForm) => {
      const parsed = certificationFormSchema.safeParse(value);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the certificate details.");
      const details = parsed.data;
      const payload = {
        title: details.title,
        issuing_organization: details.issuer,
        issued_on: details.issuedOn || null,
        expires_on: details.expiresOn || null,
        credential_url: details.credentialUrl || null,
        related_skills: commaList(details.relatedSkills),
        updated_at: new Date().toISOString(),
      };
      const result = editingCertificationId
        ? await supabase.from("student_certifications").update(payload).eq("id", editingCertificationId).eq("profile_id", profileId).select("id").maybeSingle()
        : await supabase.from("student_certifications").insert({ ...payload, profile_id: profileId }).select("id").maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw new Error("The certificate record was not saved. Please try again.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["student-certifications", profileId] });
      setCertification(emptyCertification); setEditingCertificationId(null); setCertificationError("");
      toast.success(editingCertificationId ? "Certificate record updated." : "Certificate record added.");
    },
    onError: (error) => setCertificationError(error instanceof Error ? error.message : "The certificate record could not be saved."),
  });
  const deleteCertificationMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("student_certifications").delete().eq("id", id).eq("profile_id", profileId);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["student-certifications", profileId] }); toast.success("Certificate record removed."); },
    onError: () => toast.error("The certificate record could not be removed."),
  });

  const editProject = (row: Project) => {
    setEditingProjectId(row.id); setProjectError("");
    setProject({ title: row.title, role: row.role ?? "", description: row.description, technologies: row.technologies.join(", "), repositoryUrl: row.repository_url ?? "", demoUrl: row.demo_url ?? "", startedOn: dateInput(row.started_on), completedOn: dateInput(row.completed_on) });
    document.getElementById("project-record-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const editCertification = (row: Certification) => {
    setEditingCertificationId(row.id); setCertificationError("");
    setCertification({ title: row.title, issuer: row.issuing_organization, issuedOn: dateInput(row.issued_on), expiresOn: dateInput(row.expires_on), credentialUrl: row.credential_url ?? "", relatedSkills: row.related_skills.join(", ") });
    document.getElementById("certification-record-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="space-y-6">
      <div><p className="text-sm text-muted-foreground">Keep evidence of what you have built and learned.</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">{mode === "projects" ? "Projects" : mode === "certificates" ? "Certificate records" : "Projects & Certificates"}</h2></div>
      <div className={`grid items-start gap-6 ${mode === "all" ? "xl:grid-cols-2" : ""}`}>
        {mode !== "certificates" && <section className="space-y-4" aria-labelledby="projects-heading">
          <Card className="border-border/70 shadow-none" id="project-record-form"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><FolderKanban className="size-4 text-primary" />{editingProjectId ? "Edit project" : "Add a project"}</CardTitle><CardDescription>Project details are self-reported and will not be shown as independently verified.</CardDescription></CardHeader><CardContent>
            <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setProjectError(""); saveProjectMutation.mutate(project); }} className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="project-title">Project name</Label><Input id="project-title" maxLength={140} required value={project.title} onChange={(event) => setProject((current) => ({ ...current, title: event.target.value }))} /></div>
              <div className="space-y-2"><Label htmlFor="project-role">Your role</Label><Input id="project-role" maxLength={120} value={project.role} onChange={(event) => setProject((current) => ({ ...current, role: event.target.value }))} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="project-description">What did you build?</Label><Textarea id="project-description" rows={3} maxLength={3000} value={project.description} onChange={(event) => setProject((current) => ({ ...current, description: event.target.value }))} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="project-technologies">Technologies (comma-separated)</Label><Input id="project-technologies" maxLength={500} value={project.technologies} onChange={(event) => setProject((current) => ({ ...current, technologies: event.target.value }))} placeholder="React, Python, SQL" /></div>
              <div className="space-y-2"><Label htmlFor="project-start-date">Start date</Label><Input id="project-start-date" type="date" value={project.startedOn} onChange={(event) => setProject((current) => ({ ...current, startedOn: event.target.value }))} /></div>
              <div className="space-y-2"><Label htmlFor="project-end-date">End date</Label><Input id="project-end-date" type="date" value={project.completedOn} onChange={(event) => setProject((current) => ({ ...current, completedOn: event.target.value }))} /></div>
              <div className="space-y-2"><Label htmlFor="project-repo">Repository link</Label><Input id="project-repo" type="url" placeholder="https://…" value={project.repositoryUrl} onChange={(event) => setProject((current) => ({ ...current, repositoryUrl: event.target.value }))} /></div>
              <div className="space-y-2"><Label htmlFor="project-demo">Live demo link</Label><Input id="project-demo" type="url" placeholder="https://…" value={project.demoUrl} onChange={(event) => setProject((current) => ({ ...current, demoUrl: event.target.value }))} /></div>
              {projectError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{projectError}</p>}
              <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={saveProjectMutation.isPending}><Plus className="mr-2 size-4" />{saveProjectMutation.isPending ? "Saving…" : editingProjectId ? "Save project" : "Add project"}</Button>{editingProjectId && <Button type="button" variant="outline" onClick={() => { setEditingProjectId(null); setProject(emptyProject); setProjectError(""); }}>Cancel</Button>}</div>
            </form>
          </CardContent></Card>
          <div className="space-y-3"><h3 id="projects-heading" className="font-semibold">Your projects <span className="text-sm font-normal text-muted-foreground">({projectsQuery.data?.length ?? 0})</span></h3>
            {projectsQuery.isLoading ? <div className="h-24 animate-pulse rounded-xl bg-muted/40" /> : projectsQuery.error ? <p role="alert" className="text-sm text-destructive">Projects could not be loaded. Refresh and try again.</p> : !projectsQuery.data?.length ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No projects recorded yet.</p> : projectsQuery.data.map((row) => <Card key={row.id} className="border-border/70 shadow-none"><CardContent className="space-y-3 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h4 className="break-words font-medium">{row.title}</h4><p className="mt-1 text-xs text-muted-foreground">{row.role || "Project contributor"} · Self-reported</p></div><div className="flex shrink-0 gap-1"><Button type="button" size="icon" variant="ghost" aria-label={`Edit project ${row.title}`} onClick={() => editProject(row)}><Pencil className="size-4" /></Button><Button type="button" size="icon" variant="ghost" aria-label={`Remove project ${row.title}`} disabled={deleteProjectMutation.isPending} onClick={() => { if (window.confirm(`Remove “${row.title}” from your profile?`)) deleteProjectMutation.mutate(row.id); }}><Trash2 className="size-4" /></Button></div></div>{row.description && <p className="whitespace-pre-wrap text-sm leading-5 text-muted-foreground">{row.description}</p>}{row.technologies.length > 0 && <div className="flex flex-wrap gap-1.5">{row.technologies.map((tag) => <Badge key={tag} variant="secondary" className="font-normal">{tag}</Badge>)}</div>}<div className="flex flex-wrap gap-3 text-xs">{row.repository_url && <a className="inline-flex items-center text-primary underline" href={row.repository_url} target="_blank" rel="noreferrer">Repository <ExternalLink className="ml-1 size-3" /></a>}{row.demo_url && <a className="inline-flex items-center text-primary underline" href={row.demo_url} target="_blank" rel="noreferrer">Live demo <ExternalLink className="ml-1 size-3" /></a>}</div></CardContent></Card>)}
          </div>
        </section>}

        {mode !== "projects" && <section className="space-y-4" aria-labelledby="certifications-heading">
          <Card className="border-border/70 shadow-none" id="certification-record-form"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Award className="size-4 text-primary" />{editingCertificationId ? "Edit certificate record" : "Add a certificate"}</CardTitle><CardDescription>These are self-reported credential details, not independently verified certificates.</CardDescription></CardHeader><CardContent>
            <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setCertificationError(""); saveCertificationMutation.mutate(certification); }} className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="certification-title">Certificate name</Label><Input id="certification-title" maxLength={180} required value={certification.title} onChange={(event) => setCertification((current) => ({ ...current, title: event.target.value }))} /></div>
              <div className="space-y-2"><Label htmlFor="certification-issuer">Issuing organization</Label><Input id="certification-issuer" maxLength={180} required value={certification.issuer} onChange={(event) => setCertification((current) => ({ ...current, issuer: event.target.value }))} /></div>
              <div className="space-y-2"><Label htmlFor="certification-issue-date">Issued on</Label><Input id="certification-issue-date" type="date" value={certification.issuedOn} onChange={(event) => setCertification((current) => ({ ...current, issuedOn: event.target.value }))} /></div>
              <div className="space-y-2"><Label htmlFor="certification-expiry-date">Expires on (optional)</Label><Input id="certification-expiry-date" type="date" value={certification.expiresOn} onChange={(event) => setCertification((current) => ({ ...current, expiresOn: event.target.value }))} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="certification-skills">Related skills (comma-separated)</Label><Input id="certification-skills" maxLength={500} value={certification.relatedSkills} onChange={(event) => setCertification((current) => ({ ...current, relatedSkills: event.target.value }))} placeholder="Marketing, Analytics" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="certification-url">Credential link (optional)</Label><Input id="certification-url" type="url" placeholder="https://…" value={certification.credentialUrl} onChange={(event) => setCertification((current) => ({ ...current, credentialUrl: event.target.value }))} /></div>
              {certificationError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{certificationError}</p>}
              <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={saveCertificationMutation.isPending}><Plus className="mr-2 size-4" />{saveCertificationMutation.isPending ? "Saving…" : editingCertificationId ? "Save certificate" : "Add certificate"}</Button>{editingCertificationId && <Button type="button" variant="outline" onClick={() => { setEditingCertificationId(null); setCertification(emptyCertification); setCertificationError(""); }}>Cancel</Button>}</div>
            </form>
          </CardContent></Card>
          <div className="space-y-3"><h3 id="certifications-heading" className="font-semibold">Your certificates <span className="text-sm font-normal text-muted-foreground">({certificationsQuery.data?.length ?? 0})</span></h3>
            {certificationsQuery.isLoading ? <div className="h-24 animate-pulse rounded-xl bg-muted/40" /> : certificationsQuery.error ? <p role="alert" className="text-sm text-destructive">Certificate records could not be loaded. Refresh and try again.</p> : !certificationsQuery.data?.length ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No certificate records yet. Add a credential record here and upload its file in the Resumes and Certificates section on this page.</p> : certificationsQuery.data.map((row) => <Card key={row.id} className="border-border/70 shadow-none"><CardContent className="flex items-start justify-between gap-3 p-4"><div className="min-w-0"><h4 className="break-words font-medium">{row.title}</h4><p className="mt-1 text-sm text-muted-foreground">{row.issuing_organization}</p><p className="mt-1 text-xs text-muted-foreground">Self-reported · not independently verified{row.issued_on ? ` · Issued ${new Date(`${row.issued_on}T00:00:00`).toLocaleDateString()}` : ""}</p>{row.related_skills.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{row.related_skills.map((tag) => <Badge key={tag} variant="secondary" className="font-normal">{tag}</Badge>)}</div>}{row.credential_url && <a className="mt-2 inline-flex items-center text-xs text-primary underline" href={row.credential_url} target="_blank" rel="noreferrer">Open credential <ExternalLink className="ml-1 size-3" /></a>}</div><div className="flex shrink-0 gap-1"><Button type="button" size="icon" variant="ghost" aria-label={`Edit certificate ${row.title}`} onClick={() => editCertification(row)}><Pencil className="size-4" /></Button><Button type="button" size="icon" variant="ghost" aria-label={`Remove certificate ${row.title}`} disabled={deleteCertificationMutation.isPending} onClick={() => { if (window.confirm(`Remove “${row.title}” from your profile?`)) deleteCertificationMutation.mutate(row.id); }}><Trash2 className="size-4" /></Button></div></CardContent></Card>)}
          </div>
        </section>}
      </div>
    </div>
  );
}