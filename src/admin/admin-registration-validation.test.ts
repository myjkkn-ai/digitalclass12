import { describe, expect, it } from "vitest";
import { adminSetupSchema, firstAdminRegistrationSchema, normalizeAdminPhone } from "./admin-registration-validation";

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

  it("validates and normalizes first-admin identity details", () => {
    const result = firstAdminRegistrationSchema.safeParse({
      ...validSetup,
      email: "  OWNER@EXAMPLE.ORG ",
      setupCode: "one-time-owner-code",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("owner@example.org");
  });

  it("rejects invalid first-admin email or missing setup code", () => {
    expect(firstAdminRegistrationSchema.safeParse({ ...validSetup, email: "not-an-email", setupCode: "code" }).success).toBe(false);
    expect(firstAdminRegistrationSchema.safeParse({ ...validSetup, email: "owner@example.org", setupCode: " " }).success).toBe(false);
  });
});