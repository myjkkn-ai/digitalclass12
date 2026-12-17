export function canAccessAdminPortal(adminRole: boolean | null | undefined, moderatorRole: boolean | null | undefined) {
  return adminRole === true || moderatorRole === true;
}