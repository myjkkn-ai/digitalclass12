import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "./AdminAuth";

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refresh } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [setupMode, setSetupMode] = useState(false);
  const [setupComplete, setSetupComplete] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (setupMode) {
        const { data, error: setupError } = await supabase.functions.invoke("admin-bootstrap", {
          body: { email: email.trim(), password, displayName: displayName.trim() },
        });
        if (setupError || data?.error) setError(data?.error ?? "Setup could not be started. Please try again later.");
        else { setSetupComplete(true); setPassword(""); }
        return;
      }
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) {
        if (signInError.code === "email_not_confirmed" || signInError.message.toLowerCase().includes("email not confirmed")) {
          setError("Email confirmation is required before administrator sign-in. Check your inbox for the setup confirmation link and follow it, then return here to sign in. If you can’t find the email, choose “Set up the first administrator” to request another link.");
          return;
        }
        setError("We couldn’t sign you in. Check the email and password, then try again.");
        return;
      }
      await refresh();
      const target = (location.state as { from?: string } | null)?.from;
      navigate(target?.startsWith("/admin") ? target : "/admin/dashboard", { replace: true });
    } catch {
      setError(setupMode ? "Setup could not be started. Please try again later." : "We couldn’t sign you in. Check the email and password, then try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative grid min-h-screen bg-background lg:grid-cols-[1.05fr_.95fr]">
      <section className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-32 -top-32 size-[28rem] rounded-full border border-primary-foreground/10" />
        <div className="absolute -bottom-48 -left-24 size-[32rem] rounded-full border border-primary-foreground/10" />
        <Link to="/" className="relative inline-flex items-center gap-3 font-semibold tracking-wide text-primary-foreground">
          DigiLearn <span className="font-normal opacity-70">/ Admin</span>
        </Link>
        <div className="relative max-w-xl space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 px-3 py-1 text-xs uppercase tracking-[.18em] text-primary-foreground/75"><ShieldCheck className="size-3.5" /> Secure workspace</span>
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight">Learning is stronger when it’s well supported.</h1>
          <p className="max-w-lg text-lg leading-8 text-primary-foreground/70">Manage students, learning resources, announcements, and DigiLearn AI from one calm, focused workspace.</p>
        </div>
        <p className="relative text-sm text-primary-foreground/55">Authorized administrators only · Digital Class 12</p>
      </section>

      <section className="flex min-h-screen flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <Link to="/" className="mb-12 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="size-4" /> Back to learning
          </Link>
          <div className="mb-8 space-y-3">
            <p className="text-sm font-medium uppercase tracking-[.18em] text-muted-foreground">Admin portal</p>
            <h2 className="text-3xl font-semibold tracking-tight">{setupMode ? "First administrator setup" : "Welcome back"}</h2>
            <p className="text-muted-foreground">{setupMode ? "Create the owner-approved account. Email confirmation is required before access is granted." : "Sign in with your authorized administrator account."}</p>
          </div>
          {setupComplete ? (
            <div role="status" className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-5">
              <p className="font-medium">Check the approved account’s inbox</p>
              <p className="text-sm leading-6 text-muted-foreground">If this email was approved for the first administrator, follow its confirmation link, then return here to sign in. Access is granted only after confirmation.</p>
              <Button type="button" variant="outline" onClick={() => { setSetupComplete(false); setSetupMode(false); }}>Return to sign in</Button>
            </div>
          ) : <form onSubmit={submit} className="space-y-5">
            {setupMode && <div className="space-y-2"><Label htmlFor="admin-display-name">Display name</Label><Input id="admin-display-name" autoComplete="name" maxLength={100} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Your name" /></div>}
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email address</Label>
              <Input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@school.edu" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between"><Label htmlFor="admin-password">{setupMode ? "Create password" : "Password"}</Label><LockKeyhole className="size-4 text-muted-foreground" /></div>
              <Input id="admin-password" type="password" minLength={setupMode ? 8 : undefined} autoComplete={setupMode ? "new-password" : "current-password"} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder={setupMode ? "At least 8 characters" : "Enter your password"} />
            </div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? (setupMode ? "Starting setup…" : "Signing in…") : setupMode ? "Request first-admin setup" : "Sign in securely"}
            </Button>
          </form>}
          {!setupComplete && <button type="button" className="mt-4 w-full text-center text-sm font-medium text-primary hover:underline" onClick={() => { setSetupMode((current) => !current); setError(""); setPassword(""); }}>
            {setupMode ? "Already have an account? Sign in" : "Set up the first administrator"}
          </button>}
          <div className="mt-8 rounded-xl border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
            <p className="font-medium text-foreground">Protected access</p>
            <p>Administrator permissions are verified by the server. Student accounts cannot access this portal. First-time setup only accepts the owner-approved email.</p>
          </div>
        </div>
      </section>
    </main>
  );
}