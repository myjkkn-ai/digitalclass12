import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { firstAdminRegistrationSchema, normalizeAdminPhone } from "./admin-registration-validation";

type SetupStatus = {
  available: boolean;
  hasAdministrator: boolean;
  bootstrapClaimed: boolean;
  bootstrapReserved: boolean;
  setupCodeConfigured: boolean;
};

export default function AdminRegistrationPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);

  const loadStatus = useCallback(async () => {
    setChecking(true);
    setError("");
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (session) {
        const { data: invitation, error: invitationError } = await supabase.functions.invoke("admin-complete-invitation", { body: { action: "status" } });
        if (!invitationError && invitation?.valid === true) {
          navigate("/admin/complete-setup", { replace: true });
          return;
        }
        if (!invitationError && invitation?.completed === true) {
          navigate("/admin/dashboard", { replace: true });
          return;
        }
      }
      const { data, error: statusError } = await supabase.functions.invoke("admin-first-setup", { body: { action: "status" } });
      if (statusError || !data || typeof data.available !== "boolean") {
        setStatus(null);
        setError("We couldn’t check first-administrator setup. Please try again.");
      } else {
        setStatus(data as SetupStatus);
      }
    } catch {
      setStatus(null);
      setError("We couldn’t check first-administrator setup. Please try again.");
    } finally {
      setChecking(false);
    }
  }, [navigate]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user && (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) {
        queueMicrotask(() => void loadStatus());
      }
    });
    void loadStatus();
    return () => subscription.unsubscribe();
  }, [loadStatus]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !status?.available) return;
    const validated = firstAdminRegistrationSchema.safeParse({ fullName, email, phoneNumber, password, confirmation, setupCode });
    if (!validated.success) {
      setError(validated.error.issues[0]?.message ?? "Check the information entered and try again.");
      return;
    }

    setBusy(true);
    setError("");
    const normalizedPhone = normalizeAdminPhone(validated.data.phoneNumber);
    try {
      const { data: registration, error: registrationError } = await supabase.functions.invoke("admin-first-setup", {
        body: {
          action: "register",
          setupCode: validated.data.setupCode,
          email: validated.data.email,
          fullName: validated.data.fullName,
          phoneNumber: normalizedPhone,
          password: validated.data.password,
          confirmation: validated.data.confirmation,
        },
      });
      if (registrationError || !registration?.success) {
        setError(registration?.error ?? "First-admin setup could not be completed. Check the code and try again.");
        if (registration?.statusChanged) await loadStatus();
        return;
      }

      setPassword("");
      setConfirmation("");
      setSetupCode("");
      setCreated(true);
      const { data: signedIn, error: signInError } = await supabase.auth.signInWithPassword({
        email: validated.data.email,
        password: validated.data.password,
      });
      if (signInError || !signedIn.user) {
        setError("Your administrator account was created. Sign in from Admin Login to continue.");
        return;
      }

      const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", { _user_id: signedIn.user.id, _role: "admin" });
      if (roleError || isAdmin !== true) {
        await supabase.auth.signOut();
        setError("The account was created, but administrator access could not be verified. Use Admin Login or contact the project owner.");
        return;
      }

      navigate("/admin/dashboard", { replace: true });
    } catch {
      setError("First-admin setup could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const registrationLocked = Boolean(status?.hasAdministrator || status?.bootstrapClaimed);
  const setupReserved = Boolean(status?.bootstrapReserved && !registrationLocked);

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-8 text-foreground">
      <section className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
        <Link to="/admin/access" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" aria-hidden="true" /> Back to Admin Access</Link>
        <div className="mt-8 flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-5" aria-hidden="true" /></span><div><p className="text-sm font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Admin Portal</p></div></div>
        <div className="mt-7 space-y-2"><h1 className="text-2xl font-semibold tracking-tight">Admin Register</h1><p className="text-sm leading-6 text-muted-foreground">First-admin setup is available once, only before an administrator exists.</p></div>

        {checking ? (
          <p role="status" className="mt-6 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">Checking first-admin setup…</p>
        ) : status?.available ? (
          created ? (
            <div className="mt-6 space-y-4"><p role="status" className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">First administrator registration is complete. Opening the Admin Dashboard…</p>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm leading-6">Use the one-time setup code provided to the project owner. This setup closes after the first administrator is created.</div>
              <div className="space-y-2"><Label htmlFor="first-admin-name">Full Name</Label><Input id="first-admin-name" autoComplete="name" minLength={2} maxLength={100} required value={fullName} onChange={(event) => setFullName(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="first-admin-email">Email Address</Label><Input id="first-admin-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="first-admin-mobile">Mobile Number</Label><Input id="first-admin-mobile" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} required value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder="+1 555 123 4567" /></div>
              <div className="space-y-2"><Label htmlFor="first-admin-password">Create Password</Label><Input id="first-admin-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="first-admin-confirm">Confirm Password</Label><Input id="first-admin-confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="first-admin-code">One-time setup code</Label><div className="relative"><Input className="pr-10" id="first-admin-code" type="password" autoComplete="off" maxLength={256} required value={setupCode} onChange={(event) => setSetupCode(event.target.value)} /><KeyRound className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /></div></div>
              {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Creating first administrator…" : "Create First Admin"}</Button>
            </form>
          )
        ) : (
          <div className="mt-6 space-y-4">
            <p role="status" className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm leading-6">
              {registrationLocked
                ? "First administrator setup has already been claimed for this project. Additional administrators can register only after an existing administrator approves your email and sends a secure invitation."
                : setupReserved
                  ? "First administrator setup is already in progress. Only the reserved account can complete it."
                  : !status?.setupCodeConfigured
                    ? "First-admin setup is not configured yet. The project owner must add ADMIN_FIRST_SETUP_CODE in Project Settings → Secrets before this form can be used."
                    : "First-admin setup is not available right now. Ask the project owner or an existing administrator for help."}
            </p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="grid gap-3 sm:grid-cols-2"><Button asChild variant="outline"><Link to="/admin/access">Admin Access</Link></Button><Button asChild><Link to="/admin/login">Admin Login</Link></Button></div>
            {!status && <Button type="button" variant="ghost" className="w-full" onClick={() => void loadStatus()}>Check again</Button>}
          </div>
        )}
      </section>
    </main>
  );
}