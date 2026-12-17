import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

function hasRecoveryType() {
  return new URLSearchParams(window.location.hash.replace(/^#/, "")).get("type") === "recovery";
}

export default function ResetPassword() {
  const [recoveryReady, setRecoveryReady] = useState(hasRecoveryType);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (hasRecoveryType()) setRecoveryReady(true);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecoveryReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !recoveryReady) return;
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError("We couldn’t update your password. Request a new reset email and try again.");
        return;
      }
      await supabase.auth.signOut();
      setComplete(true);
    } catch {
      setError("We couldn’t update your password. Request a new reset email and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <section className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
        <Link to="/admin/login" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Admin Portal Login
        </Link>
        <div className="mt-8 flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-5" /></span>
          <div><p className="text-sm font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Secure account recovery</p></div>
        </div>
        <div className="mt-7 space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
          <p className="text-sm leading-6 text-muted-foreground">Choose a new password for your account.</p>
        </div>

        {complete ? (
          <div className="mt-6 space-y-4">
            <p role="status" className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">Your password has been updated. Sign in with your new password.</p>
            <Button asChild className="w-full"><Link to="/admin/login">Continue to Admin Login</Link></Button>
          </div>
        ) : !recoveryReady ? (
          <div className="mt-6 space-y-4">
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">This password reset link is missing or expired. Request a new one from the Admin Portal Login page.</p>
            <Button asChild variant="outline" className="w-full"><Link to="/admin/login">Return to Admin Login</Link></Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="confirm-password">Confirm new password</Label><Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Updating password…" : "Update password"}</Button>
          </form>
        )}
      </section>
    </main>
  );
}