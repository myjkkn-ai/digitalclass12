import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { adminSetupSchema, normalizeAdminPhone } from "./admin-registration-validation";

export default function AdminSetupComplete() {
  const navigate = useNavigate();
  const [accessChecked, setAccessChecked] = useState(false);
  const [inviteReady, setInviteReady] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const verifyInvitation = async (user: { id: string; email?: string | null } | null) => {
      if (!user) {
        if (active) {
          setAccessChecked(true);
          setInviteReady(false);
        }
        return;
      }

      const { data: invitation, error: invitationError } = await supabase.functions.invoke("admin-complete-invitation", { body: { action: "status" } });
      if (!active) return;
      setAccessChecked(true);
      if (invitationError || invitation?.valid !== true || !user.email) {
        setInviteReady(false);
        return;
      }

      setEmail(user.email);
      setInviteReady(true);
      const { data: profile } = await supabase.from("profiles").select("phone_number").eq("id", user.id).maybeSingle();
      if (active && profile?.phone_number) setPhoneNumber(profile.phone_number);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setAccessChecked(true);
        setInviteReady(false);
      } else if (session?.user && (event === "INITIAL_SESSION" || event === "SIGNED_IN")) {
        void verifyInvitation(session.user);
      }
    });

    void supabase.auth.getUser().then(({ data, error: userError }) => {
      if (userError) {
        if (active) setAccessChecked(true);
        return;
      }
      void verifyInvitation(data.user);
    }).catch(() => {
      if (active) setAccessChecked(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!complete) return;
    const redirect = window.setTimeout(() => {
      navigate("/admin/login", { replace: true, state: { adminRegistrationComplete: true } });
    }, 1200);
    return () => window.clearTimeout(redirect);
  }, [complete, navigate]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !inviteReady) return;
    const validated = adminSetupSchema.safeParse({ fullName, phoneNumber, password, confirmation });
    if (!validated.success) {
      setError(validated.error.issues[0]?.message ?? "Check the information entered and try again.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const normalizedName = validated.data.fullName;
      const normalizedPhone = normalizeAdminPhone(validated.data.phoneNumber);
      const { data: result, error: completionError } = await supabase.functions.invoke("admin-complete-invitation", {
        body: { action: "complete", fullName: normalizedName, phoneNumber: normalizedPhone, password: validated.data.password, confirmation: validated.data.confirmation },
      });
      if (completionError || result?.success !== true) throw new Error(result?.error ?? "Your account could not be completed. Reopen the invitation email or ask an administrator for help.");
      const { error: signOutError } = await supabase.auth.signOut();
      setComplete(true);
      if (signOutError) setError("Registration completed, but sign-out did not finish. Continue to Admin Login; if the session remains open, use the Admin Dashboard menu to sign out first.");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Your account could not be completed. Reopen the invitation email or ask an administrator for help.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <section className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
        <Link to="/admin/login" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Admin Portal Login</Link>
        <div className="mt-8 flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-5" /></span><div><p className="text-sm font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Administrator setup</p></div></div>
        <div className="mt-7 space-y-2"><h1 className="text-2xl font-semibold tracking-tight">Administrator registration</h1><p className="text-sm leading-6 text-muted-foreground">Complete your confirmed administrator invitation with your name, mobile number, and password.</p></div>
        {complete ? (
          <div className="mt-6 space-y-4"><p role="status" className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">Registration is complete. Redirecting you to Admin Login…</p>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<Button asChild className="w-full"><Link to="/admin/login" state={{ adminRegistrationComplete: true }}>Continue to Admin Login</Link></Button></div>
        ) : !accessChecked ? (
          <p role="status" className="mt-6 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">Verifying your administrator invitation…</p>
        ) : !inviteReady ? (
          <div className="mt-6 space-y-4"><p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm leading-6">A valid, confirmed administrator invitation was not found for this account. Open the latest invitation email from the same address, or ask an administrator to approve and invite you.</p><div className="grid gap-3 sm:grid-cols-2"><Button asChild variant="outline"><Link to="/admin/access">Admin Access</Link></Button><Button asChild><Link to="/admin/login">Admin Login</Link></Button></div></div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-2"><Label htmlFor="setup-full-name">Full Name</Label><Input id="setup-full-name" autoComplete="name" minLength={2} maxLength={100} required value={fullName} onChange={(event) => setFullName(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="setup-email">Email Address</Label><Input id="setup-email" type="email" autoComplete="email" value={email} readOnly aria-readonly="true" /></div>
            <div className="space-y-2"><Label htmlFor="setup-mobile">Mobile Number</Label><Input id="setup-mobile" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} required value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder="+1 555 123 4567" /></div>
            <div className="space-y-2"><Label htmlFor="setup-password">Create Password</Label><Input id="setup-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="setup-password-confirm">Confirm Password</Label><Input id="setup-password-confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Registering…" : "Register"}</Button>
          </form>
        )}
      </section>
    </main>
  );
}