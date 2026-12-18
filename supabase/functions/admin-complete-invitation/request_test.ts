import { isValidInvitation, parseInvitationAction, parseInvitationCompletion } from "./request.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("only the invitation status request is accepted without form details", () => {
  assert(parseInvitationAction({ action: "status" }) === "status", "Status action should parse.");
  assert(parseInvitationAction({ action: "status", userId: "forged" }) === null, "Unexpected fields must be rejected.");
  assert(parseInvitationAction({ action: "complete" }) === null, "Completion requires its full form.");
});

Deno.test("registration requires valid profile details and matching passwords", () => {
  const valid = parseInvitationCompletion({ action: "complete", fullName: "Jordan Lee", phoneNumber: "+1 (555) 123-4567", password: "StrongPassword123", confirmation: "StrongPassword123" });
  assert(valid?.fullName === "Jordan Lee", "A valid form should parse.");
  assert(parseInvitationCompletion({ action: "complete", fullName: "J", phoneNumber: "123456", password: "StrongPassword123", confirmation: "StrongPassword123" }) === null, "Invalid names and phone numbers must be rejected.");
  assert(parseInvitationCompletion({ action: "complete", fullName: "Jordan Lee", phoneNumber: "123456789", password: "StrongPassword123", confirmation: "DifferentPassword123" }) === null, "Mismatched passwords must be rejected.");
});

Deno.test("only the verified invited email can complete administrator registration", () => {
  const valid = { sessionEmail: "NEW.ADMIN@example.org", confirmed: true, invitationEmail: "new.admin@example.org", status: "invited", invitedAt: "2026-12-18T00:00:00Z" };
  assert(isValidInvitation(valid), "Case-insensitive matching confirmed invitations should pass.");
  assert(!isValidInvitation({ ...valid, confirmed: false }), "Unconfirmed sessions must be rejected.");
  assert(!isValidInvitation({ ...valid, sessionEmail: "student@example.org" }), "A different account must be rejected.");
  assert(!isValidInvitation({ ...valid, status: "pending" }), "An approved but unsent email must not be enough.");
  assert(!isValidInvitation({ ...valid, invitedAt: null }), "An invitation without a send timestamp must be rejected.");
});