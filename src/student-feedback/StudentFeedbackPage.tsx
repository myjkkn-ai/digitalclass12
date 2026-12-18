import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, LogOut, MessageSquareText, Send, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";
import { StudentNavigation } from "@/components/StudentNavigation";
import { FeedbackAttachmentPreview } from "@/components/FeedbackAttachmentPreview";
import { FEEDBACK_ATTACHMENT_BUCKET, validateFeedbackAttachment } from "./attachments";

type StudentFeedbackRow = Tables<"student_feedback">;
type StudentUser = { id: string; email: string | null };
const PAGE_SIZE = 10;

function statusLabel(status: StudentFeedbackRow["status"]) {
  if (status === "reviewed") return "Reviewed";
  if (status === "resolved") return "Resolved";
  return "Pending";
}

function StudentFeedbackCard({ row }: { row: StudentFeedbackRow }) {
  return (
    <article className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-sm font-medium"><Star className="size-4 fill-amber-400 text-amber-500" />{row.rating}/5</span>
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", row.status === "resolved" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{statusLabel(row.status)}</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{row.student_class} · {new Date(row.created_at).toLocaleString()}</p>
        </div>
      </div>
      <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6">{row.message}</p>
      {row.attachment_path && <FeedbackAttachmentPreview path={row.attachment_path} mimeType={row.attachment_mime_type ?? "image/jpeg"} />}
      {row.admin_reply && <div className="mt-4 rounded-xl border border-primary/15 bg-primary/[.035] p-4"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Reply from the school</p><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{row.admin_reply}</p></div>}
    </article>
  );
}

export default function StudentFeedbackPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<StudentUser | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [studentClass, setStudentClass] = useState("");
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentError, setAttachmentError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const section = location.pathname.endsWith("/mine") ? "mine" : location.pathname.endsWith("/replies") ? "replies" : "submit";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  useEffect(() => {
    let active = true;
    const syncUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      setUser(!error && data.user ? { id: data.user.id, email: data.user.email ?? null } : null);
      setSessionLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUser(null);
        setSessionLoading(false);
      } else {
        queueMicrotask(() => { if (active) void syncUser(); });
      }
    });
    void syncUser();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const { data: profileName } = useQuery({
    queryKey: ["student-feedback-profile", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("display_name").eq("id", user!.id).maybeSingle();
      if (error) throw error;
      return data?.display_name ?? "";
    },
  });
  useEffect(() => { if (profileName && !studentName) setStudentName(profileName); }, [profileName, studentName]);

  const feedbackQuery = useQuery({
    queryKey: ["student-feedback-list", user?.id, section, page],
    enabled: !!user?.id && section !== "submit",
    queryFn: async () => {
      let query = supabase.from("student_feedback").select("*", { count: "exact" }).order("created_at", { ascending: false });
      if (section === "replies") query = query.not("admin_reply", "eq", "");
      const from = (page - 1) * PAGE_SIZE;
      const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data ?? [], total: count ?? 0 };
    },
  });

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (signingIn) return;
    setSigningIn(true);
    setSignInError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setPassword("");
      toast.success("You’re signed in to student feedback.");
    } catch {
      setSignInError("We couldn’t sign you in. Check your school email and password, or contact your school administrator.");
    } finally {
      setSigningIn(false);
    }
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast.error("You could not be signed out. Please try again.");
    else {
      setStudentName("");
      setStudentClass("");
      setMessage("");
      toast.success("Signed out.");
    }
  };

  const submitFeedback = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !user) return;
    if (!studentName.trim() || !studentClass.trim() || !message.trim()) {
      toast.error("Complete your name, class, and feedback message.");
      return;
    }
    const fileError = validateFeedbackAttachment(attachment);
    if (fileError) {
      setAttachmentError(fileError);
      return;
    }
    setSubmitting(true);
    try {
      const { data: identity, error: identityError } = await supabase.auth.getUser();
      if (identityError || !identity.user) throw new Error("Your session has expired. Sign in again to submit feedback.");
      const feedbackId = crypto.randomUUID();
      const safeName = attachment?.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "feedback-image";
      const storagePath = attachment ? `${identity.user.id}/${feedbackId}/${safeName}` : null;
      if (attachment && storagePath) {
        const { error: uploadError } = await supabase.storage.from(FEEDBACK_ATTACHMENT_BUCKET).upload(storagePath, attachment, { contentType: attachment.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error } = await supabase.from("student_feedback").insert({
        id: feedbackId,
        student_id: identity.user.id,
        student_name: studentName.trim(),
        student_class: studentClass.trim(),
        rating,
        message: message.trim(),
        attachment_path: storagePath,
        attachment_mime_type: attachment?.type ?? null,
        attachment_size_bytes: attachment?.size ?? null,
      });
      if (error) {
        if (storagePath) await supabase.storage.from(FEEDBACK_ATTACHMENT_BUCKET).remove([storagePath]);
        throw error;
      }
      setMessage("");
      setAttachment(null);
      setAttachmentError("");
      const fileInput = document.getElementById("student-feedback-image") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      setRating(5);
      await queryClient.invalidateQueries({ queryKey: ["student-feedback-list", user.id] });
      toast.success("Your feedback was submitted.");
      navigate("/feedback/mine");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your feedback could not be submitted. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil((feedbackQuery.data?.total ?? 0) / PAGE_SIZE));
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><MessageSquareText className="size-5" /></span><div><p className="font-semibold">Digital Class 12</p><p className="text-xs text-muted-foreground">Student feedback</p></div></div>
          <div className="flex items-center gap-2">{user && <><span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">{user.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></>}</div>
        </div>
        <StudentNavigation />
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div><p className="text-sm text-muted-foreground">Your voice helps improve learning</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">{section === "submit" ? "Share feedback" : section === "mine" ? "My feedback" : "Replies from the school"}</h1></div>
        {sessionLoading ? <div className="h-48 animate-pulse rounded-2xl border bg-muted/40" /> : !user ? (
          <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>Sign in to your student account</CardTitle><CardDescription>Sign in to submit feedback and view your own submissions and school replies.</CardDescription></CardHeader><CardContent>
            <form onSubmit={signIn} className="space-y-4">
              <div className="space-y-2"><Label htmlFor="student-email">School email</Label><Input id="student-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="student@school.edu" /></div>
              <div className="space-y-2"><Label htmlFor="student-password">Password</Label><Input id="student-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
              {signInError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{signInError}</p>}
              <Button type="submit" disabled={signingIn} className="w-full">{signingIn ? "Signing in…" : "Sign in"}</Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">New to DigiLearn? <Link to="/student/register" className="font-medium text-primary underline-offset-4 hover:underline">Create a student account</Link></p>
          </CardContent></Card>
        ) : section === "submit" ? (
          <Card className="border-border/70 shadow-none"><CardHeader><CardTitle>Tell us how we can improve</CardTitle><CardDescription>Your submission is private to you and the school administrators reviewing feedback.</CardDescription></CardHeader><CardContent>
            <form onSubmit={submitFeedback} className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="student-name">Your name</Label><Input id="student-name" required maxLength={100} value={studentName} onChange={(event) => setStudentName(event.target.value)} placeholder="Full name" /></div>
              <div className="space-y-2"><Label htmlFor="student-class">Class / section</Label><Input id="student-class" required maxLength={40} value={studentClass} onChange={(event) => setStudentClass(event.target.value)} placeholder="Class 12 · Section A" /></div>
              <fieldset className="space-y-2 md:col-span-2"><legend className="text-sm font-medium">Your rating</legend><div className="flex items-center gap-2" role="radiogroup" aria-label="Rating from 1 to 5 stars">{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`Rate ${value} star${value === 1 ? "" : "s"}`} onClick={() => setRating(value)} className="rounded-md p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Star className={cn("size-7", rating >= value ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} /></button>)}</div></fieldset>
              <div className="space-y-2 md:col-span-2"><Label htmlFor="student-feedback-message">Feedback message</Label><Textarea id="student-feedback-message" required rows={6} maxLength={5000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Share what is working well or what could be better…" /><p className="text-right text-xs text-muted-foreground">{message.length}/5,000</p></div>
              <div className="space-y-2 md:col-span-2"><Label htmlFor="student-feedback-image">Attach a photo or screenshot (optional)</Label><Input id="student-feedback-image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const selected = event.target.files?.[0] ?? null; const error = validateFeedbackAttachment(selected); setAttachment(selected); setAttachmentError(error ?? ""); }} /><p className="text-xs text-muted-foreground">JPG, PNG, or WebP · up to 5 MB · visible only to you and authorized school administrators.</p>{attachmentError && <p role="alert" className="text-sm text-destructive">{attachmentError}</p>}{attachment && !attachmentError && <p className="text-xs text-muted-foreground">Selected: {attachment.name}</p>}</div>
              <div className="md:col-span-2"><Button type="submit" disabled={submitting}>{submitting ? "Submitting…" : <><Send className="mr-2 size-4" />Submit feedback</>}</Button></div>
            </form>
          </CardContent></Card>
        ) : (
          <Card className="border-border/70 shadow-none"><CardHeader><CardTitle>{section === "replies" ? "Admin replies" : "Your submissions"}</CardTitle><CardDescription>{section === "replies" ? "Replies to your feedback appear here." : "Only you can see your feedback and its review status."}</CardDescription></CardHeader><CardContent className="space-y-4">
            {feedbackQuery.isLoading ? <div className="h-36 animate-pulse rounded-xl bg-muted/50" /> : feedbackQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your feedback could not be loaded. Please try again.</p> : !feedbackQuery.data?.rows.length ? <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">{section === "replies" ? "There are no administrator replies yet." : "You haven’t submitted feedback yet."}<div className="mt-4"><Button asChild variant="outline"><Link to="/feedback">Share feedback</Link></Button></div></div> : <div className="space-y-3">{feedbackQuery.data.rows.map((row) => <StudentFeedbackCard key={row.id} row={row} />)}</div>}
            {feedbackQuery.data && totalPages > 1 && <div className="flex items-center justify-between border-t pt-4"><p className="text-xs text-muted-foreground">Page {page} of {totalPages}</p><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setSearchParams({ page: String(page - 1) })}>Previous</Button><Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setSearchParams({ page: String(page + 1) })}>Next</Button></div></div>}
          </CardContent></Card>
        )}
        <div className="text-sm text-muted-foreground"><Link className="hover:text-foreground" to="/student">Return to Student Dashboard</Link></div>
      </main>
    </div>
  );
}