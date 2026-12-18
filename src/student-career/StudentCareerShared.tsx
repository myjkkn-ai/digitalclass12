import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BriefcaseBusiness, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { StudentNavigation } from "@/components/StudentNavigation";
export { StudentNavigation as StudentCareerNavigation } from "@/components/StudentNavigation";

export type StudentAccount = { id: string; email: string | null };

export function useStudentAccount() {
  const [account, setAccount] = useState<StudentAccount | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadAccount = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      setAccount(!error && data.user ? { id: data.user.id, email: data.user.email ?? null } : null);
      setLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setAccount(null);
        setLoading(false);
      } else {
        queueMicrotask(() => { if (active) void loadAccount(); });
      }
    });
    void loadAccount();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  return { account, loading };
}

export function StudentCareerPage({ title, description, account, children }: { title: string; description: string; account: StudentAccount | null; children: ReactNode }) {
  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast.error("You could not be signed out. Please try again.");
    else toast.success("You have been signed out.");
  };

  return <div className="min-h-screen bg-background text-foreground">
    <header className="border-b bg-card/80">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link to="/student" className="flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span><span><span className="block font-semibold">DigiLearn AI</span><span className="block text-xs text-muted-foreground">{title}</span></span></Link>
        {account && <div className="flex items-center gap-3"><span className="hidden max-w-56 truncate text-xs text-muted-foreground sm:block">{account.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></div>}
      </div>
      <StudentNavigation />
    </header>
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
      <div><p className="text-sm font-medium text-primary">Student career development</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">{title}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p></div>
      {children}
    </main>
  </div>;
}

export function StudentSignInCard({ title = "Sign in to your student account", description = "Your student career information is private to your account." }: { title?: string; description?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [pending, setPending] = useState(false);

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setErrorMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setPending(false);
    if (error) setErrorMessage("Sign-in failed. Check your student email and password, then try again.");
    else setPassword("");
  };

  return <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent className="space-y-4">
    <form onSubmit={(event) => void signIn(event)} className="space-y-4">
      <div className="space-y-2"><Label htmlFor="career-section-email">Email address</Label><Input id="career-section-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="career-section-password">Password</Label><Input id="career-section-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
      {errorMessage && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errorMessage}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
    </form>
    <p className="text-center text-sm text-muted-foreground">New to DigiLearn? <Link to="/student/register" className="font-medium text-primary underline">Create a student account</Link></p>
  </CardContent></Card>;
}