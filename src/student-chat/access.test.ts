import { describe, expect, it } from "vitest";
import { canUseDigiLearnChat } from "./access";

describe("DigiLearn chat account access", () => {
  it("allows student and administrator accounts, but not moderator-only accounts", () => {
    expect(canUseDigiLearnChat(false, false)).toBe(true);
    expect(canUseDigiLearnChat(true, false)).toBe(true);
    expect(canUseDigiLearnChat(true, true)).toBe(true);
    expect(canUseDigiLearnChat(false, true)).toBe(false);
  });
});