import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, useSearchParams } from "react-router-dom";
import { BookOpen, FileText, LogOut, PlayCircle, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { makeLessonViewActivity } from "./activity";

type Course = Pick<Tables<"subjects">, "id" | "name" | "description">;
type Lesson = Pick<Tables<"study_materials">, "id" | "subject_id" | "title" | "chapter" | "description" | "file_path" | "mime_type">;
type StudentIdentity = { id: string; email: string | null };
type PreparedLesson = { lesson: Lesson; url: string };
const RESOURCE_BUCKET = "admin-learning-resources";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}

export default function StudentCoursesPage() {
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const selectedCourse = searchParams.get("course") ?? "all";
  const [openingLessonId, setOpeningLessonId] = useState<string | null>(null);
  const [preparedLesson, setPreparedLesson] = useState<PreparedLesson | null>(null);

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
      const { data: signedFile, error: fileError } = await supabase.storage.from(RESOURCE_BUCKET).createSignedUrl(lesson.file_path, 300);
      if (fileError) throw new Error("This lesson file isn’t available. Please contact your teacher.");

      if (openedWindow) {
        const recorded = await recordLessonView(lesson, identity.user.id);
        openedWindow.location.replace(signedFile.signedUrl);
        if (recorded) toast.success("Lesson opened. Your view has been recorded.");
      }
      if (!openedWindow) setPreparedLesson({ lesson, url: signedFile.signedUrl });
    } catch (error) {
      openedWindow?.close();
      toast.error(errorMessage(error));
    } finally {
      setOpeningLessonId(null);
    }
  };

  const navClass = ({ isActive }: { isActive: boolean }) => `inline-flex min-h-10 whitespace-nowrap items-center rounded-lg px-2.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BookOpen className="size-5" /></span><div><p className="font-semibold">Digital Class 12</p><p className="text-xs text-muted-foreground">Courses &amp; Lessons</p></div></div>
          <div className="flex items-center gap-2">{user && <><span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">{user.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></>}</div>
        </div>
        <nav aria-label="Student navigation" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-4 sm:gap-2 sm:px-6">
          <NavLink to="/student" end className={navClass}>Student Dashboard</NavLink>
          <NavLink to="/student/profile" className={navClass}>Career Profile</NavLink>
          <NavLink to="/student/assessment" className={navClass}>Skill Assessment</NavLink>
          <NavLink to="/student/career-assistant" className={navClass}>Career AI</NavLink>
          <NavLink to="/student/jobs" className={navClass}>Find Jobs</NavLink>
          <NavLink to="/student/applications" className={navClass}>Applications</NavLink>
          <NavLink to="/student/saved-jobs" className={navClass}>Saved Jobs</NavLink>
          <NavLink to="/student/development" className={navClass}>Career Toolkit</NavLink>
          <NavLink to="/courses" end className={navClass}>Courses &amp; Lessons</NavLink>
          <NavLink to="/feedback" className={navClass}>Student Feedback</NavLink>
        </nav>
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
                        return <Card key={lesson.id} className="border-border/70 shadow-none"><CardHeader className="pb-3"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">{isVideo ? <PlayCircle className="size-5" /> : <FileText className="size-5" />}</span><div className="min-w-0"><CardTitle className="text-base">{lesson.title}</CardTitle><CardDescription className="mt-1">{courseName}{lesson.chapter ? ` · ${lesson.chapter}` : ""}</CardDescription></div></div></CardHeader><CardContent className="space-y-4"><p className="min-h-10 whitespace-pre-wrap text-sm leading-5 text-muted-foreground">{lesson.description || (isVideo ? "Video lesson" : "Learning resource")}</p><Button type="button" onClick={() => void openLesson(lesson)} disabled={!!openingLessonId}><span className="mr-2">{isVideo ? <PlayCircle className="size-4" /> : <FileText className="size-4" />}</span>{openingLessonId === lesson.id ? "Opening…" : isVideo ? "Open video lesson" : "Open lesson"}</Button></CardContent></Card>;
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
    </div>
  );
}