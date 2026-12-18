import { ArrowLeft, ArrowRight, KeyRound, UserPlus } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";

export default function AdminAccessPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-6 pb-28 text-foreground sm:px-8 sm:py-10 sm:pb-32 lg:pb-10">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl flex-col">
        <header className="flex items-center justify-between gap-3">
          <Button asChild variant="ghost" className="-ml-3 gap-2 text-muted-foreground">
            <Link to="/"><ArrowLeft className="size-4" aria-hidden="true" />Back to Home</Link>
          </Button>
          <ThemeModeToggle />
        </header>

        <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center py-12 sm:py-16">
          <div className="mb-8 space-y-3 sm:mb-10">
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-primary">DigiLearn AI · Admin Portal</p>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Admin Access</h1>
            <p className="max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">Choose whether to register an authorized administrator or sign in to the existing dashboard.</p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <Card className="h-full border-border/70 shadow-sm transition-colors hover:border-primary/40">
              <CardHeader className="space-y-4 p-5 sm:p-7">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><UserPlus className="size-6" aria-hidden="true" /></span>
                <div className="space-y-2"><CardTitle className="text-xl">Admin Register</CardTitle><CardDescription className="leading-6">One-time first-admin setup when available; additional administrators use approved invitations.</CardDescription></div>
              </CardHeader>
              <CardContent className="px-5 pb-5 sm:px-7 sm:pb-7">
                <Button asChild variant="outline" className="h-11 w-full justify-between">
                  <Link to="/admin/register">Admin Register <ArrowRight className="size-4" aria-hidden="true" /></Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="h-full border-border/70 shadow-sm transition-colors hover:border-primary/40">
              <CardHeader className="space-y-4 p-5 sm:p-7">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><KeyRound className="size-6" aria-hidden="true" /></span>
                <div className="space-y-2"><CardTitle className="text-xl">Admin Login</CardTitle><CardDescription className="leading-6">Sign in with an existing administrator account. Access is checked against your assigned role.</CardDescription></div>
              </CardHeader>
              <CardContent className="px-5 pb-5 sm:px-7 sm:pb-7">
                <Button asChild className="h-11 w-full justify-between">
                  <Link to="/admin/login">Admin Login <ArrowRight className="size-4" aria-hidden="true" /></Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </section>
      </div>
    </main>
  );
}