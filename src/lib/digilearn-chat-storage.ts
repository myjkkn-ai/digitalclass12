export type ChatRole = "user" | "assistant";
export type ChatLanguage = "auto" | "english" | "tamil";
export type ChatSubject =
  | "general"
  | "mathematics"
  | "physics"
  | "chemistry"
  | "biology"
  | "computer-science"
  | "english-subject"
  | "tamil-subject"
  | "other";
export type ChatStudyMode = "normal" | "awaiting_quiz_topic";

export interface ChatMessageMetadata {
  createdAt: string;
  quiz?: {
    selectedAnswers: number[];
    submitted: boolean;
  };
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  parts: Array<{ type: "text"; text: string }>;
  metadata: ChatMessageMetadata;
}

export interface SavedChat {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  studyMode: ChatStudyMode;
  subject: ChatSubject;
  messages: ChatMessage[];
}

export interface ChatState {
  chats: SavedChat[];
  selectedChatId: string;
  language: ChatLanguage;
}

export interface ChatStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DIGILEARN_STORAGE_KEY = "digilearn-ai:conversations:v1";

export const createChatId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

export const createChat = (now = new Date()): SavedChat => ({
  id: createChatId(),
  title: "New conversation",
  createdAt: now.toISOString(),
  updatedAt: now.toISOString(),
  studyMode: "normal",
  subject: "general",
  messages: [],
});

const isChat = (value: unknown): value is SavedChat => {
  if (!value || typeof value !== "object") return false;
  const chat = value as Partial<SavedChat>;
  return (
    typeof chat.id === "string" &&
    typeof chat.title === "string" &&
    typeof chat.createdAt === "string" &&
    typeof chat.updatedAt === "string" &&
    (chat.studyMode === "normal" || chat.studyMode === "awaiting_quiz_topic") &&
    Array.isArray(chat.messages) &&
    chat.messages.every(
      (message) =>
        !!message &&
        typeof message.id === "string" &&
        (message.role === "user" || message.role === "assistant") &&
        Array.isArray(message.parts) &&
        message.parts.every(
          (part) => part?.type === "text" && typeof part.text === "string",
        ) &&
        typeof message.metadata?.createdAt === "string",
    )
  );
};

export const loadChatState = (storage: ChatStorage): ChatState => {
  try {
    const stored = storage.getItem(DIGILEARN_STORAGE_KEY);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (
        parsed &&
        typeof parsed === "object" &&
        Array.isArray((parsed as Partial<ChatState>).chats)
      ) {
        const candidate = parsed as Partial<ChatState>;
        const chats = (candidate.chats?.filter(isChat) ?? []).map((chat) => ({
          ...chat,
          subject: isChatSubject(chat.subject) ? chat.subject : "general",
        }));
        if (chats.length > 0) {
          const selectedChatId = chats.some((chat) => chat.id === candidate.selectedChatId)
            ? candidate.selectedChatId ?? chats[0].id
            : chats[0].id;
          const language =
            candidate.language === "english" || candidate.language === "tamil"
              ? candidate.language
              : "auto";
          return { chats, selectedChatId, language };
        }
      }
    }
  } catch {
    // Replace inaccessible or invalid saved data with a safe empty conversation.
  }

  const firstChat = createChat();
  const initialState: ChatState = {
    chats: [firstChat],
    selectedChatId: firstChat.id,
    language: "auto",
  };

  try {
    storage.setItem(DIGILEARN_STORAGE_KEY, JSON.stringify(initialState));
  } catch {
    // The chat still works for the current visit when browser storage is disabled.
  }

  return initialState;
};

const isChatSubject = (value: unknown): value is ChatSubject =>
  value === "general" ||
  value === "mathematics" ||
  value === "physics" ||
  value === "chemistry" ||
  value === "biology" ||
  value === "computer-science" ||
  value === "english-subject" ||
  value === "tamil-subject" ||
  value === "other";

export const persistChatState = (storage: ChatStorage, state: ChatState): void => {
  try {
    storage.setItem(DIGILEARN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota/private browsing errors must not block chat interactions.
  }
};