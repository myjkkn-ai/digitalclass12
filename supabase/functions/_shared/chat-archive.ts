export async function createArchiveConversationKey(
  userId: string | null,
  clientConversationKey: string,
  secret: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const scope = userId ? `user:${userId}` : "anonymous";
  const signed = await crypto.subtle.sign("HMAC", key, encoder.encode(`${scope}:${clientConversationKey}`));
  return Array.from(new Uint8Array(signed), (byte) => byte.toString(16).padStart(2, "0")).join("");
}