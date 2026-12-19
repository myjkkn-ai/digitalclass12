import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { canEnterAdminPortal, isAccountActive } from "@/lib/account-access";

interface AdminAuthValue {
  user: { id: string; email?: string } | null;
  role: "admin" | "moderator" | null;
  accountActive: boolean | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

async function resolveAdminAccess(userId: string): Promise<{ accountActive: boolean | null; role: "admin" | "moderator" | null }> {
  const { data: activeResult, error: activeError } = await supabase.rpc("is_current_user_active");
  if (activeError) return { accountActive: null, role: null };
  if (!isAccountActive(activeResult)) return { accountActive: false, role: null };

  const { data: adminRole, error: adminError } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!adminError && adminRole === true) return { accountActive: true, role: "admin" };

  const { data: moderatorRole, error: moderatorError } = await supabase.rpc("has_role", { _user_id: userId, _role: "moderator" });
  return { accountActive: true, role: !moderatorError && moderatorRole === true ? "moderator" : null };
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminAuthValue["user"]>(null);
  const [role, setRole] = useState<AdminAuthValue["role"]>(null);
  const [accountActive, setAccountActive] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      setUser(null);
      setRole(null);
      setAccountActive(null);
      setLoading(false);
      return;
    }
    setUser({ id: data.user.id, email: data.user.email });
    const access = await resolveAdminAccess(data.user.id);
    setAccountActive(access.accountActive);
    setRole(access.role);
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
        setAccountActive(null);
        setLoading(false);
        return;
      }
      setUser({ id: data.user.id, email: data.user.email });
      const access = await resolveAdminAccess(data.user.id);
      if (!active) return;
      setAccountActive(access.accountActive);
      setRole(access.role);
      setLoading(false);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUser(null);
        setRole(null);
        setAccountActive(null);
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
    <AdminAuthContext.Provider value={{ user, role, accountActive, loading, refresh }}>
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
  const { user, role, accountActive, loading } = useAdminAuth();
  const location = useLocation();
  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-background text-muted-foreground">Checking administrator access…</div>;
  }
  if (!user) return <Navigate to="/admin/login" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />;
  if (!canEnterAdminPortal(accountActive, role)) return <Navigate to="/student" replace />;
  return <Outlet />;
}