export type UserHistoryEntry = { content: string };

export function toServerUserMessages(entries: UserHistoryEntry[]) {
  return entries.map(({ content }) => ({ role: "user" as const, content }));
}