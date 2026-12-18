import { ArrowRight, Building2, GraduationCap, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";

export default function EntryPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-6 pb-28 text-foreground sm:px-8 sm:py-10 sm:pb-32 lg:pb-10">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl flex-col">
        <header className="flex items-center justify-between gap-4">
          <Link to="/" aria-label="DigiLearn AI home" className="inline-flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <GraduationCap className="size-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight">DigiLearn <span className="font-normal text-muted-foreground">AI</span></span>
          </Link>
          <div className="flex items-center gap-2"><span className="hidden rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground sm:inline-flex">Digital Class 12</span><ThemeModeToggle /></div>
        </header>

        <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center py-12 sm:py-16">
          <div className="mb-8 max-w-2xl space-y-3 sm:mb-10">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-primary">
              <Sparkles className="size-4" aria-hidden="true" /> Learning portal
            </p>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Welcome to DigiLearn AI</h1>
            <p className="max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">Choose the option that matches how you use the platform.</p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <Card className="h-full border-border/70 shadow-sm transition-colors hover:border-primary/40">
              <CardHeader className="space-y-4 p-5 sm:p-7">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <ShieldCheck className="size-6" aria-hidden="true" />
                </span>
                <div className="space-y-2">
                  <CardTitle className="text-xl">Admin Dashboard</CardTitle>
                  <CardDescription className="text-sm leading-6">Manage students, courses, lessons, feedback, and school learning resources.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 px-5 pb-5 sm:px-7 sm:pb-7">
                <p className="text-sm text-muted-foreground">For authorized administrators only. Student accounts cannot enter the Admin Portal.</p>
                <Button asChild className="h-11 w-full justify-between">
                  <Link to="/admin/access">Admin Dashboard <ArrowRight className="size-4" aria-hidden="true" /></Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="h-full border-border/70 shadow-sm transition-colors hover:border-primary/40">
              <CardHeader className="space-y-4 p-5 sm:p-7">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <GraduationCap className="size-6" aria-hidden="true" />
                </span>
                <div className="space-y-2">
                  <CardTitle className="text-xl">Student Registration</CardTitle>
                  <CardDescription className="text-sm leading-6">Create a student account for learning, courses, assessments, and career tools.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 px-5 pb-5 sm:px-7 sm:pb-7">
                <p className="text-sm text-muted-foreground">Register with email and password, or continue with Google.</p>
                <Button asChild variant="outline" className="h-11 w-full justify-between">
                  <Link to="/student/register">Register as Student <ArrowRight className="size-4" aria-hidden="true" /></Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="h-full border-border/70 shadow-sm transition-colors hover:border-primary/40">
              <CardHeader className="space-y-4 p-5 sm:p-7">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <Building2 className="size-6" aria-hidden="true" />
                </span>
                <div className="space-y-2">
                  <CardTitle className="text-xl">Recruiter Portal</CardTitle>
                  <CardDescription className="text-sm leading-6">Manage a verified company profile, submit job listings, and review applicants.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 px-5 pb-5 sm:px-7 sm:pb-7">
                <p className="text-sm text-muted-foreground">Recruiter accounts and jobs require administrator approval before access or publication.</p>
                <Button asChild variant="outline" className="h-11 w-full justify-between">
                  <Link to="/recruiter/access">Recruiter Portal <ArrowRight className="size-4" aria-hidden="true" /></Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          <p className="mt-6 text-center text-xs leading-5 text-muted-foreground">Student and recruiter registration never grants administrator access.</p>
        </section>
      </div>
    </main>
  );
}