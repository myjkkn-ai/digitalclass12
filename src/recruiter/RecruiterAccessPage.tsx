import { Building2, BriefcaseBusiness, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";

export default function RecruiterAccessPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-3xl space-y-6">
        <div className="flex items-center justify-between"><Link to="/" className="inline-flex items-center gap-3 font-semibold"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Building2 className="size-5" /></span>DigiLearn AI <span className="font-normal text-muted-foreground">/ Recruiter</span></Link><ThemeModeToggle /></div>
        <Card className="border-border/70 shadow-sm">
          <CardHeader className="space-y-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-6" /></span>
            <CardTitle className="text-2xl">Recruiter access</CardTitle>
            <CardDescription>Apply to manage your company profile and jobs. Every recruiter account and job posting is reviewed by an administrator before it becomes active.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Button asChild className="min-h-11"><Link to="/recruiter/login">Recruiter Login</Link></Button>
            <Button asChild variant="outline" className="min-h-11"><Link to="/recruiter/register">Register as Recruiter</Link></Button>
            <div className="flex items-start gap-3 rounded-xl border bg-muted/30 p-4 text-sm text-muted-foreground sm:col-span-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /><p>New recruiter accounts stay pending until the work email is confirmed and an administrator reviews the company verification document.</p></div>
          </CardContent>
        </Card>
        <p className="text-center text-sm text-muted-foreground"><Link to="/student/login" className="font-medium text-primary underline">Student Login</Link> · <Link to="/admin/access" className="font-medium text-primary underline">Admin Portal</Link></p>
      </div>
    </main>
  );
}