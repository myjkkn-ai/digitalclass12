import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowUpRight, BookOpen, BriefcaseBusiness, ClipboardCheck, FileText, GraduationCap, MapPin, Sparkles, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { StudentCareerPage, StudentSignInCard, useStudentAccount } from "./StudentCareerShared";

const dashboardCards = [
  { title: "Student Profile", description: "Update your personal and career details.", href: "/student/profile", icon: UserRound, value: "Profile" },
  { title: "My Documents", description: "Preview and manage private resumes and certificates.", href: "/student/certificates", icon: FileText, key: "documents" },
  { title: "My Skills", description: "Add skills, self-ratings, and personal targets.", href: "/student/skills", icon: GraduationCap, key: "skills" },
  { title: "Skill Assessment", description: "Take a scored quiz and review saved answers.", href: "/student/assessment", icon: ClipboardCheck, key: "assessments" },
  { title: "Job Recommendations", description: "See real open roles matched to your skills.", href: "/student/recommendations", icon: Sparkles, value: "Explore" },
  { title: "Find Jobs", description: "Search current listings and apply at the source.", href: "/student/jobs", icon: BriefcaseBusiness, key: "jobs" },
  { title: "My Applications", description: "Track only the applications you record.", href: "/student/applications", icon: Activity, key: "applications" },
  { title: "Skill Improvement", description: "Set targets and follow real learning plans.", href: "/student/skill-improvement", icon: ArrowUpRight, key: "improvement" },
];

export default function StudentDashboardPage() {
  const { account, loading } = useStudentAccount();
  const dashboardQuery = useQuery({
    queryKey: ["student-career-dashboard", account?.id],
    enabled: !!account,
    queryFn: async () => {
      const [profileResult, skillsResult, documentsResult, assessmentsResult, applicationsResult, activitiesResult, jobsResult] = await Promise.all([
        supabase.from("profiles").select("id,display_name,college_name,degree,department,current_location,preferred_locations,career_objective,phone_number,graduation_year").eq("id", account!.id).maybeSingle(),
        supabase.from("student_skills").select("id,skill_name,self_assessed_percentage,target_percentage").eq("profile_id", account!.id).order("skill_name"),
        supabase.from("student_documents").select("id", { count: "exact", head: true }).eq("profile_id", account!.id),
        supabase.from("student_skill_assessments").select("id,score_percent,completed_at,assessment_type").eq("profile_id", account!.id).order("completed_at", { ascending: false }).limit(5),
        supabase.from("job_applications").select("id,status,applied_at").eq("profile_id", account!.id).order("applied_at", { ascending: false }),
        supabase.from("student_activity_events").select("activity_type,occurred_at").eq("profile_id", account!.id).order("occurred_at", { ascending: false }).limit(5),
        supabase.from("job_listings").select("id", { count: "exact", head: true }).eq("is_active", true).eq("approval_status", "approved"),
      ]);
      const error = profileResult.error || skillsResult.error || documentsResult.error || assessmentsResult.error || applicationsResult.error || activitiesResult.error || jobsResult.error;
      if (error) throw error;
      return {
        profile: profileResult.data,
        skills: skillsResult.data ?? [],
        documentsCount: documentsResult.count ?? 0,
        assessments: assessmentsResult.data ?? [],
        applications: applicationsResult.data ?? [],
        activities: activitiesResult.data ?? [],
        activeJobs: jobsResult.count ?? 0,
      };
    },
  });

  if (loading) return <main className="grid min-h-screen place-items-center bg-background p-6 text-sm text-muted-foreground">Checking your student session…</main>;
  const data = dashboardQuery.data;
  const skills = data?.skills ?? [];
  const weakSkills = skills.filter((skill) => skill.self_assessed_percentage < 60 || (skill.target_percentage !== null && skill.self_assessed_percentage < skill.target_percentage)).length;
  const profile = data?.profile;
  const profileFields = profile ? [profile.display_name, profile.phone_number, profile.college_name, profile.degree, profile.department, profile.graduation_year, profile.current_location, profile.career_objective] : [];
  const profileCompletion = profileFields.length ? Math.round(profileFields.filter(Boolean).length / profileFields.length * 100) : 0;
  const metrics: Record<string, string> = {
    documents: String(data?.documentsCount ?? 0),
    skills: String(skills.length),
    assessments: data?.assessments[0] ? `${data.assessments[0].score_percent}% latest` : "Not taken yet",
    jobs: String(data?.activeJobs ?? 0),
    applications: String(data?.applications.length ?? 0),
    improvement: `${weakSkills} to improve`,
  };

  return <StudentCareerPage title="Student Dashboard" description="Your student profile, skills, learning progress, and current job opportunities in one place." account={account}>
    {!account ? <StudentSignInCard title="Sign in to your student dashboard" description="Sign in to see your profile, saved progress, documents, assessments, and applications." /> : dashboardQuery.isLoading ? <div className="h-56 animate-pulse rounded-2xl border bg-muted/40" /> : dashboardQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your dashboard could not be loaded. Refresh and try again.</p> : <>
      <section className="rounded-2xl border bg-card p-5 sm:p-7" aria-label="Student overview">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">Welcome back</p><h2 className="mt-1 text-2xl font-semibold">{profile?.display_name || account.email || "Student"}</h2><p className="mt-2 text-sm text-muted-foreground">{[profile?.degree, profile?.department, profile?.college_name].filter(Boolean).join(" · ") || "Complete your career profile to personalize your next steps."}</p>{profile?.current_location && <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4" />Current location: {profile.current_location}</p>}{profile?.preferred_locations?.length ? <p className="mt-2 text-sm text-muted-foreground">Preferred job locations: {profile.preferred_locations.join(", ")}</p> : null}</div><div className="min-w-48 rounded-xl bg-muted/40 p-4"><div className="flex items-center justify-between gap-3 text-sm"><span>Profile completion</span><span className="font-semibold">{profileCompletion}%</span></div><Progress value={profileCompletion} className="mt-3 h-2" /><Link to="/student/profile" className="mt-3 inline-flex items-center text-xs font-medium text-primary underline">Update profile</Link></div></div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Student dashboard sections">
        {dashboardCards.map(({ title, description, href, icon: Icon, key, value }) => <Link key={title} to={href} className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Card className="h-full border-border/70 shadow-none transition-colors group-hover:bg-accent/40"><CardContent className="flex h-full min-h-40 flex-col p-5"><span className="flex items-center justify-between"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span><ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span><span className="mt-4 font-semibold">{title}</span><span className="mt-1 text-sm leading-5 text-muted-foreground">{description}</span><span className="mt-auto pt-4 text-sm font-medium text-primary">{key ? metrics[key] : value}</span></CardContent></Card></Link>)}
      </section>
      <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="border-border/70 shadow-none"><CardContent className="p-5"><div className="flex items-center gap-2"><Activity className="size-4 text-primary" /><h2 className="font-semibold">Recent student activity</h2></div>{data?.activities.length ? <ul className="mt-4 divide-y">{data.activities.map((activity, index) => <li key={`${activity.occurred_at}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span>{activity.activity_type.startsWith("lesson_view:") ? "Opened a course lesson" : activity.activity_type.replace(/[_:]/g, " ")}</span><time className="text-xs text-muted-foreground">{new Date(activity.occurred_at).toLocaleString()}</time></li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">No recent course activity has been recorded yet.</p>}</CardContent></Card>
        <Card className="border-border/70 shadow-none"><CardContent className="p-5"><div className="flex items-center gap-2"><BookOpen className="size-4 text-primary" /><h2 className="font-semibold">Keep learning</h2></div><p className="mt-2 text-sm leading-5 text-muted-foreground">Browse lessons published by your school, use career guidance, or strengthen your saved skills with published learning resources.</p><div className="mt-4 flex flex-wrap gap-2"><Link to="/courses" className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent">Courses &amp; Lessons</Link><Link to="/student/guidance" className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent">Career Guidance</Link><Link to="/student/development?tab=ideas" className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent">Career Toolkit</Link><Link to="/student/companies" className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent">Companies &amp; jobs</Link></div></CardContent></Card>
      </section>
    </>}
  </StudentCareerPage>;
}