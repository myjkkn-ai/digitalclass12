import { describe, expect, it } from "vitest";
import {
  createChatThread,
  chatStorageKey,
  readChatThreads,
  titleFromFirstQuestion,
  writeChatThreads,
} from "./storage";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

describe("DigiLearn browser chat history", () => {
  it("saves and restores multiple independent conversations in this browser", () => {
    const storage = new MemoryStorage();
    const first = { ...createChatThread("thread-a", "2026-01-01T00:00:00.000Z"), title: "Physics" };
    const second = { ...createChatThread("thread-b", "2026-01-02T00:00:00.000Z"), title: "Tamil" };

    expect(writeChatThreads(storage, "student-a", [first, second])).toBe(true);
    expect(readChatThreads(storage, "student-a")).toEqual([second, first]);
    expect(storage.getItem(chatStorageKey("student-a"))).toContain("thread-a");
    expect(readChatThreads(storage, "student-b")).toEqual([]);
  });

  it("ignores malformed browser data without crashing", () => {
    const storage = new MemoryStorage();
    storage.setItem(chatStorageKey("student-a"), "not-json");
    expect(readChatThreads(storage, "student-a")).toEqual([]);
  });

  it("creates a concise readable title from the first question", () => {
    expect(titleFromFirstQuestion("  Explain   Newton's second law  ")).toBe("Explain Newton's second law");
    const longTitle = titleFromFirstQuestion("A question that should be shortened because it is much too long for a small sidebar row");
    expect(longTitle.length).toBeLessThanOrEqual(48);
    expect(longTitle.endsWith("…")).toBe(true);
  });
});