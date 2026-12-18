import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  BookOpenCheck,
  BriefcaseBusiness,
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

  return (
    <div className="mx-auto flex max-w-6xl items-center px-4 pb-3 sm:px-6">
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
    </div>
  );
}