import { describe, expect, it } from "vitest";
import { canAccessAdminPortal } from "./access";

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