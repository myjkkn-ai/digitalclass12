const LEGACY_CHAT_PREFIXES = [
  "digilearn-ai:conversations:v1",
  "digilearn-ai:conversations:v2",
];

export function clearLegacyChatHistory(storage: Pick<Storage, "length" | "key" | "removeItem">) {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) {
    if (key && LEGACY_CHAT_PREFIXES.some((prefix) => key === prefix || key.startsWith(`${prefix}:`))) {
      storage.removeItem(key);
    }
  }
}