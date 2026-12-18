import { useEffect, useState, type FormEvent } from "react";
import { Link, NavLink, useSearchParams } from "react-router-dom";
import { BriefcaseBusiness, FileBadge, FileText, GraduationCap, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import ProjectsCertificationsTab from "./ProjectsCertificationsTab";
import ResumeBuilderTab from "./ResumeBuilderTab";
import LearningRoadmapTab from "./LearningRoadmapTab";

type StudentIdentity = { id: string; email: string | null };
const tabs = ["resumes", "records", "learning"] as const;

export default function StudentDevelopmentPage() {
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTab = tabs.includes(searchParams.get("tab") as typeof tabs[number]) ? searchParams.get("tab")! : "resumes";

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

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (signingIn) return;
    setSigningIn(true);
    setSignInError("");
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSigningIn(false);
    if (error || !data.user) {
      setSignInError("Sign-in failed. Check your student email and password, then try again.");
      return;
    }
    setPassword("");
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast.error("You could not be signed out. Please try again.");
    else toast.success("You have been signed out.");
  };

  const setTab = (value: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (value === "resumes") next.delete("tab");
    else next.set("tab", value);
    return next;
  }, { replace: true });
  const navClass = ({ isActive }: { isActive: boolean }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span><div><p className="font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Career development toolkit</p></div></div>
          {user && <div className="flex items-center gap-3"><span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">{user.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></div>}
        </div>
        <nav aria-label="Student navigation" className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-4 sm:px-6">
          <NavLink to="/student" end className={navClass}>Student Dashboard</NavLink>
          <NavLink to="/student/profile" className={navClass}>Career Profile</NavLink>
          <NavLink to="/student/assessment" className={navClass}>Skill Assessment</NavLink>
          <NavLink to="/student/career-assistant" className={navClass}>Career AI</NavLink>
          <NavLink to="/student/jobs" className={navClass}>Find Jobs</NavLink>
          <NavLink to="/student/applications" className={navClass}>Applications</NavLink>
          <NavLink to="/student/development" className={navClass}>Career Toolkit</NavLink>
          <NavLink to="/courses" className={navClass}>Courses &amp; Lessons</NavLink>
          <NavLink to="/feedback" className={navClass}>Feedback</NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <div><p className="flex items-center gap-2 text-sm font-medium text-primary"><GraduationCap className="size-4" />Built around real skills and current listings</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Career Toolkit</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Create resume versions, record projects and credentials, and build a learning plan from verified job requirements. This is a career-development area, separate from your school courses.</p></div>

        {sessionLoading ? <div className="h-44 animate-pulse rounded-2xl border bg-muted/40" /> : !user ? (
          <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>Sign in to your student account</CardTitle><CardDescription>Your resumes, project records, and learning plans are private to your account.</CardDescription></CardHeader><CardContent className="space-y-4">
            <form onSubmit={(event) => void signIn(event)} className="space-y-4"><div className="space-y-2"><Label htmlFor="development-email">Email address</Label><Input id="development-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="development-password">Password</Label><Input id="development-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>{signInError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{signInError}</p>}<Button type="submit" className="w-full" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</Button></form>
            <p className="text-center text-sm text-muted-foreground">New to DigiLearn? <Link to="/student/register" className="font-medium text-primary underline">Create a student account</Link></p>
          </CardContent></Card>
        ) : (
          <Tabs value={selectedTab} onValueChange={setTab} className="space-y-5">
            <TabsList className="grid h-auto w-full grid-cols-1 gap-1 sm:grid-cols-3">
              <TabsTrigger value="resumes" className="min-h-10"><FileText className="mr-2 size-4" />Resume Builder</TabsTrigger>
              <TabsTrigger value="records" className="min-h-10"><FileBadge className="mr-2 size-4" />Projects &amp; Certificates</TabsTrigger>
              <TabsTrigger value="learning" className="min-h-10"><GraduationCap className="mr-2 size-4" />Learning Plans</TabsTrigger>
            </TabsList>
            <TabsContent value="resumes" className="mt-0"><ResumeBuilderTab profileId={user.id} email={user.email ?? ""} /></TabsContent>
            <TabsContent value="records" className="mt-0"><ProjectsCertificationsTab profileId={user.id} /></TabsContent>
            <TabsContent value="learning" className="mt-0"><LearningRoadmapTab profileId={user.id} /></TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  );
}