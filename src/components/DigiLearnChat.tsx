import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Copy,
  MessageCircle,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { Streamdown } from "streamdown";
import { createMathPlugin } from "@streamdown/math";
import "katex/dist/katex.min.css";
import "streamdown/styles.css";
import {
  createChat,
  createChatId,
  loadChatState,
  persistChatState,
  type ChatLanguage,
  type ChatMessage,
  type ChatState,
  type SavedChat,
} from "@/lib/digilearn-chat-storage";

const quickPrompts = [
  "Explain a difficult concept",
  "Generate short revision notes",
  "Give me important exam questions",
  "Create a practice quiz",
];

const mathPlugin = createMathPlugin({ singleDollarTextMath: true });

const messageText = (message: ChatMessage) =>
  message.parts.map((part) => part.text).join("");

const renderableMarkdown = (text: string) => text
  .replace(/\\\[([\s\S]*?)\\\]/g, (_, formula: string) => `$$\n${formula.trim()}\n$$`)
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

const DigiLearnChat = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [chatState, setChatState] = useState<ChatState | null>(null);
  const [prompt, setPrompt] = useState("");
  const [isSending, setIsSending] = useState(false);
  const listEndRef = useRef<HTMLDivElement>(null);
  const activeChat = chatState?.chats.find((chat) => chat.id === chatState.selectedChatId)
    ?? chatState?.chats[0]
    ?? null;

  useEffect(() => {
    if (typeof window !== "undefined") setChatState(loadChatState(window.localStorage));
  }, []);

  useEffect(() => {
    if (chatState && typeof window !== "undefined") {
      persistChatState(window.localStorage, chatState);
    }
  }, [chatState]);

  useEffect(() => {
    if (isOpen) listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages, isOpen]);

  const updateChat = (chatId: string, update: (chat: SavedChat) => SavedChat) => {
    setChatState((current) => current
      ? { ...current, chats: current.chats.map((chat) => chat.id === chatId ? update(chat) : chat) }
      : current);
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
  };

  const sendMessage = async (rawPrompt: string) => {
    const text = rawPrompt.trim();
    if (!text || !activeChat || isSending) return;

    const userMessage = makeMessage("user", text);
    const assistantMessage = makeMessage("assistant", "");
    const priorMessages = activeChat.messages
      .filter((message) => messageText(message).trim().length > 0)
      .slice(-29)
      .map((message) => ({ role: message.role, content: messageText(message) }));
    const outgoingMessages = [...priorMessages, { role: "user" as const, content: text }];
    const chatId = activeChat.id;

    updateChat(chatId, (chat) => ({
      ...chat,
      title: chat.messages.length === 0 ? text.slice(0, 48) : chat.title,
      updatedAt: userMessage.metadata.createdAt,
      messages: [...chat.messages, userMessage, assistantMessage],
    }));
    setPrompt("");
    setIsSending(true);

    try {
      const endpoint = import.meta.env.VITE_SUPABASE_URL;
      const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      if (!endpoint || !publishableKey) throw new Error("The learning assistant is unavailable right now.");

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
          messages: outgoingMessages,
          language: chatState?.language ?? "auto",
          mode: "chat",
        }),
      });

      if (!response.ok || !response.body) {
        const errorBody = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(errorBody?.error ?? "The learning assistant is temporarily unavailable. Please try again shortly.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      let streamError = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
          if (!dataLine) continue;
          const event = JSON.parse(dataLine.slice(6)) as {
            type: "start" | "delta" | "done" | "error";
            text?: string;
            message?: string;
          };
          if (event.type === "delta" && event.text) {
            answer += event.text;
            updateChat(chatId, (chat) => ({
              ...chat,
              updatedAt: new Date().toISOString(),
              messages: chat.messages.map((message) => message.id === assistantMessage.id
                ? { ...message, parts: [{ type: "text", text: answer }] }
                : message),
            }));
          }
          if (event.type === "error") streamError = event.message ?? "The learning assistant is temporarily unavailable. Please try again shortly.";
        }
      }

      if (streamError) throw new Error(streamError);
      if (!answer.trim()) throw new Error("I couldn’t create an answer just now. Please try again.");
    } catch (error) {
      const fallback = error instanceof Error
        ? error.message
        : "The learning assistant is temporarily unavailable. Please try again shortly.";
      updateChat(chatId, (chat) => ({
        ...chat,
        updatedAt: new Date().toISOString(),
        messages: chat.messages.map((message) => message.id === assistantMessage.id
          ? { ...message, parts: [{ type: "text", text: fallback }] }
          : message),
      }));
    } finally {
      setIsSending(false);
    }
  };

  const setLanguage = (language: string) => {
    setChatState((current) => current
      ? { ...current, language: language as ChatLanguage }
      : current);
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(prompt);
  };

  return (
    <div className="fixed bottom-4 left-4 z-[60] flex flex-col items-start gap-3">
      {isOpen && (
        <section
          aria-label="DigiLearn AI chat"
          aria-modal="false"
          className="flex h-[min(40rem,calc(100dvh-6rem))] w-[min(25rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-xl"
          role="dialog"
        >
          <header className="flex items-center gap-3 border-b bg-background px-4 py-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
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

          <ScrollArea className="min-h-0 flex-1">
            <div className="space-y-4 p-4">
              {!activeChat?.messages.length ? (
                <div className="space-y-4">
                  <div className="flex gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 rounded-lg bg-muted px-3 py-2.5 text-sm leading-relaxed">
                      Hello Student! 👋 Welcome to DigiLearn AI. What would you like to learn today?
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pl-11">
                    {quickPrompts.map((item) => (
                      <Button key={item} type="button" variant="outline" size="sm" className="h-auto whitespace-normal py-1.5 text-left" onClick={() => setPrompt(item)}>
                        {item}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : activeChat.messages.map((message) => {
                const isUser = message.role === "user";
                const text = messageText(message);
                if (!text && isSending) {
                  return (
                    <div key={message.id} className="flex gap-3" aria-live="polite">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
                        <Bot className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="flex items-center gap-1 rounded-lg bg-muted px-3 py-3" aria-label="DigiLearn AI is typing">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.2s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.1s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" />
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={message.id} className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${isUser ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
                      {isUser ? <UserRound className="h-4 w-4" aria-hidden="true" /> : <Bot className="h-4 w-4" aria-hidden="true" />}
                    </div>
                    <div className={`min-w-0 max-w-[85%] rounded-lg px-3 py-2.5 ${isUser ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      <div className="break-words text-sm leading-relaxed">
                        <Streamdown mode="static" plugins={{ math: mathPlugin }}>{renderableMarkdown(text)}</Streamdown>
                      </div>
                      <div className={`mt-1 flex items-center justify-between gap-3 text-[11px] ${isUser ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                        <time dateTime={message.metadata.createdAt}>{formatTime(message.metadata.createdAt)}</time>
                        {!isUser && text && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-inherit"
                            aria-label="Copy answer"
                            title="Copy answer"
                            onClick={() => void navigator.clipboard?.writeText(text)}
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={listEndRef} />
            </div>
          </ScrollArea>

          <form className="border-t bg-background p-3" onSubmit={onSubmit}>
            <div className="flex items-end gap-2">
              <Textarea
                aria-label="Your learning question"
                className="max-h-28 min-h-11 resize-none"
                maxLength={6000}
                placeholder="Ask a question about your studies…"
                rows={1}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void sendMessage(prompt);
                  }
                }}
              />
              <Button type="submit" size="icon" aria-label="Send message" disabled={!prompt.trim() || isSending}>
                <Send className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">Check important details with your textbook.</p>
          </form>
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