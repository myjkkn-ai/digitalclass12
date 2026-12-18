import { describe, expect, it } from "vitest";
import { studentReturnPath } from "./student-login";

describe("studentReturnPath", () => {
  it("returns a protected student page after login", () => {
    expect(studentReturnPath("/student/skills?category=technical")).toBe("/student/skills?category=technical");
  });

  it("does not redirect back to public auth pages or external URLs", () => {
    expect(studentReturnPath("/student/login")).toBe("/student");
    expect(studentReturnPath("/student/register")).toBe("/student");
    expect(studentReturnPath("https://example.com")).toBe("/student");
    expect(studentReturnPath(undefined)).toBe("/student");
  });
});