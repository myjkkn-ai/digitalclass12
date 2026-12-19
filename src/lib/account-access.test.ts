import { describe, expect, it } from "vitest";
import { canEnterAdminPortal, canEnterStudentPortal } from "./account-access";

describe("active-account portal access", () => {
  it("allows only active accounts into the student portal", () => {
    expect(canEnterStudentPortal(true)).toBe(true);
    expect(canEnterStudentPortal(false)).toBe(false);
    expect(canEnterStudentPortal(null)).toBe(false);
  });

  it("allows only active administrators into the admin portal", () => {
    expect(canEnterAdminPortal(true, "admin")).toBe(true);
    expect(canEnterAdminPortal(false, "admin")).toBe(false);
    expect(canEnterAdminPortal(null, "admin")).toBe(false);
    expect(canEnterAdminPortal(true, "moderator")).toBe(false);
    expect(canEnterAdminPortal(true, null)).toBe(false);
  });
});