import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpenCheck,
  BriefcaseBusiness,
  Bell,
  Bot,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  Menu,
  MessageSquareText,
  Search,
  Sparkles,
  UserRound,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const navItems = [
  { to: "/student", label: "Student Dashboard", icon: LayoutDashboard, end: true },
  { to: "/student/profile", label: "Career Profile", icon: UserRound },
  { to: "/student/certificates", label: "My Documents", icon: FileText },
  { to: "/student/skills", label: "My Skills", icon: Wrench },
  { to: "/student/assessment", label: "Skill Assessment", icon: ClipboardCheck },
  { to: "/student/recommendations", label: "Job Recommendation", icon: Sparkles },
  { to: "/student/jobs", label: "Find Jobs", icon: Search },
  { to: "/student/applications", label: "My Applications", icon: BriefcaseBusiness },
  { to: "/student/skill-improvement", label: "Skill Improvement", icon: Lightbulb },
  { to: "/student/development", label: "Career Toolkit", icon: BookOpenCheck },
  { to: "/student/career-assistant", label: "Career AI", icon: Bot },
  { to: "/courses", label: "Courses & Learning", icon: GraduationCap },
  { to: "/feedback", label: "Feedback", icon: MessageSquareText },
] as const;

export function StudentNavigation() {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const sync = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (active) setUserId(error ? null : data.user?.id ?? null);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) setUserId(null);
      else queueMicrotask(() => { if (active) void sync(); });
    });
    void sync();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  const unreadQuery = useQuery({
    queryKey: ["student-notifications-unread", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { count, error } = await supabase.from("student_notifications").select("id", { count: "exact", head: true }).eq("profile_id", userId!).is("read_at", null);
      if (error) throw error;
      return count ?? 0;
    },
  });
  const unreadCount = unreadQuery.data ?? 0;

  return (
    <div className="mx-auto flex max-w-6xl items-center px-4 pb-3 sm:px-6">
      <div className="flex w-full items-center justify-between gap-3">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="min-h-10 gap-2 border-border/70 bg-background/80 px-3 shadow-sm"
            aria-label="Open student navigation"
          >
            <Menu className="size-4" aria-hidden="true" />
            <span className="text-sm font-medium">Menu</span>
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="flex w-[min(86vw,340px)] flex-col gap-0 p-0 sm:max-w-sm">
          <SheetHeader className="border-b px-5 pb-5 pt-7 pr-14 text-left">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <BriefcaseBusiness className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <SheetTitle className="text-base">DigiLearn AI</SheetTitle>
                <SheetDescription className="mt-1">Student Career Portal</SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <nav aria-label="Student navigation" className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-1">
              {navItems.map(({ to, label, icon: Icon, ...linkProps }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={"end" in linkProps ? linkProps.end : false}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `group flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isActive
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-foreground/80 hover:bg-accent hover:text-foreground"
                      }`
                    }
                  >
                    <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="border-t px-5 py-4 text-xs text-muted-foreground">
            Your learning and career journey, all in one place.
          </div>
        </SheetContent>
      </Sheet>
      <ThemeModeToggle />
      <Link to="/student/notifications" aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"} className="relative inline-flex size-10 items-center justify-center rounded-md border bg-background text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </Link>
      </div>
    </div>
  );
}