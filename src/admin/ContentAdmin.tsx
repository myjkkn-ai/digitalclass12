import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, FilePlus2, ImagePlus, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { youtubeVideoId } from "@/lib/learning-resource-links";

type SubjectRow = Tables<"subjects">;
type MaterialRow = Tables<"study_materials">;
type AnnouncementRow = Tables<"announcements">;
const BUCKET = "admin-learning-resources";

function getMessage(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}

function uploadPath(folder: string, file: File) {
  const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-100);
  return `${folder}/${crypto.randomUUID()}-${safeName || "upload"}`;
}

function isHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function uploadResource(folder: string, file: File) {
  if (file.size > 50 * 1024 * 1024) throw new Error("The file must be 50 MB or smaller.");
  const path = uploadPath(folder, file);
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { cacheControl: "3600", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

function SectionHeading({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-muted-foreground">{text}</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2></div>{action}</div>;
}

function StatusPill({ published }: { published: boolean }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${published ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{published ? "Published" : "Draft"}</span>;
}

export function AdminSubjects() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<SubjectRow | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [published, setPublished] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: subjects = [], isLoading, error } = useQuery({
    queryKey: ["admin-subjects"],
    queryFn: async () => {
      const { data, error } = await supabase.from("subjects").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

  const startEdit = (subject: SubjectRow) => {
    setEditing(subject);
    setName(subject.name);
    setDescription(subject.description);
    setPublished(subject.is_published);
    setImage(null);
  };
  const reset = () => { setEditing(null); setName(""); setDescription(""); setPublished(false); setImage(null); };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    let uploadedPath: string | null = null;
    try {
      if (image) uploadedPath = await uploadResource("subjects", image);
      const values = { name: name.trim(), description: description.trim(), is_published: published, ...(uploadedPath ? { image_path: uploadedPath } : {}), updated_at: new Date().toISOString() };
      const result = editing
        ? await supabase.from("subjects").update(values).eq("id", editing.id)
        : await supabase.from("subjects").insert(values);
      if (result.error) throw result.error;
      if (uploadedPath && editing?.image_path) await supabase.storage.from(BUCKET).remove([editing.image_path]);
      toast.success(editing ? "Course updated." : "Course added.");
      reset();
      await queryClient.invalidateQueries({ queryKey: ["admin-subjects"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] });
    } catch (err) {
      if (uploadedPath) await supabase.storage.from(BUCKET).remove([uploadedPath]);
      toast.error(getMessage(err));
    } finally { setBusy(false); }
  };

  const remove = async (subject: SubjectRow) => {
    if (!window.confirm(`Delete “${subject.name}” and its lessons? This cannot be undone.`)) return;
    try {
      const { data: materials, error: listError } = await supabase.from("study_materials").select("file_path").eq("subject_id", subject.id);
      if (listError) throw listError;
      const { error: deleteError } = await supabase.from("subjects").delete().eq("id", subject.id);
      if (deleteError) throw deleteError;
      const paths = [...(materials ?? []).map((row) => row.file_path), ...(subject.image_path ? [subject.image_path] : [])];
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
      toast.success("Course deleted.");
      await queryClient.invalidateQueries({ queryKey: ["admin-subjects"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-materials"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] });
    } catch (err) { toast.error(getMessage(err)); }
  };

  return (
    <div className="space-y-6">
      <SectionHeading title="Courses" text="Create and publish courses for students. Existing subject records power this course library." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="border-border/70 shadow-none">
          <CardHeader><CardTitle className="text-base">Course library</CardTitle><CardDescription>{subjects.length} courses in your workspace</CardDescription></CardHeader>
          <CardContent>
            {isLoading ? <div className="h-36 animate-pulse rounded-lg bg-muted/60" /> : error ? <p className="text-sm text-destructive">Couldn’t load courses: {getMessage(error)}</p> : subjects.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center"><BookOpenEmpty /><p className="mt-3 font-medium">No courses yet</p><p className="mt-1 text-sm text-muted-foreground">Add the first course to start organizing lessons.</p></div> : (
              <Table><TableHeader><TableRow><TableHead>Course</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>
                {subjects.map((subject) => <TableRow key={subject.id}><TableCell><div className="font-medium">{subject.name}</div><div className="mt-1 max-w-[360px] truncate text-xs text-muted-foreground">{subject.description || "No description"}</div></TableCell><TableCell><StatusPill published={subject.is_published} /></TableCell><TableCell><div className="flex justify-end gap-1"><Button size="icon" variant="ghost" aria-label={`Edit ${subject.name}`} onClick={() => startEdit(subject)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={`Delete ${subject.name}`} onClick={() => void remove(subject)}><Trash2 className="size-4 text-destructive" /></Button></div></TableCell></TableRow>)}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card className="h-fit border-border/70 shadow-none">
          <CardHeader><CardTitle className="flex items-center gap-2 text-base">{editing ? <Pencil className="size-4" /> : <Plus className="size-4" />}{editing ? "Edit course" : "Add a course"}</CardTitle><CardDescription>Descriptions and images appear with published content.</CardDescription></CardHeader>
          <CardContent><form onSubmit={save} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="subject-name">Course name</Label><Input id="subject-name" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Mathematics" /></div>
            <div className="space-y-2"><Label htmlFor="subject-description">Description</Label><Textarea id="subject-description" maxLength={1200} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What students will learn…" /></div>
            <div className="space-y-2"><Label htmlFor="subject-image">Course image</Label><Input id="subject-image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setImage(event.target.files?.[0] ?? null)} /><p className="text-xs text-muted-foreground">PNG, JPG, or WebP · up to 50 MB</p></div>
            <label className="flex items-center gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} className="size-4 accent-primary" />Publish for students</label>
            <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add course"}</Button>{editing && <Button type="button" variant="outline" onClick={reset}>Cancel</Button>}</div>
          </form></CardContent>
        </Card>
      </div>
    </div>
  );
}

function BookOpenEmpty() { return <span className="mx-auto grid size-11 place-items-center rounded-full bg-muted text-muted-foreground"><ImagePlus className="size-5" /></span>; }

export function AdminMaterials() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<MaterialRow | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [chapter, setChapter] = useState("");
  const [description, setDescription] = useState("");
  const [pdfResourceUrl, setPdfResourceUrl] = useState("");
  const [youtubeVideoUrl, setYoutubeVideoUrl] = useState("");
  const [resourceSearchMode, setResourceSearchMode] = useState<"automatic" | "manual">("automatic");
  const [published, setPublished] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: subjects = [] } = useQuery({ queryKey: ["admin-subjects"], queryFn: async () => { const { data, error } = await supabase.from("subjects").select("id,name").order("name"); if (error) throw error; return data; } });
  const { data: materials = [], isLoading, error } = useQuery({ queryKey: ["admin-materials"], queryFn: async () => { const { data, error } = await supabase.from("study_materials").select("*, subjects(name)").order("created_at", { ascending: false }); if (error) throw error; return data; } });
  const reset = () => { setEditing(null); setSubjectId(""); setTitle(""); setChapter(""); setDescription(""); setPdfResourceUrl(""); setYoutubeVideoUrl(""); setResourceSearchMode("automatic"); setPublished(false); setFile(null); };
  const edit = (row: MaterialRow) => { setEditing(row); setSubjectId(row.subject_id); setTitle(row.title); setChapter(row.chapter); setDescription(row.description); setPdfResourceUrl(row.pdf_resource_url ?? ""); setYoutubeVideoUrl(row.youtube_video_url ?? ""); setResourceSearchMode(row.resource_search_mode === "manual" ? "manual" : "automatic"); setPublished(row.is_published); setFile(null); };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!subjectId || !title.trim() || (!file && !editing) || busy) return;
    const cleanPdfUrl = pdfResourceUrl.trim();
    const cleanYoutubeUrl = youtubeVideoUrl.trim();
    if (cleanPdfUrl && (!isHttpsUrl(cleanPdfUrl) || cleanPdfUrl.length > 2048)) { toast.error("Use a secure HTTPS link for the PDF resource."); return; }
    if (cleanYoutubeUrl && (!isHttpsUrl(cleanYoutubeUrl) || !youtubeVideoId(cleanYoutubeUrl))) { toast.error("Enter a valid YouTube video link."); return; }
    setBusy(true);
    let newPath: string | null = null;
    try {
      if (file) newPath = await uploadResource("materials", file);
      const values = { subject_id: subjectId, title: title.trim(), chapter: chapter.trim(), description: description.trim(), pdf_resource_url: cleanPdfUrl || null, youtube_video_url: cleanYoutubeUrl || null, resource_search_mode: resourceSearchMode, is_published: published, ...(newPath ? { file_path: newPath, mime_type: file?.type || "application/octet-stream" } : {}), updated_at: new Date().toISOString() };
      const result = editing ? await supabase.from("study_materials").update(values).eq("id", editing.id) : await supabase.from("study_materials").insert({ ...values, file_path: newPath!, mime_type: file?.type || "application/octet-stream" });
      if (result.error) throw result.error;
      if (newPath && editing) await supabase.storage.from(BUCKET).remove([editing.file_path]);
      toast.success(editing ? "Lesson updated." : "Lesson added.");
      reset();
      await queryClient.invalidateQueries({ queryKey: ["admin-materials"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] });
    } catch (err) { if (newPath) await supabase.storage.from(BUCKET).remove([newPath]); toast.error(getMessage(err)); }
    finally { setBusy(false); }
  };
  const remove = async (row: MaterialRow) => {
    if (!window.confirm(`Delete “${row.title}”? This removes the uploaded file and cannot be undone.`)) return;
    const { error } = await supabase.from("study_materials").delete().eq("id", row.id);
    if (error) { toast.error(getMessage(error)); return; }
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([row.file_path]);
    if (storageError) toast.error(`The record was deleted, but its stored file could not be removed: ${storageError.message}`);
    else toast.success("Lesson deleted.");
    await queryClient.invalidateQueries({ queryKey: ["admin-materials"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] });
  };
  const openFile = (path: string) => {
    const previewUrl = `/learning-resource-preview?filePath=${encodeURIComponent(path)}`;
    window.open(previewUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-6">
      <SectionHeading title="Lessons" text="Manage lessons and their uploaded resources, organized by course and chapter." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Lesson library</CardTitle><CardDescription>{materials.length} lessons in your workspace</CardDescription></CardHeader><CardContent>
          {isLoading ? <div className="h-36 animate-pulse rounded-lg bg-muted/60" /> : error ? <p className="text-sm text-destructive">Couldn’t load lessons: {getMessage(error)}</p> : materials.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center"><span className="mx-auto grid size-11 place-items-center rounded-full bg-muted"><FilePlus2 className="size-5 text-muted-foreground" /></span><p className="mt-3 font-medium">No lessons added</p><p className="mt-1 text-sm text-muted-foreground">Add a document or video and attach it to a course.</p></div> : (
            <Table><TableHeader><TableRow><TableHead>Lesson</TableHead><TableHead>Course / chapter</TableHead><TableHead>Status / resources</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{materials.map((row) => <TableRow key={row.id}><TableCell><button className="max-w-[220px] truncate text-left font-medium hover:text-primary" onClick={() => void openFile(row.file_path)}>{row.title}</button><p className="mt-1 max-w-[220px] truncate text-xs text-muted-foreground">{row.description || row.file_path.split("/").pop()}</p></TableCell><TableCell><span className="text-sm">{row.subjects?.name ?? "—"}</span><span className="block text-xs text-muted-foreground">{row.chapter || "No chapter"}</span></TableCell><TableCell><StatusPill published={row.is_published} /><span className="mt-1 block text-xs text-muted-foreground">{row.resource_search_mode === "manual" ? "Manual resources" : "Automatic search"}</span></TableCell><TableCell><div className="flex justify-end gap-1"><Button size="icon" variant="ghost" aria-label={`Edit ${row.title}`} onClick={() => edit(row)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={`Delete ${row.title}`} onClick={() => void remove(row)}><Trash2 className="size-4 text-destructive" /></Button></div></TableCell></TableRow>)}</TableBody></Table>
          )}
        </CardContent></Card>
        <Card className="h-fit border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Upload className="size-4" />{editing ? "Edit lesson" : "Add a lesson"}</CardTitle><CardDescription>Files are private unless their lesson is published.</CardDescription></CardHeader><CardContent><form onSubmit={save} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="material-title">Lesson title</Label><Input id="material-title" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Chapter notes or worksheet" /></div>
          <div className="space-y-2"><Label htmlFor="material-subject">Course</Label><select id="material-subject" required value={subjectId} onChange={(event) => setSubjectId(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Choose a course</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label htmlFor="material-chapter">Chapter</Label><Input id="material-chapter" maxLength={100} value={chapter} onChange={(event) => setChapter(event.target.value)} placeholder="Chapter 1" /></div><div className="space-y-2"><Label htmlFor="material-file">Lesson file</Label><Input id="material-file" type="file" accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,video/mp4,video/webm,video/quicktime" required={!editing} onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></div></div>
          <div className="space-y-2"><Label htmlFor="material-description">Description</Label><Textarea id="material-description" maxLength={1000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="A short description for students…" /></div>
          <div className="space-y-2"><Label htmlFor="material-resource-mode">Resource search mode</Label><select id="material-resource-mode" value={resourceSearchMode} onChange={(event) => setResourceSearchMode(event.target.value as "automatic" | "manual")} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="automatic">Automatic search</option><option value="manual">Use administrator links only</option></select><p className="text-xs text-muted-foreground">Automatic mode searches for relevant PDF notes and videos; supplied links appear first. Manual mode uses only the links below. Practice questions use live search.</p></div>
          <div className="space-y-2"><Label htmlFor="material-pdf-url">Recommended PDF URL</Label><Input id="material-pdf-url" type="url" maxLength={2048} value={pdfResourceUrl} onChange={(event) => setPdfResourceUrl(event.target.value)} placeholder="https://" /><p className="text-xs text-muted-foreground">Optional secure link. Leave blank to rely on automatic search.</p></div>
          <div className="space-y-2"><Label htmlFor="material-youtube-url">Recommended YouTube video URL</Label><Input id="material-youtube-url" type="url" maxLength={2048} value={youtubeVideoUrl} onChange={(event) => setYoutubeVideoUrl(event.target.value)} placeholder="https://" /><p className="text-xs text-muted-foreground">Optional official YouTube video link. Its channel, duration, and embed availability are verified when possible.</p></div>
          <label className="flex items-center gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} className="size-4 accent-primary" />Publish for students</label>
          <div className="flex gap-2"><Button type="submit" disabled={busy || subjects.length === 0}>{busy ? "Saving…" : editing ? "Save changes" : "Add lesson"}</Button>{editing && <Button type="button" variant="outline" onClick={reset}>Cancel</Button>}</div>
          {subjects.length === 0 && <p className="text-xs text-muted-foreground">Create a course before adding lessons.</p>}
          <p className="text-xs text-muted-foreground">PDFs, documents, text files, and MP4/WebM/MOV videos · up to 50 MB per file.</p>
        </form></CardContent></Card>
      </div>
    </div>
  );
}

function dateTimeInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function AdminAnnouncements() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AnnouncementRow | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [published, setPublished] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: announcements = [], isLoading, error } = useQuery({ queryKey: ["admin-announcements"], queryFn: async () => { const { data, error } = await supabase.from("announcements").select("*").order("created_at", { ascending: false }); if (error) throw error; return data; } });
  const reset = () => { setEditing(null); setTitle(""); setBody(""); setStart(""); setEnd(""); setPublished(false); };
  const edit = (item: AnnouncementRow) => { setEditing(item); setTitle(item.title); setBody(item.body); setStart(dateTimeInput(item.starts_at)); setEnd(dateTimeInput(item.ends_at)); setPublished(item.is_published); };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !body.trim() || busy) return;
    setBusy(true);
    try {
      const values = { title: title.trim(), body: body.trim(), starts_at: start ? new Date(start).toISOString() : null, ends_at: end ? new Date(end).toISOString() : null, is_published: published, updated_at: new Date().toISOString() };
      const result = editing ? await supabase.from("announcements").update(values).eq("id", editing.id) : await supabase.from("announcements").insert(values);
      if (result.error) throw result.error;
      toast.success(editing ? "Announcement updated." : "Announcement created.");
      reset();
      await queryClient.invalidateQueries({ queryKey: ["admin-announcements"] });
    } catch (err) { toast.error(getMessage(err)); }
    finally { setBusy(false); }
  };
  const remove = async (item: AnnouncementRow) => {
    if (!window.confirm(`Delete “${item.title}”?`)) return;
    const { error } = await supabase.from("announcements").delete().eq("id", item.id);
    if (error) toast.error(getMessage(error)); else { toast.success("Announcement deleted."); await queryClient.invalidateQueries({ queryKey: ["admin-announcements"] }); }
  };

  return (
    <div className="space-y-6">
      <SectionHeading title="Announcements" text="Publish dated notices that appear on the student dashboard." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Notices</CardTitle><CardDescription>{announcements.length} announcements</CardDescription></CardHeader><CardContent>
          {isLoading ? <div className="h-36 animate-pulse rounded-lg bg-muted/60" /> : error ? <p className="text-sm text-destructive">Couldn’t load announcements: {getMessage(error)}</p> : announcements.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center"><span className="mx-auto grid size-11 place-items-center rounded-full bg-muted"><CalendarClock className="size-5 text-muted-foreground" /></span><p className="mt-3 font-medium">No announcements yet</p><p className="mt-1 text-sm text-muted-foreground">Create a notice and choose when students should see it.</p></div> : (
            <div className="space-y-3">{announcements.map((item) => <article key={item.id} className="flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">{item.title}</h3><StatusPill published={item.is_published} /></div><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{item.body}</p><p className="mt-3 text-xs text-muted-foreground">{item.starts_at ? new Date(item.starts_at).toLocaleString() : "Available immediately"}{item.ends_at ? ` · Until ${new Date(item.ends_at).toLocaleString()}` : " · No end date"}</p></div><div className="flex gap-1"><Button size="icon" variant="ghost" aria-label={`Edit ${item.title}`} onClick={() => edit(item)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={`Delete ${item.title}`} onClick={() => void remove(item)}><Trash2 className="size-4 text-destructive" /></Button></div></article>)}</div>
          )}
        </CardContent></Card>
        <Card className="h-fit border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base">{editing ? <Pencil className="size-4" /> : <Plus className="size-4" />}{editing ? "Edit announcement" : "Create announcement"}</CardTitle><CardDescription>Drafts stay hidden until published and within their dates.</CardDescription></CardHeader><CardContent><form onSubmit={save} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="announcement-title">Title</Label><Input id="announcement-title" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="A clear notice headline" /></div>
          <div className="space-y-2"><Label htmlFor="announcement-body">Message</Label><Textarea id="announcement-body" required maxLength={6000} rows={5} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write the notice for students…" /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="announcement-start">Show from</Label><Input id="announcement-start" type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="announcement-end">Hide after</Label><Input id="announcement-end" type="datetime-local" value={end} onChange={(event) => setEnd(event.target.value)} /></div></div>
          <label className="flex items-center gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} className="size-4 accent-primary" />Publish announcement</label>
          <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Create notice"}</Button>{editing && <Button type="button" variant="outline" onClick={reset}>Cancel</Button>}</div>
        </form></CardContent></Card>
      </div>
    </div>
  );
}