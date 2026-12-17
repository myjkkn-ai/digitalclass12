import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity, Megaphone, BookOpen, Bot, ChevronRight,
  FileStack, GraduationCap, LayoutDashboard, LogOut, Menu, MessageSquareText,
  Moon, Settings2, ShieldCheck, Sun, Users, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "./AdminAuth";
import AdminDashboard from "./AdminDashboard";
import AdminAnalytics from "./AdminAnalytics";
import { AdminAnnouncements, AdminMaterials, AdminSubjects } from "./ContentAdmin";
import { AdminChatbot, AdminConversations, AdminFeedback, AdminSettings, AdminStudents } from "./AiAdmin";
import { AdminFeedbackEvidence, AdminStudentFeedback, AdminStudentReplies } from "./StudentFeedbackAdmin";

const navigation = [
  { title: "Admin dashboard", path: "/admin/dashboard", icon: LayoutDashboard, roles: ["admin"] },
  { title: "Reports & analytics", path: "/admin/analytics", icon: Activity, roles: ["admin"] },
  { title: "Manage feedback", path: "/admin/student-feedback", icon: MessageSquareText, roles: ["admin"] },
  { title: "Admin replies", path: "/admin/replies", icon: MessageSquareText, roles: ["admin"] },
  { title: "Evidence", path: "/admin/evidence", icon: Activity, roles: ["admin"] },
  { title: "Students", path: "/admin/students", icon: Users, roles: ["admin"] },
  { title: "Courses", path: "/admin/courses", icon: BookOpen, roles: ["admin"] },
  { title: "Lessons", path: "/admin/lessons", icon: FileStack, roles: ["admin"] },
  { title: "DigiLearn AI", path: "/admin/ai", icon: Bot, roles: ["admin"] },
  { title: "Conversations", path: "/admin/conversations", icon: MessageSquareText, roles: ["admin", "moderator"] },
  { title: "AI feedback & reports", path: "/admin/feedback", icon: Activity, roles: ["admin", "moderator"] },
  { title: "Announcements", path: "/admin/announcements", icon: Megaphone, roles: ["admin"] },
  { title: "Admin profile", path: "/admin/settings", icon: Settings2, roles: ["admin"] },
] as const;

const pageDetails: Record<string, { title: string; eyebrow: string }> = {
  dashboard: { title: "Admin dashboard", eyebrow: "Platform overview" },
  analytics: { title: "Reports & analytics", eyebrow: "Platform insights" },
  "student-feedback": { title: "Manage student feedback", eyebrow: "Student voice" },
  replies: { title: "Admin replies", eyebrow: "Student voice" },
  evidence: { title: "Feedback evidence", eyebrow: "Feedback analytics" },
  students: { title: "Student management", eyebrow: "People" },
  courses: { title: "Course management", eyebrow: "Learning library" },
  lessons: { title: "Lesson management", eyebrow: "Learning library" },
  subjects: { title: "Course management", eyebrow: "Learning library" },
  materials: { title: "Lesson management", eyebrow: "Learning library" },
  ai: { title: "DigiLearn AI", eyebrow: "Learning assistant" },
  conversations: { title: "Chat conversations", eyebrow: "Learning assistant" },
  feedback: { title: "Feedback & reports", eyebrow: "Student voice" },
  announcements: { title: "Announcements", eyebrow: "Student communication" },
  settings: { title: "Admin settings", eyebrow: "Workspace" },
};

function Brand() {
  return (
    <Link to="/admin/dashboard" className="flex items-center gap-3 px-3 py-2">
      <span className="min-w-0"><span className="block text-sm font-semibold tracking-wide">DigiLearn</span><span className="block text-xs text-muted-foreground">Admin workspace</span></span>
    </Link>
  );
}

function NavigationItems({ role, onNavigate }: { role: "admin" | "moderator"; onNavigate?: () => void }) {
  return (
    <nav className="space-y-1" aria-label="Admin navigation">
      {navigation.filter((item) => item.roles.some((allowedRole) => allowedRole === role)).map(({ title, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === "/admin/dashboard"}
          onClick={onNavigate}
          className={({ isActive }) => cn(
            "group flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
            isActive ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          <Icon className="size-4 shrink-0" />
          <span className="flex-1">{title}</span>
          <ChevronRight className="size-3.5 opacity-0 transition-opacity group-[.active]:opacity-70" />
        </NavLink>
      ))}
    </nav>
  );
}

function SidebarFooter({ role }: { role: "admin" | "moderator" }) {
  return (
    <div className="rounded-xl border bg-muted/35 p-3">
      <div className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /><span className="text-xs font-semibold capitalize">{role} access</span></div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">Sensitive student and assistant data stays behind role checks.</p>
    </div>
  );
}

export default function AdminPortal() {
  const { user, role } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() => window.localStorage.getItem("digilearn-admin-theme") === "dark");
  const rawSlug = location.pathname.replace(/^\/admin\/?/, "").split("/")[0];
  const slug = rawSlug || "dashboard";
  const details = pageDetails[slug];

  useEffect(() => {
    window.localStorage.setItem("digilearn-admin-theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  if (!rawSlug) return <Navigate to={role === "moderator" ? "/admin/conversations" : "/admin/dashboard"} replace />;
  if (!details || !role) return <Navigate to="/admin/dashboard" replace />;
  if (role === "moderator" && !["conversations", "feedback"].includes(slug)) {
    return <Navigate to="/admin/conversations" replace />;
  }

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/admin/login", { replace: true });
  };

  const page = (() => {
    switch (slug) {
      case "dashboard": return <AdminDashboard />;
      case "analytics": return <AdminAnalytics />;
      case "student-feedback": return <AdminStudentFeedback />;
      case "replies": return <AdminStudentReplies />;
      case "evidence": return <AdminFeedbackEvidence />;
      case "students": return <AdminStudents />;
      case "courses":
      case "subjects": return <AdminSubjects />;
      case "lessons":
      case "materials": return <AdminMaterials />;
      case "ai": return <AdminChatbot />;
      case "conversations": return <AdminConversations />;
      case "feedback": return <AdminFeedback />;
      case "announcements": return <AdminAnnouncements />;
      case "settings": return <AdminSettings />;
      default: return null;
    }
  })();

  return (
    <div className={cn(dark && "dark")}>
      <div className="min-h-screen bg-background text-foreground">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r bg-card px-4 py-5 lg:flex">
          <Brand />
          <div className="my-6 h-px bg-border" />
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.19em] text-muted-foreground">Workspace</p>
          <NavigationItems role={role} />
          <div className="mt-auto space-y-4"><SidebarFooter role={role} /><Link to="/student" className="flex items-center gap-2 px-3 text-xs text-muted-foreground hover:text-foreground"><GraduationCap className="size-4" /> Return to student app</Link></div>
        </aside>

        {mobileOpen && <div className="fixed inset-0 z-40 bg-foreground/30 backdrop-blur-[2px] lg:hidden" onClick={() => setMobileOpen(false)} />}
        <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r bg-card px-4 py-5 shadow-xl transition-transform lg:hidden", mobileOpen ? "translate-x-0" : "-translate-x-full")}>
          <div className="flex items-center justify-between"><Brand /><Button aria-label="Close navigation" size="icon" variant="ghost" onClick={() => setMobileOpen(false)}><X className="size-4" /></Button></div>
          <div className="my-6 h-px bg-border" />
          <NavigationItems role={role} onNavigate={() => setMobileOpen(false)} />
          <div className="mt-auto space-y-4"><SidebarFooter role={role} /><Link to="/student" className="flex items-center gap-2 px-3 text-xs text-muted-foreground"><GraduationCap className="size-4" /> Return to student app</Link></div>
        </aside>

        <div className="min-h-screen lg:pl-[260px]">
          <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-xl">
            <div className="flex min-h-[74px] items-center justify-between gap-3 px-4 sm:px-7">
              <div className="flex min-w-0 items-center gap-3">
                <Button className="lg:hidden" aria-label="Open navigation" size="icon" variant="outline" onClick={() => setMobileOpen(true)}><Menu className="size-4" /></Button>
                <div className="min-w-0"><p className="hidden text-[10px] font-semibold uppercase tracking-[.18em] text-muted-foreground sm:block">{details.eyebrow}</p><h1 className="truncate text-base font-semibold sm:mt-1 sm:text-lg">{details.title}</h1></div>
              </div>
              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <Button size="icon" variant="ghost" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={() => setDark((value) => !value)}>{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>
                <span className="hidden max-w-[180px] truncate text-xs text-muted-foreground md:block">{user?.email}</span>
                <Button size="sm" variant="outline" onClick={signOut}><LogOut className="mr-2 size-4" /><span className="hidden sm:inline">Logout</span></Button>
              </div>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1500px] p-4 sm:p-7 lg:p-8">{page}</main>
          <footer className="px-4 pb-6 text-center text-[11px] text-muted-foreground sm:px-7">Digital Class 12 · Administrator workspace</footer>
        </div>
      </div>
    </div>
  );
}