import { describe, expect, it } from "vitest";
import { lessonIdFromActivity, makeLessonViewActivity } from "./activity";

describe("lesson view activity identifiers", () => {
  it("stores and reads a lesson ID without changing the ID", () => {
    const lessonId = "14f3e211-86ea-4f36-90cb-63c50d794243";
    expect(lessonIdFromActivity(makeLessonViewActivity(lessonId))).toBe(lessonId);
    expect(lessonIdFromActivity("unrelated_activity")).toBeNull();
  });
});