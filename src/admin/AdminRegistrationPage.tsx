import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

const adminRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100, "Your name must be 100 characters or fewer."),
  email: z.string().trim().email("Enter a valid email address.").max(254, "Email address is too long."),
  password: z.string().min(8, "Use at least 8 characters.").max(128, "Use 128 characters or fewer."),
  confirmPassword: z.string().min(1, "Confirm your password."),
}).refine((value) => value.password === value.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match.",
});

export default function AdminRegistrationPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const verifiedReturn = searchParams.get("verified") === "1";
  const [values, setValues] = useState({ fullName: "", email: "", password: "", confirmPassword: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(verifiedReturn);
  const [verificationError, setVerificationError] = useState("");

  useEffect(() => {
    if (!verifiedReturn) return;
    let active = true;
    const verifyConfirmedAdmin = async () => {
      try {
        const { data: identity, error: identityError } = await supabase.auth.getUser();
        if (identityError || !identity.user) throw new Error("Your verified session was not found. Please sign in again.");
        const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", { _user_id: identity.user.id, _role: "admin" });
        if (roleError || isAdmin !== true) throw new Error("This email does not have an active administrator approval.");
        await supabase.auth.signOut();
        if (active) navigate("/admin/login", { replace: true, state: { adminRegistrationComplete: true } });
      } catch (error) {
        if (active) setVerificationError(error instanceof Error ? error.message : "Administrator access could not be verified.");
      } finally {
        if (active) setCheckingVerification(false);
      }
    };
    void verifyConfirmedAdmin();
    return () => { active = false; };
  }, [navigate, verifiedReturn]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice("");
    setServerError("");
    const result = adminRegistrationSchema.safeParse(values);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const { error } = await supabase.functions.invoke("admin-register", { body: result.data });
      if (error) throw error;
      setNotice("If this email is approved, a verification email has been sent. Confirm it before signing in; your administrator role is assigned only after confirmation.");
    } catch {
      setServerError("Registration could not be started. If this email is approved, try again or ask an administrator to check the approval list.");
    } finally {
      setBusy(false);
    }
  };

  const update = (field: keyof typeof values, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
    setNotice("");
  };

  return (
    <main className="min-h-screen bg-background px-4 py-6 pb-28 text-foreground sm:px-8 sm:py-10 sm:pb-32 lg:pb-10">
      <div className="mx-auto max-w-3xl">
        <Button asChild variant="ghost" className="-ml-3 gap-2 text-muted-foreground"><Link to="/admin/access"><ArrowLeft className="size-4" aria-hidden="true" />Back to Admin Access</Link></Button>
        <Card className="mx-auto mt-8 w-full max-w-xl border-border/70 shadow-sm">
          <CardHeader className="space-y-3 p-5 sm:p-8">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-5" aria-hidden="true" /></span>
            <div className="space-y-2"><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">Admin Portal</p><CardTitle className="text-2xl sm:text-3xl">Admin Register</CardTitle><CardDescription>Administrator accounts require approval before they can be created.</CardDescription></div>
          </CardHeader>
          <CardContent className="space-y-5 px-5 pb-6 sm:px-8 sm:pb-8">
            {verifiedReturn ? checkingVerification ? <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">Checking the confirmed email and administrator approval…</p> : verificationError ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{verificationError}</p> : null : <>
              <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm leading-6" role="note">Only addresses approved by an existing administrator can register. Administrator access is granted after the matching email is confirmed.</div>
              <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
                <div className="space-y-2"><Label htmlFor="admin-register-name">Full Name</Label><Input id="admin-register-name" autoComplete="name" required maxLength={100} value={values.fullName} aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? "admin-register-name-error" : undefined} onChange={(event) => update("fullName", event.target.value)} />{errors.fullName && <p id="admin-register-name-error" className="text-sm text-destructive">{errors.fullName}</p>}</div>
                <div className="space-y-2"><Label htmlFor="admin-register-email">Email ID</Label><Input id="admin-register-email" type="email" autoComplete="email" required maxLength={254} value={values.email} aria-invalid={!!errors.email} aria-describedby={errors.email ? "admin-register-email-error" : undefined} onChange={(event) => update("email", event.target.value)} />{errors.email && <p id="admin-register-email-error" className="text-sm text-destructive">{errors.email}</p>}</div>
                <div className="space-y-2"><Label htmlFor="admin-register-password">Password</Label><Input id="admin-register-password" type="password" autoComplete="new-password" required maxLength={128} value={values.password} aria-invalid={!!errors.password} aria-describedby={errors.password ? "admin-register-password-error" : undefined} onChange={(event) => update("password", event.target.value)} />{errors.password && <p id="admin-register-password-error" className="text-sm text-destructive">{errors.password}</p>}</div>
                <div className="space-y-2"><Label htmlFor="admin-register-confirm-password">Confirm Password</Label><Input id="admin-register-confirm-password" type="password" autoComplete="new-password" required maxLength={128} value={values.confirmPassword} aria-invalid={!!errors.confirmPassword} aria-describedby={errors.confirmPassword ? "admin-register-confirm-password-error" : undefined} onChange={(event) => update("confirmPassword", event.target.value)} />{errors.confirmPassword && <p id="admin-register-confirm-password-error" className="text-sm text-destructive">{errors.confirmPassword}</p>}</div>
                {serverError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{serverError}</p>}
                {notice && <div role="status" className="space-y-3 rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm"><p>{notice}</p><Button asChild variant="outline" size="sm"><Link to="/admin/login">Go to Admin Login</Link></Button></div>}
                <Button type="submit" disabled={busy} className="w-full">{busy ? "Submitting…" : "Submit Registration"}</Button>
              </form>
            </>}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}