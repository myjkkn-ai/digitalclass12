import { describe, expect, it } from "vitest";
import { adminLoginDestination, canAccessAdminPortal } from "./access";

describe("admin portal authorization", () => {
  it("allows an authorized administrator", () => {
    expect(canAccessAdminPortal(true, true, false)).toBe(true);
  });

  it("denies inactive administrators and moderator-only accounts", () => {
    expect(canAccessAdminPortal(false, true, false)).toBe(false);
    expect(canAccessAdminPortal(null, true, false)).toBe(false);
    expect(canAccessAdminPortal(true, false, true)).toBe(false);
  });

  it("denies ordinary student accounts and unknown roles", () => {
    expect(canAccessAdminPortal(true, false, false)).toBe(false);
    expect(canAccessAdminPortal(undefined, null, undefined)).toBe(false);
  });
});

describe("admin login return destination", () => {
  it("returns an administrator to the copied admin page after signing in", () => {
    expect(adminLoginDestination("/admin/evidence?range=year#ratings")).toBe("/admin/evidence?range=year#ratings");
  });

  it("keeps the default destination for invalid or non-admin paths", () => {
    expect(adminLoginDestination(undefined)).toBe("/admin/dashboard");
    expect(adminLoginDestination("/student")).toBe("/admin/dashboard");
    expect(adminLoginDestination("https://unrelated.example/admin/dashboard")).toBe("/admin/dashboard");
    expect(adminLoginDestination("//unrelated.example/admin/dashboard")).toBe("/admin/dashboard");
  });
});