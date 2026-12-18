import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lightbulb, LoaderCircle, BookmarkCheck, BookmarkPlus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { projectIdeas, rankProjectIdeas } from "./project-ideas";

export default function ProjectIdeasTab({ profileId }: { profileId: string }) {
  const queryClient = useQueryClient();
  const savedQuery = useQuery({
    queryKey: ["student-saved-project-ideas", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("student_saved_project_ideas").select("id,idea_key").eq("profile_id", profileId);
      if (error) throw error;
      return data ?? [];
    },
  });
  const skillsQuery = useQuery({
    queryKey: ["student-career-skills", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skills").select("skill_name").eq("profile_id", profileId);
      if (error) throw error;
      return data ?? [];
    },
  });
  const savedKeys = useMemo(() => new Set((savedQuery.data ?? []).map((row) => row.idea_key)), [savedQuery.data]);
  const rankedIdeas = useMemo(() => rankProjectIdeas(projectIdeas, (skillsQuery.data ?? []).map((skill) => skill.skill_name)), [skillsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async ({ ideaKey, save, savedId }: { ideaKey: string; save: boolean; savedId?: string }) => {
      if (save) {
        const { data, error } = await supabase.from("student_saved_project_ideas").insert({ profile_id: profileId, idea_key: ideaKey }).select("id").maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("The idea was not saved. Please try again.");
      } else {
        if (!savedId) throw new Error("The saved idea could not be identified.");
        const { data, error } = await supabase.from("student_saved_project_ideas").delete().eq("id", savedId).eq("profile_id", profileId).select("id").maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("The saved idea was not found in this account.");
      }
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["student-saved-project-ideas", profileId] });
      toast.success(variables.save ? "Project idea saved." : "Saved idea removed.");
    },
    onError: () => toast.error("Your saved ideas could not be updated. Please try again."),
  });

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted-foreground">Practical starting points for final-year and capstone work.</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">Project Ideas</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Suggestions are ranked from skills you have saved. Validate the problem, data access, and project scope with your faculty before starting.</p>
      </div>
      {savedQuery.isLoading || skillsQuery.isLoading ? <div role="status" className="h-28 animate-pulse rounded-xl border bg-muted/40" /> : savedQuery.error || skillsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Project ideas could not be loaded. Refresh and try again.</p> : (
        <div className="grid gap-4 xl:grid-cols-2">
          {rankedIdeas.map((idea, index) => {
            const isSaved = savedKeys.has(idea.key);
            const isPending = saveMutation.isPending && saveMutation.variables?.ideaKey === idea.key;
            return <Card key={idea.key} className="border-border/70 shadow-none">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Lightbulb className="size-5" /></span><div><CardTitle className="text-base">{idea.title}</CardTitle><CardDescription className="mt-1">{index === 0 && idea.matchedSkills.length > 0 ? "Recommended from your skills" : "Capstone starting point"}</CardDescription></div></div><Button type="button" size="sm" variant={isSaved ? "secondary" : "outline"} disabled={saveMutation.isPending} onClick={() => saveMutation.mutate({ ideaKey: idea.key, save: !isSaved, savedId: savedQuery.data?.find((row) => row.idea_key === idea.key)?.id })}>{isPending ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : isSaved ? <BookmarkCheck className="mr-2 size-4" /> : <BookmarkPlus className="mr-2 size-4" />}{isPending ? "Saving…" : isSaved ? "Saved" : "Save idea"}</Button></div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Problem</h3><p className="mt-1 text-sm leading-5">{idea.problem}</p></div>
                <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Project approach</h3><p className="mt-1 text-sm leading-5">{idea.approach}</p></div>
                <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">First milestones</h3><ol className="mt-1 list-inside list-decimal space-y-1 text-sm text-muted-foreground">{idea.firstMilestones.map((milestone) => <li key={milestone}>{milestone}</li>)}</ol></div>
                <div className="flex flex-wrap gap-1.5" aria-label="Suggested skills">{idea.skills.map((skill) => <Badge key={skill} variant="secondary" className="font-normal">{skill}{idea.matchedSkills.includes(skill) ? " · Your skill" : ""}</Badge>)}</div>
              </CardContent>
            </Card>;
          })}
        </div>
      )}
    </div>
  );
}