export type VoiceLanguage = "en-IN" | "ta-IN";

export type BrowserSpeechResult = { isFinal: boolean; 0: { transcript: string } };
export type BrowserSpeechEvent = { resultIndex: number; results: ArrayLike<BrowserSpeechResult> };
export type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: BrowserSpeechEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;
type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

export function createBrowserSpeechRecognition(language: VoiceLanguage): BrowserSpeechRecognition | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as SpeechWindow;
  const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
  if (!Recognition) return null;
  const recognition = new Recognition();
  recognition.lang = language;
  recognition.interimResults = true;
  recognition.continuous = false;
  return recognition;
}

export function speechRecognitionErrorMessage(error: string): string {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access was blocked. Allow microphone access in your browser settings, then try again.";
    case "no-speech":
      return "No speech was detected. Check your microphone and try again.";
    case "audio-capture":
      return "No microphone is available. Connect or enable a microphone, then try again.";
    case "network":
      return "Speech recognition could not connect. Check your internet connection and try again.";
    default:
      return "Voice input could not start. You can still type your question.";
  }
}

export function selectSpeechVoice(voices: SpeechSynthesisVoice[], language: VoiceLanguage): SpeechSynthesisVoice | null {
  const requested = language.toLocaleLowerCase();
  const languagePrefix = requested.slice(0, 2);
  return voices.find((voice) => voice.lang.toLocaleLowerCase() === requested)
    ?? voices.find((voice) => voice.lang.toLocaleLowerCase().startsWith(`${languagePrefix}-`))
    ?? null;
}