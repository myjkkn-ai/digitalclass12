import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  canOpenFirstAdminSetup,
  matchesFirstAdminSetupCode,
  parseFirstAdminRegistration,
  parseFirstAdminStatusRequest,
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

Deno.test("requires the owner-held setup code before status can be requested", () => {
  assertEquals(parseFirstAdminStatusRequest({ action: "status" }), null);
  assertEquals(parseFirstAdminStatusRequest({ action: "status", setupCode: " " }), null);
  assertEquals(parseFirstAdminStatusRequest({ action: "status", setupCode: "owner-code", extra: true }), null);
  assertEquals(parseFirstAdminStatusRequest({ action: "status", setupCode: " owner-code " })?.setupCode, "owner-code");
});

Deno.test("opens first-admin setup only while the bootstrap gate is available", () => {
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