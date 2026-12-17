import { describe, expect, it } from "vitest";
import { studentAgeSchema, studentRegistrationSchema } from "./validation";

describe("student registration validation", () => {
  it("accepts a complete valid student account", () => {
    expect(studentRegistrationSchema.safeParse({
      fullName: "Ari Student",
      age: 17,
      email: "ari@example.edu",
      password: "learning123",
      confirmPassword: "learning123",
    }).success).toBe(true);
  });

  it("rejects missing or invalid profile and email details", () => {
    const result = studentRegistrationSchema.safeParse({
      fullName: "A",
      age: 4,
      email: "not-an-email",
      password: "learning123",
      confirmPassword: "learning123",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual(expect.arrayContaining(["fullName", "age", "email"]));
    }
  });

  it("rejects mismatched passwords", () => {
    const result = studentRegistrationSchema.safeParse({
      fullName: "Ari Student",
      age: 17,
      email: "ari@example.edu",
      password: "learning123",
      confirmPassword: "different123",
    });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.some((issue) => issue.path[0] === "confirmPassword")).toBe(true);
  });

  it("enforces the same age bounds for Google profile completion", () => {
    expect(studentAgeSchema.safeParse(5).success).toBe(true);
    expect(studentAgeSchema.safeParse(120).success).toBe(true);
    expect(studentAgeSchema.safeParse(121).success).toBe(false);
  });
});