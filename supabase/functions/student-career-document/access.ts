export function isUserCurrentlyActive(bannedUntil: string | null | undefined, now = Date.now()): boolean {
  if (!bannedUntil) return true;
  const expiry = Date.parse(bannedUntil);
  return Number.isFinite(expiry) && expiry <= now;
}

export function storagePathBelongsToProfile(profileId: string, storagePath: string): boolean {
  const segments = storagePath.split("/");
  return segments.length === 2
    && segments[0] === profileId
    && segments[1].length > 0
    && segments[1] !== "."
    && segments[1] !== "..";
}

export function contentDisposition(filename: string, download: boolean): string {
  const safeFallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encodedFilename = encodeURIComponent(filename).replace(/['()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${download ? "attachment" : "inline"}; filename="${safeFallback}"; filename*=UTF-8''${encodedFilename}`;
}