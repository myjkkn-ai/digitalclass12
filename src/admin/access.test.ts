import { describe, expect, it } from "vitest";
import { canAccessAdminPortal } from "./access";

describe("admin portal authorization", () => {
  it("allows an authorized administrator", () => {
    expect(canAccessAdminPortal(true, false)).toBe(true);
  });

  it("does not grant portal access to moderator-only accounts", () => {
    expect(canAccessAdminPortal(false, true)).toBe(false);
  });

  it("denies ordinary student accounts and unknown roles", () => {
    expect(canAccessAdminPortal(false, false)).toBe(false);
    expect(canAccessAdminPortal(null, undefined)).toBe(false);
  });
});