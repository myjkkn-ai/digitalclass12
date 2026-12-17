import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "./AdminAuth";
import { canAccessAdminPortal } from "./access";

export default function AdminLogin() {
  const navigate = useNavigate();
  const { refresh } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const firstAdminSetupQuery = useQuery({
    queryKey: ["admin-bootstrap-availability"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("admin-bootstrap", { method: "GET" });
      if (error) throw error;
      return data?.available === true;
    },
    staleTime: 30_000,
    retry: 1,
  });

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
      const isAdmin = !adminCheck.error && adminCheck.data === true;
      const isModerator = !moderatorCheck.error && moderatorCheck.data === true;
      const authorized = canAccessAdminPortal(isAdmin, isModerator);
      if (!authorized) {
        await supabase.auth.signOut();
        credentialsAccepted = false;
        setError(adminCheck.error || moderatorCheck.error
          ? "We couldn’t verify administrator access. Please try again."
          : "This account is not authorized for the Admin Portal. Please use the student pages instead.");
        return;
      }

      await refresh();
      navigate(isAdmin ? "/admin/dashboard" : "/admin/conversations", { replace: true });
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

  const requestFirstAdminSetup = async () => {
    if (busy) return;
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError("Enter the pre-approved administrator email address first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmationPending(false);
    try {
      const { data, error: setupError } = await supabase.functions.invoke("admin-bootstrap", {
        body: { email: normalizedEmail },
      });
      if (setupError || data?.success !== true) {
        setError("First-administrator setup could not be started. Check the email and try again.");
      } else {
        setNotice(data.message || "If this address is eligible, setup instructions have been sent.");
      }
    } catch {
      setError("First-administrator setup could not be started. Please try again later.");
    } finally {
      setBusy(false);
    }
  };

  const submitForm = (event: FormEvent<HTMLFormElement>) => {
    if (setupMode) {
      event.preventDefault();
      void requestFirstAdminSetup();
    } else if (forgotMode) {
      event.preventDefault();
      void requestPasswordReset();
    } else {
      void submit(event);
    }
  };

  return (
    <main className="relative grid min-h-screen bg-background lg:grid-cols-[1.05fr_.95fr]">
      <section className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-32 -top-32 size-[28rem] rounded-full border border-primary-foreground/10" />
        <div className="absolute -bottom-48 -left-24 size-[32rem] rounded-full border border-primary-foreground/10" />
        <Link to="/student" className="relative inline-flex items-center gap-3 font-semibold tracking-wide text-primary-foreground">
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
          <div className="mb-8 space-y-3">
            <p className="text-sm font-medium uppercase tracking-[.18em] text-muted-foreground">Admin portal</p>
            <h2 className="text-3xl font-semibold tracking-tight">{setupMode ? "Set Up the First Administrator" : "Welcome Back"}</h2>
            <p className="text-muted-foreground">{setupMode ? "Use the pre-approved email. Administrator access is granted only after email confirmation." : forgotMode ? "Request a secure password reset email." : "Sign in with your authorized administrator account."}</p>
          </div>
          <form onSubmit={submitForm} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="admin-email">{setupMode ? "Pre-approved Admin Email Address" : "Admin Email Address"}</Label>
              <Input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => { setEmail(event.target.value); setConfirmationPending(false); setError(""); setNotice(""); }} placeholder="admin@school.edu" />
            </div>
            {!forgotMode && !setupMode && <div className="space-y-2">
              <div className="flex items-center justify-between"><Label htmlFor="admin-password">Password</Label><LockKeyhole className="size-4 text-muted-foreground" /></div>
              <div className="relative"><Input className="pr-12" id="admin-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-muted-foreground hover:text-foreground" onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div>
            </div>}
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
            {notice && <p role="status" className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm text-foreground">{notice}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? (setupMode ? "Sending setup email…" : forgotMode ? "Requesting reset…" : "Signing in…") : (setupMode ? "Send Setup Email" : forgotMode ? "Send reset email" : "Sign in securely")}</Button>
          </form>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="link" className="h-auto px-0 text-sm" onClick={() => { if (forgotMode || setupMode) { setForgotMode(false); setSetupMode(false); } else { setForgotMode(true); } setConfirmationPending(false); setError(""); setNotice(""); }}>{forgotMode || setupMode ? "Back to sign in" : "Forgot Password?"}</Button>
            {!forgotMode && !setupMode && <Link to="/student/register" className="text-sm font-medium text-primary underline-offset-4 hover:underline">Student Register</Link>}
          </div>
          {confirmationPending && !setupMode && <Button type="button" variant="outline" className="mt-3 w-full" disabled={busy} onClick={resendVerification}>{busy ? "Requesting email…" : "Resend Verification Email"}</Button>}
          {!forgotMode && !setupMode && firstAdminSetupQuery.data === true && <Button type="button" variant="outline" className="mt-3 w-full" onClick={() => { setSetupMode(true); setError(""); setNotice(""); }}>Set Up First Administrator</Button>}
          <div className="mt-8 rounded-xl border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
            <p className="font-medium text-foreground">Protected access</p>
            <p>Administrator permissions are verified by the server. First setup is limited to the pre-approved email and requires confirmation. Students cannot access this portal.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
