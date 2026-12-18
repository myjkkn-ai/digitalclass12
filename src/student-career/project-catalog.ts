import type { Tables } from "@/integrations/supabase/types";

export type ProjectCatalogEntry = Tables<"project_catalog_entries">;
export type ProjectCatalogFilters = { search: string; category: string; technology: string; difficulty: string };
export type RankedProject = ProjectCatalogEntry & { matchedSkills: string[] };

const normalize = (value: string) => value.trim().toLocaleLowerCase();

export function filterProjectCatalog(entries: ProjectCatalogEntry[], filters: ProjectCatalogFilters): ProjectCatalogEntry[] {
  const search = normalize(filters.search);
  return entries.filter((entry) => {
    if (filters.category !== "all" && entry.category !== filters.category) return false;
    if (filters.difficulty !== "all" && entry.difficulty_level !== filters.difficulty) return false;
    if (filters.technology !== "all" && !entry.technologies.some((technology) => normalize(technology) === normalize(filters.technology))) return false;
    if (!search) return true;
    const searchable = [entry.title, entry.category, entry.problem_statement, entry.project_description, entry.real_world_application, entry.frontend_technology, entry.backend_technology, entry.database_technology, entry.expected_output, ...entry.technologies, ...entry.main_features, ...entry.implementation_guide].join(" ").toLocaleLowerCase();
    return searchable.includes(search);
  }).sort((left, right) => left.title.localeCompare(right.title));
}

export function rankProjectCatalog(entries: ProjectCatalogEntry[], skillNames: string[]): RankedProject[] {
  const skills = skillNames.map(normalize).filter(Boolean);
  return entries.map((entry) => ({
    ...entry,
    matchedSkills: [
      ...entry.technologies.filter((technology) => skills.some((skill) => skill === normalize(technology) || skill.includes(normalize(technology)) || normalize(technology).includes(skill))),
      ...(skills.some((skill) => skill === normalize(entry.category) || normalize(entry.category).includes(skill) || skill.includes(normalize(entry.category))) ? [entry.category] : []),
    ],
  })).sort((left, right) => right.matchedSkills.length - left.matchedSkills.length || left.title.localeCompare(right.title));
}

export const PROJECT_CATALOG_PAGE_SIZE = 12;