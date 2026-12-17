import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { BookOpen, Check, ChevronDown, CircleHelp, FileText, Flag, MessageSquareText, Plus, RefreshCw, Save, Search, Shield, Trash2, UserRound, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useAdminAuth } from "./AdminAuth";
import { adminAction, messageForError, type AdminStudent } from "./api";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const BUCKET = "admin-learning-resources";
type KnowledgeRow = Tables<"chatbot_knowledge">;
type SuggestedRow = Tables<"chatbot_suggested_questions">;
type ConversationRow = Tables<"chatbot_conversations">;
type MessageRow = Tables<"chatbot_messages">;
type FeedbackRow = Tables<"feedback">;

function PanelHeading({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-muted-foreground">{description}</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2></div>{action}</div>;
}

function notifyError(error: unknown) {
  toast.error(messageForError(error));
}

async function extractPdfText(file: File) {
  if (file.size > 50 * 1024 * 1024) throw new Error("The PDF must be 50 MB or smaller.");
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await loadingTask.promise;
  try {
    if (pdf.numPages > 300) throw new Error("This PDF has more than 300 pages. Split it into smaller chapter files first.");
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const text = await page.getTextContent();
      pages.push(text.items.map((item) => ("str" in item ? item.str : "")).join(" "));
      if (pages.join("\n").length > 120_000) break;
    }
    return pages.join("\n\n").slice(0, 120_000).trim();
  } finally {
    await loadingTask.destroy();
  }
}

async function uploadKnowledgePdf(file: File) {
  const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-100);
  const path = `knowledge/${crypto.randomUUID()}-${safeName || "notes.pdf"}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export function AdminChatbot() {
  const queryClient = useQueryClient();
  const { user } = useAdminAuth();
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);
  const [manualText, setManualText] = useState("");
  const [published, setPublished] = useState(false);
  const [question, setQuestion] = useState("");
  const [questionSubject, setQuestionSubject] = useState("");
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [retentionDays, setRetentionDays] = useState(90);
  const [retainUntilDeleted, setRetainUntilDeleted] = useState(true);

  const { data: settings, isLoading: settingsLoading, error: settingsError } = useQuery({
    queryKey: ["admin-chatbot-settings"],
    queryFn: async () => { const { data, error } = await supabase.from("chatbot_settings").select("*").eq("id", 1).single(); if (error) throw error; return data; },
  });
  useEffect(() => { if (settings) { setPrompt(settings.system_prompt); setEnabled(settings.is_enabled); setRetentionDays(settings.retention_days); setRetainUntilDeleted(settings.retain_until_deleted); } }, [settings]);
  const { data: subjects = [] } = useQuery({ queryKey: ["admin-subjects"], queryFn: async () => { const { data, error } = await supabase.from("subjects").select("id,name").order("name"); if (error) throw error; return data; } });
  const { data: knowledge = [], isLoading: knowledgeLoading } = useQuery({ queryKey: ["admin-chatbot-knowledge"], queryFn: async () => { const { data, error } = await supabase.from("chatbot_knowledge").select("*, subjects(name)").order("created_at", { ascending: false }); if (error) throw error; return data; } });
  const { data: suggestions = [], isLoading: suggestionsLoading } = useQuery({ queryKey: ["admin-chatbot-suggestions"], queryFn: async () => { const { data, error } = await supabase.from("chatbot_suggested_questions").select("*, subjects(name)").order("created_at", { ascending: false }); if (error) throw error; return data; } });

  const saveSettings = async () => {
    const days = Number(retentionDays);
    if (!retainUntilDeleted && (!Number.isInteger(days) || days < 1 || days > 3650)) { toast.error("Choose a transcript retention period from 1 to 3,650 days."); return; }
    const { error } = await supabase.from("chatbot_settings").update({ is_enabled: enabled, system_prompt: prompt.trim(), retain_until_deleted: retainUntilDeleted, retention_days: days, updated_by: user?.id ?? null, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) notifyError(error); else { toast.success("DigiLearn AI settings saved."); await queryClient.invalidateQueries({ queryKey: ["admin-chatbot-settings"] }); }
  };

  const addKnowledge = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || busy || (!pdf && !manualText.trim())) { toast.error("Add a title and either a PDF or knowledge text."); return; }
    setBusy(true);
    let path: string | null = null;
    try {
      let content = manualText.trim();
      if (pdf) {
        const extracted = await extractPdfText(pdf);
        if (!extracted && !content) throw new Error("No selectable text was found. This may be a scanned PDF; paste verified text below or use a text-based PDF.");
        if (extracted) content = content ? `${content}\n\n${extracted}` : extracted;
        path = await uploadKnowledgePdf(pdf);
      }
      const { error } = await supabase.from("chatbot_knowledge").insert({ title: title.trim(), subject_id: subjectId || null, content, file_path: path, source_name: pdf?.name ?? null, is_published: published });
      if (error) throw error;
      toast.success("Knowledge resource added.");
      setTitle(""); setSubjectId(""); setPdf(null); setManualText(""); setPublished(false);
      const fileInput = document.getElementById("knowledge-pdf") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      await queryClient.invalidateQueries({ queryKey: ["admin-chatbot-knowledge"] });
    } catch (error) { if (path) await supabase.storage.from(BUCKET).remove([path]); notifyError(error); }
    finally { setBusy(false); }
  };

  const deleteKnowledge = async (row: KnowledgeRow) => {
    if (!window.confirm(`Delete “${row.title}” from DigiLearn AI knowledge?`)) return;
    const { error } = await supabase.from("chatbot_knowledge").delete().eq("id", row.id);
    if (error) { notifyError(error); return; }
    if (row.file_path) await supabase.storage.from(BUCKET).remove([row.file_path]);
    toast.success("Knowledge resource deleted.");
    await queryClient.invalidateQueries({ queryKey: ["admin-chatbot-knowledge"] });
  };

  const addSuggestedQuestion = async (event: FormEvent) => {
    event.preventDefault();
    if (!question.trim()) return;
    const { error } = await supabase.from("chatbot_suggested_questions").insert({ question: question.trim(), subject_id: questionSubject || null, is_published: true });
    if (error) notifyError(error); else { setQuestion(""); toast.success("Suggested question added."); await queryClient.invalidateQueries({ queryKey: ["admin-chatbot-suggestions"] }); }
  };
  const toggleSuggestion = async (row: SuggestedRow) => {
    const { error } = await supabase.from("chatbot_suggested_questions").update({ is_published: !row.is_published, updated_at: new Date().toISOString() }).eq("id", row.id);
    if (error) notifyError(error); else await queryClient.invalidateQueries({ queryKey: ["admin-chatbot-suggestions"] });
  };
  const removeSuggestion = async (row: SuggestedRow) => {
    if (!window.confirm("Remove this suggested question?")) return;
    const { error } = await supabase.from("chatbot_suggested_questions").delete().eq("id", row.id);
    if (error) notifyError(error); else { toast.success("Suggested question removed."); await queryClient.invalidateQueries({ queryKey: ["admin-chatbot-suggestions"] }); }
  };

  return (
    <div className="space-y-6">
      <PanelHeading title="DigiLearn AI management" description="Control availability, answer guidance, knowledge, and student prompts." />
      {settingsError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">Chatbot settings could not be loaded: {messageForError(settingsError)}</p>}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Shield className="size-4 text-primary" />Assistant controls</CardTitle><CardDescription>Changes apply to new answers. Browser chat history stays on each device; administrator archives follow the retention setting.</CardDescription></CardHeader><CardContent className="space-y-5">
          <label className="flex items-center justify-between gap-4 rounded-xl border p-4"><span><span className="block text-sm font-medium">DigiLearn AI enabled</span><span className="mt-1 block text-xs text-muted-foreground">Turn off new responses without deleting any data.</span></span><input type="checkbox" checked={enabled} disabled={settingsLoading} onChange={(event) => setEnabled(event.target.checked)} className="size-5 accent-primary" /></label>
          <div className="space-y-2"><Label htmlFor="ai-system-prompt">Additional administrator instructions</Label><Textarea id="ai-system-prompt" maxLength={12000} rows={7} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Optional guidance for the assistant. Keep the existing student-safe tutoring rules in mind." /><p className="text-xs text-muted-foreground">These instructions add to the assistant’s Class 12 teaching rules.</p></div>
          <div className="max-w-md space-y-2"><Label htmlFor="transcript-retention-mode">Transcript retention</Label><select id="transcript-retention-mode" value={retainUntilDeleted ? "until-deleted" : "time-limit"} onChange={(event) => setRetainUntilDeleted(event.target.value === "until-deleted")} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="until-deleted">Keep until an administrator deletes it</option><option value="time-limit">Set a time limit</option></select>{!retainUntilDeleted && <div className="space-y-2"><Label htmlFor="transcript-retention-days">Delete after (days)</Label><Input id="transcript-retention-days" type="number" min={1} max={3650} value={retentionDays} onChange={(event) => setRetentionDays(Number(event.target.value))} /><p className="text-xs text-muted-foreground">Expired records are removed during new assistant requests or admin review.</p></div>}</div>
          <Button onClick={() => void saveSettings()} disabled={settingsLoading}><Save className="mr-2 size-4" />Save AI settings</Button>
        </CardContent></Card>
        <Card className="h-fit border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Knowledge coverage</CardTitle><CardDescription>Only published content is sent to the assistant for relevant subjects.</CardDescription></CardHeader><CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-lg bg-muted/35 p-3 text-sm"><span>Knowledge sources</span><span className="font-semibold">{knowledge.length}</span></div>
          <div className="flex items-center justify-between rounded-lg bg-muted/35 p-3 text-sm"><span>Published sources</span><span className="font-semibold">{knowledge.filter((item) => item.is_published).length}</span></div>
          <p className="text-xs leading-5 text-muted-foreground">Uploaded PDF text is extracted in this browser and stored with the private file. Image-only scanned PDFs need verified text pasted in before they can ground answers.</p>
        </CardContent></Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><BookOpen className="size-4" />Knowledge library</CardTitle><CardDescription>PDFs and verified notes available to DigiLearn AI.</CardDescription></CardHeader><CardContent>
          {knowledgeLoading ? <div className="h-24 animate-pulse rounded-lg bg-muted/60" /> : knowledge.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center"><FileText className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 font-medium">No knowledge sources yet</p><p className="mt-1 text-sm text-muted-foreground">Add a PDF or verified notes to ground future answers.</p></div> : <div className="space-y-3">{knowledge.map((row) => <article key={row.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-medium">{row.title}</h3><p className="mt-1 text-xs text-muted-foreground">{row.subject_id ? subjects.find((subject) => subject.id === row.subject_id)?.name ?? "Subject removed" : "All subjects"}{row.source_name ? ` · ${row.source_name}` : " · Typed notes"}</p></div><div className="flex items-center gap-2"><span className={`rounded-full px-2 py-1 text-xs ${row.is_published ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{row.is_published ? "Published" : "Draft"}</span><Button size="icon" variant="ghost" aria-label={`Delete ${row.title}`} onClick={() => void deleteKnowledge(row)}><Trash2 className="size-4 text-destructive" /></Button></div></div><p className="mt-3 line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">{row.content || "No extractable text stored"}</p></article>)}</div>}
        </CardContent></Card>
        <Card className="h-fit border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Add knowledge</CardTitle><CardDescription>PDF text is extracted locally before upload; no OCR is performed.</CardDescription></CardHeader><CardContent><form onSubmit={addKnowledge} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="knowledge-title">Resource or FAQ question</Label><Input id="knowledge-title" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="FAQ question or Biology notes" /></div>
          <div className="space-y-2"><Label htmlFor="knowledge-subject">Subject</Label><select id="knowledge-subject" value={subjectId} onChange={(event) => setSubjectId(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">General knowledge</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="knowledge-pdf">Study PDF</Label><Input id="knowledge-pdf" type="file" accept="application/pdf,.pdf" onChange={(event) => setPdf(event.target.files?.[0] ?? null)} /></div>
          <div className="space-y-2"><Label htmlFor="knowledge-content">Verified answer or study text</Label><Textarea id="knowledge-content" maxLength={120000} rows={5} value={manualText} onChange={(event) => setManualText(event.target.value)} placeholder="Add a verified FAQ answer, notes, or scanned-PDF text…" /></div>
          <label className="flex items-center gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} className="size-4 accent-primary" />Publish for AI answers</label>
          <Button type="submit" disabled={busy}>{busy ? "Extracting and saving…" : <><Plus className="mr-2 size-4" />Add knowledge</>}</Button>
        </form></CardContent></Card>
      </div>

      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Suggested questions</CardTitle><CardDescription>Published prompts appear in the student chatbot.</CardDescription></CardHeader><CardContent className="space-y-4">
        <form onSubmit={addSuggestedQuestion} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto]"><Input aria-label="Suggested question" maxLength={240} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="e.g. Explain Newton’s laws with examples" /><select aria-label="Question subject" value={questionSubject} onChange={(event) => setQuestionSubject(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="">All subjects</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select><Button type="submit" disabled={!question.trim()}><Plus className="mr-2 size-4" />Add</Button></form>
        {suggestionsLoading ? <div className="h-20 animate-pulse rounded-lg bg-muted/60" /> : suggestions.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No suggested questions yet.</p> : <div className="divide-y rounded-xl border">{suggestions.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-3"><div className="min-w-0"><p className="text-sm">{row.question}</p><p className="mt-1 text-xs text-muted-foreground">{row.subject_id ? subjects.find((subject) => subject.id === row.subject_id)?.name ?? "Subject removed" : "All subjects"}</p></div><div className="flex items-center gap-1"><Button size="sm" variant="outline" onClick={() => void toggleSuggestion(row)}>{row.is_published ? "Unpublish" : "Publish"}</Button><Button size="icon" variant="ghost" aria-label="Delete suggested question" onClick={() => void removeSuggestion(row)}><Trash2 className="size-4 text-destructive" /></Button></div></div>)}</div>}
      </CardContent></Card>
    </div>
  );
}

export function AdminConversations() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get("id");
  const showUnanswered = searchParams.get("view") === "unanswered";
  const { data: conversations = [], isLoading, error } = useQuery({ queryKey: ["admin-conversations"], queryFn: async () => { await adminAction("cleanup-history"); const { data, error } = await supabase.from("chatbot_conversations").select("*").order("last_activity_at", { ascending: false }).limit(100); if (error) throw error; return data; } });
  const { data: unanswered = [] } = useQuery({ queryKey: ["admin-unanswered"], queryFn: async () => { const { data, error } = await supabase.from("chatbot_messages").select("id,message_key,content,created_at,conversation_id").eq("role", "user").eq("is_answered", false).order("created_at", { ascending: false }).limit(100); if (error) throw error; return data; } });
  const { data: messages = [], isLoading: messagesLoading } = useQuery({ queryKey: ["admin-conversation-messages", selectedId], enabled: !!selectedId, queryFn: async () => { const { data, error } = await supabase.from("chatbot_messages").select("*").eq("conversation_id", selectedId!).order("position"); if (error) throw error; return data; } });
  const selected = conversations.find((row) => row.id === selectedId);
  const remove = async (row: ConversationRow) => {
    if (!window.confirm(`Delete the archived conversation “${row.title}” and its messages?`)) return;
    const { error } = await supabase.from("chatbot_conversations").delete().eq("id", row.id);
    if (error) notifyError(error); else { toast.success("Conversation archive deleted."); setSearchParams({}); await queryClient.invalidateQueries({ queryKey: ["admin-conversations"] }); await queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] }); }
  };
  const choose = (id: string) => setSearchParams((current) => { const next = new URLSearchParams(current); next.set("id", id); return next; });
  const toggleView = () => setSearchParams(showUnanswered ? {} : { view: "unanswered" });

  return (
    <div className="space-y-6">
      <PanelHeading title="Chat conversations" description="Review saved student conversations and questions without completed answers." action={<Button variant={showUnanswered ? "default" : "outline"} onClick={toggleView}><CircleHelp className="mr-2 size-4" />{showUnanswered ? "All conversations" : `Unanswered (${unanswered.length})`}</Button>} />
      <div className="grid gap-5 xl:grid-cols-[minmax(280px,.8fr)_minmax(0,1.4fr)]">
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">{showUnanswered ? "Unanswered questions" : "Recent conversations"}</CardTitle><CardDescription>{showUnanswered ? "Questions with no completed assistant reply" : "Latest 100 archived chat threads"}</CardDescription></CardHeader><CardContent className="max-h-[680px] space-y-2 overflow-y-auto">
          {isLoading ? <div className="h-32 animate-pulse rounded-lg bg-muted/60" /> : error ? <p className="text-sm text-destructive">Couldn’t load conversations: {messageForError(error)}</p> : showUnanswered ? unanswered.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No unanswered questions found.</p> : unanswered.map((item) => { const thread = conversations.find((row) => row.id === item.conversation_id); return <button key={item.id} onClick={() => choose(item.conversation_id)} className="w-full rounded-xl border p-3 text-left transition-colors hover:bg-accent"><span className="line-clamp-2 text-sm font-medium">{item.content}</span><span className="mt-2 block text-xs text-muted-foreground">{thread?.title ?? "Conversation"} · {new Date(item.created_at).toLocaleString()}</span></button>; }) : conversations.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No archived conversations yet. New AI chats are saved after the feature is active.</p> : conversations.map((row) => <div key={row.id} className={`flex items-start gap-2 rounded-xl border p-3 ${row.id === selectedId ? "border-primary/50 bg-primary/5" : ""}`}><button onClick={() => choose(row.id)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-medium">{row.title || "New conversation"}</span><span className="mt-1 block text-xs text-muted-foreground">{row.language.toUpperCase()} · {new Date(row.last_activity_at).toLocaleString()}</span></button><Button size="icon" variant="ghost" aria-label={`Delete conversation ${row.title}`} onClick={() => void remove(row)}><Trash2 className="size-4 text-destructive" /></Button></div>)}
        </CardContent></Card>
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">{selected?.title || "Conversation detail"}</CardTitle><CardDescription>{selected ? `Saved ${new Date(selected.created_at).toLocaleString()} · Last activity ${new Date(selected.last_activity_at).toLocaleString()}` : "Choose a conversation to review its messages."}</CardDescription></CardHeader><CardContent>
          {!selectedId ? <div className="grid min-h-64 place-items-center rounded-xl border border-dashed text-center text-sm text-muted-foreground"><div><MessageSquareText className="mx-auto mb-3 size-6" />Conversation messages are visible only to authorized administrators and moderators.</div></div> : messagesLoading ? <div className="h-40 animate-pulse rounded-lg bg-muted/60" /> : messages.length === 0 ? <p className="text-sm text-muted-foreground">No messages were archived for this conversation.</p> : <div className="max-h-[640px] space-y-4 overflow-y-auto pr-1">{messages.map((message) => <MessageBubble key={message.id} message={message} />)}</div>}
        </CardContent></Card>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: MessageRow }) {
  const student = message.role === "user";
  return <article className={`rounded-xl border p-4 ${student ? "bg-muted/30" : "bg-primary/[.04]"}`}><div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><span className="grid size-6 place-items-center rounded-full bg-background">{student ? <UserRound className="size-3.5" /> : <Volume2 className="size-3.5" />}</span>{student ? "Student" : "DigiLearn AI"}{student && <span className="ml-auto text-[10px] font-normal normal-case">{message.is_answered ? "Answered" : "Unanswered"}</span>}</div><p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p></article>;
}

export function AdminFeedback() {
  const queryClient = useQueryClient();
  const { role } = useAdminAuth();
  const [filter, setFilter] = useState("all");
  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null);
  const [verifiedAnswer, setVerifiedAnswer] = useState("");
  const [savingAnswer, setSavingAnswer] = useState(false);
  const { data: feedback = [], isLoading, error } = useQuery({ queryKey: ["admin-feedback", filter], queryFn: async () => { let query = supabase.from("feedback").select("*, chatbot_messages(content,role)").order("created_at", { ascending: false }).limit(200); if (filter !== "all") query = query.eq("status", filter); const { data, error } = await query; if (error) throw error; return data; } });
  const changeStatus = async (row: FeedbackRow, status: string) => {
    const { error } = await supabase.from("feedback").update({ status, updated_at: new Date().toISOString() }).eq("id", row.id);
    if (error) notifyError(error); else { toast.success("Feedback status updated."); await queryClient.invalidateQueries({ queryKey: ["admin-feedback"] }); }
  };
  const saveVerifiedAnswer = async (row: FeedbackRow) => {
    if (!row.message_id || !row.conversation_id || !verifiedAnswer.trim() || savingAnswer) return;
    setSavingAnswer(true);
    try {
      const { data: responseMessage, error: responseError } = await supabase.from("chatbot_messages").select("position").eq("id", row.message_id).maybeSingle();
      if (responseError || !responseMessage) throw new Error("The reported answer is no longer available.");
      const [{ data: question, error: questionError }, { data: conversation, error: conversationError }] = await Promise.all([
        supabase.from("chatbot_messages").select("content").eq("conversation_id", row.conversation_id).eq("role", "user").lt("position", responseMessage.position).order("position", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("chatbot_conversations").select("subject_id").eq("id", row.conversation_id).maybeSingle(),
      ]);
      if (questionError || conversationError || !question) throw new Error("The original student question could not be loaded.");
      const questionText = question.content.trim();
      const { error: knowledgeError } = await supabase.from("chatbot_knowledge").insert({
        title: `Verified answer: ${questionText.slice(0, 120)}`,
        content: `Question: ${questionText}\n\nVerified answer: ${verifiedAnswer.trim()}`,
        subject_id: conversation?.subject_id ?? null,
        source_name: "Admin-verified student report",
        is_published: true,
      });
      if (knowledgeError) throw knowledgeError;
      const { error: feedbackError } = await supabase.from("feedback").update({ status: "resolved", resolution_note: "Added a verified answer to DigiLearn AI knowledge.", updated_at: new Date().toISOString() }).eq("id", row.id);
      if (feedbackError) throw feedbackError;
      setEditingAnswerId(null);
      setVerifiedAnswer("");
      toast.success("Verified answer added to DigiLearn AI knowledge.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-feedback"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-chatbot-knowledge"] }),
      ]);
    } catch (error) { notifyError(error); }
    finally { setSavingAnswer(false); }
  };
  return (
    <div className="space-y-6">
      <PanelHeading title="Feedback & reports" description="Review student suggestions, reported issues, and chatbot response ratings." action={<select aria-label="Filter feedback by status" value={filter} onChange={(event) => setFilter(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">All statuses</option><option value="open">Open</option><option value="in_review">In review</option><option value="resolved">Resolved</option></select>} />
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Student feedback</CardTitle><CardDescription>{feedback.length} records in this view</CardDescription></CardHeader><CardContent>
        {isLoading ? <div className="h-36 animate-pulse rounded-lg bg-muted/60" /> : error ? <p className="text-sm text-destructive">Couldn’t load feedback: {messageForError(error)}</p> : feedback.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center"><Flag className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 font-medium">No feedback to review</p><p className="mt-1 text-sm text-muted-foreground">Ratings and reports will appear here after students submit them.</p></div> : <div className="space-y-3">{feedback.map((row) => <article key={row.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium capitalize">{row.category.replace(/_/g, " ")}</span>{row.rating !== null && <span className="text-xs text-muted-foreground">Rating {row.rating}/5</span>}<span className={`rounded-full px-2.5 py-1 text-xs capitalize ${row.status === "resolved" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{row.status.replace(/_/g, " ")}</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-6">{row.message || "No written comment was included."}</p><p className="mt-2 text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString()}</p></div><div className="flex shrink-0 flex-wrap gap-2"><Button size="sm" variant="outline" disabled={row.status === "in_review"} onClick={() => void changeStatus(row, "in_review")}>Review</Button><Button size="sm" disabled={row.status === "resolved"} onClick={() => void changeStatus(row, "resolved")}><Check className="mr-1 size-3.5" />Resolve</Button></div></div>{row.chatbot_messages?.content && <details className="mt-3 rounded-lg bg-muted/30 p-3"><summary className="cursor-pointer text-xs font-medium">View reported assistant response</summary><p className="mt-3 whitespace-pre-wrap text-sm leading-6">{row.chatbot_messages.content}</p></details>}{role === "admin" && row.category === "reported_response" && row.message_id && row.conversation_id && <div className="mt-3">{editingAnswerId === row.id ? <div className="space-y-2 rounded-lg border bg-muted/25 p-3"><Label htmlFor={`verified-answer-${row.id}`}>Verified answer</Label><Textarea id={`verified-answer-${row.id}`} rows={4} maxLength={12000} value={verifiedAnswer} onChange={(event) => setVerifiedAnswer(event.target.value)} placeholder="Write the corrected, verified answer for this student question." /><div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => { setEditingAnswerId(null); setVerifiedAnswer(""); }}>Cancel</Button><Button size="sm" disabled={savingAnswer || !verifiedAnswer.trim()} onClick={() => void saveVerifiedAnswer(row)}>{savingAnswer ? "Saving…" : "Save verified answer"}</Button></div></div> : <Button size="sm" variant="outline" onClick={() => { setEditingAnswerId(row.id); setVerifiedAnswer(""); }}><BookOpen className="mr-2 size-4" />Add verified answer to AI knowledge</Button>}</div>}</article>)}</div>}
      </CardContent></Card>
    </div>
  );
}

export function AdminSettings() {
  const queryClient = useQueryClient();
  const { user } = useAdminAuth();
  const [displayName, setDisplayName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [roleEmail, setRoleEmail] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "moderator">("moderator");
  const [savingProfile, setSavingProfile] = useState(false);
  const [notifications, setNotifications] = useState({ announcements: true, reports: true, weeklySummary: false });
  const { data: profile } = useQuery({ queryKey: ["admin-profile", user?.id], enabled: !!user?.id, queryFn: async () => { const { data, error } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle(); if (error) throw error; return data; } });
  const { data: appSettings } = useQuery({ queryKey: ["admin-app-settings"], queryFn: async () => { const { data, error } = await supabase.from("app_settings").select("settings").eq("id", 1).single(); if (error) throw error; return data.settings as Record<string, unknown>; } });
  const { data: roleUsers = [], isLoading: rolesLoading } = useQuery({ queryKey: ["admin-role-users"], queryFn: async () => { const result = await adminAction<{ users: Array<{ id: string; email: string; displayName: string; role: "admin" | "moderator" }> }>("roles-list"); return result.users; } });
  useEffect(() => { if (profile) setDisplayName(profile.display_name); }, [profile]);
  useEffect(() => { if (appSettings?.notifications && typeof appSettings.notifications === "object") setNotifications({ announcements: Boolean((appSettings.notifications as unknown as Record<string, unknown>).announcements), reports: Boolean((appSettings.notifications as unknown as Record<string, unknown>).reports), weeklySummary: Boolean((appSettings.notifications as unknown as Record<string, unknown>).weeklySummary) }); }, [appSettings]);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || savingProfile) return;
    setSavingProfile(true);
    const { error } = await supabase.from("profiles").upsert({ id: user.id, display_name: displayName.trim(), updated_at: new Date().toISOString() });
    if (error) notifyError(error); else { toast.success("Admin profile saved."); await queryClient.invalidateQueries({ queryKey: ["admin-profile", user.id] }); }
    setSavingProfile(false);
  };
  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!currentPassword || newPassword.length < 8) { toast.error("Enter your current password and a new password with at least 8 characters."); return; }
    const { error } = await supabase.auth.updateUser({ password: newPassword, current_password: currentPassword });
    if (error) notifyError(error); else { toast.success("Password updated."); setCurrentPassword(""); setNewPassword(""); }
  };
  const saveNotifications = async () => {
    const { error } = await supabase.from("app_settings").update({ settings: { ...(appSettings ?? {}), notifications }, updated_by: user?.id ?? null, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) notifyError(error); else toast.success("Notification preferences saved.");
  };
  const assignRole = async (event: FormEvent) => {
    event.preventDefault();
    try { await adminAction("set-role", { email: roleEmail.trim(), role: newRole }); setRoleEmail(""); toast.success(`${newRole === "admin" ? "Administrator" : "Moderator"} role assigned.`); await queryClient.invalidateQueries({ queryKey: ["admin-role-users"] }); }
    catch (error) { notifyError(error); }
  };
  const removeRole = async (email: string) => {
    if (!window.confirm(`Remove portal access from ${email}?`)) return;
    try { await adminAction("set-role", { email, role: null }); toast.success("Portal role removed."); await queryClient.invalidateQueries({ queryKey: ["admin-role-users"] }); }
    catch (error) { notifyError(error); }
  };

  return (
    <div className="space-y-6">
      <PanelHeading title="Admin settings" description="Manage your account, access roles, and workspace notifications." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Administrator profile</CardTitle><CardDescription>Account email: {user?.email || "—"}</CardDescription></CardHeader><CardContent><form onSubmit={saveProfile} className="space-y-4"><div className="space-y-2"><Label htmlFor="admin-display-name">Display name</Label><Input id="admin-display-name" maxLength={100} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Your name" /></div><Button type="submit" disabled={savingProfile}>{savingProfile ? "Saving…" : "Save profile"}</Button></form></CardContent></Card>
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Change password</CardTitle><CardDescription>Your current password is required to update it.</CardDescription></CardHeader><CardContent><form onSubmit={changePassword} className="space-y-4"><div className="space-y-2"><Label htmlFor="current-password">Current password</Label><Input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></div><Button type="submit">Update password</Button></form></CardContent></Card>
      </div>

      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Shield className="size-4 text-primary" />Admin roles and permissions</CardTitle><CardDescription>Admins manage the portal. Moderators can review conversations and feedback only.</CardDescription></CardHeader><CardContent className="space-y-5">
        <form onSubmit={assignRole} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto]"><Input type="email" required value={roleEmail} onChange={(event) => setRoleEmail(event.target.value)} placeholder="Existing account email" aria-label="Account email to assign a role" /><select value={newRole} onChange={(event) => setNewRole(event.target.value as "admin" | "moderator")} aria-label="New account role" className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="moderator">Moderator</option><option value="admin">Administrator</option></select><Button type="submit">Assign role</Button></form>
        {rolesLoading ? <div className="h-16 animate-pulse rounded-lg bg-muted/60" /> : roleUsers.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No admin or moderator accounts are assigned.</p> : <div className="divide-y rounded-xl border">{roleUsers.map((item) => <div key={`${item.id}-${item.role}`} className="flex items-center justify-between gap-3 p-3"><div><p className="text-sm font-medium">{item.displayName || item.email}</p><p className="text-xs text-muted-foreground">{item.email} · {item.role}</p></div>{item.id === user?.id ? <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">Current account</span> : <Button size="sm" variant="outline" onClick={() => void removeRole(item.email)}>Remove access</Button>}</div>)}</div>}
      </CardContent></Card>

      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Notification preferences</CardTitle><CardDescription>Choose which categories should be enabled for future admin notifications.</CardDescription></CardHeader><CardContent className="space-y-3">
        {(["announcements", "reports", "weeklySummary"] as const).map((key) => <label key={key} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"><span>{key === "weeklySummary" ? "Weekly activity summary" : key === "reports" ? "Student reports and feedback" : "Announcement publishing"}</span><input type="checkbox" checked={notifications[key]} onChange={(event) => setNotifications((current) => ({ ...current, [key]: event.target.checked }))} className="size-4 accent-primary" /></label>)}
        <Button variant="outline" onClick={() => void saveNotifications()}>Save notification settings</Button>
      </CardContent></Card>
      <p className="text-xs text-muted-foreground">Application-wide chatbot controls and transcript retention are managed in the DigiLearn AI section.</p>
    </div>
  );
}

export function AdminStudents() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "all";
  const sort = searchParams.get("sort") ?? "newest";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const [searchInput, setSearchInput] = useState(search);
  const [selected, setSelected] = useState<AdminStudent | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-students", search, status, sort, page], queryFn: () => adminAction<{ students: AdminStudent[]; total: number; pages: number }>("list-users", { search, status, sort, page, pageSize: 25 }) });
  const { data: activity = [] } = useQuery({ queryKey: ["admin-student-activity", selected?.id], enabled: !!selected?.id, queryFn: async () => { const { data, error } = await supabase.from("student_activity_events").select("activity_type,subject_id,occurred_at").eq("profile_id", selected!.id).order("occurred_at", { ascending: false }).limit(25); if (error) throw error; return data; } });
  const setParam = (key: string, value: string) => setSearchParams((current) => { const next = new URLSearchParams(current); if (value) next.set(key, value); else next.delete(key); if (key !== "page") next.delete("page"); return next; });
  const edit = (row: AdminStudent) => { setSelected(row); setDisplayName(row.displayName); setAvatarUrl(row.avatarUrl ?? ""); setEmail(row.email); };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || saving) return;
    setSaving(true);
    try { await adminAction("update-user", { userId: selected.id, displayName: displayName.trim(), avatarUrl: avatarUrl.trim() || null, email: email.trim() }); toast.success("Student details updated."); setSelected(null); await queryClient.invalidateQueries({ queryKey: ["admin-students"] }); }
    catch (error) { notifyError(error); }
    finally { setSaving(false); }
  };
  const toggleStatus = async (student: AdminStudent) => {
    try { await adminAction("update-user", { userId: student.id, isActive: !student.isActive }); toast.success(student.isActive ? "Student account deactivated." : "Student account activated."); await queryClient.invalidateQueries({ queryKey: ["admin-students"] }); await queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] }); }
    catch (error) { notifyError(error); }
  };

  return (
    <div className="space-y-6">
      <PanelHeading title="Student management" description="Search accounts, update student details, and control account access." />
      <Card className="border-border/70 shadow-none"><CardContent className="flex flex-wrap items-end gap-3 p-4">
        <form onSubmit={(event) => { event.preventDefault(); setParam("q", searchInput.trim()); }} className="flex min-w-[240px] flex-1 gap-2"><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search name or email" aria-label="Search students by name or email" /><Button type="submit" variant="outline" aria-label="Search students"><Search className="size-4" /></Button></form>
        <select aria-label="Filter student account status" value={status} onChange={(event) => setParam("status", event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">All account statuses</option><option value="active">Active</option><option value="inactive">Deactivated</option></select>
        <select aria-label="Sort students" value={sort} onChange={(event) => setParam("sort", event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option><option value="recent">Recently active</option></select>
      </CardContent></Card>
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Registered students</CardTitle><CardDescription>{data?.total ?? 0} matching accounts · students exclude admin and moderator accounts</CardDescription></CardHeader><CardContent>
        {isLoading ? <div className="h-40 animate-pulse rounded-lg bg-muted/60" /> : error ? <p className="text-sm text-destructive">Student list could not be loaded: {messageForError(error)}</p> : !data?.students.length ? <div className="rounded-xl border border-dashed p-10 text-center"><UserRound className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 font-medium">No student accounts found</p><p className="mt-1 text-sm text-muted-foreground">New student accounts will appear here after registration.</p></div> : <Table><TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Status</TableHead><TableHead>Last sign-in</TableHead><TableHead>Registered</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{data.students.map((student) => <TableRow key={student.id}><TableCell><button className="text-left" onClick={() => edit(student)}><span className="block font-medium hover:text-primary">{student.displayName || "Unnamed student"}</span><span className="mt-1 block text-xs text-muted-foreground">{student.email}</span></button></TableCell><TableCell><span className={`rounded-full px-2.5 py-1 text-xs ${student.isActive ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>{student.isActive ? "Active" : "Deactivated"}</span></TableCell><TableCell className="text-xs text-muted-foreground">{student.lastSignInAt ? new Date(student.lastSignInAt).toLocaleDateString() : "Never"}</TableCell><TableCell className="text-xs text-muted-foreground">{new Date(student.createdAt).toLocaleDateString()}</TableCell><TableCell><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => edit(student)}>Details</Button><Button size="sm" variant={student.isActive ? "ghost" : "default"} onClick={() => void toggleStatus(student)}>{student.isActive ? "Deactivate" : "Activate"}</Button></div></TableCell></TableRow>)}</TableBody></Table>}
        {data && data.pages > 1 && <div className="mt-4 flex items-center justify-between border-t pt-4 text-sm"><span className="text-muted-foreground">Page {page} of {data.pages}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))}>Previous</Button><Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setParam("page", String(page + 1))}>Next</Button></div></div>}
      </CardContent></Card>
      {selected && <div className="grid gap-5 xl:grid-cols-2"><Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Student details</CardTitle><CardDescription>Account created {new Date(selected.createdAt).toLocaleString()} · Age {selected.age ?? "not provided"}</CardDescription><div className="grid gap-2 rounded-lg bg-muted/30 p-3 text-xs sm:grid-cols-2"><p><span className="font-medium">Phone:</span> {selected.phoneNumber || "Not provided"}</p><p><span className="font-medium">College:</span> {selected.collegeName || "Not provided"}</p><p><span className="font-medium">Degree:</span> {selected.degree || "Not provided"}</p><p><span className="font-medium">Department:</span> {selected.department || "Not provided"}</p><p><span className="font-medium">Graduation:</span> {selected.graduationYear ?? "Not provided"}</p><p><span className="font-medium">Location:</span> {selected.currentLocation || "Not provided"}</p><div className="sm:col-span-2"><span className="font-medium">Student self-assessed skills:</span> {selected.skills.length ? selected.skills.map((skill) => `${skill.name} ${skill.selfAssessedPercentage}%`).join(" · ") : "None added"}</div></div></CardHeader><CardContent><form onSubmit={save} className="space-y-4"><div className="space-y-2"><Label htmlFor="student-display-name">Display name</Label><Input id="student-display-name" maxLength={100} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="student-avatar-url">Avatar image URL</Label><Input id="student-avatar-url" type="url" maxLength={2048} value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://…" /></div><div className="space-y-2"><Label htmlFor="student-email">Email</Label><Input id="student-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="flex gap-2"><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button><Button type="button" variant="outline" onClick={() => setSelected(null)}>Close</Button></div></form></CardContent></Card><Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Recent student activity</CardTitle><CardDescription>Only recorded signed-in learning events are listed.</CardDescription></CardHeader><CardContent>{activity.length ? <div className="space-y-2">{activity.map((item, index) => <div key={`${item.occurred_at}-${index}`} className="flex justify-between gap-3 rounded-lg bg-muted/30 p-3 text-sm"><span className="capitalize">{item.activity_type.replace(/_/g, " ")}</span><span className="text-xs text-muted-foreground">{new Date(item.occurred_at).toLocaleString()}</span></div>)}</div> : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">No student activity has been recorded for this account.</p>}</CardContent></Card></div>}
    </div>
  );
}