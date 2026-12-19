export function canAccessAdminPortal(
  accountActive: boolean | null | undefined,
  adminRole: boolean | null | undefined,
  moderatorRole: boolean | null | undefined,
) {
  return accountActive === true && adminRole === true;
}