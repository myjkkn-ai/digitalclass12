import { useMemo, useState } from "react";
import { Check, Search, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { StarRatingInput } from "./StarRatingInput";
import { percentageToStarRating, starRatingToPercentage } from "./rating";
import { calculateTargetProgress } from "./skill-progress";
import { loadPagedRows } from "./job-listings";
import { StudentCareerPage, StudentSignInCard, useStudentAccount } from "./StudentCareerShared";

type StudentSkill = Tables<"student_skills">;
type SkillCategory = "technical" | "non_technical" | "domain";

export default function StudentSkillsPage() {
  const { account, loading } = useStudentAccount();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<SkillCategory>("technical");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  const skillsQuery = useQuery({
    queryKey: ["student-career-skills", account?.id],
    enabled: !!account,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skills").select("*").eq("profile_id", account!.id).order("skill_name");
      if (error) throw error;
      return (data ?? []) as StudentSkill[];
    },
  });
  const historyQuery = useQuery({
    queryKey: ["student-career-skill-history", account?.id],
    enabled: !!account,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skill_progress").select("skill_id,previous_percentage,current_percentage,recorded_at").eq("profile_id", account!.id).order("recorded_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const availableQuery = useQuery({
    queryKey: ["verified-job-skills-catalog"],
    enabled: !!account,
    queryFn: async () => {
      const rows = await loadPagedRows(async (from, to) => {
        const { data, error } = await supabase.from("job_listings").select("required_skills")
          .eq("is_active", true).eq("approval_status", "approved").order("id").range(from, to);
        if (error) throw error;
        return data ?? [];
      });
      return [...new Set(rows.flatMap((row) => row.required_skills).map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    },
  });

  const skillNames = availableQuery.data ?? [];
  const existingNames = new Set((skillsQuery.data ?? []).map((skill) => skill.skill_name.trim().toLocaleLowerCase()));
  const filteredSkills = useMemo(() => skillNames.filter((name) => name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) && !existingNames.has(name.toLocaleLowerCase())).slice(0, 80), [skillNames, search, skillsQuery.data]);

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!account) throw new Error("Sign in again to manage your skills.");
      const unique = [...new Map(selectedSkills.map((skill) => [skill.trim().toLocaleLowerCase(), skill.trim()])).values()].filter((skill) => skill && !existingNames.has(skill.toLocaleLowerCase()));
      if (!unique.length) throw new Error("Select at least one new skill to add.");
      const { error } = await supabase.from("student_skills").insert(unique.map((skill_name) => ({ profile_id: account.id, skill_name, category, self_assessed_percentage: 60, self_rating: 3 })));
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["student-career-skills", account?.id] }); setSelectedSkills([]); setSearch(""); setFormError(""); toast.success("Selected skills added. Adjust each self-rating below."); },
    onError: (error) => setFormError(error instanceof Error && error.message.includes("student_skills_profile_name_unique") ? "One of those skills is already in your profile." : error instanceof Error ? error.message : "The skills could not be added."),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ skill, rating, target }: { skill: StudentSkill; rating: number; target: string }) => {
      if (!account) throw new Error("Sign in again to update your skills.");
      const parsedTarget = target.trim() === "" ? null : Number(target);
      if (parsedTarget !== null && (!Number.isInteger(parsedTarget) || parsedTarget < 0 || parsedTarget > 100)) throw new Error("Target must be a whole number from 0 to 100.");
      const nextPercentage = rating === skill.self_rating ? skill.self_assessed_percentage : starRatingToPercentage(rating);
      const { error } = await supabase.from("student_skills").update({ self_assessed_percentage: nextPercentage, self_rating: rating, target_percentage: parsedTarget, updated_at: new Date().toISOString() }).eq("id", skill.id).eq("profile_id", account.id);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["student-career-skills", account?.id] }); await queryClient.invalidateQueries({ queryKey: ["student-career-skill-history", account?.id] }); toast.success("Skill rating and target saved."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The skill could not be updated."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (skill: StudentSkill) => {
      if (!account) throw new Error("Sign in again to remove skills.");
      const { error } = await supabase.from("student_skills").delete().eq("id", skill.id).eq("profile_id", account.id);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["student-career-skills", account?.id] }); toast.success("Skill removed."); },
    onError: () => toast.error("The skill could not be removed."),
  });

  const history = historyQuery.data ?? [];
  const baselineFor = (skill: StudentSkill) => history.find((entry) => entry.skill_id === skill.id && entry.previous_percentage === null)?.current_percentage ?? skill.self_assessed_percentage;

  return <StudentCareerPage title="My Skills" description="Select skills from real current job listings or add your own, then maintain a private self-rating and optional target." account={account}>
    {loading ? <div className="h-36 animate-pulse rounded-xl border bg-muted/40" /> : !account ? <StudentSignInCard title="Sign in to manage your skills" description="Your skill ratings are private to your account." /> : <>
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle>Find and add skills</CardTitle><CardDescription>Suggestions come from current job-feed skill requirements. You can also type a skill that is not listed. Add several at once.</CardDescription></CardHeader><CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px]"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search available skills" className="pl-9" placeholder="Search Java, Python, communication…" value={search} onChange={(event) => setSearch(event.target.value)} /></div><select aria-label="Skill category" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={(event) => setCategory(event.target.value as SkillCategory)}><option value="technical">Technical</option><option value="non_technical">Non-technical</option><option value="domain">Domain</option></select></div>
        {availableQuery.isLoading ? <div className="h-16 animate-pulse rounded-lg bg-muted/40" /> : availableQuery.error ? <p role="alert" className="text-sm text-destructive">Available job-skill suggestions could not be loaded. You can still add a skill manually.</p> : <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-lg border p-3" aria-label="Available skill options">{filteredSkills.slice(0, 32).map((skill) => { const selected = selectedSkills.includes(skill); return <button type="button" key={skill} onClick={() => setSelectedSkills((current) => selected ? current.filter((item) => item !== skill) : [...current, skill])} className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${selected ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent"}`} aria-pressed={selected}>{selected && <Check className="mr-1 inline size-3.5" />}{skill}</button>; })}{filteredSkills.length === 0 && <span className="text-sm text-muted-foreground">No unadded matching suggestion. Enter your own skill below.</span>}</div>}
        <div className="flex flex-wrap items-end gap-3"><div className="min-w-48 flex-1 space-y-2"><Label htmlFor="manual-skill-name">Add another skill manually</Label><Input id="manual-skill-name" maxLength={100} placeholder="e.g. UI/UX Design" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); const value = search.trim(); if (value) setSelectedSkills((current) => current.includes(value) ? current : [...current, value]); } }} /></div><Button type="button" variant="outline" onClick={() => { const value = search.trim(); if (value && !existingNames.has(value.toLocaleLowerCase())) setSelectedSkills((current) => current.includes(value) ? current : [...current, value]); }}>Select typed skill</Button><Button type="button" disabled={addMutation.isPending || selectedSkills.length === 0} onClick={() => { setFormError(""); addMutation.mutate(); }}>{addMutation.isPending ? "Adding…" : `Add selected (${selectedSkills.length})`}</Button></div>
        {!!selectedSkills.length && <div className="flex flex-wrap gap-2" aria-label="Selected skills">{selectedSkills.map((skill) => <Badge key={skill} variant="secondary" className="gap-1">{skill}<button type="button" aria-label={`Remove ${skill} from selection`} onClick={() => setSelectedSkills((current) => current.filter((item) => item !== skill))}>×</button></Badge>)}</div>}
        {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
      </CardContent></Card>
      <section className="space-y-3" aria-labelledby="my-skill-list"><div><h2 id="my-skill-list" className="text-xl font-semibold">Your skill ratings</h2><p className="text-sm text-muted-foreground">Choose 1–5 stars for each self-reported skill. The percentage view used by matching and progress is kept in sync.</p></div>
        {skillsQuery.isLoading || historyQuery.isLoading ? <div className="h-32 animate-pulse rounded-xl border bg-muted/40" /> : skillsQuery.error || historyQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your skill list could not be loaded.</p> : !skillsQuery.data?.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center text-sm text-muted-foreground"><p>No skills added yet. Choose one or more suggestions above.</p></CardContent></Card> : <div className="grid gap-3 lg:grid-cols-2">{skillsQuery.data.map((skill) => { const rating = ratings[skill.id] ?? skill.self_rating ?? percentageToStarRating(skill.self_assessed_percentage); const currentPercentage = ratings[skill.id] === undefined ? skill.self_assessed_percentage : starRatingToPercentage(rating); const targetText = targets[skill.id] ?? (skill.target_percentage === null ? "" : String(skill.target_percentage)); const target = targetText.trim() ? Number(targetText) : null; const progress = calculateTargetProgress(currentPercentage, target, baselineFor(skill)); return <Card key={skill.id} className="border-border/70 shadow-none"><CardContent className="space-y-4 p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-medium">{skill.skill_name}</h3><p className="mt-1 text-xs capitalize text-muted-foreground">{skill.category.replace("_", " ")} · self-assessed</p></div><Button type="button" size="icon" variant="ghost" aria-label={`Remove ${skill.skill_name}`} disabled={deleteMutation.isPending} onClick={() => { if (window.confirm(`Remove ${skill.skill_name} from your skills?`)) deleteMutation.mutate(skill); }}><Trash2 className="size-4" /></Button></div>
          <div className="space-y-2"><div className="flex justify-between text-sm"><span>Current skill level</span><span className="font-medium tabular-nums">{currentPercentage}% · {rating}/5</span></div><Progress value={currentPercentage} className="h-2" /></div>
          <div className="grid gap-3 sm:grid-cols-[1fr_120px]"><div className="space-y-2"><Label>Update self-rating</Label><StarRatingInput label={`Self-rating for ${skill.skill_name}`} value={rating} onChange={(value) => setRatings((current) => ({ ...current, [skill.id]: value }))} /></div><div className="space-y-2"><Label htmlFor={`skill-target-${skill.id}`}>Target (optional)</Label><Input id={`skill-target-${skill.id}`} aria-label={`Target level ${skill.skill_name}`} type="number" min="0" max="100" step="1" value={targetText} onChange={(event) => setTargets((current) => ({ ...current, [skill.id]: event.target.value }))} placeholder="Set goal" /></div></div>
          {target !== null && <div className="space-y-2"><div className="flex justify-between text-xs"><span>Progress from {baselineFor(skill)}% toward target</span><span>{progress ?? 0}%</span></div><Progress value={progress ?? 0} className="h-1.5" /></div>}
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">{target === null ? "Choose a target to track progress toward your goal." : `Target skill level: ${target}%`}</p><Button type="button" size="sm" variant="outline" aria-label={`Save changes for ${skill.skill_name}`} disabled={updateMutation.isPending || (rating === skill.self_rating && target === skill.target_percentage)} onClick={() => updateMutation.mutate({ skill, rating, target: targetText })}>Save changes</Button></div>
        </CardContent></Card>; })}</div>}
      </section>
    </>}
  </StudentCareerPage>;
}