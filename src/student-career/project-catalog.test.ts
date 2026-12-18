import { describe, expect, it } from "vitest";
import { filterProjectCatalog, rankProjectCatalog, type ProjectCatalogEntry } from "./project-catalog";

const entry = (overrides: Partial<ProjectCatalogEntry> = {}): ProjectCatalogEntry => ({
  id: "one", project_key: "one", title: "Campus Helpdesk", category: "Artificial Intelligence", problem_statement: "Route questions.", project_description: "A campus FAQ assistant.", real_world_application: "College helpdesk", technologies: ["Python", "React"], frontend_technology: "React", backend_technology: "FastAPI", database_technology: "PostgreSQL", main_features: ["Search"], expected_output: "A sourced FAQ", difficulty_level: "beginner", implementation_guide: ["Review answers"], is_published: true, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", ...overrides,
});

describe("database project catalog filters", () => {
  const records = [entry(), entry({ id: "two", project_key: "two", title: "Water Sensor", category: "Internet of Things", difficulty_level: "advanced", technologies: ["ESP32", "MQTT"], expected_output: "Sensor reading history" })];

  it("searches complete project details and filters category, technology, and difficulty", () => {
    expect(filterProjectCatalog(records, { search: "sourced FAQ", category: "all", technology: "all", difficulty: "all" })).toHaveLength(1);
    expect(filterProjectCatalog(records, { search: "", category: "Internet of Things", technology: "MQTT", difficulty: "advanced" }).map((item) => item.title)).toEqual(["Water Sensor"]);
  });

  it("ranks project records from matching student skills without inventing entries", () => {
    expect(rankProjectCatalog(records, ["MQTT"]).map((item) => item.title)).toEqual(["Water Sensor", "Campus Helpdesk"]);
    expect(rankProjectCatalog(records, ["Artificial Intelligence"])[0].matchedSkills).toContain("Artificial Intelligence");
  });
});