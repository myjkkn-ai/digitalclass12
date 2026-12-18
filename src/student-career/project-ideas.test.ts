import { describe, expect, it } from "vitest";
import { rankProjectIdeas, type ProjectIdea } from "./project-ideas";

const ideas: ProjectIdea[] = [
  { key: "map", title: "Route reporter", problem: "p", approach: "a", skills: ["React", "Maps"], firstMilestones: [] },
  { key: "data", title: "Energy dashboard", problem: "p", approach: "a", skills: ["Python", "SQL"], firstMilestones: [] },
];

describe("rankProjectIdeas", () => {
  it("prioritizes ideas using the student's matching skills", () => {
    expect(rankProjectIdeas(ideas, ["Python", "SQL"]).map((idea) => [idea.key, idea.matchedSkills.length])).toEqual([
      ["data", 2],
      ["map", 0],
    ]);
  });

  it("keeps the catalog predictable when no skills are saved", () => {
    expect(rankProjectIdeas(ideas, []).map((idea) => idea.title)).toEqual(["Energy dashboard", "Route reporter"]);
  });
});