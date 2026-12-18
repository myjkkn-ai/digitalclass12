import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, BookOpen, ClipboardList, ExternalLink, FileDown, FileText, LoaderCircle, LogOut, PlayCircle, Search, Youtube } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { makeLessonViewActivity } from "./activity";
import { pdfViewerUrl, type LearningResourceResult, type ResourceAction } from "./resource-search";
import { StudentNavigation } from "@/components/StudentNavigation";

type Course = Pick<Tables<"subjects">, "id" | "name" | "description">;
type Lesson = Pick<Tables<"study_materials">, "id" | "subject_id" | "title" | "chapter" | "description" | "file_path" | "mime_type">;
type StudentIdentity = { id: string; email: string | null };
type PreparedLesson = { lesson: Lesson; url: string };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}

type ResourceSearchResponse = { results: LearningResourceResult[]; note?: string };

async function searchLessonResources(lessonId: string, action: ResourceAction): Promise<ResourceSearchResponse> {
  const { data, error } = await supabase.functions.invoke("learning-resource-search", { body: { lessonId, action } });
  if (error) {
    const context = (error as { context?: Response }).context;
    const body = context ? await context.clone().json().catch(() => null) : null;
    throw new Error(typeof body?.error === "string" ? body.error : "Learning resources could not be searched. Try again later.");
  }
  if (!data || !Array.isArray(data.results)) throw new Error("Learning resource results were not available.");
  return data as ResourceSearchResponse;
}

function LessonResourceDialog({ lesson, courseName, action, onClose }: { lesson: Lesson; courseName: string; action: ResourceAction; onClose: () => void }) {
  const [selectedPdf, setSelectedPdf] = useState<LearningResourceResult | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<LearningResourceResult | null>(null);
  const resourceQuery = useQuery({
    queryKey: ["lesson-resource-search", lesson.id, action],
    queryFn: () => searchLessonResources(lesson.id, action),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const title = action === "pdf" ? "PDF notes and study materials" : action === "youtube" ? "YouTube video lessons" : "Practice questions";
  const items = resourceQuery.data?.results ?? [];
  const googleViewerLink = selectedPdf ? `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(selectedPdf.url)}` : "";

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{selectedPdf?.title ?? (selectedVideo ? selectedVideo.title : title)}</DialogTitle>
          <DialogDescription>{courseName} · {lesson.title}{lesson.chapter ? ` · ${lesson.chapter}` : ""}</DialogDescription>
        </DialogHeader>

        {selectedPdf ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm"><a href={selectedPdf.url} target="_blank" rel="noreferrer" download><FileDown className="mr-2 size-4" />Download PDF</a></Button>
              <Button asChild size="sm" variant="outline"><a href={selectedPdf.url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 size-4" />Open in New Tab</a></Button>
              <Button asChild size="sm" variant="outline"><a href={googleViewerLink} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 size-4" />Open with Google Drive viewer</a></Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedPdf(null)}><ArrowLeft className="mr-2 size-4" />Back to results</Button>
            </div>
            <iframe title={`PDF preview: ${selectedPdf.title}`} src={pdfViewerUrl(selectedPdf.url)} className="h-[65vh] min-h-[320px] w-full rounded-lg border bg-card" />
            <p className="text-xs text-muted-foreground">If the preview is blocked by the source, open the original or use the Google Drive viewer above. Source: {selectedPdf.source}</p>
          </div>
        ) : selectedVideo ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{selectedVideo.source}{selectedVideo.duration ? ` · ${selectedVideo.duration}` : ""}</p>
              <Button type="button" size="sm" variant="outline" onClick={onClose}><ArrowLeft className="mr-2 size-4" />Back to Lesson</Button>
            </div>
            {selectedVideo.videoId && selectedVideo.embeddable ? <iframe title={`YouTube video: ${selectedVideo.title}`} src={`https://www.youtube.com/embed/${selectedVideo.videoId}`} className="aspect-video w-full rounded-lg border bg-black" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /> : <p role="status" className="rounded-lg border bg-muted/30 p-4 text-sm">This video can’t be embedded here. Open it directly on YouTube instead.</p>}
            <Button asChild variant="outline"><a href={selectedVideo.url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 size-4" />Open directly on YouTube</a></Button>
          </div>
        ) : resourceQuery.isPending ? (
          <div role="status" className="grid min-h-40 place-items-center text-sm text-muted-foreground"><span className="inline-flex items-center gap-2"><LoaderCircle className="size-4 animate-spin" />Searching {title.toLowerCase()}…</span></div>
        ) : resourceQuery.isError ? (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{errorMessage(resourceQuery.error)}</div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center"><p className="font-medium">No related resources found</p><p className="mt-2 text-sm text-muted-foreground">Try a broader lesson topic, or ask an administrator to add a recommended link.</p></div>
        ) : (
          <div className="space-y-3">
            {resourceQuery.data?.note && <p role="status" className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">{resourceQuery.data.note}</p>}
            {items.map((item) => (
              <article key={item.videoId ?? item.url} className="rounded-xl border p-3 sm:p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  {action === "youtube" && (item.thumbnailUrl ? <img src={item.thumbnailUrl} alt={`Thumbnail for ${item.title}`} className="aspect-video w-full rounded-md object-cover sm:w-40" /> : <span className="grid aspect-video w-full place-items-center rounded-md bg-muted text-primary sm:w-40"><Youtube className="size-8" /></span>)}
                  <div className="min-w-0 flex-1">
                    <h3 className="font-medium">{item.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{action === "youtube" ? [item.channelName ?? item.source, item.duration].filter(Boolean).join(" · ") : item.source}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {action === "pdf" ? <Button size="sm" onClick={() => setSelectedPdf(item)}><FileText className="mr-2 size-4" />Read PDF</Button> : action === "youtube" ? <>
                    <Button asChild size="sm" variant="outline"><a href={item.url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 size-4" />Open on YouTube</a></Button>
                    {item.videoId && item.embeddable && <Button type="button" size="sm" onClick={() => setSelectedVideo(item)}><PlayCircle className="mr-2 size-4" />Watch inside app</Button>}
                  </> : <Button asChild size="sm" variant="outline"><a href={item.url} target="_blank" rel="noreferrer"><ClipboardList className="mr-2 size-4" />Open practice resource</a></Button>}
                </div>
              </article>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function StudentCoursesPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [googleConnecting, setGoogleConnecting] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const selectedCourse = searchParams.get("course") ?? "all";
  const [openingLessonId, setOpeningLessonId] = useState<string | null>(null);
  const [preparedLesson, setPreparedLesson] = useState<PreparedLesson | null>(null);
  const [activeResource, setActiveResource] = useState<{ lesson: Lesson; courseName: string; action: ResourceAction } | null>(null);

  const syncUser = async () => {
    const { data, error } = await supabase.auth.getUser();
    setUser(!error && data.user ? { id: data.user.id, email: data.user.email ?? null } : null);
    setSessionLoading(false);
  };

  useEffect(() => {
    let active = true;
    const loadUser = async () => {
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
        queueMicrotask(() => { if (active) void loadUser(); });
      }
    });
    void loadUser();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const coursesQuery = useQuery({
    queryKey: ["student-courses-library"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("subjects").select("id,name,description").eq("is_published", true).order("name");
      if (error) throw error;
      return data as Course[];
    },
  });
  const lessonsQuery = useQuery({
    queryKey: ["student-lessons-library"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("study_materials").select("id,subject_id,title,chapter,description,file_path,mime_type").eq("is_published", true).order("created_at", { ascending: false });
      if (error) throw error;
      return data as Lesson[];
    },
  });

  const courses = coursesQuery.data ?? [];
  const lessons = lessonsQuery.data ?? [];
  const lessonCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const lesson of lessons) counts.set(lesson.subject_id, (counts.get(lesson.subject_id) ?? 0) + 1);
    return counts;
  }, [lessons]);
  const filteredLessons = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return lessons.filter((lesson) => {
      const matchesCourse = selectedCourse === "all" || lesson.subject_id === selectedCourse;
      const matchesSearch = !needle || [lesson.title, lesson.chapter, lesson.description].some((value) => value?.toLocaleLowerCase().includes(needle));
      return matchesCourse && matchesSearch;
    });
  }, [lessons, search, selectedCourse]);

  const setLessonSearch = (value: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set("q", value);
    else next.delete("q");
    return next;
  }, { replace: true });
  const setCourseFilter = (value: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (value === "all") next.delete("course");
    else next.set("course", value);
    return next;
  }, { replace: true });

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (signingIn) return;
    setSigningIn(true);
    setSignInError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      await syncUser();
      setPassword("");
    } catch {
      setSignInError("We couldn’t sign you in. Check your school email and password, or contact your school administrator.");
    } finally {
      setSigningIn(false);
    }
  };

  const continueWithGoogle = async () => {
    if (signingIn || googleConnecting) return;
    setGoogleConnecting(true);
    setSignInError("");
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/student/register?google=1` });
      if (result.error) {
        setSignInError("Google sign-in could not be completed. Try again or use your school email and password.");
        return;
      }
      if (result.redirected) return;
      navigate("/student/register?google=1", { replace: true });
    } catch {
      setSignInError("Google sign-in was cancelled or could not be completed. Try again or use your school email and password.");
    } finally {
      setGoogleConnecting(false);
    }
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast.error("You could not be signed out. Please try again.");
    else toast.success("Signed out.");
  };

  const recordLessonView = async (lesson: Lesson, profileId?: string) => {
    let ownerId = profileId;
    if (!ownerId) {
      const { data: identity, error: identityError } = await supabase.auth.getUser();
      if (identityError || !identity.user) {
        toast.error("Your school session has ended. Sign in again to record this lesson view.");
        return false;
      }
      ownerId = identity.user.id;
    }
    const { error } = await supabase.from("student_activity_events").insert({
      profile_id: ownerId,
      activity_type: makeLessonViewActivity(lesson.id),
      subject_id: lesson.subject_id,
    });
    if (error) toast.error("This lesson view could not be included in activity reports.");
    return !error;
  };

  const openLesson = async (lesson: Lesson) => {
    if (openingLessonId) return;
    setOpeningLessonId(lesson.id);
    setPreparedLesson(null);
    const openedWindow = window.open("about:blank", "_blank");
    if (openedWindow) openedWindow.opener = null;
    try {
      const { data: identity, error: identityError } = await supabase.auth.getUser();
      if (identityError || !identity.user) throw new Error("Your school session has ended. Sign in again to open this lesson.");
      const previewUrl = `/learning-resource-preview?filePath=${encodeURIComponent(lesson.file_path)}`;

      if (openedWindow) {
        const recorded = await recordLessonView(lesson, identity.user.id);
        openedWindow.location.replace(previewUrl);
        if (recorded) toast.success("Lesson opened. Your view has been recorded.");
      }
      if (!openedWindow) setPreparedLesson({ lesson, url: previewUrl });
    } catch (error) {
      openedWindow?.close();
      toast.error(errorMessage(error));
    } finally {
      setOpeningLessonId(null);
    }
  };

  const openResourceSearch = async (lesson: Lesson, courseName: string, action: ResourceAction) => {
    if (!user) {
      toast.error("Sign in to open lesson resources.");
      return;
    }
    void recordLessonView(lesson, user.id);
    setActiveResource({ lesson, courseName, action });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BookOpen className="size-5" /></span><div><p className="font-semibold">Digital Class 12</p><p className="text-xs text-muted-foreground">Courses &amp; Lessons</p></div></div>
          <div className="flex items-center gap-2">{user && <><span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">{user.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></>}</div>
        </div>
        <StudentNavigation />
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-24 sm:px-6 sm:py-10">
        <div><p className="text-sm text-muted-foreground">Published learning resources from your school</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Courses &amp; Lessons</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Browse published courses and open lesson notes or videos. Sign in with your school account so lesson views appear in activity reports.</p></div>
        {sessionLoading ? <div className="h-48 animate-pulse rounded-2xl border bg-muted/40" /> : !user ? (
          <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>Sign in to your student account</CardTitle><CardDescription>Sign in to browse your school’s published courses and lessons.</CardDescription></CardHeader><CardContent>
            <form onSubmit={signIn} className="space-y-4">
              <div className="space-y-2"><Label htmlFor="courses-student-email">School email</Label><Input id="courses-student-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="student@school.edu" /></div>
              <div className="space-y-2"><Label htmlFor="courses-student-password">Password</Label><Input id="courses-student-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
              {signInError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{signInError}</p>}
              <Button type="submit" disabled={signingIn} className="w-full">{signingIn ? "Signing in…" : "Sign in"}</Button>
            </form>
            <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><span>or</span><span className="h-px flex-1 bg-border" /></div>
            <GoogleSignInButton label="Sign in with Google" disabled={signingIn || googleConnecting} loading={googleConnecting} onClick={() => void continueWithGoogle()} />
            <p className="mt-4 text-center text-sm text-muted-foreground">New to DigiLearn? <NavLink to="/student/register" className="font-medium text-primary underline-offset-4 hover:underline">Create a student account</NavLink></p>
          </CardContent></Card>
        ) : (
          <div className="space-y-6">
            {coursesQuery.error || lessonsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">The learning library could not be loaded. {errorMessage(coursesQuery.error ?? lessonsQuery.error)}</p> : null}
            {(coursesQuery.isLoading || lessonsQuery.isLoading) ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-xl border bg-muted/40" />)}</div> : (
              <>
                {courses.length === 0 ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><BookOpen className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 font-medium">No published courses yet</p><p className="mt-1 text-sm text-muted-foreground">Courses will appear after an administrator publishes them.</p></CardContent></Card> : (
                  <section aria-labelledby="published-courses-heading" className="space-y-3">
                    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="published-courses-heading" className="text-xl font-semibold">Published courses</h2><p className="text-sm text-muted-foreground">{courses.length} {courses.length === 1 ? "course" : "courses"} available</p></div></div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {courses.map((course) => (
                        <button key={course.id} type="button" onClick={() => setCourseFilter(selectedCourse === course.id ? "all" : course.id)} className={`rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent/50 ${selectedCourse === course.id ? "border-primary ring-1 ring-primary/30" : "border-border/70"}`}>
                          <span className="flex items-center justify-between gap-3"><span className="font-medium">{course.name}</span><BookOpen className="size-4 shrink-0 text-primary" /></span>
                          <span className="mt-2 block line-clamp-2 text-sm text-muted-foreground">{course.description || "Lessons and learning resources for this course."}</span>
                          <span className="mt-3 block text-xs text-muted-foreground">{lessonCounts.get(course.id) ?? 0} lessons</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <section aria-labelledby="published-lessons-heading" className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="published-lessons-heading" className="text-xl font-semibold">Lessons</h2><p className="text-sm text-muted-foreground">Select a lesson to open its PDF, notes, or video.</p></div><Button type="button" size="sm" variant="outline" onClick={() => setCourseFilter("all")} disabled={selectedCourse === "all"}>All courses</Button></div>
                  <div className="relative max-w-lg"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" aria-label="Search lessons" placeholder="Search lessons or chapters" value={search} onChange={(event) => setLessonSearch(event.target.value)} /></div>
                  {filteredLessons.length === 0 ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><FileText className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 font-medium">No lessons in this view</p><p className="mt-1 text-sm text-muted-foreground">Try another course or search, or check back after new lessons are published.</p></CardContent></Card> : (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {filteredLessons.map((lesson) => {
                        const courseName = courses.find((course) => course.id === lesson.subject_id)?.name ?? "Course";
                        const isVideo = lesson.mime_type.startsWith("video/");
                        return <Card key={lesson.id} className="border-border/70 shadow-none"><CardHeader className="pb-3"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">{isVideo ? <PlayCircle className="size-5" /> : <FileText className="size-5" />}</span><div className="min-w-0"><CardTitle className="text-base">{lesson.title}</CardTitle><CardDescription className="mt-1">{courseName}{lesson.chapter ? ` · ${lesson.chapter}` : ""}</CardDescription></div></div></CardHeader><CardContent className="space-y-4"><p className="min-h-10 whitespace-pre-wrap text-sm leading-5 text-muted-foreground">{lesson.description || (isVideo ? "Video lesson" : "Learning resource")}</p><div className="grid gap-2 sm:grid-cols-2"><Button type="button" variant="outline" onClick={() => void openResourceSearch(lesson, courseName, "pdf")}><FileText className="mr-2 size-4" />Read PDF Notes</Button><Button type="button" variant="outline" onClick={() => void openResourceSearch(lesson, courseName, "youtube")}><Youtube className="mr-2 size-4" />Watch YouTube Video</Button><Button type="button" variant="outline" onClick={() => void openResourceSearch(lesson, courseName, "practice")}><ClipboardList className="mr-2 size-4" />Practice Questions</Button><Button type="button" variant="ghost" onClick={() => void openLesson(lesson)} disabled={!!openingLessonId}><span className="mr-2">{isVideo ? <PlayCircle className="size-4" /> : <FileText className="size-4" />}</span>{openingLessonId === lesson.id ? "Opening…" : "Open school lesson file"}</Button></div></CardContent></Card>;
                      })}
                    </div>
                  )}
                  {preparedLesson && <p className="rounded-lg border bg-muted/30 p-3 text-sm">Your browser blocked the new tab. <a className="font-medium text-primary underline underline-offset-4" href={preparedLesson.url} target="_blank" rel="noreferrer" onClick={() => void recordLessonView(preparedLesson.lesson)}>Open {preparedLesson.lesson.title}</a></p>}
                </section>
              </>
            )}
          </div>
        )}
      </main>
      {activeResource && <LessonResourceDialog lesson={activeResource.lesson} courseName={activeResource.courseName} action={activeResource.action} onClose={() => setActiveResource(null)} />}
    </div>
  );
}