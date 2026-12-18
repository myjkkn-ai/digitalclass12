export function studentReturnPath(value: unknown): string {
  if (typeof value !== "string") return "/student";
  if (value === "/student" || (value.startsWith("/student/") && value !== "/student/login" && value !== "/student/register")) return value;
  return "/student";
}