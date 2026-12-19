import { canDeactivateAdministrator, canManuallyAssignRole, canRemoveAdministrator, hasActivePortalRole } from "./authorization.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("suspended or unverified accounts cannot use the administrator service", () => {
  assert(!hasActivePortalRole(false, "admin"), "Suspended administrators must be denied.");
  assert(!hasActivePortalRole(false, "moderator"), "Suspended moderators must be denied.");
  assert(!hasActivePortalRole(null, "admin"), "Unknown account status must fail closed.");
  assert(!hasActivePortalRole(true, null), "Accounts without a portal role must be denied.");
  assert(hasActivePortalRole(true, "admin"), "Active administrators retain access.");
  assert(hasActivePortalRole(true, "moderator"), "Active moderators retain their existing access.");
});

Deno.test("additional administrator roles must use the invitation completion flow", () => {
  assert(!canManuallyAssignRole("admin"), "Direct admin role assignment must be denied.");
  assert(canManuallyAssignRole("moderator"), "Existing moderator role management remains available.");
  assert(canManuallyAssignRole(null), "Role removal remains available.");
});

Deno.test("an administrator cannot deactivate themselves or the last active administrator", () => {
  assert(!canDeactivateAdministrator({ targetUserId: "admin-1", actorUserId: "admin-1", isActiveTarget: true, activeAdministratorCount: 2 }), "Self-deactivation must be denied.");
  assert(!canDeactivateAdministrator({ targetUserId: "admin-2", actorUserId: "admin-1", isActiveTarget: true, activeAdministratorCount: 1 }), "The last active administrator must remain active.");
  assert(canDeactivateAdministrator({ targetUserId: "admin-2", actorUserId: "admin-1", isActiveTarget: true, activeAdministratorCount: 2 }), "Another active administrator can deactivate the target.");
});

Deno.test("role removal preserves the last administrator and last active administrator", () => {
  assert(!canRemoveAdministrator({ isAdministrator: true, isActiveTarget: true, administratorCount: 1, activeAdministratorCount: 1 }), "The last administrator must not lose access.");
  assert(!canRemoveAdministrator({ isAdministrator: true, isActiveTarget: true, administratorCount: 2, activeAdministratorCount: 1 }), "The last active administrator must stay assigned.");
  assert(canRemoveAdministrator({ isAdministrator: true, isActiveTarget: true, administratorCount: 2, activeAdministratorCount: 2 }), "One of multiple active administrators may be removed.");
  assert(canRemoveAdministrator({ isAdministrator: false, isActiveTarget: false, administratorCount: 0, activeAdministratorCount: 0 }), "Moderator removal remains available.");
});