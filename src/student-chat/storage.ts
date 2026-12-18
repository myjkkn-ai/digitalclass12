export const DIGILEARN_CHAT_STORAGE_PREFIX = "digilearn-ai:conversations:v3:";

export function chatStorageKey(studentId: string): string {
  return `${DIGILEARN_CHAT_STORAGE_PREFIX}${studentId}`;
}

export type DigiLearnChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export type DigiLearnChatThread = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: DigiLearnChatMessage[];
};

type ChatStorage = Pick<Storage, "getItem" | "setItem">;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isChatMessage(value: unknown): value is DigiLearnChatMessage {
  return isRecord(value)
    && typeof value.id === "string"
    && (value.role === "user" || value.role === "assistant")
    && typeof value.content === "string"
    && typeof value.createdAt === "string";
}

function isChatThread(value: unknown): value is DigiLearnChatThread {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.title === "string"
    && typeof value.createdAt === "string"
    && typeof value.updatedAt === "string"
    && Array.isArray(value.messages)
    && value.messages.every(isChatMessage);
}

export function readChatThreads(storage: ChatStorage, studentId: string): DigiLearnChatThread[] {
  try {
    const raw = storage.getItem(chatStorageKey(studentId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const unique = new Map<string, DigiLearnChatThread>();
    for (const item of parsed) {
      if (isChatThread(item)) unique.set(item.id, item);
    }
    return [...unique.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  } catch {
    return [];
  }
}

export function writeChatThreads(storage: ChatStorage, studentId: string, threads: DigiLearnChatThread[]): boolean {
  try {
    storage.setItem(chatStorageKey(studentId), JSON.stringify(threads));
    return true;
  } catch {
    return false;
  }
}

export function createChatThread(id: string, now = new Date().toISOString()): DigiLearnChatThread {
  return { id, title: "New chat", createdAt: now, updatedAt: now, messages: [] };
}

export function titleFromFirstQuestion(question: string): string {
  const normalized = question.trim().replace(/\s+/g, " ");
  if (normalized.length <= 48) return normalized || "New chat";
  return `${normalized.slice(0, 47).trimEnd()}…`;
}