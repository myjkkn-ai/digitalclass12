export type AccountActivity = "active" | "inactive" | "unavailable";

export async function getCurrentAccountActivity(
  check: () => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<AccountActivity> {
  try {
    const { data, error } = await check();
    if (error) return "unavailable";
    return data === true ? "active" : "inactive";
  } catch {
    return "unavailable";
  }
}