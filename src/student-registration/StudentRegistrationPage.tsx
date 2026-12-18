import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Cake, Eye, EyeOff, GraduationCap, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { studentAgeSchema, studentRegistrationSchema } from "./validation";
import { googleProfileUpdatesForMissingFields } from "./google-profile";

type GoogleProfile = { id: string; displayName: string; email: string };

export default function StudentRegistrationPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const googleCallback = searchParams.get("google") === "1";
  const googleOAuthError = searchParams.get("error") || searchParams.get("error_description");
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingGoogle, setCheckingGoogle] = useState(false);
  const [googleProfile, setGoogleProfile] = useState<GoogleProfile | null>(null);
  const [googleAge, setGoogleAge] = useState("");

  useEffect(() => {
    if (!googleCallback) return;
    if (googleOAuthError) {
      setError("Google sign-in was cancelled or could not be completed. Try again or use email and password.");
      setSearchParams({}, { replace: true });
      return;
    }
    let active = true;
    const finishGoogleSignIn = async () => {
      setCheckingGoogle(true);
      setError("");
      try {
        const { data: identity, error: identityError } = await supabase.auth.getUser();
        if (identityError || !identity.user) throw new Error("Google sign-in didn’t finish. Please try again.");
        const { data: profile, error: profileError } = await supabase.from("profiles").select("age,display_name,avatar_url").eq("id", identity.user.id).maybeSingle();
        if (profileError || !profile) throw new Error("Your student profile could not be loaded. Please try again.");
        const metadata = identity.user.user_metadata ?? {};
        const profileUpdates = googleProfileUpdatesForMissingFields(profile, metadata);
        if (Object.keys(profileUpdates).length) {
          const { error: updateError } = await supabase.from("profiles").update(profileUpdates).eq("id", identity.user.id);
          if (updateError) throw new Error("Your Google profile details could not be saved. Please try again.");
        }
        if (!active) return;
        setSearchParams({}, { replace: true });
        if (profile.age !== null) {
          navigate("/student", { replace: true });
          return;
        }
        setGoogleProfile({ id: identity.user.id, displayName: profileUpdates.display_name ?? profile.display_name, email: identity.user.email ?? "" });
      } catch (caught) {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : "Google sign-in didn’t finish. Please try again.");
        setSearchParams({}, { replace: true });
      } finally {
        if (active) setCheckingGoogle(false);
      }
    };
    void finishGoogleSignIn();
    return () => { active = false; };
  }, [googleCallback, googleOAuthError, navigate, setSearchParams]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    const parsed = studentRegistrationSchema.safeParse({ fullName, age: Number(age), email, password, confirmPassword });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    setBusy(true);
    try {
      const { data, error: signupError } = await supabase.auth.signUp({
        email: parsed.data.email.toLowerCase(),
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${window.location.origin}/student/profile`,
          data: { display_name: parsed.data.fullName, age: String(parsed.data.age) },
        },
      });
      if (signupError) {
        setError("We couldn’t create an account with these details. If you already have an account, sign in instead or try again later.");
        return;
      }
      setPassword("");
      setConfirmPassword("");
      if (data.session) {
          navigate("/student/profile", { replace: true });
      } else {
        setNotice("If registration can proceed, confirmation instructions are on the way. Check your inbox to verify your email; the link will take you to Student Learning.");
      }
    } catch {
      setError("We couldn’t create your account right now. Please try again later.");
    } finally {
      setBusy(false);
    }
  };

  const continueWithGoogle = async () => {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/student/register?google=1` });
      if (result.error) {
        setError("Google sign-in isn’t available right now. Please try again or use email and password.");
        return;
      }
      if (result.redirected) return;
      navigate("/student/register?google=1", { replace: true });
    } catch {
      setError("Google sign-in didn’t finish. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const completeGoogleProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !googleProfile) return;
    const parsedAge = studentAgeSchema.safeParse(Number(googleAge));
    if (!parsedAge.success) {
      setFieldErrors({ age: parsedAge.error.issues[0]?.message ?? "Enter an age from 5 to 120." });
      return;
    }
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      const { data: identity, error: identityError } = await supabase.auth.getUser();
      if (identityError || identity.user?.id !== googleProfile.id) throw new Error("Your sign-in has expired. Please continue with Google again.");
      const { data: updatedProfile, error: updateError } = await supabase.from("profiles").update({ age: parsedAge.data }).eq("id", identity.user.id).select("id").maybeSingle();
      if (updateError || !updatedProfile) throw new Error("Your age could not be saved. Please try again.");
      navigate("/student", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your profile could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const errorFor = (field: string) => fieldErrors[field];

  return (
    <main className="min-h-screen bg-background px-4 py-4 pb-28 text-foreground sm:px-6 sm:py-12 sm:pb-28">
      <ThemeModeToggle className="fixed right-4 top-4 z-50" />
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-5xl items-center gap-8 lg:grid-cols-[.9fr_1.1fr]">
        <section className="hidden space-y-7 lg:block">
          <Link to="/admin/login" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"><ArrowLeft className="size-4" /> Admin Portal</Link>
          <div className="grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm"><GraduationCap className="size-7" /></div>
          <div className="space-y-3"><p className="text-sm font-semibold uppercase tracking-[.18em] text-primary">DigiLearn AI</p><h1 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">Your next learning chapter starts here.</h1><p className="max-w-md leading-7 text-muted-foreground">Create a student account to explore courses, lessons, and learning support in one place.</p></div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className="size-4 text-primary" /> Student access stays separate from administrator permissions.</p>
        </section>

        <Card className="mx-auto w-full max-w-xl border-border/70 shadow-lg shadow-primary/[.04]">
          <CardHeader className="space-y-2 p-4 sm:p-8">
            <Link to="/admin/login" className="mb-2 inline-flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground lg:hidden"><ArrowLeft className="size-4" /> Admin Portal</Link>
            <p className="text-sm font-medium uppercase tracking-[.16em] text-primary">Student Registration</p>
            <CardTitle className="text-2xl sm:text-3xl">{googleProfile ? "Complete your student profile" : "Create your account"}</CardTitle>
            <CardDescription>{googleProfile ? `Welcome, ${googleProfile.displayName}. Signed in as ${googleProfile.email}. Add your age to finish setting up your student profile.` : "Join DigiLearn AI and continue to your Student Learning Dashboard."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 px-4 pb-5 sm:space-y-5 sm:px-8 sm:pb-8">
            {checkingGoogle ? <div className="grid min-h-40 place-items-center text-sm text-muted-foreground">Finishing secure Google sign-in…</div> : googleProfile ? (
              <form onSubmit={(event) => void completeGoogleProfile(event)} className="space-y-4">
                <div className="space-y-2"><Label htmlFor="google-student-age">Age</Label><div className="relative"><Cake className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="google-student-age" className="pl-10" type="number" min={5} max={120} step={1} inputMode="numeric" required value={googleAge} aria-invalid={!!errorFor("age")} aria-describedby={errorFor("age") ? "google-age-error" : undefined} onChange={(event) => { setGoogleAge(event.target.value); setFieldErrors({}); }} placeholder="Your age" /></div>{errorFor("age") && <p id="google-age-error" className="text-sm text-destructive">{errorFor("age")}</p>}</div>
                {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving profile…" : "Complete Registration"}</Button>
              </form>
            ) : (
              <>
                <form onSubmit={(event) => void submit(event)} className="space-y-2 sm:space-y-4" noValidate>
                  <div className="grid gap-2 sm:grid-cols-2 sm:gap-4">
                    <div className="space-y-2"><Label htmlFor="student-register-name">Full Name</Label><div className="relative"><UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="student-register-name" className="pl-10" autoComplete="name" required maxLength={100} value={fullName} aria-invalid={!!errorFor("fullName")} aria-describedby={errorFor("fullName") ? "student-name-error" : undefined} onChange={(event) => { setFullName(event.target.value); setFieldErrors({}); }} placeholder="Your full name" /></div>{errorFor("fullName") && <p id="student-name-error" className="text-sm text-destructive">{errorFor("fullName")}</p>}</div>
                    <div className="space-y-2"><Label htmlFor="student-register-age">Age</Label><div className="relative"><Cake className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="student-register-age" className="pl-10" type="number" min={5} max={120} step={1} inputMode="numeric" required value={age} aria-invalid={!!errorFor("age")} aria-describedby={errorFor("age") ? "student-age-error" : undefined} onChange={(event) => { setAge(event.target.value); setFieldErrors({}); }} placeholder="Your age" /></div>{errorFor("age") && <p id="student-age-error" className="text-sm text-destructive">{errorFor("age")}</p>}</div>
                  </div>
                  <div className="space-y-2"><Label htmlFor="student-register-email">Email ID</Label><div className="relative"><Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="student-register-email" className="pl-10" type="email" autoComplete="email" required maxLength={254} value={email} aria-invalid={!!errorFor("email")} aria-describedby={errorFor("email") ? "student-email-error" : undefined} onChange={(event) => { setEmail(event.target.value); setFieldErrors({}); }} placeholder="you@example.com" /></div>{errorFor("email") && <p id="student-email-error" className="text-sm text-destructive">{errorFor("email")}</p>}</div>
                  <div className="space-y-2"><Label htmlFor="student-register-password">Password</Label><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="student-register-password" className="px-10" type={showPassword ? "text" : "password"} autoComplete="new-password" required maxLength={128} value={password} aria-invalid={!!errorFor("password")} aria-describedby={errorFor("password") ? "student-password-error" : undefined} onChange={(event) => { setPassword(event.target.value); setFieldErrors({}); }} placeholder="At least 8 characters" /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center text-muted-foreground hover:text-foreground" onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div>{errorFor("password") && <p id="student-password-error" className="text-sm text-destructive">{errorFor("password")}</p>}</div>
                  <div className="space-y-2"><Label htmlFor="student-register-confirm-password">Confirm Password</Label><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="student-register-confirm-password" className="px-10" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" required maxLength={128} value={confirmPassword} aria-invalid={!!errorFor("confirmPassword")} aria-describedby={errorFor("confirmPassword") ? "student-confirm-password-error" : undefined} onChange={(event) => { setConfirmPassword(event.target.value); setFieldErrors({}); }} placeholder="Enter your password again" /><button type="button" aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center text-muted-foreground hover:text-foreground" onClick={() => setShowConfirmPassword((visible) => !visible)}>{showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div>{errorFor("confirmPassword") && <p id="student-confirm-password-error" className="text-sm text-destructive">{errorFor("confirmPassword")}</p>}</div>
                  {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
                  {notice && <div role="status" className="space-y-3 rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm"><p>{notice}</p><Button asChild type="button" variant="outline" size="sm"><Link to="/student/profile">Complete Career Profile</Link></Button></div>}
                  <Button type="submit" className="w-full" disabled={busy}>{busy ? "Creating account…" : "Create Account"}</Button>
                </form>

                <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><span>or</span><span className="h-px flex-1 bg-border" /></div>
                <GoogleSignInButton disabled={busy} loading={busy} onClick={() => void continueWithGoogle()} />
                <p className="text-center text-sm text-muted-foreground">Already have an account? <Link to="/student/login" className="font-medium text-primary underline-offset-4 hover:underline">Sign in</Link></p>
              </>
            )}
            {error && checkingGoogle && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}