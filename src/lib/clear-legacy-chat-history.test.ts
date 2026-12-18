import { describe, expect, it } from "vitest";
import { clearLegacyChatHistory } from "./clear-legacy-chat-history";

class MemoryStorage {
  private entries = new Map<string, string>();
  get length() { return this.entries.size; }
  key(index: number) { return [...this.entries.keys()][index] ?? null; }
  removeItem(key: string) { this.entries.delete(key); }
  setItem(key: string, value: string) { this.entries.set(key, value); }
  getItem(key: string) { return this.entries.get(key) ?? null; }
}

describe("clearLegacyChatHistory", () => {
  it("removes legacy and versioned DigiLearn chat records without touching other browser data", () => {
    const storage = new MemoryStorage();
    storage.setItem("digilearn-ai:conversations:v1", "old");
    storage.setItem("digilearn-ai:conversations:v2:user-123", "saved");
    storage.setItem("digilearn-admin-theme", "dark");
    storage.setItem("other-app:data", "keep");

    clearLegacyChatHistory(storage);

    expect(storage.getItem("digilearn-ai:conversations:v1")).toBeNull();
    expect(storage.getItem("digilearn-ai:conversations:v2:user-123")).toBeNull();
    expect(storage.getItem("digilearn-admin-theme")).toBe("dark");
    expect(storage.getItem("other-app:data")).toBe("keep");
  });
});