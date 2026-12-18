import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, BriefcaseBusiness, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { supabase } from "@/integrations/supabase/client";
import { recruiterRegistrationSchema, type RecruiterRegistrationValues } from "./validation";

const empty: RecruiterRegistrationValues = {
  recruiterName: "", email: "", phoneNumber: "", companyName: "", companyWebsite: "",
  companyDescription: "", companyLocation: "", password: "", confirmPassword: "",
};

export default function RecruiterRegisterPage() {
  const navigate = useNavigate();
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const setField = (key: keyof RecruiterRegistrationValues, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    const parsed = recruiterRegistrationSchema.safeParse(values);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${window.location.origin}/recruiter/login?confirmed=1`,
          data: {
            account_type: "recruiter",
            display_name: parsed.data.recruiterName,
            phone_number: parsed.data.phoneNumber,
            company_name: parsed.data.companyName,
            company_website: parsed.data.companyWebsite || null,
            company_description: parsed.data.companyDescription,
            company_location: parsed.data.companyLocation,
          },
        },
      });
      if (signUpError) {
        setError(signUpError.message.toLowerCase().includes("already")
          ? "An account already exists for this email. Use Recruiter Login or contact an administrator."
          : "We couldn’t start recruiter registration. Check the details and try again.");
        return;
      }
      setValues((current) => ({ ...current, password: "", confirmPassword: "" }));
      if (data.session) {
        navigate("/recruiter/pending", { replace: true });
      } else {
        setNotice("Check your work email and confirm the address. Then sign in to upload the company verification document and check your review status.");
      }
    } catch {
      setError("We couldn’t start recruiter registration. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const fieldError = (key: string) => errors[key];
  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:py-12">
      <div className="mx-auto max-w-4xl">
        <div className="flex justify-end"><ThemeModeToggle /></div>
        <Link to="/recruiter/access" className="text-sm text-muted-foreground underline">Back to Recruiter access</Link>
        <Card className="mt-5 border-border/70 shadow-sm">
          <CardHeader>
            <p className="text-sm font-semibold uppercase tracking-[.16em] text-primary">Recruiter registration</p>
            <CardTitle className="text-2xl sm:text-3xl">Create a company recruiter account</CardTitle>
            <CardDescription>Your password is stored by the sign-in service. New accounts remain pending until company verification is reviewed.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(event) => void submit(event)} className="space-y-5" noValidate>
              <section className="grid gap-4 sm:grid-cols-2" aria-label="Recruiter account details">
                <div className="space-y-2"><Label htmlFor="recruiter-name">Recruiter name</Label><div className="relative"><UserRound className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input id="recruiter-name" className="pl-10" autoComplete="name" maxLength={100} value={values.recruiterName} onChange={(event) => setField("recruiterName", event.target.value)} aria-invalid={!!fieldError("recruiterName")} required />{fieldError("recruiterName") && <p className="text-sm text-destructive">{fieldError("recruiterName")}</p>}</div></div>
                <div className="space-y-2"><Label htmlFor="recruiter-email">Official email address</Label><div className="relative"><Mail className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input id="recruiter-email" className="pl-10" type="email" autoComplete="email" maxLength={254} value={values.email} onChange={(event) => setField("email", event.target.value)} aria-invalid={!!fieldError("email")} required />{fieldError("email") && <p className="text-sm text-destructive">{fieldError("email")}</p>}</div></div>
                <div className="space-y-2"><Label htmlFor="recruiter-phone">Mobile number</Label><Input id="recruiter-phone" type="tel" autoComplete="tel" maxLength={40} value={values.phoneNumber} onChange={(event) => setField("phoneNumber", event.target.value)} aria-invalid={!!fieldError("phoneNumber")} required />{fieldError("phoneNumber") && <p className="text-sm text-destructive">{fieldError("phoneNumber")}</p>}</div>
                <div className="space-y-2"><Label htmlFor="recruiter-company">Company name</Label><div className="relative"><Building2 className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input id="recruiter-company" className="pl-10" maxLength={200} value={values.companyName} onChange={(event) => setField("companyName", event.target.value)} aria-invalid={!!fieldError("companyName")} required />{fieldError("companyName") && <p className="text-sm text-destructive">{fieldError("companyName")}</p>}</div></div>
                <div className="space-y-2"><Label htmlFor="recruiter-website">Company website (optional)</Label><Input id="recruiter-website" type="url" placeholder="https://example.com" maxLength={2048} value={values.companyWebsite} onChange={(event) => setField("companyWebsite", event.target.value)} aria-invalid={!!fieldError("companyWebsite")} />{fieldError("companyWebsite") && <p className="text-sm text-destructive">{fieldError("companyWebsite")}</p>}</div>
                <div className="space-y-2"><Label htmlFor="recruiter-location">Company location</Label><Input id="recruiter-location" maxLength={200} placeholder="City, country" value={values.companyLocation} onChange={(event) => setField("companyLocation", event.target.value)} aria-invalid={!!fieldError("companyLocation")} />{fieldError("companyLocation") && <p className="text-sm text-destructive">{fieldError("companyLocation")}</p>}</div>
                <div className="space-y-2 sm:col-span-2"><Label htmlFor="recruiter-description">Company details</Label><Textarea id="recruiter-description" rows={3} maxLength={2000} value={values.companyDescription} onChange={(event) => setField("companyDescription", event.target.value)} placeholder="Briefly describe the organization and its hiring activity." aria-invalid={!!fieldError("companyDescription")} />{fieldError("companyDescription") && <p className="text-sm text-destructive">{fieldError("companyDescription")}</p>}</div>
              </section>
              <section className="grid gap-4 sm:grid-cols-2" aria-label="Create password">
                <div className="space-y-2"><Label htmlFor="recruiter-password">Create password</Label><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input id="recruiter-password" className="pl-10" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={values.password} onChange={(event) => setField("password", event.target.value)} aria-invalid={!!fieldError("password")} required /></div>{fieldError("password") && <p className="text-sm text-destructive">{fieldError("password")}</p>}</div>
                <div className="space-y-2"><Label htmlFor="recruiter-confirm-password">Confirm password</Label><Input id="recruiter-confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={values.confirmPassword} onChange={(event) => setField("confirmPassword", event.target.value)} aria-invalid={!!fieldError("confirmPassword")} required />{fieldError("confirmPassword") && <p className="text-sm text-destructive">{fieldError("confirmPassword")}</p>}</div>
              </section>
              {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
              {notice && <p role="status" className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">{notice}</p>}
              <Button type="submit" className="w-full sm:w-auto" disabled={busy}>{busy ? "Creating account…" : "Create Recruiter Account"}</Button>
            </form>
            <p className="mt-5 text-sm text-muted-foreground">Already registered? <Link to="/recruiter/login" className="font-medium text-primary underline">Recruiter Login</Link></p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}