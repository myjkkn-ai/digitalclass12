import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Building2, LockKeyhole, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { supabase } from "@/integrations/supabase/client";
import { recruiterLoginDestination } from "./access";

export default function RecruiterLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(searchParams.get("confirmed") === "1" ? "Email confirmed. Sign in to upload your company verification document and check review status." : "");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (signInError || !data.user) {
        setError(signInError?.message.includes("not confirmed") ? "Confirm your email before signing in." : "Sign-in failed. Check your recruiter email and password.");
        return;
      }
      const [activeResult, roleResult, accountResult] = await Promise.all([
        supabase.rpc("is_current_user_active"),
        supabase.rpc("has_role", { _user_id: data.user.id, _role: "recruiter" }),
        supabase.from("recruiter_accounts").select("status").eq("id", data.user.id).maybeSingle(),
      ]);
      if (activeResult.error || accountResult.error || roleResult.error) {
        await supabase.auth.signOut();
        setError("Recruiter access could not be verified. Please try again.");
        return;
      }
      if (activeResult.data !== true) {
        await supabase.auth.signOut();
        setError("Recruiter access is inactive. Contact the platform administrator for help.");
        return;
      }
      const destination = recruiterLoginDestination(accountResult.data?.status as "pending" | "approved" | "rejected" | "suspended" | null, roleResult.data === true, activeResult.data);
      if (destination === "/recruiter/access") {
        await supabase.auth.signOut();
        setError("This account has no recruiter registration. Choose Recruiter Registration or use the correct sign-in page.");
        return;
      }
      setPassword("");
      navigate(destination, { replace: true });
    } catch {
      await supabase.auth.signOut();
      setError("We couldn’t sign you in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    if (!email.trim()) {
      setError("Enter your recruiter email address first.");
      return;
    }
    setError("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/reset-password` });
    if (resetError) setError("We couldn’t request a password reset. Check the address and try again.");
    else setNotice("If an account exists for this address, password reset instructions have been sent.");
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <Card className="w-full max-w-md border-border/70 shadow-sm">
        <CardHeader className="space-y-3"><div className="flex items-center justify-between"><Link to="/recruiter/access" aria-label="Back to recruiter access" className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><Building2 className="size-5" /></Link><ThemeModeToggle /></div><p className="text-sm font-semibold uppercase tracking-[.16em] text-primary">Recruiter portal</p><CardTitle className="text-2xl">Recruiter Login</CardTitle><CardDescription>Sign in to manage an approved company account. Pending accounts can upload verification documents and check review status.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="recruiter-login-email">Official email address</Label><div className="relative"><Mail className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input id="recruiter-login-email" className="pl-10" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div></div>
            <div className="space-y-2"><Label htmlFor="recruiter-login-password">Password</Label><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input id="recruiter-login-password" className="pl-10" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div></div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            {notice && <p role="status" className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">{notice}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Checking account…" : "Sign in securely"}</Button>
          </form>
          <Button type="button" variant="link" className="h-auto px-0" onClick={() => void resetPassword()}>Forgot password?</Button>
          <p className="text-center text-sm text-muted-foreground">Need recruiter access? <Link to="/recruiter/register" className="font-medium text-primary underline">Register your company</Link></p>
          <p className="text-center text-xs text-muted-foreground"><Link to="/student/login" className="underline">Student Login</Link> · <Link to="/admin/login" className="underline">Admin Login</Link></p>
        </CardContent>
      </Card>
    </main>
  );
}