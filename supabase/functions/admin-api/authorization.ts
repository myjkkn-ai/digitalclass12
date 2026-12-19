export function canManuallyAssignRole(role: "admin" | "moderator" | null): boolean {
  return role !== "admin";
}

export function hasActivePortalRole(isActive: boolean | null, role: "admin" | "moderator" | null): boolean {
  return isActive === true && role !== null;
}

export function canDeactivateAdministrator(input: {
  targetUserId: string;
  actorUserId: string;
  isActiveTarget: boolean;
  activeAdministratorCount: number;
}): boolean {
  if (input.targetUserId === input.actorUserId) return false;
  return !input.isActiveTarget || input.activeAdministratorCount > 1;
}

export function canRemoveAdministrator(input: {
  isAdministrator: boolean;
  isActiveTarget: boolean;
  administratorCount: number;
  activeAdministratorCount: number;
}): boolean {
  if (!input.isAdministrator) return true;
  return input.administratorCount > 1 && (!input.isActiveTarget || input.activeAdministratorCount > 1);
}