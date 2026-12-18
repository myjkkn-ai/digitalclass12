import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

function hasInviteType() {
  const type = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("type");
  return type === "invite" || type === "signup";
}

export default function AdminSetupComplete() {
  const [inviteReady, setInviteReady] = useState(hasInviteType);
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (hasInviteType()) setInviteReady(true);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED") setInviteReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !inviteReady) return;
    if (fullName.trim().length < 2 || fullName.trim().length > 100) {
      setError("Enter your full name using 2 to 100 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data: identity, error: identityError } = await supabase.auth.getUser();
      if (identityError || !identity.user) throw new Error("Your invitation session could not be verified.");
      const normalizedName = fullName.trim();
      const { error: profileError } = await supabase.from("profiles").update({ display_name: normalizedName }).eq("id", identity.user.id);
      if (profileError) throw new Error("Your account could not be completed.");
      const { error: updateError } = await supabase.auth.updateUser({ password, data: { display_name: normalizedName } });
      if (updateError) {
        setError("Your account could not be completed. Reopen the invitation email or request a new setup email.");
        return;
      }
      await supabase.auth.signOut();
      setComplete(true);
    } catch {
      setError("Your account could not be completed. Reopen the invitation email or request a new setup email.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <section className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
        <Link to="/admin/login" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Admin Portal Login</Link>
        <div className="mt-8 flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-5" /></span><div><p className="text-sm font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Administrator setup</p></div></div>
        <div className="mt-7 space-y-2"><h1 className="text-2xl font-semibold tracking-tight">Complete administrator setup</h1><p className="text-sm leading-6 text-muted-foreground">Confirm your name and choose a password for this approved administrator account.</p></div>
        {complete ? (
          <div className="mt-6 space-y-4"><p role="status" className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">Setup is complete. Sign in after your email has been confirmed.</p><Button asChild className="w-full"><Link to="/admin/login">Continue to Admin Login</Link></Button></div>
        ) : !inviteReady ? (
          <div className="mt-6 space-y-4"><p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">This setup link is missing or expired. Request a new one from the Admin Portal Login page.</p><Button asChild variant="outline" className="w-full"><Link to="/admin/login">Return to Admin Login</Link></Button></div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-2"><Label htmlFor="setup-full-name">Full Name</Label><Input id="setup-full-name" autoComplete="name" minLength={2} maxLength={100} required value={fullName} onChange={(event) => setFullName(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="setup-password">Password</Label><Input id="setup-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="setup-password-confirm">Confirm password</Label><Input id="setup-password-confirm" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving password…" : "Complete setup"}</Button>
          </form>
        )}
      </section>
    </main>
  );
}