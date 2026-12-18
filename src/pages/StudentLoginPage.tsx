import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { GraduationCap, LockKeyhole, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { supabase } from "@/integrations/supabase/client";
import { studentReturnPath } from "@/student-career/student-login";
import { useAdminAuth } from "@/admin/AdminAuth";

export default function StudentLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refresh: refreshAdmin } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setPending(false);
    if (signInError || !data.user) {
      setError("Sign-in failed. Check your student email and password, then try again.");
      return;
    }
    const [adminRole, recruiterRole, recruiterAccount] = await Promise.all([
      supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" }),
      supabase.rpc("has_role", { _user_id: data.user.id, _role: "recruiter" }),
      supabase.from("recruiter_accounts").select("status").eq("id", data.user.id).maybeSingle(),
    ]);
    if (adminRole.error || recruiterRole.error || recruiterAccount.error) {
      await supabase.auth.signOut();
      setError("Your account type could not be verified. Please try again.");
      return;
    }
    setPassword("");
    if (adminRole.data === true) {
      await refreshAdmin();
      navigate("/admin/dashboard", { replace: true });
      return;
    }
    if (recruiterAccount.data) {
      navigate(recruiterAccount.data.status === "approved" && recruiterRole.data === true ? "/recruiter/dashboard" : "/recruiter/pending", { replace: true });
      return;
    }
    const from = (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
    navigate(`${studentReturnPath(from?.pathname)}${from?.search ?? ""}${from?.hash ?? ""}`, { replace: true });
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <ThemeModeToggle className="fixed right-4 top-4 z-50" />
      <Card className="w-full max-w-md border-border/70 shadow-sm">
        <CardHeader className="space-y-3">
          <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><GraduationCap className="size-5" /></span>
          <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">DigiLearn AI</p><CardTitle className="mt-1 text-2xl">Student Login</CardTitle></div>
          <CardDescription>Sign in to your private student dashboard and career tools.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={(event) => void signIn(event)} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="student-login-email">Email address</Label><div className="relative"><Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="student-login-email" className="pl-10" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div></div>
            <div className="space-y-2"><Label htmlFor="student-login-password">Password</Label><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="student-login-password" className="pl-10" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div></div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
          </form>
          <p className="text-center text-sm text-muted-foreground">New to DigiLearn AI? <Link to="/student/register" className="font-medium text-primary underline">Create a student account</Link></p>
        </CardContent>
      </Card>
    </main>
  );
}