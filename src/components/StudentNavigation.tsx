import { NavLink } from "react-router-dom";

const navItems = [
  ["/student", "Student Dashboard", true],
  ["/student/profile", "Career Profile"],
  ["/student/certificates", "My Certificates"],
  ["/student/skills", "My Skills"],
  ["/student/assessment", "Skill Assessment"],
  ["/student/recommendations", "Job Recommendations"],
  ["/student/jobs", "Find Jobs"],
  ["/student/companies", "Company Profiles"],
  ["/student/applications", "My Applications"],
  ["/student/skill-improvement", "Skill Improvement"],
  ["/student/development", "Career Toolkit"],
  ["/student/career-assistant", "Career AI"],
  ["/courses", "Courses & Lessons"],
  ["/feedback", "Feedback"],
] as const;

export function StudentNavigation() {
  return <nav aria-label="Student navigation" className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-4 sm:px-6">
    {navItems.map(([to, label, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}>{label}</NavLink>)}
  </nav>;
}