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

export interface ChatAttachment {
  name: string;
  mimeType: string;
  size: number;
  storagePath: string;
}

export interface ChatQuizQuestion {
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
}

export interface ChatQuiz {
  title: string;
  questions: ChatQuizQuestion[];
  selectedAnswers: number[];
  submitted: boolean;
}

export interface ChatMessageMetadata {
  createdAt: string;
  attachments?: ChatAttachment[];
  quiz?: ChatQuiz;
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

export const DIGILEARN_STORAGE_KEY = "digilearn-ai:conversations:v2";
export const LEGACY_DIGILEARN_STORAGE_KEY = "digilearn-ai:conversations:v1";

export const chatStorageKey = (userId: string | null | undefined) =>
  `${DIGILEARN_STORAGE_KEY}:${userId || "guest"}`;

export const createChatId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

export const createChat = (now = new Date(), id = createChatId()): SavedChat => ({
  id,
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
        typeof message.metadata?.createdAt === "string" &&
        (message.metadata.attachments === undefined || message.metadata.attachments.every(isChatAttachment)) &&
        (message.metadata.quiz === undefined || isChatQuiz(message.metadata.quiz)),
    )
  );
};

export const loadChatState = (
  storage: ChatStorage,
  key = chatStorageKey(null),
): ChatState => {
  try {
    const stored = storage.getItem(key) ?? (key === chatStorageKey(null)
      ? storage.getItem(LEGACY_DIGILEARN_STORAGE_KEY)
      : null);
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
    storage.setItem(key, JSON.stringify(initialState));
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

export const persistChatState = (
  storage: ChatStorage,
  state: ChatState,
  key = chatStorageKey(null),
): void => {
  try {
    storage.setItem(key, JSON.stringify(state));
  } catch {
    // Storage quota/private browsing errors must not block chat interactions.
  }
};

export const searchChats = (chats: SavedChat[], query: string): SavedChat[] => {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return chats;
  return chats.filter((chat) =>
    chat.title.toLocaleLowerCase().includes(normalizedQuery) ||
    chat.messages.some((message) => message.parts.some((part) => part.text.toLocaleLowerCase().includes(normalizedQuery))),
  );
};

export const mergeArchivedChats = (state: ChatState, archivedChats: SavedChat[]): ChatState => {
  const localById = new Map(state.chats.map((chat) => [chat.id, chat]));
  const merged = new Map<string, SavedChat>();
  for (const archived of archivedChats) {
    const local = localById.get(archived.id);
    const localIsNewer = !!local && local.updatedAt > archived.updatedAt &&
      (local.messages.length > 0 || archived.messages.length === 0);
    merged.set(archived.id, local ? {
      ...archived,
      ...(localIsNewer ? local : {}),
      title: localIsNewer && local.title !== "New conversation" ? local.title : archived.title,
      messages: localIsNewer ? local.messages : archived.messages,
      updatedAt: local.updatedAt > archived.updatedAt ? local.updatedAt : archived.updatedAt,
    } : archived);
  }
  for (const local of state.chats) {
    if (merged.has(local.id)) continue;
    const unusedEmptyStarter = archivedChats.length > 0 && local.title === "New conversation" &&
      local.messages.length === 0 && (local.id !== state.selectedChatId || state.chats.length === 1);
    if (!unusedEmptyStarter) merged.set(local.id, local);
  }
  const chats = [...merged.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (!chats.length) {
    const firstChat = createChat();
    return { ...state, chats: [firstChat], selectedChatId: firstChat.id };
  }
  const selectedChatId = chats.some((chat) => chat.id === state.selectedChatId) ? state.selectedChatId : chats[0].id;
  return { ...state, chats, selectedChatId };
};

export const chatMessageMetadataFromUnknown = (value: unknown, createdAt: string): ChatMessageMetadata => {
  if (!value || typeof value !== "object") return { createdAt };
  const metadata = value as Partial<ChatMessageMetadata>;
  return {
    createdAt,
    ...(Array.isArray(metadata.attachments) ? { attachments: metadata.attachments.filter(isChatAttachment) } : {}),
    ...(isChatQuiz(metadata.quiz) ? { quiz: metadata.quiz } : {}),
  };
};

export const parseQuizResponse = (text: string): ChatQuiz | null => {
  const json = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as { title?: unknown; questions?: unknown };
    if (typeof value.title !== "string" || !Array.isArray(value.questions) || value.questions.length !== 5) return null;
    const questions: ChatQuizQuestion[] = [];
    for (const item of value.questions) {
      if (!item || typeof item !== "object") return null;
      const question = item as Partial<ChatQuizQuestion>;
      if (
        typeof question.question !== "string" ||
        !Array.isArray(question.options) || question.options.length !== 4 ||
        !question.options.every((option) => typeof option === "string") ||
        typeof question.correctAnswer !== "number" || !Number.isInteger(question.correctAnswer) || question.correctAnswer < 0 || question.correctAnswer > 3 ||
        typeof question.explanation !== "string"
      ) return null;
      questions.push({
        question: question.question,
        options: question.options,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,
      });
    }
    return { title: value.title, questions, selectedAnswers: [], submitted: false };
  } catch {
    return null;
  }
};

export const scoreQuiz = (quiz: ChatQuiz) => {
  const correct = quiz.questions.reduce(
    (total, question, index) => total + (quiz.selectedAnswers[index] === question.correctAnswer ? 1 : 0),
    0,
  );
  return { correct, total: quiz.questions.length, percentage: quiz.questions.length ? Math.round((correct / quiz.questions.length) * 100) : 0 };
};

const isChatAttachment = (value: unknown): value is ChatAttachment => {
  if (!value || typeof value !== "object") return false;
  const attachment = value as Partial<ChatAttachment>;
  return typeof attachment.name === "string" && typeof attachment.mimeType === "string" &&
    typeof attachment.size === "number" && typeof attachment.storagePath === "string";
};

const isChatQuiz = (value: unknown): value is ChatQuiz => {
  if (!value || typeof value !== "object") return false;
  const quiz = value as Partial<ChatQuiz>;
  return typeof quiz.title === "string" && Array.isArray(quiz.questions) && quiz.questions.length === 5 &&
    quiz.questions.every((question) => !!question && typeof question.question === "string" &&
      Array.isArray(question.options) && question.options.length === 4 &&
      typeof question.correctAnswer === "number" && typeof question.explanation === "string") &&
    Array.isArray(quiz.selectedAnswers) && quiz.selectedAnswers.every((answer) => typeof answer === "number") &&
    typeof quiz.submitted === "boolean";
};