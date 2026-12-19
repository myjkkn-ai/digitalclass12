export type AdministratorRole = "admin" | "moderator" | null;

export function isAccountActive(value: boolean | null): boolean {
  return value === true;
}

export function canEnterStudentPortal(accountActive: boolean | null): boolean {
  return isAccountActive(accountActive);
}

export function canEnterAdminPortal(accountActive: boolean | null, role: AdministratorRole): boolean {
  return isAccountActive(accountActive) && role === "admin";
}