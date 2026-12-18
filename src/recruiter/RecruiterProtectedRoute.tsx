import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { recruiterLoginDestination } from "./access";

type AccessState = "checking" | "approved" | "pending" | "signed-out" | "unregistered" | "inactive";

export function RecruiterProtectedRoute() {
  const [state, setState] = useState<AccessState>("checking");

  useEffect(() => {
    let active = true;
    const verify = async () => {
      const { data: identity, error: identityError } = await supabase.auth.getUser();
      if (!active) return;
      if (identityError || !identity.user) {
        setState("signed-out");
        return;
      }
      const [activeResult, roleResult, accountResult] = await Promise.all([
        supabase.rpc("is_current_user_active"),
        supabase.rpc("has_role", { _user_id: identity.user.id, _role: "recruiter" }),
        supabase.from("recruiter_accounts").select("status").eq("id", identity.user.id).maybeSingle(),
      ]);
      if (!active) return;
      if (activeResult.error || accountResult.error || roleResult.error || !accountResult.data) {
        setState("unregistered");
        return;
      }
      const destination = recruiterLoginDestination(
        accountResult.data.status as "pending" | "approved" | "rejected" | "suspended",
        roleResult.data === true,
        activeResult.data === true,
      );
      setState(destination === "/recruiter/dashboard" ? "approved" : destination === "/recruiter/pending" ? "pending" : "inactive");
    };
    void verify();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) setState("signed-out");
      else queueMicrotask(() => { if (active) void verify(); });
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  if (state === "checking") return <main className="grid min-h-screen place-items-center bg-background p-6 text-sm text-muted-foreground">Checking recruiter access…</main>;
  if (state === "signed-out") return <Navigate to="/recruiter/login" replace />;
  if (state === "inactive") return <Navigate to="/recruiter/access" replace />;
  if (state === "pending") return <Navigate to="/recruiter/pending" replace />;
  if (state === "unregistered") return <Navigate to="/recruiter/access" replace />;
  return <Outlet />;
}