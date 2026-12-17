import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "./AdminAuth";
import { canAccessAdminPortal } from "./access";

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refresh } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmationPending(false);
    let credentialsAccepted = false;
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) {
        if (signInError.code === "email_not_confirmed" || signInError.message.toLowerCase().includes("email not confirmed")) {
          setConfirmationPending(true);
          setError("Email verification is required before administrator sign-in. Check your inbox for the confirmation link, or use the resend option below.");
          return;
        }
        setError("We couldn’t sign you in. Check the email and password, then try again.");
        return;
      }
      credentialsAccepted = true;

      const userId = data.user?.id;
      if (!userId) {
        await supabase.auth.signOut();
        credentialsAccepted = false;
        setError("We couldn’t verify administrator access. Please try again.");
        return;
      }

      const [adminCheck, moderatorCheck] = await Promise.all([
        supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
        supabase.rpc("has_role", { _user_id: userId, _role: "moderator" }),
      ]);
      const authorized = canAccessAdminPortal(
        !adminCheck.error && adminCheck.data === true,
        !moderatorCheck.error && moderatorCheck.data === true,
      );
      if (!authorized) {
        await supabase.auth.signOut();
        credentialsAccepted = false;
        setError(adminCheck.error || moderatorCheck.error
          ? "We couldn’t verify administrator access. Please try again."
          : "This account is not authorized for the Admin Portal. Please use the student pages instead.");
        return;
      }

      await refresh();
      const target = (location.state as { from?: string } | null)?.from;
      navigate(target?.startsWith("/admin") ? target : "/admin/dashboard", { replace: true });
    } catch {
      if (credentialsAccepted) await supabase.auth.signOut();
      setError("We couldn’t sign you in or verify administrator access. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    if (busy) return;
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError("Enter your administrator email address first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: normalizedEmail,
        options: { emailRedirectTo: `${window.location.origin}/admin/login` },
      });
      if (resendError) {
        setError("We couldn’t request another verification email. Check the address and try again later.");
      } else {
        setNotice("If verification is still pending for this address, a new email has been requested.");
      }
    } catch {
      setError("We couldn’t request another verification email. Please try again later.");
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
            <h2 className="text-3xl font-semibold tracking-tight">Welcome back</h2>
            <p className="text-muted-foreground">Sign in with your authorized administrator account.</p>
          </div>
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email address</Label>
              <Input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => { setEmail(event.target.value); setConfirmationPending(false); setError(""); setNotice(""); }} placeholder="admin@school.edu" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between"><Label htmlFor="admin-password">Password</Label><LockKeyhole className="size-4 text-muted-foreground" /></div>
              <Input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" />
            </div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
            {notice && <p role="status" className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm text-foreground">{notice}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}</Button>
          </form>
          {confirmationPending && <Button type="button" variant="outline" className="mt-3 w-full" disabled={busy} onClick={resendVerification}>{busy ? "Requesting email…" : "Resend Verification Email"}</Button>}
          <div className="mt-8 rounded-xl border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
            <p className="font-medium text-foreground">Protected access</p>
            <p>Administrator permissions are verified by the server. Student accounts cannot access this portal. Account creation is managed outside this sign-in page.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
