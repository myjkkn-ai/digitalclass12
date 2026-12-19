export function canAccessAdminPortal(
  accountActive: boolean | null | undefined,
  adminRole: boolean | null | undefined,
  moderatorRole: boolean | null | undefined,
) {
  return accountActive === true && adminRole === true;
}

export function adminLoginDestination(from: unknown): string {
  if (typeof from !== "string" || from.length > 2048) return "/admin/dashboard";

  try {
    const destination = new URL(from, "https://admin-portal.invalid");
    if (destination.origin !== "https://admin-portal.invalid" || !destination.pathname.startsWith("/admin/")) {
      return "/admin/dashboard";
    }
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "/admin/dashboard";
  }
}