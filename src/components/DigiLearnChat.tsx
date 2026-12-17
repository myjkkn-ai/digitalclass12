import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Copy,
  Flag,
  Mic,
  MicOff,
  MessageCircle,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { createMathPlugin } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import "katex/dist/katex.min.css";
import "streamdown/styles.css";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputButton,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import {
  createChat,
  createChatId,
  loadChatState,
  persistChatState,
  type ChatLanguage,
  type ChatMessage,
  type ChatState,
  type ChatSubject,
  type SavedChat,
} from "@/lib/digilearn-chat-storage";

const subjects: Array<{ value: ChatSubject; label: string }> = [
  { value: "general", label: "Class 12 — General" },
  { value: "mathematics", label: "Mathematics" },
  { value: "physics", label: "Physics" },
  { value: "chemistry", label: "Chemistry" },
  { value: "biology", label: "Biology" },
  { value: "computer-science", label: "Computer Science" },
  { value: "english-subject", label: "English" },
  { value: "tamil-subject", label: "Tamil" },
  { value: "other", label: "Other" },
];

const quickPrompts = [
  "Ask a question",
  "Generate short notes",
  "Practice quiz questions",
  "Explain a lesson",
  "Important exam questions",
];

const followUpPrompts = [
  "Explain that more simply",
  "Give me another example",
  "Turn this into a 5-mark answer",
];

const mathPlugin = createMathPlugin({ singleDollarTextMath: true });
const responsePlugins = { cjk, code, math: mathPlugin, mermaid };

const messageText = (message: ChatMessage) =>
  message.parts.map((part) => part.text).join("");

const renderableMarkdown = (text: string) => text
  .replace(/\\\[([\s\S]*?)\\\]/g, (_, formula: string) => `\n\n$$\n${formula.trim()}\n$$\n\n`)
  .replace(/\\\((.+?)\\\)/g, (_, formula: string) => `$${formula}$`);

const formatTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
};

const makeMessage = (role: ChatMessage["role"], text: string): ChatMessage => ({
  id: createChatId(),
  role,
  parts: [{ type: "text", text }],
  metadata: { createdAt: new Date().toISOString() },
});

interface SpeechResultLike {
  0?: { transcript: string };
  isFinal: boolean;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: SpeechResultLike[] }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const getSpeechRecognition = (): SpeechRecognitionConstructor | undefined => {
  const browser = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
};

const DigiLearnChat = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [chatState, setChatState] = useState<ChatState | null>(null);
  const [prompt, setPrompt] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [reportingMessageId, setReportingMessageId] = useState<string | null>(null);
  const [reportText, setReportText] = useState("");
  const [ratedMessages, setRatedMessages] = useState<Record<string, number>>({});
  const [showStudentFeedback, setShowStudentFeedback] = useState(false);
  const [studentFeedbackCategory, setStudentFeedbackCategory] = useState<"suggestion" | "issue">("suggestion");
  const [studentFeedbackText, setStudentFeedbackText] = useState("");
  const [submittingStudentFeedback, setSubmittingStudentFeedback] = useState(false);
  const isSendingRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceBaseRef = useRef("");
  const activeChat = chatState?.chats.find((chat) => chat.id === chatState.selectedChatId)
    ?? chatState?.chats[0]
    ?? null;
  const lastMessage = activeChat?.messages[activeChat.messages.length - 1] ?? null;
  const { data: managedQuestions = [] } = useQuery({
    queryKey: ["student-suggested-questions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chatbot_suggested_questions")
        .select("id,question")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data;
    },
    staleTime: 60_000,
  });

  useEffect(() => {
    if (typeof window !== "undefined") setChatState(loadChatState(window.localStorage));
  }, []);

  useEffect(() => {
    if (chatState && typeof window !== "undefined") {
      persistChatState(window.localStorage, chatState);
    }
  }, [chatState]);

  useEffect(() => {
    if (isOpen) {
      window.requestAnimationFrame(() => {
        document.getElementById("digilearn-question")?.focus();
      });
    }
  }, [isOpen, activeChat?.id]);

  useEffect(() => () => {
    recognitionRef.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const updateChat = (chatId: string, update: (chat: SavedChat) => SavedChat) => {
    setChatState((current) => current
      ? { ...current, chats: current.chats.map((chat) => chat.id === chatId ? update(chat) : chat) }
      : current);
  };

  const updateMessage = (chatId: string, messageId: string, update: (message: ChatMessage) => ChatMessage) => {
    updateChat(chatId, (chat) => ({
      ...chat,
      updatedAt: new Date().toISOString(),
      messages: chat.messages.map((message) => message.id === messageId ? update(message) : message),
    }));
  };

  const startNewChat = () => {
    setChatState((current) => {
      if (!current) return current;
      const chat = createChat();
      return { ...current, chats: [chat, ...current.chats], selectedChatId: chat.id };
    });
    setPrompt("");
  };

  const clearActiveChat = () => {
    if (!activeChat) return;
    updateChat(activeChat.id, (chat) => ({
      ...chat,
      title: "New conversation",
      messages: [],
      studyMode: "normal",
      updatedAt: new Date().toISOString(),
    }));
    setPrompt("");
  };

  const requestAnswer = async (
    chatId: string,
    conversationTitle: string,
    assistantMessageId: string,
    messages: Array<{ id: string; role: ChatMessage["role"]; content: string; createdAt: string }>,
    language: ChatLanguage,
    subject: ChatSubject,
  ) => {
    if (isSendingRef.current) return;
    isSendingRef.current = true;
    setIsSending(true);
    let answer = "";

    const appendDelta = (delta: string) => {
      answer += delta;
      updateMessage(chatId, assistantMessageId, (message) => ({
        ...message,
        parts: [{ type: "text", text: answer }],
      }));
    };

    try {
      const endpoint = import.meta.env.VITE_SUPABASE_URL;
      const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      if (!endpoint || !publishableKey) {
        throw new Error("The learning assistant is unavailable right now. Please try again later.");
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token ?? publishableKey;
      const response = await fetch(`${endpoint}/functions/v1/digilearn-chat`, {
        method: "POST",
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages,
          language,
          subject,
          mode: "chat",
          conversationKey: chatId,
          conversationTitle,
          assistantMessageKey: assistantMessageId,
        }),
      });

      if (!response.ok || !response.body) {
        const errorBody = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(errorBody?.error ?? "The learning assistant is temporarily unavailable. Please try again shortly.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamError = "";
      let responseCompleted = false;

      const consumeFrame = (frame: string) => {
        const dataLine = frame.split(/\r?\n/).find((line) => line.startsWith("data: "));
        if (!dataLine) return;
        let event: { type?: string; text?: string; message?: string };
        try {
          event = JSON.parse(dataLine.slice(6)) as typeof event;
        } catch {
          streamError = "The assistant returned an unreadable response. Please regenerate it.";
          return;
        }
        if (event.type === "delta" && event.text) appendDelta(event.text);
        if (event.type === "done") responseCompleted = true;
        if (event.type === "error") {
          streamError = event.message ?? "The learning assistant is temporarily unavailable. Please try again shortly.";
        }
        if (event.type === "warning" && event.message) toast.warning(event.message);
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? "";
        frames.forEach(consumeFrame);
      }
      buffer += decoder.decode();
      if (buffer.trim()) consumeFrame(buffer);

      if (streamError) throw new Error(streamError);
      if (!responseCompleted) {
        throw new Error("The answer ended before it was complete. The text shown may be partial—please regenerate it.");
      }
      if (!answer.trim()) throw new Error("I couldn’t create an answer just now. Please try again.");
    } catch (error) {
      const detail = error instanceof Error
        ? error.message
        : "The learning assistant is temporarily unavailable. Please try again shortly.";
      const safeText = answer.trim()
        ? `${answer}\n\n> ${detail}`
        : detail;
      updateMessage(chatId, assistantMessageId, (message) => ({
        ...message,
        parts: [{ type: "text", text: safeText }],
      }));
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const sendMessage = async (rawPrompt: string) => {
    const text = rawPrompt.trim();
    if (!text || !activeChat || isSendingRef.current) return;

    const userMessage = makeMessage("user", text);
    const assistantMessage = makeMessage("assistant", "");
    const history = activeChat.messages
      .filter((message) => messageText(message).trim().length > 0)
      .map((message) => ({ id: message.id, role: message.role, content: messageText(message), createdAt: message.metadata.createdAt }));
    const chatId = activeChat.id;

    updateChat(chatId, (chat) => ({
      ...chat,
      title: chat.messages.length === 0 ? text.slice(0, 48) : chat.title,
      updatedAt: userMessage.metadata.createdAt,
      messages: [...chat.messages, userMessage, assistantMessage],
    }));
    setPrompt("");
    await requestAnswer(
      chatId,
      activeChat.messages.length === 0 ? text.slice(0, 48) : activeChat.title,
      assistantMessage.id,
      [...history, { id: userMessage.id, role: "user", content: text, createdAt: userMessage.metadata.createdAt }],
      chatState?.language ?? "auto",
      activeChat.subject,
    );
    window.requestAnimationFrame(() => document.getElementById("digilearn-question")?.focus());
  };

  const regenerateAnswer = async (assistantMessageId: string) => {
    if (!activeChat || isSendingRef.current) return;
    const assistantIndex = activeChat.messages.findIndex((message) => message.id === assistantMessageId);
    if (assistantIndex !== activeChat.messages.length - 1) return;
    let userIndex = assistantIndex - 1;
    while (userIndex >= 0 && activeChat.messages[userIndex].role !== "user") userIndex -= 1;
    if (userIndex < 0) return;

    const latestUser = activeChat.messages[userIndex];
    const latestUserText = messageText(latestUser);
    const history = activeChat.messages
      .slice(0, userIndex)
      .filter((message) => messageText(message).trim().length > 0)
      .map((message) => ({ id: message.id, role: message.role, content: messageText(message), createdAt: message.metadata.createdAt }));
    const answer = activeChat.messages[assistantIndex];
    updateMessage(activeChat.id, assistantMessageId, (message) => ({
      ...message,
      metadata: { ...message.metadata, createdAt: new Date().toISOString() },
      parts: [{ type: "text", text: "" }],
    }));
    await requestAnswer(
      activeChat.id,
      activeChat.title,
      assistantMessageId,
      [...history, { id: latestUser.id, role: "user", content: latestUserText, createdAt: latestUser.metadata.createdAt }],
      chatState?.language ?? "auto",
      activeChat.subject,
    );
    window.requestAnimationFrame(() => document.getElementById("digilearn-question")?.focus());
    void answer;
  };

  const submitFeedback = async (messageId: string, rating: number, report = "") => {
    if (!activeChat) return;
    const { error } = await supabase.functions.invoke("chatbot-feedback", {
      body: { kind: "response", conversationKey: activeChat.id, messageKey: messageId, rating, report },
    });
    if (error) {
      toast.error("Feedback couldn’t be saved. Please try again.");
      return;
    }
    setRatedMessages((current) => ({ ...current, [messageId]: rating }));
    setReportingMessageId(null);
    setReportText("");
    toast.success(rating <= 2 ? "Thanks. The response was reported for review." : "Thanks for rating this answer.");
  };

  const submitStudentFeedback = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = studentFeedbackText.trim();
    if (!message || submittingStudentFeedback) return;
    setSubmittingStudentFeedback(true);
    const { error } = await supabase.functions.invoke("chatbot-feedback", {
      body: { kind: "general", category: studentFeedbackCategory, message },
    });
    if (error) toast.error("Your feedback couldn’t be saved. Please try again.");
    else {
      setShowStudentFeedback(false);
      setStudentFeedbackText("");
      toast.success("Thanks for helping improve DigiLearn AI.");
    }
    setSubmittingStudentFeedback(false);
  };

  const selectSubject = (value: string) => {
    if (!activeChat || !subjects.some((subject) => subject.value === value)) return;
    updateChat(activeChat.id, (chat) => ({
      ...chat,
      subject: value as ChatSubject,
      updatedAt: new Date().toISOString(),
    }));
  };

  const setLanguage = (language: string) => {
    if (language !== "auto" && language !== "english" && language !== "tamil") return;
    setChatState((current) => current ? { ...current, language: language as ChatLanguage } : current);
  };

  const copyAnswer = async (text: string) => {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard access is unavailable.");
      await navigator.clipboard.writeText(text);
      toast.success("Answer copied.");
    } catch {
      toast.error("Couldn’t copy this answer. Please select and copy it manually.");
    }
  };

  const speakAnswer = (messageId: string, text: string) => {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      toast.error("Text-to-speech isn’t available in this browser.");
      return;
    }
    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) {
      toast.error("No text-to-speech voice is available in this browser.");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    const answerIsTamil = /[\u0B80-\u0BFF]/.test(text);
    utterance.lang = chatState?.language === "tamil" || (chatState?.language === "auto" && answerIsTamil)
      ? "ta-IN"
      : "en-IN";
    utterance.voice = voices.find((voice) => voice.lang.toLowerCase().startsWith(utterance.lang.slice(0, 2))) ?? voices[0];
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = (event) => {
      setSpeakingMessageId(null);
      if (event.error !== "canceled" && event.error !== "interrupted") {
        toast.error("Your browser couldn’t read this answer aloud.");
      }
    };
    setSpeakingMessageId(messageId);
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingMessageId(null);
      toast.error("Your browser couldn’t read this answer aloud.");
    }
  };

  const toggleVoiceInput = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      setIsListening(false);
      return;
    }
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      toast.error("Voice input isn’t supported in this browser. You can type your question instead.");
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = chatState?.language === "tamil" ? "ta-IN" : "en-IN";
      recognition.interimResults = true;
      recognition.continuous = false;
      voiceBaseRef.current = prompt.trim() ? `${prompt.trim()} ` : "";
      recognition.onresult = (event) => {
        const finalWords: string[] = [];
        const interimWords: string[] = [];
        for (const result of event.results) {
          const transcript = result[0]?.transcript?.trim();
          if (!transcript) continue;
          (result.isFinal ? finalWords : interimWords).push(transcript);
        }
        const transcript = [...finalWords, ...interimWords].join(" ");
        setPrompt(`${voiceBaseRef.current}${transcript}`.slice(0, 12000));
      };
      recognition.onerror = ({ error }) => {
        setIsListening(false);
        recognitionRef.current = null;
        toast.error(error === "no-speech" ? "No speech was heard. Please try again." : "Voice input couldn’t start. Please type your question instead.");
      };
      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      toast.error("Voice input couldn’t start. Please type your question instead.");
    }
  };

  const setSuggestedPrompt = (text: string) => {
    setPrompt(text);
    window.requestAnimationFrame(() => document.getElementById("digilearn-question")?.focus());
  };

  return (
    <div className="fixed bottom-4 left-4 z-[60] flex flex-col items-start gap-3">
      {isOpen && (
        <section
          aria-label="DigiLearn AI chat"
          aria-modal="false"
          className="relative flex h-[min(44rem,calc(100dvh-5rem))] w-[min(25rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-xl"
          role="dialog"
        >
          <header className="flex items-center gap-3 border-b bg-background px-4 py-3">
            <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-bold tracking-tight text-primary-foreground">
              DL
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-semibold">DigiLearn AI</h2>
              <p className="text-xs text-muted-foreground">Your Smart Learning Assistant</p>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Close chat" onClick={() => setIsOpen(false)}>
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </header>

          <div className="flex items-center gap-2 border-b px-3 py-2">
            <Select
              value={activeChat?.id ?? ""}
              onValueChange={(id) => setChatState((current) => current ? { ...current, selectedChatId: id } : current)}
            >
              <SelectTrigger aria-label="Choose conversation" className="h-9 min-w-0 flex-1">
                <SelectValue placeholder="Conversation" />
              </SelectTrigger>
              <SelectContent>
                {chatState?.chats.map((chat) => (
                  <SelectItem key={chat.id} value={chat.id}>{chat.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={chatState?.language ?? "auto"} onValueChange={setLanguage}>
              <SelectTrigger aria-label="Response language" className="h-9 w-28 shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto</SelectItem>
                <SelectItem value="english">English</SelectItem>
                <SelectItem value="tamil">தமிழ்</SelectItem>
              </SelectContent>
            </Select>
            <Button type="button" variant="ghost" size="icon" aria-label="Start a new conversation" onClick={startNewChat}>
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Clear conversation" onClick={clearActiveChat} disabled={!activeChat?.messages.length || isSending}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="flex items-center gap-2 border-b px-3 py-2">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">Subject</span>
            <Select value={activeChat?.subject ?? "general"} onValueChange={selectSubject}>
              <SelectTrigger aria-label="Select subject" className="h-8 min-w-0 flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((subject) => (
                  <SelectItem key={subject.value} value={subject.value}>{subject.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Conversation className="min-h-0 flex-1">
            <ConversationContent className="gap-4 p-4">
              {!activeChat?.messages.length ? (
                <ConversationEmptyState className="h-full min-h-[18rem] items-stretch justify-start gap-4 p-0 text-left">
                  <Message from="assistant" className="max-w-full">
                    <div className="text-xs font-semibold text-muted-foreground">DigiLearn AI</div>
                    <MessageContent className="max-w-full rounded-lg bg-muted px-3 py-2.5 text-sm leading-relaxed">
                      Hello Student! 👋 Welcome to DigiLearn AI. What would you like to learn today?
                    </MessageContent>
                  </Message>
                  <div className="flex flex-wrap gap-2">
                    {[...managedQuestions.map((item) => item.question), ...quickPrompts].slice(0, 8).map((item) => (
                      <Button key={item} type="button" variant="outline" size="sm" className="h-auto whitespace-normal py-1.5 text-left" onClick={() => setSuggestedPrompt(item)}>
                        {item}
                      </Button>
                    ))}
                  </div>
                </ConversationEmptyState>
              ) : activeChat.messages.map((message) => {
                const isUser = message.role === "user";
                const text = messageText(message);
                const isLatestAssistant = !isUser && message.id === lastMessage?.id;
                const isPending = !text && isSending && isLatestAssistant;
                if (!text && !isPending) return null;

                return (
                  <Message key={message.id} from={message.role} className="max-w-full gap-1">
                    {!isUser && <div className="text-xs font-semibold text-muted-foreground">DigiLearn AI</div>}
                    <MessageContent className={isUser ? "max-w-[92%] break-words" : "max-w-full break-words px-0 py-0"}>
                      {isPending ? (
                        <Shimmer className="text-sm">Thinking…</Shimmer>
                      ) : (
                        <MessageResponse
                          mode={isSending && isLatestAssistant ? "streaming" : "static"}
                          isAnimating={isSending && isLatestAssistant}
                          plugins={responsePlugins}
                        >
                          {renderableMarkdown(text)}
                        </MessageResponse>
                      )}
                    </MessageContent>
                    <MessageActions className="mt-0 min-h-7 text-[11px] text-muted-foreground">
                      <time dateTime={message.metadata.createdAt}>{formatTime(message.metadata.createdAt)}</time>
                      {!isUser && text && (
                        <>
                          <MessageAction
                            aria-label="Copy answer"
                            className="h-7 w-7"
                            tooltip="Copy answer"
                            onClick={() => void copyAnswer(text)}
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </MessageAction>
                          <MessageAction
                            aria-label={speakingMessageId === message.id ? "Stop reading answer" : "Read answer aloud"}
                            className="h-7 w-7"
                            tooltip={speakingMessageId === message.id ? "Stop reading" : "Read aloud"}
                            onClick={() => speakAnswer(message.id, text)}
                          >
                            {speakingMessageId === message.id
                              ? <X className="h-3.5 w-3.5" aria-hidden="true" />
                              : <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          </MessageAction>
                          {isLatestAssistant && !isSending && (
                            <MessageAction
                              aria-label="Regenerate answer"
                              className="h-7 w-7"
                              tooltip="Regenerate answer"
                              onClick={() => void regenerateAnswer(message.id)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            </MessageAction>
                          )}
                          {!isSending && (
                            ratedMessages[message.id] ? (
                              <span className="ml-1 inline-flex items-center gap-1 text-[10px] text-muted-foreground" aria-label="Your rating was saved">
                                {ratedMessages[message.id] <= 2 ? <ThumbsDown className="size-3.5" /> : <ThumbsUp className="size-3.5" />} Feedback saved
                              </span>
                            ) : (
                              <>
                                <MessageAction aria-label="Rate answer helpful" className="h-7 w-7" tooltip="Helpful" onClick={() => void submitFeedback(message.id, 5)}><ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" /></MessageAction>
                                <MessageAction aria-label="Report answer" className="h-7 w-7" tooltip="Report this answer" onClick={() => { setReportingMessageId(message.id); setReportText(""); }}><ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" /></MessageAction>
                              </>
                            )
                          )}
                        </>
                      )}
                    </MessageActions>
                    {reportingMessageId === message.id && (
                      <form className="space-y-2 rounded-lg border bg-muted/25 p-3" onSubmit={(event) => { event.preventDefault(); void submitFeedback(message.id, 1, reportText.trim()); }}>
                        <label htmlFor={`report-${message.id}`} className="text-xs font-medium">What should we review about this answer?</label>
                        <textarea id={`report-${message.id}`} value={reportText} onChange={(event) => setReportText(event.target.value)} maxLength={2000} rows={2} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" placeholder="Optional details help the teaching team investigate." />
                        <div className="flex justify-end gap-2"><Button type="button" size="sm" variant="ghost" onClick={() => setReportingMessageId(null)}>Cancel</Button><Button type="submit" size="sm"><Flag className="mr-1 size-3.5" />Send report</Button></div>
                      </form>
                    )}
                    {isLatestAssistant && !isSending && text && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {followUpPrompts.map((item) => (
                          <Button key={item} type="button" variant="outline" size="sm" className="h-auto whitespace-normal px-2 py-1 text-xs" onClick={() => setSuggestedPrompt(item)}>
                            {item}
                          </Button>
                        ))}
                      </div>
                    )}
                  </Message>
                );
              })}
            </ConversationContent>
          </Conversation>

          <PromptInput
            className="border-t bg-background p-3"
            onSubmit={({ text }) => sendMessage(text)}
          >
            <p className="mb-2 px-1 text-[10px] leading-4 text-muted-foreground">Authorized school administrators may review saved chats. Archives stay until an administrator deletes them; clearing here removes your browser copy.</p>
            <PromptInputTextarea
              id="digilearn-question"
              aria-label="Your learning question"
              autoFocus
              className="max-h-28 min-h-12 resize-none border-0 shadow-none focus-visible:ring-0"
              maxLength={12000}
              placeholder="Ask a question about your studies…"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
            />
            <PromptInputFooter className="border-t px-2 py-1.5">
              <PromptInputTools>
                <PromptInputButton
                  aria-label={isListening ? "Stop voice input" : "Start voice input"}
                  className={isListening ? "text-destructive" : ""}
                  onClick={toggleVoiceInput}
                  title={isListening ? "Stop voice input" : "Speak your question"}
                >
                  {isListening
                    ? <MicOff className="h-4 w-4" aria-hidden="true" />
                    : <Mic className="h-4 w-4" aria-hidden="true" />}
                </PromptInputButton>
                {isListening && <span className="text-xs text-muted-foreground">Listening…</span>}
              </PromptInputTools>
              <PromptInputSubmit
                aria-label="Send message"
                status={isSending ? "submitted" : "ready"}
                disabled={!prompt.trim() || !activeChat || isSending}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </PromptInputSubmit>
            </PromptInputFooter>
          </PromptInput>
          <div className="flex items-center justify-between gap-2 bg-background px-3 pb-2 text-[11px] text-muted-foreground"><span>For textbook-specific answers, share the relevant page.</span><Button type="button" variant="link" size="sm" className="h-auto shrink-0 p-0 text-[11px]" onClick={() => setShowStudentFeedback((value) => !value)}>{showStudentFeedback ? "Close feedback" : "Share feedback"}</Button></div>
          {showStudentFeedback && <form onSubmit={submitStudentFeedback} className="absolute inset-x-2 bottom-9 z-10 max-h-[55%] space-y-2 overflow-y-auto rounded-xl border bg-card p-3 shadow-lg"><div className="flex items-center justify-between gap-2"><label htmlFor="student-feedback-category" className="text-xs font-medium">Feedback type</label><Button type="button" size="sm" variant="ghost" onClick={() => setShowStudentFeedback(false)}>Close</Button></div><select id="student-feedback-category" value={studentFeedbackCategory} onChange={(event) => setStudentFeedbackCategory(event.target.value as "suggestion" | "issue")} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="suggestion">Suggestion</option><option value="issue">Report a problem</option></select><label htmlFor="student-feedback-message" className="text-xs font-medium">Your message</label><textarea id="student-feedback-message" required maxLength={2000} rows={3} value={studentFeedbackText} onChange={(event) => setStudentFeedbackText(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" placeholder="Tell the learning team what could be better…" /><Button size="sm" type="submit" disabled={submittingStudentFeedback || !studentFeedbackText.trim()}>{submittingStudentFeedback ? "Sending…" : "Send feedback"}</Button></form>}
        </section>
      )}

      <Button
        type="button"
        className="h-12 gap-2 rounded-full px-4 shadow-lg"
        aria-label={isOpen ? "Close DigiLearn AI" : "Open DigiLearn AI"}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <MessageCircle className="h-5 w-5" aria-hidden="true" />}
        <span>DigiLearn AI</span>
      </Button>
    </div>
  );
};

export default DigiLearnChat;