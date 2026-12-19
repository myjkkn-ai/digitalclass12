import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { canEnterStudentPortal } from "@/lib/account-access";

export function StudentProtectedRoute() {
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const [accessError, setAccessError] = useState(false);

  useEffect(() => {
    let active = true;
    const syncUser = async () => {
      setChecking(true);
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !data.user) {
        setSignedIn(false);
        setRedirectTo(null);
        setAccessError(false);
        setChecking(false);
        return;
      }
      const [adminResult, recruiterResult, recruiterAccountResult, activeResult] = await Promise.all([
        supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" }),
        supabase.rpc("has_role", { _user_id: data.user.id, _role: "recruiter" }),
        supabase.from("recruiter_accounts").select("status").eq("id", data.user.id).maybeSingle(),
        supabase.rpc("is_current_user_active"),
      ]);
      if (!active) return;
      if (adminResult.error || recruiterResult.error || recruiterAccountResult.error || activeResult.error) {
        setSignedIn(false);
        setAccessError(true);
        setChecking(false);
        return;
      }
      if (!canEnterStudentPortal(activeResult.data)) {
        setSignedIn(false);
        setRedirectTo(null);
        setAccessError(false);
        setChecking(false);
        return;
      }
      setAccessError(false);
      setSignedIn(true);
      if (adminResult.data === true) setRedirectTo("/admin/dashboard");
      else if (recruiterAccountResult.data) setRedirectTo(recruiterAccountResult.data.status === "approved" && recruiterResult.data === true ? "/recruiter/dashboard" : "/recruiter/pending");
      else if (recruiterResult.data === true) setRedirectTo("/recruiter/access");
      else setRedirectTo(null);
      setChecking(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setSignedIn(false);
        setRedirectTo(null);
        setAccessError(false);
        setChecking(false);
      } else queueMicrotask(() => { if (active) void syncUser(); });
    });
    void syncUser();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (checking) return <main className="grid min-h-screen place-items-center bg-background p-6 text-sm text-muted-foreground">Checking your student session…</main>;
  if (accessError) return <main className="mx-auto max-w-xl p-6"><p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your account type could not be verified. <Link to="/student/login" className="font-medium underline">Return to Student Login</Link> and try again.</p></main>;
  if (!signedIn) return <Navigate to="/student/login" replace state={{ from: location }} />;
  if (redirectTo) return <Navigate to={redirectTo} replace />;
  return <Outlet />;
}