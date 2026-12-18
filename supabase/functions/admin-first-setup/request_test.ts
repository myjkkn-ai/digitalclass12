import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  canOpenFirstAdminSetup,
  isFirstAdminStatusRequest,
  matchesFirstAdminSetupCode,
  parseFirstAdminRegistration,
} from "./request.ts";

Deno.test("normalizes a valid first-admin registration request", () => {
  const parsed = parseFirstAdminRegistration({
    action: "register",
    setupCode: "owner-code",
    email: "  ADMIN@EXAMPLE.ORG  ",
    fullName: " Jordan Lee ",
    phoneNumber: "+1 (555) 123-4567",
    password: "StrongPassword123",
    confirmation: "StrongPassword123",
  });
  assert(parsed);
  assertEquals(parsed.email, "admin@example.org");
  assertEquals(parsed.fullName, "Jordan Lee");
});

Deno.test("rejects malformed, extra, or mismatched registration input", () => {
  const base = {
    action: "register",
    setupCode: "owner-code",
    email: "admin@example.org",
    fullName: "Jordan Lee",
    phoneNumber: "+1 555 123 4567",
    password: "StrongPassword123",
    confirmation: "StrongPassword123",
  };
  assertEquals(parseFirstAdminRegistration({ ...base, email: "invalid" }), null);
  assertEquals(parseFirstAdminRegistration({ ...base, phoneNumber: "123456" }), null);
  assertEquals(parseFirstAdminRegistration({ ...base, confirmation: "DifferentPassword" }), null);
  assertEquals(parseFirstAdminRegistration({ ...base, unexpected: true }), null);
});

Deno.test("exposes status only while the first-admin gate is truly available", () => {
  assert(isFirstAdminStatusRequest({ action: "status" }));
  assertEquals(isFirstAdminStatusRequest({ action: "status", email: "hidden@example.org" }), false);
  assert(canOpenFirstAdminSetup({ adminCount: 0, bootstrapClaimed: false, bootstrapReserved: false, setupCodeConfigured: true }));
  assertEquals(canOpenFirstAdminSetup({ adminCount: 1, bootstrapClaimed: false, bootstrapReserved: false, setupCodeConfigured: true }), false);
  assertEquals(canOpenFirstAdminSetup({ adminCount: 0, bootstrapClaimed: true, bootstrapReserved: false, setupCodeConfigured: true }), false);
  assertEquals(canOpenFirstAdminSetup({ adminCount: 0, bootstrapClaimed: false, bootstrapReserved: true, setupCodeConfigured: true }), false);
  assertEquals(canOpenFirstAdminSetup({ adminCount: 0, bootstrapClaimed: false, bootstrapReserved: false, setupCodeConfigured: false }), false);
});

Deno.test("compares owner setup codes without revealing their values", async () => {
  assertEquals(await matchesFirstAdminSetupCode("correct-code", "correct-code"), true);
  assertEquals(await matchesFirstAdminSetupCode("wrong-code", "correct-code"), false);
});