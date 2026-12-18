import { describe, expect, it } from "vitest";
import {
  chatStorageKey,
  createChat,
  loadChatState,
  mergeArchivedChats,
  parseQuizResponse,
  persistChatState,
  scoreQuiz,
  searchChats,
  type ChatStorage,
} from "./digilearn-chat-storage";

function memoryStorage(seed: Record<string, string> = {}): ChatStorage & { values: Map<string, string> } {
  const values = new Map(Object.entries(seed));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
  };
}

describe("DigiLearn chat storage", () => {
  it("keeps signed-in and guest histories in separate versioned browser keys", () => {
    expect(chatStorageKey("student-a")).not.toBe(chatStorageKey("student-b"));
    expect(chatStorageKey(null)).toContain(":guest");
  });

  it("restores and persists a conversation in its selected browser scope", () => {
    const storage = memoryStorage();
    const chat = createChat(new Date("2026-01-01T00:00:00.000Z"), "thread-1");
    const state = { chats: [chat], selectedChatId: chat.id, language: "auto" as const };
    persistChatState(storage, state, chatStorageKey("student-a"));
    expect(loadChatState(storage, chatStorageKey("student-a"))).toEqual(state);
    expect(storage.getItem(chatStorageKey("student-b"))).toBeNull();
  });

  it("searches previous conversations by title or saved message text", () => {
    const first = createChat();
    first.title = "Physics revision";
    const second = createChat();
    second.title = "New conversation";
    second.messages.push({ id: "m1", role: "user", parts: [{ type: "text", text: "Explain photosynthesis" }], metadata: { createdAt: "2026-01-01T00:00:00.000Z" } });
    expect(searchChats([first, second], "photosynthesis")).toEqual([second]);
    expect(searchChats([first, second], "physics")).toEqual([first]);
  });

  it("restores archived messages instead of letting a new blank local thread hide them", () => {
    const archived = createChat(new Date("2026-01-01T00:00:00.000Z"), "thread-1");
    archived.title = "Saved physics chat";
    archived.messages.push({
      id: "m1",
      role: "assistant",
      parts: [{ type: "text", text: "Archived answer" }],
      metadata: { createdAt: "2026-01-01T00:01:00.000Z" },
    });
    const local = createChat(new Date("2026-02-01T00:00:00.000Z"), "thread-1");
    const state = { chats: [local], selectedChatId: local.id, language: "auto" as const };

    const merged = mergeArchivedChats(state, [archived]);

    expect(merged.chats[0].title).toBe("Saved physics chat");
    expect(merged.chats[0].messages.map((message) => message.parts[0].text)).toEqual(["Archived answer"]);
  });

  it("removes the unused empty starter when archived conversations already exist", () => {
    const saved = createChat(new Date("2026-01-01T00:00:00.000Z"), "saved-thread");
    saved.title = "Older saved chat";
    const starter = createChat(new Date("2026-02-01T00:00:00.000Z"), "empty-starter");
    const state = { chats: [starter], selectedChatId: starter.id, language: "auto" as const };

    const merged = mergeArchivedChats(state, [saved]);

    expect(merged.chats.map((chat) => chat.id)).toEqual([saved.id]);
    expect(merged.selectedChatId).toBe(saved.id);
  });
});

describe("DigiLearn quiz responses", () => {
  const fiveQuestionQuiz = JSON.stringify({
    title: "Cell biology",
    questions: Array.from({ length: 5 }, (_, index) => ({
      question: `Question ${index + 1}`,
      options: ["A", "B", "C", "D"],
      correctAnswer: 1,
      explanation: "Because option B is correct.",
    })),
  });

  it("accepts exactly five four-option questions and calculates the score", () => {
    const quiz = parseQuizResponse(fiveQuestionQuiz);
    expect(quiz).not.toBeNull();
    if (!quiz) return;
    quiz.selectedAnswers = [1, 0, 1, 2, 1];
    quiz.submitted = true;
    expect(scoreQuiz(quiz)).toEqual({ correct: 3, total: 5, percentage: 60 });
  });

  it("rejects malformed or incomplete quiz output instead of rendering fake questions", () => {
    expect(parseQuizResponse("not JSON")).toBeNull();
    expect(parseQuizResponse(JSON.stringify({ title: "Short quiz", questions: [] }))).toBeNull();
  });
});