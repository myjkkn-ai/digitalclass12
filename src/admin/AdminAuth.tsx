import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

interface AdminAuthValue {
  user: { id: string; email?: string } | null;
  role: "admin" | "moderator" | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminAuthValue["user"]>(null);
  const [role, setRole] = useState<AdminAuthValue["role"]>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      setUser(null);
      setRole(null);
      setLoading(false);
      return;
    }
    setUser({ id: data.user.id, email: data.user.email });
    const { data: adminRole, error: adminError } = await supabase.rpc("has_role", {
      _user_id: data.user.id,
      _role: "admin",
    });
    if (!adminError && adminRole === true) setRole("admin");
    else {
      const { data: moderatorRole, error: moderatorError } = await supabase.rpc("has_role", {
        _user_id: data.user.id,
        _role: "moderator",
      });
      setRole(!moderatorError && moderatorRole === true ? "moderator" : null);
    }
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    const sync = async () => {
      setLoading(true);
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !data.user) {
        setUser(null);
        setRole(null);
        setLoading(false);
        return;
      }
      setUser({ id: data.user.id, email: data.user.email });
      const { data: adminRole, error: adminError } = await supabase.rpc("has_role", {
        _user_id: data.user.id,
        _role: "admin",
      });
      if (!active) return;
      if (!adminError && adminRole === true) setRole("admin");
      else {
        const { data: moderatorRole, error: moderatorError } = await supabase.rpc("has_role", {
          _user_id: data.user.id,
          _role: "moderator",
        });
        if (!active) return;
        setRole(!moderatorError && moderatorRole === true ? "moderator" : null);
      }
      setLoading(false);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUser(null);
        setRole(null);
        setLoading(false);
      } else {
        // Defer network work outside the auth callback to avoid re-entrant client calls.
        queueMicrotask(() => { if (active) void sync(); });
      }
    });
    void sync();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <AdminAuthContext.Provider value={{ user, role, loading, refresh }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) throw new Error("useAdminAuth must be used inside AdminAuthProvider.");
  return context;
}

export function AdminProtectedRoute() {
  const { user, role, loading } = useAdminAuth();
  const location = useLocation();
  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-background text-muted-foreground">Checking administrator access…</div>;
  }
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (!role) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-6">
        <div className="max-w-md space-y-4 rounded-2xl border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">!</div>
          <h1 className="text-xl font-semibold">Administrator access required</h1>
          <p className="text-sm text-muted-foreground">This account does not have an administrator or moderator role. Student accounts cannot open this portal.</p>
          <Button variant="outline" onClick={() => void supabase.auth.signOut()}>Sign out</Button>
        </div>
      </div>
    );
  }
  return <Outlet />;
}