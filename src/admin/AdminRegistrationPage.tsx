import { Link } from "react-router-dom";
import { ArrowLeft, MailCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminRegistrationPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-6 pb-28 text-foreground sm:px-8 sm:py-10 sm:pb-32 lg:pb-10">
      <div className="mx-auto max-w-3xl">
        <Button asChild variant="ghost" className="-ml-3 gap-2 text-muted-foreground"><Link to="/admin/access"><ArrowLeft className="size-4" aria-hidden="true" />Back to Admin Access</Link></Button>
        <Card className="mx-auto mt-8 w-full max-w-xl border-border/70 shadow-sm">
          <CardHeader className="space-y-3 p-5 sm:p-8">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-5" aria-hidden="true" /></span>
            <div className="space-y-2"><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">Admin Portal</p><CardTitle className="text-2xl sm:text-3xl">Admin Register</CardTitle><CardDescription>Administrator registration is invitation-only.</CardDescription></div>
          </CardHeader>
          <CardContent className="space-y-5 px-5 pb-6 sm:px-8 sm:pb-8">
            <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary"><MailCheck className="size-5" aria-hidden="true" /></div>
            <p className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm leading-6" role="note">Ask an existing administrator to approve your email and send you a secure invitation. Open that email to choose your password; administrator access starts only after the invited email is confirmed.</p>
            <Button asChild className="w-full"><Link to="/admin/login">Go to Admin Login</Link></Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}