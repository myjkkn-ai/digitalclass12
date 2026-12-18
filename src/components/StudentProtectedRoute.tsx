import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

export function StudentProtectedRoute() {
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const syncUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      setSignedIn(!error && Boolean(data.user));
      setChecking(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user));
      setChecking(false);
    });
    void syncUser();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (checking) return <main className="grid min-h-screen place-items-center bg-background p-6 text-sm text-muted-foreground">Checking your student session…</main>;
  if (!signedIn) return <Navigate to="/student/login" replace state={{ from: location }} />;
  return <Outlet />;
}