import { describe, expect, it } from "vitest";
import { calculateTargetProgress } from "./skill-progress";

describe("student-chosen skill targets", () => {
  it("measures progress from the recorded starting rating to the chosen goal", () => {
    expect(calculateTargetProgress(50, 80, 40)).toBe(25);
    expect(calculateTargetProgress(80, 80, 40)).toBe(100);
    expect(calculateTargetProgress(30, 80, 40)).toBe(0);
  });

  it("does not invent a progress target when the student has not set one", () => {
    expect(calculateTargetProgress(68, null, 64)).toBeNull();
  });
});