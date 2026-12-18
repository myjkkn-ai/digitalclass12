import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Download, ExternalLink, FileCheck2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "./AdminAuth";

const DOCUMENT_BUCKET = "recruiter-verification-documents";

export default function AdminRecruiters() {
  const queryClient = useQueryClient();
  const { user } = useAdminAuth();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [document, setDocument] = useState<{ url: string; title: string; isPdf: boolean } | null>(null);
  const [documentError, setDocumentError] = useState("");

  useEffect(() => () => { if (document) URL.revokeObjectURL(document.url); }, [document]);

  const recruitersQuery = useQuery({
    queryKey: ["admin-recruiter-accounts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("recruiter_accounts").select("*").order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });
  const jobsQuery = useQuery({
    queryKey: ["admin-recruiter-jobs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("job_listings").select("id,title,company_name,company_logo,location,country,job_type,minimum_experience,description,required_skills,approval_status,approval_note,is_active,recruiter_owner_id,created_at,application_url,source_url").not("recruiter_owner_id", "is", null).order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });

  const reviewRecruiterMutation = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: "approved" | "rejected" | "suspended" }) => {
      const { error } = await supabase.rpc("review_recruiter_account", { p_recruiter_id: id, p_decision: decision, p_review_note: notes[id] ?? "" });
      if (error) throw error;
    },
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-recruiter-accounts"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-recruiter-jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] }),
      ]);
      toast.success(variables.decision === "approved" ? "Recruiter and company approved." : variables.decision === "suspended" ? "Recruiter access suspended and listings hidden." : "Recruiter rejected and listings hidden.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The recruiter review could not be saved."),
  });

  const reviewJobMutation = useMutation({
    mutationFn: async ({ id, decision, ownerId }: { id: string; decision: "approved" | "rejected"; ownerId: string }) => {
      if (!user?.id) throw new Error("Your administrator session could not be verified.");
      const { data, error } = await supabase.from("job_listings").update({
        approval_status: decision,
        is_active: decision === "approved",
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        approval_note: notes[`job:${id}`]?.trim() || null,
        published_at: decision === "approved" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      }).eq("id", id).eq("recruiter_owner_id", ownerId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This job listing could not be reviewed.");
    },
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-recruiter-jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["verified-public-job-listings"] }),
      ]);
      toast.success(variables.decision === "approved" ? "Job approved and published." : "Job rejected and hidden from students.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The job review could not be saved."),
  });

  const openDocument = async (path: string) => {
    setDocumentError("");
    const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).download(path);
    if (error || !data) { setDocumentError("The private company verification document could not be opened."); return; }
    if (document) URL.revokeObjectURL(document.url);
    setDocument({ url: URL.createObjectURL(data), title: path.split("/").pop() || "Company verification", isPdf: path.toLowerCase().endsWith(".pdf") });
  };

  const recruiters = recruitersQuery.data ?? [];
  const jobs = jobsQuery.data ?? [];
  const pendingRecruiters = recruiters.filter((row) => row.status === "pending").length;
  const pendingJobs = jobs.filter((row) => row.approval_status === "pending").length;

  return (
    <div className="space-y-7">
      <div><p className="text-sm text-muted-foreground">Review company identity and job accuracy before student access.</p><h2 className="mt-1 text-2xl font-semibold">Recruiters &amp; jobs</h2></div>
      <div className="grid gap-4 sm:grid-cols-3"><Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><Building2 className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Recruiter accounts</p><p className="text-xl font-semibold">{recruiters.length}</p></div></CardContent></Card><Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><FileCheck2 className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Pending recruiter review</p><p className="text-xl font-semibold">{pendingRecruiters}</p></div></CardContent></Card><Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><ExternalLink className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Pending job review</p><p className="text-xl font-semibold">{pendingJobs}</p></div></CardContent></Card></div>

      <section className="space-y-3" aria-labelledby="recruiter-review-heading"><div><h3 id="recruiter-review-heading" className="text-lg font-semibold">Recruiter and company verification</h3><p className="text-sm text-muted-foreground">Approval requires a confirmed work email and a newly uploaded private verification document.</p></div>
        {recruitersQuery.isLoading ? <div className="h-32 animate-pulse rounded-xl bg-muted/40" /> : recruitersQuery.error ? <p role="alert" className="text-sm text-destructive">Recruiter applications could not be loaded.</p> : recruiters.length ? <div className="grid gap-4 xl:grid-cols-2">{recruiters.map((account) => <Card key={account.id} className="border-border/70 shadow-none"><CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><CardTitle className="text-base">{account.company_name}</CardTitle><CardDescription className="mt-1">{account.recruiter_name} · {account.official_email}</CardDescription></div><Badge variant={account.status === "approved" ? "default" : account.status === "rejected" || account.status === "suspended" ? "destructive" : "secondary"} className="capitalize">{account.status}</Badge></div></CardHeader><CardContent className="space-y-3"><div className="grid gap-2 rounded-lg bg-muted/25 p-3 text-sm sm:grid-cols-2"><p><span className="font-medium">Phone:</span> {account.phone_number}</p><p><span className="font-medium">Location:</span> {account.company_location || "Not provided"}</p><p><span className="font-medium">Website:</span> {account.company_website ? <a className="text-primary underline" href={account.company_website} target="_blank" rel="noreferrer">Open website</a> : "Not provided"}</p><p><span className="font-medium">Submitted:</span> {new Date(account.created_at).toLocaleDateString()}</p><p className="sm:col-span-2"><span className="font-medium">Company details:</span> {account.company_description || "Not provided"}</p></div>
          {account.verification_document_path ? <Button size="sm" variant="outline" onClick={() => void openDocument(account.verification_document_path!)}><Download className="mr-2 size-4" />Open private verification file</Button> : <p className="text-sm text-destructive">No verification document uploaded.</p>}
          {account.review_note && <p className="rounded-lg bg-muted/30 p-3 text-sm">Previous review note: {account.review_note}</p>}
          <div className="space-y-2"><label htmlFor={`recruiter-note-${account.id}`} className="text-sm font-medium">Review note (optional)</label><Textarea id={`recruiter-note-${account.id}`} rows={2} maxLength={2000} value={notes[account.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [account.id]: event.target.value }))} placeholder="Request a correction or record the review decision." /></div>
          <div className="flex flex-wrap gap-2"><Button size="sm" disabled={reviewRecruiterMutation.isPending} onClick={() => reviewRecruiterMutation.mutate({ id: account.id, decision: "approved" })}><Check className="mr-2 size-4" />Approve recruiter</Button><Button size="sm" variant="outline" disabled={reviewRecruiterMutation.isPending} onClick={() => reviewRecruiterMutation.mutate({ id: account.id, decision: "rejected" })}><X className="mr-2 size-4" />Reject</Button>{account.status === "approved" && <Button size="sm" variant="destructive" disabled={reviewRecruiterMutation.isPending} onClick={() => reviewRecruiterMutation.mutate({ id: account.id, decision: "suspended" })}>Suspend access</Button>}{account.status === "suspended" && <Button size="sm" variant="outline" disabled={reviewRecruiterMutation.isPending} onClick={() => reviewRecruiterMutation.mutate({ id: account.id, decision: "approved" })}>Reapprove account</Button>}</div>
        </CardContent></Card>)}</div> : <Card className="border-dashed shadow-none"><CardContent className="p-7 text-center text-sm text-muted-foreground">No recruiter applications have been submitted.</CardContent></Card>}
      </section>

      <section className="space-y-3" aria-labelledby="job-review-heading"><div><h3 id="job-review-heading" className="text-lg font-semibold">Recruiter job listings</h3><p className="text-sm text-muted-foreground">Only approved active listings appear in student job search.</p></div>
        {jobsQuery.isLoading ? <div className="h-32 animate-pulse rounded-xl bg-muted/40" /> : jobsQuery.error ? <p role="alert" className="text-sm text-destructive">Recruiter job listings could not be loaded.</p> : jobs.length ? <div className="space-y-3">{jobs.map((job) => <Card key={job.id} className="border-border/70 shadow-none"><CardContent className="space-y-3 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h4 className="font-semibold">{job.title}</h4><p className="mt-1 text-sm text-muted-foreground">{job.company_name}{job.location ? ` · ${job.location}` : ""}{job.country ? `, ${job.country}` : ""}</p></div><Badge variant={job.approval_status === "approved" ? "default" : job.approval_status === "rejected" ? "destructive" : "secondary"} className="capitalize">{job.is_active ? "Published" : job.approval_status}</Badge></div><p className="line-clamp-3 whitespace-pre-line text-sm text-muted-foreground">{job.description}</p><p className="text-xs text-muted-foreground">Skills: {job.required_skills.join(", ") || "Not listed"} · Submitted {new Date(job.created_at).toLocaleDateString()}</p>{job.approval_note && <p className="rounded-md bg-muted/30 p-2 text-xs">Review note: {job.approval_note}</p>}
          <div className="space-y-2"><label htmlFor={`job-note-${job.id}`} className="text-sm font-medium">Review note (optional)</label><Textarea id={`job-note-${job.id}`} rows={2} maxLength={2000} value={notes[`job:${job.id}`] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [`job:${job.id}`]: event.target.value }))} placeholder="Explain any correction required before approval." /></div>
          <div className="flex flex-wrap gap-2"><Button size="sm" disabled={reviewJobMutation.isPending || !job.recruiter_owner_id} onClick={() => job.recruiter_owner_id && reviewJobMutation.mutate({ id: job.id, decision: "approved", ownerId: job.recruiter_owner_id })}><Check className="mr-2 size-4" />Approve and publish</Button><Button size="sm" variant="outline" disabled={reviewJobMutation.isPending || !job.recruiter_owner_id} onClick={() => job.recruiter_owner_id && reviewJobMutation.mutate({ id: job.id, decision: "rejected", ownerId: job.recruiter_owner_id })}><X className="mr-2 size-4" />Reject and hide</Button></div>
        </CardContent></Card>)}</div> : <Card className="border-dashed shadow-none"><CardContent className="p-7 text-center text-sm text-muted-foreground">No recruiter-submitted jobs are available for review.</CardContent></Card>}
      </section>
      {documentError && <p role="alert" className="text-sm text-destructive">{documentError}</p>}
      <Dialog open={!!document} onOpenChange={(open) => { if (!open) setDocument(null); }}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>{document?.title}</DialogTitle><DialogDescription>Private company file; access is checked using your administrator account.</DialogDescription></DialogHeader>{document && (document.isPdf ? <iframe title={`Company verification ${document.title}`} src={document.url} className="h-[70vh] w-full rounded-md border" /> : <img src={document.url} alt={`Company verification ${document.title}`} className="mx-auto max-h-[70vh] max-w-full rounded-md object-contain" />)}</DialogContent></Dialog>
    </div>
  );
}