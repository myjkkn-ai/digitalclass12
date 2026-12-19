import { describe, expect, it } from "vitest";
import { selectSpeechVoice, speechRecognitionErrorMessage } from "./voice";

describe("DigiLearn AI voice controls", () => {
  it("selects an exact English or Tamil voice before a regional fallback", () => {
    const voices = [
      { lang: "en-US" },
      { lang: "ta-IN" },
      { lang: "en-IN" },
    ] as SpeechSynthesisVoice[];
    expect(selectSpeechVoice(voices, "en-IN")?.lang).toBe("en-IN");
    expect(selectSpeechVoice(voices, "ta-IN")?.lang).toBe("ta-IN");
  });

  it("falls back safely when the requested voice is not installed", () => {
    expect(selectSpeechVoice([{ lang: "en-GB" } as SpeechSynthesisVoice], "ta-IN")).toBeNull();
  });

  it("explains microphone permission and missing-speech errors in plain language", () => {
    expect(speechRecognitionErrorMessage("not-allowed")).toContain("Microphone access was blocked");
    expect(speechRecognitionErrorMessage("no-speech")).toContain("No speech was detected");
    expect(speechRecognitionErrorMessage("audio-capture")).toContain("No microphone is available");
  });
});