import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Check, MessageSquareText, Star, Trash2, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FeedbackAttachmentPreview } from "@/components/FeedbackAttachmentPreview";
import { FEEDBACK_ATTACHMENT_BUCKET } from "@/student-feedback/attachments";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { adminAction, messageForError } from "./api";

type FeedbackRow = Tables<"student_feedback">;
type TrendPoint = { label: string; value: number };
type FeedbackMetrics = {
  totalFeedback: number;
  averageRating: number;
  pending: number;
  reviewed: number;
  resolved: number;
  feedbackByMonth: TrendPoint[];
  ratingDistribution: TrendPoint[];
};
const PAGE_SIZE = 25;
const tooltipStyle = { borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))", color: "hsl(var(--foreground))" };

function StatusTag({ status }: { status: FeedbackRow["status"] }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${status === "resolved" ? "bg-primary/10 text-primary" : status === "reviewed" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}>{status === "reviewed" ? "Reviewed" : status === "resolved" ? "Resolved" : "Pending"}</span>;
}

function FeedbackCard({
  row,
  onStatus,
  onReply,
  onDelete,
}: {
  row: FeedbackRow;
  onStatus: (row: FeedbackRow, status: FeedbackRow["status"]) => Promise<void>;
  onReply: (row: FeedbackRow, reply: string) => Promise<void>;
  onDelete: (row: FeedbackRow) => Promise<void>;
}) {
  const [status, setStatus] = useState(row.status);
  const [reply, setReply] = useState(row.admin_reply);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setStatus(row.status); setReply(row.admin_reply); }, [row.status, row.admin_reply]);

  const saveStatus = async () => {
    setSaving(true);
    try { await onStatus(row, status); } finally { setSaving(false); }
  };
  const saveReply = async () => {
    setSaving(true);
    try { await onReply(row, reply); } finally { setSaving(false); }
  };

  return (
    <article className="rounded-xl border p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{row.student_name}</h3><span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">{row.student_class}</span><StatusTag status={row.status} /></div>
          <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><Star className="size-3.5 fill-amber-400 text-amber-500" />{row.rating}/5 <span className="mx-1">·</span>{new Date(row.created_at).toLocaleString()}</p>
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label={`Delete feedback from ${row.student_name}`} onClick={() => void onDelete(row)}><Trash2 className="size-4 text-destructive" /></Button>
      </div>
      <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6">{row.message}</p>
      {row.attachment_path && <FeedbackAttachmentPreview path={row.attachment_path} mimeType={row.attachment_mime_type ?? "image/jpeg"} label={`Image attached to feedback from ${row.student_name}`} />}
      <div className="mt-4 grid gap-4 border-t pt-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="space-y-2"><Label htmlFor={`status-${row.id}`}>Review status</Label><div className="flex gap-2"><select id={`status-${row.id}`} value={status} onChange={(event) => setStatus(event.target.value as FeedbackRow["status"])} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"><option value="pending">Pending</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option></select><Button type="button" variant="outline" disabled={saving || status === row.status} onClick={() => void saveStatus()} aria-label={`Save status for ${row.student_name}`}><Check className="size-4" /></Button></div></div>
        <div className="space-y-2"><Label htmlFor={`reply-${row.id}`}>Reply to student</Label><Textarea id={`reply-${row.id}`} rows={3} maxLength={5000} value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Write a helpful reply that the student can see." /><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{reply.length}/5,000 characters</p><Button type="button" size="sm" disabled={saving || reply.trim() === row.admin_reply} onClick={() => void saveReply()}>{saving ? "Saving…" : "Save reply"}</Button></div></div>
      </div>
    </article>
  );
}

function FeedbackManager({ repliesOnly = false }: { repliesOnly?: boolean }) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get("status") ?? "all";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const queryKey = ["admin-student-feedback", repliesOnly ? "replies" : "all", status, page];
  const { data, isLoading, error } = useQuery({
    queryKey,
    queryFn: async () => {
      let query = supabase.from("student_feedback").select("*", { count: "exact" }).order("created_at", { ascending: false });
      if (repliesOnly) query = query.not("admin_reply", "eq", "");
      if (status !== "all") query = query.eq("status", status as FeedbackRow["status"]);
      const from = (page - 1) * PAGE_SIZE;
      const { data: rows, error: queryError, count } = await query.range(from, from + PAGE_SIZE - 1);
      if (queryError) throw queryError;
      return { rows: rows ?? [], total: count ?? 0 };
    },
  });

  const refreshLists = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-student-feedback"] }),
      queryClient.invalidateQueries({ queryKey: ["student-feedback-metrics"] }),
    ]);
  };
  const updateStatus = async (row: FeedbackRow, nextStatus: FeedbackRow["status"]) => {
    if (nextStatus === row.status) return;
    const { error: updateError } = await supabase.from("student_feedback").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", row.id);
    if (updateError) { toast.error(messageForError(updateError)); return; }
    toast.success("Feedback status updated.");
    await refreshLists();
  };
  const saveReply = async (row: FeedbackRow, reply: string) => {
    const { error: updateError } = await supabase.from("student_feedback").update({ admin_reply: reply.trim(), updated_at: new Date().toISOString() }).eq("id", row.id);
    if (updateError) { toast.error(messageForError(updateError)); return; }
    toast.success("Your reply is now visible to the student.");
    await refreshLists();
  };
  const deleteFeedback = async (row: FeedbackRow) => {
    if (!window.confirm(`Delete feedback from ${row.student_name}? This cannot be undone.`)) return;
    const { error: deleteError } = await supabase.from("student_feedback").delete().eq("id", row.id);
    if (deleteError) { toast.error(messageForError(deleteError)); return; }
    if (row.attachment_path) {
      const { error: attachmentError } = await supabase.storage.from(FEEDBACK_ATTACHMENT_BUCKET).remove([row.attachment_path]);
      if (attachmentError) toast.warning("Feedback was deleted, but its image could not be removed.");
      else toast.success("Feedback and its image were deleted.");
    } else toast.success("Feedback deleted.");
    await refreshLists();
  };
  const setFilter = (next: string) => setSearchParams((current) => { const params = new URLSearchParams(current); if (next === "all") params.delete("status"); else params.set("status", next); params.delete("page"); return params; });
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-muted-foreground">Private student submissions</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">{repliesOnly ? "Admin replies" : "Manage student feedback"}</h2><p className="mt-1 text-sm text-muted-foreground">{repliesOnly ? "Review replies already shared with students and update them when needed." : "Read submissions, respond, update review status, or remove inappropriate feedback."}</p></div><select aria-label="Filter feedback by status" value={status} onChange={(event) => setFilter(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">All statuses</option><option value="pending">Pending</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option></select></div>
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">{data?.total ?? 0} {repliesOnly ? "replies" : "submissions"}</CardTitle><CardDescription>Each student sees only their own submissions and the replies attached to them.</CardDescription></CardHeader><CardContent className="space-y-3">
        {isLoading ? <div className="h-40 animate-pulse rounded-xl bg-muted/50" /> : error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Feedback could not be loaded: {messageForError(error)}</p> : data?.rows.length ? data.rows.map((row) => <FeedbackCard key={row.id} row={row} onStatus={updateStatus} onReply={saveReply} onDelete={deleteFeedback} />) : <div className="rounded-xl border border-dashed p-10 text-center"><MessageSquareText className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 font-medium">No {repliesOnly ? "replies" : "feedback"} in this view</p><p className="mt-1 text-sm text-muted-foreground">Real student submissions will appear here.</p></div>}
        {data && totalPages > 1 && <div className="flex items-center justify-between border-t pt-4"><p className="text-xs text-muted-foreground">Page {page} of {totalPages}</p><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setSearchParams((current) => { const next = new URLSearchParams(current); next.set("page", String(page - 1)); return next; })}>Previous</Button><Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setSearchParams((current) => { const next = new URLSearchParams(current); next.set("page", String(page + 1)); return next; })}>Next</Button></div></div>}
      </CardContent></Card>
    </div>
  );
}

export function AdminStudentFeedback() {
  return <FeedbackManager />;
}

export function AdminStudentReplies() {
  return <FeedbackManager repliesOnly />;
}

function EvidenceChart({ title, description, data, color = "hsl(var(--primary))" }: { title: string; description: string; data: TrendPoint[]; color?: string }) {
  return <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent className="h-72 pt-3">{data.every((point) => point.value === 0) ? <div className="grid h-full place-items-center rounded-xl bg-muted/30 text-center text-sm text-muted-foreground">No submissions recorded yet.</div> : <ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="value" fill={color} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>}</CardContent></Card>;
}

function EvidenceMetric({ label, value, detail, icon: Icon }: { label: string; value: string | number; detail: string; icon: LucideIcon }) {
  return <Card className="border-border/70 shadow-none"><CardContent className="flex items-start justify-between gap-3 p-5"><div><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span></CardContent></Card>;
}

export function AdminFeedbackEvidence() {
  const { data, isLoading, error } = useQuery({ queryKey: ["student-feedback-metrics"], queryFn: () => adminAction<FeedbackMetrics>("student-feedback-metrics"), refetchInterval: 60_000 });
  if (isLoading) return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-xl border bg-muted/50" />)}</div>;
  if (error || !data) return <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Feedback evidence could not be loaded: {messageForError(error)}</p>;
  return <div className="space-y-6">
    <div><p className="text-sm text-muted-foreground">Live feedback analytics · refreshes every minute</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Feedback evidence</h2></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><EvidenceMetric label="Total feedback" value={data.totalFeedback} detail="All student submissions" icon={MessageSquareText} /><EvidenceMetric label="Average rating" value={`${Number(data.averageRating).toFixed(2)} / 5`} detail="Across all ratings" icon={Star} /><EvidenceMetric label="Pending" value={data.pending} detail="Awaiting review" icon={BarChart3} /><EvidenceMetric label="Reviewed" value={data.reviewed} detail="Reviewed by the school" icon={Check} /><EvidenceMetric label="Resolved" value={data.resolved} detail="Marked as resolved" icon={Check} /></div>
    <div className="grid gap-5 xl:grid-cols-2"><EvidenceChart title="Monthly submissions" description="Real student feedback received during the last 12 months" data={data.feedbackByMonth} /><EvidenceChart title="Rating distribution" description="Number of student submissions for each star rating" data={data.ratingDistribution} color="hsl(var(--ring))" /></div>
  </div>;
}