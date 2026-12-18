export type GoogleProfileUpdates = {
  display_name?: string;
  avatar_url?: string;
};

export function googleProfileUpdatesForMissingFields(
  profile: { display_name: string; avatar_url: string | null },
  metadata: Record<string, unknown>,
): GoogleProfileUpdates {
  const googleName = [metadata.full_name, metadata.name, metadata.display_name]
    .find((value): value is string => typeof value === "string" && value.trim().length > 1)?.trim() ?? "";
  const googleAvatar = [metadata.avatar_url, metadata.picture]
    .find((value): value is string => typeof value === "string" && value.startsWith("https://"));
  const updates: GoogleProfileUpdates = {};

  if (!profile.display_name.trim() && googleName) updates.display_name = googleName.slice(0, 100);
  if (!profile.avatar_url?.trim() && googleAvatar) updates.avatar_url = googleAvatar;
  return updates;
}