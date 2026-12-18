import { useMemo } from "react";
import { BookOpenCheck, ExternalLink, GraduationCap, Target } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { learningResourceForSkill } from "./development";
import { calculateTargetProgress } from "./skill-progress";
import { StudentCareerPage, StudentSignInCard, useStudentAccount } from "./StudentCareerShared";
import LearningRoadmapTab from "./LearningRoadmapTab";

type Skill = Tables<"student_skills">;
type SkillHistory = Pick<Tables<"student_skill_progress">, "skill_id" | "previous_percentage" | "current_percentage" | "recorded_at">;
type StudyMaterial = Pick<Tables<"study_materials">, "id" | "title" | "chapter" | "description" | "subject_id">;

export default function StudentSkillImprovementPage() {
  const { account, loading } = useStudentAccount();
  const skillsQuery = useQuery({
    queryKey: ["student-career-skills", account?.id], enabled: !!account,
    queryFn: async () => { const { data, error } = await supabase.from("student_skills").select("*").eq("profile_id", account!.id).order("skill_name"); if (error) throw error; return (data ?? []) as Skill[]; },
  });
  const historyQuery = useQuery({
    queryKey: ["student-career-skill-history", account?.id], enabled: !!account,
    queryFn: async () => { const { data, error } = await supabase.from("student_skill_progress").select("skill_id,previous_percentage,current_percentage,recorded_at").eq("profile_id", account!.id).order("recorded_at"); if (error) throw error; return (data ?? []) as SkillHistory[]; },
  });
  const assessmentQuery = useQuery({
    queryKey: ["student-skill-improvement-latest-assessment", account?.id], enabled: !!account,
    queryFn: async () => { const { data, error } = await supabase.from("student_skill_assessments").select("id,assessment_type,score_percent,completed_at,improvement_areas").eq("profile_id", account!.id).order("completed_at", { ascending: false }).limit(1); if (error) throw error; return data?.[0] ?? null; },
  });
  const materialsQuery = useQuery({
    queryKey: ["published-study-materials-for-skills"],
    queryFn: async () => { const { data, error } = await supabase.from("study_materials").select("id,title,chapter,description,subject_id").eq("is_published", true).order("title").limit(1000); if (error) throw error; return (data ?? []) as StudyMaterial[]; },
  });

  const history = historyQuery.data ?? [];
  const improvementSkills = useMemo(() => (skillsQuery.data ?? []).map((skill) => {
    const first = history.find((item) => item.skill_id === skill.id && item.previous_percentage === null);
    const baseline = first?.current_percentage ?? skill.self_assessed_percentage;
    const progress = calculateTargetProgress(skill.self_assessed_percentage, skill.target_percentage, baseline);
    const materials = (materialsQuery.data ?? []).filter((material) => [material.title, material.chapter, material.description].some((text) => text?.toLocaleLowerCase().includes(skill.skill_name.toLocaleLowerCase()))).slice(0, 3);
    return { skill, baseline, progress, materials, resource: learningResourceForSkill(skill.skill_name) };
  }).filter(({ skill }) => skill.self_assessed_percentage < 70 || (skill.target_percentage !== null && skill.self_assessed_percentage < skill.target_percentage)), [skillsQuery.data, history, materialsQuery.data]);

  return <StudentCareerPage title="Skill Improvement" description="Focus on skills that are below your own target or still developing, use published school materials and trusted resources, and track job-specific practice plans." account={account}>
    {loading ? <div className="h-36 animate-pulse rounded-xl border bg-muted/40" /> : !account ? <StudentSignInCard title="Sign in to view your skill plan" description="Your self-ratings, assessment insights, and learning progress are saved privately." /> : skillsQuery.isLoading || historyQuery.isLoading || assessmentQuery.isLoading || materialsQuery.isLoading ? <div className="h-52 animate-pulse rounded-xl border bg-muted/40" /> : skillsQuery.error || historyQuery.error || assessmentQuery.error || materialsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your skill-improvement information could not be loaded. Refresh and try again.</p> : <>
      {assessmentQuery.data && <Card className="border-primary/20 bg-primary/[0.03] shadow-none"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="flex items-center gap-2 font-medium"><BookOpenCheck className="size-4 text-primary" />Latest assessment insight</p><p className="mt-1 text-sm text-muted-foreground">{assessmentQuery.data.assessment_type} quiz · {assessmentQuery.data.score_percent}% · revisit: {(assessmentQuery.data.improvement_areas ?? []).join(", ") || "no review topics recorded"}</p></div><Button asChild size="sm" variant="outline"><Link to="/student/assessment">Review assessment</Link></Button></CardContent></Card>}
      {!skillsQuery.data?.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">Add skills to create a personal improvement plan</p><p className="mt-2 text-sm text-muted-foreground">Choose skills and set your own targets; no target level is assumed for you.</p><Button asChild className="mt-4"><Link to="/student/skills">Add my skills</Link></Button></CardContent></Card> : <>
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Skills to strengthen</h2><p className="text-sm text-muted-foreground">{improvementSkills.length ? `${improvementSkills.length} skill${improvementSkills.length === 1 ? "" : "s"} need attention based on your rating and chosen targets.` : "No weak skills detected from your ratings and chosen targets."}</p></div><Button asChild variant="outline"><Link to="/student/skills">Update ratings and targets</Link></Button></div>
        {!improvementSkills.length ? <Card className="border-dashed shadow-none"><CardContent className="p-6 text-center text-sm text-muted-foreground">All your listed skills are at 70% or higher and meet any targets you set. Keep your self-ratings current as you learn.</CardContent></Card> : <div className="grid gap-4 lg:grid-cols-2">{improvementSkills.map(({ skill, baseline, progress, materials, resource }) => <Card key={skill.id} className="border-border/70 shadow-none"><CardHeader className="pb-3"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-base"><Target className="size-4 text-primary" />{skill.skill_name}</CardTitle><CardDescription className="mt-1">Current skill level: {skill.self_assessed_percentage}% · {skill.category.replace("_", " ")} · self-assessed</CardDescription></div><Badge variant="outline">{skill.target_percentage === null ? "Target not set" : `Target ${skill.target_percentage}%`}</Badge></div></CardHeader><CardContent className="space-y-4">
          {skill.target_percentage !== null && <div className="space-y-2"><div className="flex justify-between text-xs"><span>Progress from {baseline}% toward your target</span><span>{progress}%</span></div><Progress value={progress ?? 0} className="h-2" /></div>}
          <div><p className="text-sm font-medium">Improvement suggestion</p><p className="mt-1 text-sm text-muted-foreground">Practice {skill.skill_name} with a small, demonstrable task, then update your self-rating when your confidence changes.</p></div>
          {resource && <a className="inline-flex items-center text-sm font-medium text-primary underline" href={resource.url} target="_blank" rel="noreferrer">{resource.title}<ExternalLink className="ml-1 size-3.5" /></a>}
          {materials.length > 0 ? <div><p className="mb-2 flex items-center gap-2 text-sm font-medium"><GraduationCap className="size-4 text-primary" />Matching published school materials</p><ul className="space-y-2">{materials.map((material) => <li key={material.id}><Link to={`/courses?q=${encodeURIComponent(material.title)}`} className="text-sm text-primary underline">{material.title}{material.chapter ? ` · ${material.chapter}` : ""}</Link></li>)}</ul></div> : <p className="text-xs text-muted-foreground">No published school lesson currently names this exact skill. Browse the course library to search related topics.</p>}
          <p className="rounded-lg bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">Practice idea: create a small portfolio task that uses {skill.skill_name} to solve a real problem. Track progress by updating your rating in My Skills.</p>
        </CardContent></Card>)}</div>}
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle>Job-focused learning roadmap</CardTitle><CardDescription>Build a saved plan from current active job requirements, use vetted learning links when mapped, and mark each practice step as you progress.</CardDescription></CardHeader><CardContent><LearningRoadmapTab profileId={account.id} /></CardContent></Card>
      </>}
    </>}
  </StudentCareerPage>;
}