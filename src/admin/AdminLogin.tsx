import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "./AdminAuth";
import { adminLoginDestination, canAccessAdminPortal } from "./access";

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = location.state as { from?: unknown; adminRegistrationComplete?: boolean } | null;
  const { refresh } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(() => routeState?.adminRegistrationComplete
    ? "Administrator registration is complete. Sign in with your invited email and new password."
    : "");
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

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

      const [activeCheck, adminCheck, moderatorCheck] = await Promise.all([
        supabase.rpc("is_current_user_active"),
        supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
        supabase.rpc("has_role", { _user_id: userId, _role: "moderator" }),
      ]);
      const accountActive = !activeCheck.error && activeCheck.data === true;
      const isAdmin = !adminCheck.error && adminCheck.data === true;
      const isModerator = !moderatorCheck.error && moderatorCheck.data === true;
      const authorized = canAccessAdminPortal(accountActive, isAdmin, isModerator);
      if (!authorized) {
        await supabase.auth.signOut();
        credentialsAccepted = false;
        setError(activeCheck.error || adminCheck.error || moderatorCheck.error
          ? "We couldn’t verify administrator access. Please try again."
          : activeCheck.data !== true
            ? "This account is inactive and cannot open the Admin Portal. Contact an active administrator for help."
            : "This account is not authorized for the Admin Portal. Please use the student pages instead.");
        return;
      }

      await refresh();
      navigate(isAdmin ? adminLoginDestination(routeState?.from) : "/admin/conversations", { replace: true });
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

  const requestPasswordReset = async () => {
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
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) {
        setError("We couldn’t request a password reset. Check the email address and try again later.");
      } else {
        setNotice("If an account exists for that address, password reset instructions have been sent.");
      }
    } catch {
      setError("We couldn’t request a password reset. Please try again later.");
    } finally {
      setBusy(false);
    }
  };

  const submitForm = (event: FormEvent<HTMLFormElement>) => {
    if (forgotMode) {
      event.preventDefault();
      void requestPasswordReset();
    } else {
      void submit(event);
    }
  };

  return (
    <main className="relative grid min-h-screen bg-background lg:grid-cols-[1.05fr_.95fr]">
      <ThemeModeToggle className="absolute right-4 top-4 z-30 sm:right-8 sm:top-8" />
      <section className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-32 -top-32 size-[28rem] rounded-full border border-primary-foreground/10" />
        <div className="absolute -bottom-48 -left-24 size-[32rem] rounded-full border border-primary-foreground/10" />
        <Link to="/admin/access" className="relative inline-flex items-center gap-3 font-semibold tracking-wide text-primary-foreground">
          DigiLearn <span className="font-normal opacity-70">/ Admin</span>
        </Link>
        <div className="relative max-w-xl space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 px-3 py-1 text-xs uppercase tracking-[.18em] text-primary-foreground/75"><ShieldCheck className="size-3.5" /> Secure workspace</span>
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight">Learning is stronger when it’s well supported.</h1>
          <p className="max-w-lg text-lg leading-8 text-primary-foreground/70">Manage students, learning resources, feedback, and announcements from one calm, focused workspace.</p>
        </div>
        <p className="relative text-sm text-primary-foreground/55">Authorized administrators only · Digital Class 12</p>
      </section>

      <section className="flex min-h-screen flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 space-y-3">
            <p className="text-sm font-medium uppercase tracking-[.18em] text-muted-foreground">Admin portal</p>
            <h2 className="text-3xl font-semibold tracking-tight">Welcome Back</h2>
            <p className="text-muted-foreground">{forgotMode ? "Request a secure password reset email." : "Sign in with your authorized administrator account."}</p>
          </div>
          <form onSubmit={submitForm} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="admin-email">Admin Email Address</Label>
              <Input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => { setEmail(event.target.value); setConfirmationPending(false); setError(""); setNotice(""); }} placeholder="admin@school.edu" />
            </div>
            {!forgotMode && <div className="space-y-2">
              <div className="flex items-center justify-between"><Label htmlFor="admin-password">Password</Label><LockKeyhole className="size-4 text-muted-foreground" /></div>
              <div className="relative"><Input className="pr-12" id="admin-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-muted-foreground hover:text-foreground" onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div>
            </div>}
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
            {notice && <p role="status" className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm text-foreground">{notice}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? (forgotMode ? "Requesting reset…" : "Signing in…") : (forgotMode ? "Send reset email" : "Sign in securely")}</Button>
          </form>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="link" className="h-auto px-0 text-sm" onClick={() => { setForgotMode((value) => !value); setConfirmationPending(false); setError(""); setNotice(""); }}>{forgotMode ? "Back to sign in" : "Forgot Password?"}</Button>
            {!forgotMode && <Link to="/admin/access" className="text-sm font-medium text-primary underline-offset-4 hover:underline">Admin Access options</Link>}
          </div>
          {confirmationPending && !forgotMode && <Button type="button" variant="outline" className="mt-3 w-full" disabled={busy} onClick={resendVerification}>{busy ? "Requesting email…" : "Resend Verification Email"}</Button>}
          <div className="mt-8 rounded-xl border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
            <p className="font-medium text-foreground">Protected access</p>
            <p>Administrator permissions are verified by the server. Students cannot access this portal.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
