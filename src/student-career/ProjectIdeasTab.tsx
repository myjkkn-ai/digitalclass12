import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { BookmarkCheck, BookmarkPlus, Check, Lightbulb, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { filterProjectCatalog, PROJECT_CATALOG_PAGE_SIZE, rankProjectCatalog, type ProjectCatalogEntry } from "./project-catalog";

type SavedProject = { id: string; idea_key: string; is_favorite: boolean; is_selected: boolean };
const PAGE_SIZE = 500;

async function loadAllPublishedProjects() {
  const all: ProjectCatalogEntry[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase.from("project_catalog_entries").select("*").eq("is_published", true).order("title").order("id").range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as ProjectCatalogEntry[];
    all.push(...page);
    if (page.length < PAGE_SIZE) return all;
    from += page.length;
  }
}

function updateUrlValue(params: URLSearchParams, key: string, value: string) {
  const next = new URLSearchParams(params);
  if (!value || value === "all") next.delete(key);
  else next.set(key, value);
  if (key !== "page") next.delete("page");
  return next;
}

export default function ProjectIdeasTab({ profileId }: { profileId: string }) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedProject, setSelectedProject] = useState<ProjectCatalogEntry | null>(null);
  const search = searchParams.get("q") ?? "";
  const category = searchParams.get("category") ?? "all";
  const technology = searchParams.get("technology") ?? "all";
  const difficulty = searchParams.get("difficulty") ?? "all";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const projectsQuery = useQuery({ queryKey: ["published-project-catalog"], queryFn: loadAllPublishedProjects });
  const savedQuery = useQuery({
    queryKey: ["student-saved-project-ideas", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("student_saved_project_ideas").select("id,idea_key,is_favorite,is_selected").eq("profile_id", profileId);
      if (error) throw error;
      return (data ?? []) as SavedProject[];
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
  const interestsQuery = useQuery({
    queryKey: ["student-project-catalog-interests", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("career_interests").eq("id", profileId).maybeSingle();
      if (error) throw error;
      return data?.career_interests ?? [];
    },
  });

  const skillsRanked = useMemo(() => rankProjectCatalog(projectsQuery.data ?? [], [...(skillsQuery.data ?? []).map((skill) => skill.skill_name), ...(interestsQuery.data ?? [])]), [projectsQuery.data, skillsQuery.data, interestsQuery.data]);
  const filtered = useMemo(() => filterProjectCatalog(skillsRanked, { search, category, technology, difficulty }), [skillsRanked, search, category, technology, difficulty]);
  const visible = filtered.slice(0, page * PROJECT_CATALOG_PAGE_SIZE);
  const categories = useMemo(() => [...new Set((projectsQuery.data ?? []).map((item) => item.category))].sort(), [projectsQuery.data]);
  const technologies = useMemo(() => [...new Set((projectsQuery.data ?? []).flatMap((item) => item.technologies))].sort((a, b) => a.localeCompare(b)), [projectsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async ({ project, action }: { project: ProjectCatalogEntry; action: "favorite" | "select" }) => {
      const existing = savedQuery.data?.find((row) => row.idea_key === project.project_key);
      if (!existing) {
        const { error } = await supabase.from("student_saved_project_ideas").insert({ profile_id: profileId, idea_key: project.project_key, is_favorite: action === "favorite", is_selected: action === "select" });
        if (error) throw error;
        return;
      }
      const patch = action === "favorite" ? { is_favorite: !existing.is_favorite } : { is_selected: !existing.is_selected };
      const nextFavorite = action === "favorite" ? !existing.is_favorite : existing.is_favorite;
      const nextSelected = action === "select" ? !existing.is_selected : existing.is_selected;
      if (!nextFavorite && !nextSelected) {
        const { error } = await supabase.from("student_saved_project_ideas").delete().eq("id", existing.id).eq("profile_id", profileId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("student_saved_project_ideas").update(patch).eq("id", existing.id).eq("profile_id", profileId).select("id").maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("Your project choice could not be found.");
      }
    },
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["student-saved-project-ideas", profileId] });
      toast.success(variables.action === "favorite" ? "Favorite project updated." : "Selected project updated.");
    },
    onError: () => toast.error("Your project choice could not be saved. Please try again."),
  });

  const savedRows = savedQuery.data ?? [];
  const loading = projectsQuery.isLoading || savedQuery.isLoading || skillsQuery.isLoading || interestsQuery.isLoading;
  const failed = projectsQuery.error || savedQuery.error || skillsQuery.error || interestsQuery.error;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted-foreground">Browse every published project brief in the database catalog.</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">Project Ideas</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Curated educational project ideas are not live project postings. Recommendations are ranked from your saved skills; verify scope, data access, and faculty requirements before starting.</p>
      </div>
      <Card className="border-border/70 shadow-none"><CardContent className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <Input aria-label="Search project titles" value={search} onChange={(event) => setSearchParams((current) => updateUrlValue(current, "q", event.target.value), { replace: true })} placeholder="Search title, problem, tech…" />
        <select aria-label="Filter project category" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={(event) => setSearchParams((current) => updateUrlValue(current, "category", event.target.value), { replace: true })}><option value="all">All categories</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select>
        <select aria-label="Filter project technology" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={technology} onChange={(event) => setSearchParams((current) => updateUrlValue(current, "technology", event.target.value), { replace: true })}><option value="all">All technologies</option>{technologies.map((item) => <option key={item} value={item}>{item}</option>)}</select>
        <select aria-label="Filter project difficulty" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={difficulty} onChange={(event) => setSearchParams((current) => updateUrlValue(current, "difficulty", event.target.value), { replace: true })}><option value="all">All difficulty levels</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select>
      </CardContent></Card>
      {loading ? <div role="status" className="h-28 animate-pulse rounded-xl border bg-muted/40" /> : failed ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">The project catalog or your saved project choices could not be loaded. Refresh and try again.</p> : (
        <>
          <p className="text-sm text-muted-foreground">Showing {visible.length} of {filtered.length} matching published projects · {savedRows.filter((row) => row.is_favorite).length} favorites · {savedRows.filter((row) => row.is_selected).length} selected</p>
          {!filtered.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center text-sm text-muted-foreground">No published project matches these filters.</CardContent></Card> : <div className="grid gap-4 xl:grid-cols-2">
            {visible.map((project) => {
              const saved = savedRows.find((row) => row.idea_key === project.project_key);
              const favoritePending = saveMutation.isPending && saveMutation.variables?.project.id === project.id;
              const selectedPending = favoritePending;
              const recommended = skillsRanked.find((item) => item.id === project.id)?.matchedSkills ?? [];
              return <Card key={project.id} className="border-border/70 shadow-none">
                <CardHeader className="pb-3"><div className="flex items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Lightbulb className="size-5" /></span><div><CardTitle className="text-base">{project.title}</CardTitle><CardDescription className="mt-1">{project.category}</CardDescription></div></div><Badge variant="outline" className="capitalize">{project.difficulty_level}</Badge></div></CardHeader>
                <CardContent className="space-y-4">
                  <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Problem statement</h3><p className="mt-1 text-sm leading-5">{project.problem_statement}</p></div>
                  <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Project description</h3><p className="mt-1 text-sm leading-5">{project.project_description}</p></div>
                  <div className="flex flex-wrap gap-1.5">{project.technologies.map((item) => <Badge key={item} variant="secondary" className="font-normal">{item}</Badge>)}{recommended.length > 0 && <Badge variant="outline">Matches your skills/interests: {recommended.join(", ")}</Badge>}</div>
                  {project.main_features.length > 0 && <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Key features</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{project.main_features.slice(0, 3).map((feature) => <li key={feature}>{feature}</li>)}</ul></div>}
                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    <Button type="button" variant="outline" onClick={() => setSelectedProject(project)}>View full details</Button>
                    <Button type="button" size="sm" variant={saved?.is_favorite ? "secondary" : "outline"} disabled={saveMutation.isPending} onClick={() => saveMutation.mutate({ project, action: "favorite" })}>{favoritePending ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : saved?.is_favorite ? <BookmarkCheck className="mr-2 size-4" /> : <BookmarkPlus className="mr-2 size-4" />}{saved?.is_favorite ? "Favorite" : "Save favorite"}</Button>
                    <Button type="button" size="sm" variant={saved?.is_selected ? "default" : "outline"} disabled={saveMutation.isPending} onClick={() => saveMutation.mutate({ project, action: "select" })}>{selectedPending && saveMutation.variables?.action === "select" ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : saved?.is_selected ? <Check className="mr-2 size-4" /> : null}{saved?.is_selected ? "Selected for work" : "Choose project"}</Button>
                  </div>
                </CardContent>
              </Card>;
            })}
          </div>}
          {visible.length < filtered.length && <div className="flex justify-center"><Button type="button" variant="outline" onClick={() => setSearchParams((current) => { const next = new URLSearchParams(current); next.set("page", String(page + 1)); return next; }, { replace: true })}>Load more projects</Button></div>}
        </>
      )}

      <Dialog open={Boolean(selectedProject)} onOpenChange={(open) => { if (!open) setSelectedProject(null); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {selectedProject && <>
            <DialogHeader><DialogTitle>{selectedProject.title}</DialogTitle><DialogDescription>{selectedProject.category} · <span className="capitalize">{selectedProject.difficulty_level}</span></DialogDescription></DialogHeader>
            <div className="space-y-5 text-sm">
              <ProjectDetail label="Problem statement" value={selectedProject.problem_statement} />
              <ProjectDetail label="Project description" value={selectedProject.project_description} />
              <ProjectDetail label="Real-world application" value={selectedProject.real_world_application} />
              <div><h3 className="font-semibold">Technologies used</h3><div className="mt-2 flex flex-wrap gap-1.5">{selectedProject.technologies.map((item) => <Badge key={item} variant="secondary">{item}</Badge>)}</div></div>
              <div className="grid gap-3 sm:grid-cols-3"><ProjectDetail label="Frontend" value={selectedProject.frontend_technology} /><ProjectDetail label="Backend" value={selectedProject.backend_technology} /><ProjectDetail label="Database" value={selectedProject.database_technology} /></div>
              <div><h3 className="font-semibold">Main features</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{selectedProject.main_features.map((item) => <li key={item}>{item}</li>)}</ul></div>
              <ProjectDetail label="Expected output" value={selectedProject.expected_output} />
              <div><h3 className="font-semibold">Implementation guide</h3><ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">{selectedProject.implementation_guide.map((item) => <li key={item}>{item}</li>)}</ol></div>
            </div>
          </>}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProjectDetail({ label, value }: { label: string; value: string }) {
  return <div><h3 className="font-semibold">{label}</h3><p className="mt-1 leading-6 text-muted-foreground">{value}</p></div>;
}