import { describe, expect, it } from "vitest";
import { adminSetupSchema, normalizeAdminPhone } from "./admin-registration-validation";

const validSetup = {
  fullName: "Jordan Lee",
  phoneNumber: "+1 (555) 123-4567",
  password: "StrongPassword123",
  confirmation: "StrongPassword123",
};

describe("administrator registration validation", () => {
  it("accepts valid invited administrator details and normalizes the mobile number", () => {
    expect(adminSetupSchema.safeParse(validSetup).success).toBe(true);
    expect(normalizeAdminPhone(validSetup.phoneNumber)).toBe("+15551234567");
  });

  it("rejects missing or malformed required details", () => {
    expect(adminSetupSchema.safeParse({ ...validSetup, fullName: " " }).success).toBe(false);
    expect(adminSetupSchema.safeParse({ ...validSetup, phoneNumber: "123" }).success).toBe(false);
    expect(adminSetupSchema.safeParse({ ...validSetup, password: "short" }).success).toBe(false);
  });

  it("rejects mismatched passwords", () => {
    expect(adminSetupSchema.safeParse({ ...validSetup, confirmation: "DifferentPassword123" }).success).toBe(false);
  });
});