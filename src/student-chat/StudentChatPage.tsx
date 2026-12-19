import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpenCheck, Copy, Mic, MicOff, MessageSquarePlus, Pause, Play, RotateCcw, Square, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageAction, MessageActions, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { canUseDigiLearnChat } from "./access";
import { createBrowserSpeechRecognition, selectSpeechVoice, speechRecognitionErrorMessage, type BrowserSpeechRecognition, type VoiceLanguage } from "./voice";
import {
  createChatThread,
  readChatThreads,
  titleFromFirstQuestion,
  writeChatThreads,
  type DigiLearnChatMessage,
  type DigiLearnChatThread,
} from "./storage";

type ChatStatus = "ready" | "submitted" | "streaming" | "error";
type RequestMessage = { content: string };

const quickQuestions = [
  "Explain a Class 12 topic step by step",
  "Solve a maths problem with working",
  "Make short notes for an exam",
  "Quiz me with 5 multiple-choice questions",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getDelta(value: unknown): string {
  if (!isRecord(value)) return "";
  if ("error" in value) throw new Error("The answer could not be completed.");
  const choices = value.choices;
  if (!Array.isArray(choices) || !isRecord(choices[0])) return "";
  const delta = choices[0].delta;
  if (!isRecord(delta)) return "";
  return typeof delta.content === "string" ? delta.content : "";
}

async function streamAnswer(response: Response, onDelta: (delta: string) => void) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The answer stream was unavailable.");
  const decoder = new TextDecoder();
  let pending = "";
  let fullText = "";

  const handleLine = (line: string) => {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      return;
    }
    const delta = getDelta(parsed);
    if (delta) {
      fullText += delta;
      onDelta(delta);
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    pending += decoder.decode(value, { stream: true });
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? "";
    for (const line of lines) handleLine(line);
  }
  pending += decoder.decode();
  if (pending.trim()) handleLine(pending);
  if (!fullText.trim()) throw new Error("DigiLearn AI did not return an answer. Please try again.");
  return fullText;
}

function friendlyStatusMessage(status: number): string {
  if (status === 401) return "Sign in with a student or administrator account to use DigiLearn AI.";
  if (status === 403) return "DigiLearn AI is available to students and administrators.";
  if (status === 402) return "AI credits are temporarily unavailable. Please contact the app administrator.";
  if (status === 429) return "DigiLearn AI is busy. Wait a moment, then choose Try again.";
  return "DigiLearn AI is temporarily unavailable. Your question is saved here; please try again.";
}

export default function StudentChatPage() {
  const { threadId } = useParams();
  const navigate = useNavigate();
  const [threads, setThreads] = useState<DigiLearnChatThread[]>([]);
  const [accountAccess, setAccountAccess] = useState<"checking" | "allowed" | "signed-out" | "restricted" | "error">("checking");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [status, setStatus] = useState<ChatStatus>("ready");
  const [requestError, setRequestError] = useState("");
  const [retryQuestion, setRetryQuestion] = useState("");
  const [lastRequestMessages, setLastRequestMessages] = useState<RequestMessage[]>([]);
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>("en-IN");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [speechText, setSpeechText] = useState("");
  const [playbackStatus, setPlaybackStatus] = useState<"idle" | "playing" | "paused">("idle");
  const isSendingRef = useRef(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const finalTranscriptRef = useRef("");
  const voiceEnabledRef = useRef(false);

  const activeThread = threads.find((thread) => thread.id === threadId) ?? null;
  const isSending = status === "submitted" || status === "streaming";
  const navClass = ({ isActive }: { isActive: boolean }) => `inline-flex min-h-9 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`;

  useEffect(() => {
    let active = true;
    const syncSession = async () => {
      setAccountAccess("checking");
      setAccountId(null);
      setThreads([]);
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error) {
        setAccountAccess("error");
        return;
      }
      if (!data.user) {
        setAccountAccess("signed-out");
        return;
      }
      const [{ data: isAdmin, error: adminError }, { data: isModerator, error: moderatorError }] = await Promise.all([
        supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" }),
        supabase.rpc("has_role", { _user_id: data.user.id, _role: "moderator" }),
      ]);
      if (!active) return;
      if (adminError || moderatorError) setAccountAccess("error");
      else if (!canUseDigiLearnChat(isAdmin === true, isModerator === true)) setAccountAccess("restricted");
      else {
        setAccountId(data.user.id);
        setAccountAccess("allowed");
      }
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      queueMicrotask(() => { if (active) void syncSession(); });
    });
    void syncSession();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => () => {
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.onresult = null;
      recognitionRef.current.abort();
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !accountId) return;
    const stored = readChatThreads(window.localStorage, accountId);
    if (!threadId) {
      const initial = stored[0] ?? createChatThread(crypto.randomUUID());
      const next = stored.length ? stored : [initial];
      if (!stored.length) writeChatThreads(window.localStorage, accountId, next);
      setThreads(next);
      navigate(`/student/chat/${initial.id}`, { replace: true });
      return;
    }
    if (threadId === "null" || threadId === "undefined") {
      navigate("/student/chat", { replace: true });
      return;
    }
    if (!stored.some((thread) => thread.id === threadId)) {
      const created = createChatThread(threadId);
      const next = [created, ...stored];
      writeChatThreads(window.localStorage, accountId, next);
      setThreads(next);
      return;
    }
    setThreads(stored);
  }, [threadId, navigate, accountId]);

  useEffect(() => {
    if (accountAccess === "allowed" && threadId) {
      document.getElementById("digilearn-chat-prompt")?.focus();
    }
  }, [accountAccess, threadId]);

  const updateThread = (id: string, update: (thread: DigiLearnChatThread) => DigiLearnChatThread) => {
    setThreads((current) => {
      const next = current.map((thread) => thread.id === id ? update(thread) : thread);
      if (typeof window !== "undefined" && accountId) writeChatThreads(window.localStorage, accountId, next);
      return next;
    });
  };

  const sendQuestion = async (rawQuestion: string, retry = false) => {
    const text = rawQuestion.trim();
    if (!text || !activeThread || !accountId || isSendingRef.current || accountAccess !== "allowed") return;
    isSendingRef.current = true;
    setStatus("submitted");
    setRequestError("");
    setRetryQuestion(text);

    const userMessage: DigiLearnChatMessage = {
      id: crypto.randomUUID(), role: "user", content: text, createdAt: new Date().toISOString(),
    };
    const assistantId = crypto.randomUUID();
    const requestMessages = retry
      ? lastRequestMessages
      : [...activeThread.messages.filter((message) => message.role === "user" && message.content.trim()).slice(-14).map(({ content }) => ({ content })), { content: text }];

    if (!retry) {
      updateThread(activeThread.id, (thread) => {
        const hasEarlierQuestion = thread.messages.some((message) => message.role === "user");
        return {
          ...thread,
          title: hasEarlierQuestion ? thread.title : titleFromFirstQuestion(text),
          updatedAt: userMessage.createdAt,
          messages: [...thread.messages, userMessage, { id: assistantId, role: "assistant", content: "", createdAt: new Date().toISOString() }],
        };
      });
      setQuestion("");
    } else {
      updateThread(activeThread.id, (thread) => ({
        ...thread,
        updatedAt: new Date().toISOString(),
        messages: [...thread.messages.filter((message) => !(message.role === "assistant" && !message.content.trim())), { id: assistantId, role: "assistant", content: "", createdAt: new Date().toISOString() }],
      }));
    }
    setLastRequestMessages(requestMessages);
    document.getElementById("digilearn-chat-prompt")?.focus();

    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) throw new Error("Sign in with a student or administrator account to use DigiLearn AI.");
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ messages: requestMessages }),
      });
      if (!response.ok) {
        throw new Error(friendlyStatusMessage(response.status));
      }
      let hasReceivedText = false;
      const completedAnswer = await streamAnswer(response, (delta) => {
        if (!hasReceivedText) {
          hasReceivedText = true;
          setStatus("streaming");
        }
        updateThread(activeThread.id, (thread) => ({
          ...thread,
          updatedAt: new Date().toISOString(),
          messages: thread.messages.map((message) => message.id === assistantId ? { ...message, content: message.content + delta } : message),
        }));
      });
      setSpeechText(completedAnswer);
      if (voiceEnabledRef.current) playResponse(completedAnswer);
      setRequestError("");
      setRetryQuestion("");
      setStatus("ready");
    } catch (error) {
      const message = error instanceof Error && error.message.startsWith("Sign in")
        ? error.message
        : error instanceof Error && error.message.startsWith("DigiLearn AI")
          ? error.message
          : "DigiLearn AI couldn’t finish that answer. Your question and any partial response are saved; try again when ready.";
      updateThread(activeThread.id, (thread) => ({
        ...thread,
        messages: thread.messages.filter((item) => item.id !== assistantId || item.content.trim()),
      }));
      setRequestError(message);
      setStatus("error");
      toast.error(message);
    } finally {
      isSendingRef.current = false;
      document.getElementById("digilearn-chat-prompt")?.focus();
    }
  };

  const handleSubmit = (message: { text: string }) => {
    void sendQuestion(message.text);
  };

  const createNewChat = () => {
    if (isSending || accountAccess !== "allowed" || !accountId) return;
    const created = createChatThread(crypto.randomUUID());
    const next = [created, ...threads];
    if (typeof window !== "undefined" && accountId) writeChatThreads(window.localStorage, accountId, next);
    setThreads(next);
    setRequestError("");
    setStatus("ready");
    navigate(`/student/chat/${created.id}`);
  };

  const clearCurrentChat = () => {
    if (!activeThread || !accountId || accountAccess !== "allowed" || isSending) return;
    updateThread(activeThread.id, (thread) => ({ ...thread, title: "New chat", messages: [], updatedAt: new Date().toISOString() }));
    setRequestError("");
    setRetryQuestion("");
    setStatus("ready");
    toast.success("This conversation was cleared.");
  };

  const deleteCurrentChat = () => {
    if (!activeThread || !accountId || accountAccess !== "allowed" || isSending) return;
    const next = threads.filter((thread) => thread.id !== activeThread.id);
    if (typeof window !== "undefined") writeChatThreads(window.localStorage, accountId, next);
    setThreads(next);
    setRequestError("");
    navigate(next[0] ? `/student/chat/${next[0].id}` : "/student/chat", { replace: true });
  };

  const copyAnswer = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("Answer copied.");
    } catch {
      toast.error("Couldn’t copy this answer. Please select and copy it manually.");
    }
  };

  const playResponse = (content: string) => {
    const text = content.trim();
    if (!text) return;
    setSpeechText(text);
    setVoiceError("");
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      setVoiceError("Speech playback is not available in this browser. You can still read the answer on screen.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voiceLanguage;
    const voice = selectSpeechVoice(window.speechSynthesis.getVoices(), voiceLanguage);
    if (voice) utterance.voice = voice;
    utterance.onstart = () => setPlaybackStatus("playing");
    utterance.onend = () => setPlaybackStatus("idle");
    utterance.onerror = (event) => {
      setPlaybackStatus("idle");
      if (event.error !== "canceled" && event.error !== "interrupted") setVoiceError("Speech playback stopped unexpectedly. Try Play again or continue reading the answer.");
    };
    window.speechSynthesis.speak(utterance);
  };

  const startVoiceInput = () => {
    setVoiceError("");
    const recognition = createBrowserSpeechRecognition(voiceLanguage);
    if (!recognition) {
      setVoiceError("Voice input is not supported in this browser. Type your question instead, or try a browser with speech recognition support.");
      return;
    }
    finalTranscriptRef.current = question.trim() ? `${question.trim()} ` : "";
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      setVoiceError(speechRecognitionErrorMessage(event.error));
    };
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const transcript = event.results[index]?.[0]?.transcript?.trim();
        if (!transcript) continue;
        if (event.results[index].isFinal) finalTranscriptRef.current = `${finalTranscriptRef.current}${transcript} `;
        else interim = `${interim}${transcript} `;
      }
      setQuestion(`${finalTranscriptRef.current}${interim}`.trim());
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setVoiceError("Voice input could not start. Check microphone permission and try again.");
    }
  };

  const stopVoiceInput = () => recognitionRef.current?.stop();
  const toggleVoiceReplies = () => {
    const nextEnabled = !voiceEnabled;
    voiceEnabledRef.current = nextEnabled;
    setVoiceEnabled(nextEnabled);
    setVoiceError("");
    if (!nextEnabled && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setPlaybackStatus("idle");
    }
  };

  const pauseVoice = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.pause();
      setPlaybackStatus("paused");
    }
  };

  const resumeVoice = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.resume();
      setPlaybackStatus("playing");
    }
  };

  const stopVoice = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setPlaybackStatus("idle");
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BookOpenCheck className="size-5" /></span>
            <div><p className="font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Friendly study assistant</p></div>
          </div>
          <Button asChild variant="outline" size="sm"><Link to="/student"><ArrowLeft className="mr-2 size-4" />Student Learning</Link></Button>
        </div>
        <nav aria-label="Student navigation" className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 sm:px-6">
          <NavLink to="/student" end className={navClass}>Student Dashboard</NavLink>
          <NavLink to="/student/career-assistant" className={navClass}>Career AI</NavLink>
          <NavLink to="/courses" className={navClass}>Courses &amp; Lessons</NavLink>
          <NavLink to="/feedback" className={navClass}>Feedback</NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-sm font-medium text-primary">Study support in your language</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">DigiLearn AI</h1><p className="mt-1 text-sm text-muted-foreground">Ask about Class 12 subjects, maths, science, languages, or programming.</p></div>
          <p className="text-xs text-muted-foreground">Conversations are saved only in this browser.</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="order-2 rounded-xl border bg-card p-3 lg:order-1 lg:min-h-[calc(100dvh-230px)]">
            <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Chat history</h2><Button type="button" size="sm" variant="outline" onClick={createNewChat} disabled={isSending || accountAccess !== "allowed"}><MessageSquarePlus className="mr-2 size-4" />New chat</Button></div>
            <Separator className="my-3" />
            <div className="max-h-36 space-y-1 overflow-y-auto lg:max-h-[calc(100dvh-380px)]">
              {threads.map((thread) => <Link key={thread.id} to={`/student/chat/${thread.id}`} className={`block truncate rounded-lg px-3 py-2 text-sm transition-colors ${thread.id === threadId ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}>{thread.title}</Link>)}
              {!threads.length && <p className="px-3 py-2 text-sm text-muted-foreground">Your conversations will appear here.</p>}
            </div>
            <Separator className="my-3" />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={clearCurrentChat} disabled={!activeThread?.messages.length || isSending}><X className="mr-2 size-4" />Clear chat</Button>
              <Button type="button" size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={deleteCurrentChat} disabled={!activeThread || isSending}><Trash2 className="mr-2 size-4" />Delete chat</Button>
            </div>
          </aside>

          <Card className="order-1 flex min-h-[min(58dvh,520px)] flex-col overflow-hidden border-border/70 shadow-none lg:order-2 lg:min-h-[min(72dvh,760px)]">
            {accountAccess === "checking" ? <div className="grid min-h-96 flex-1 place-items-center text-sm text-muted-foreground">Checking account access…</div> : accountAccess !== "allowed" ? (
              <div className="grid flex-1 place-items-center p-6">
                <div className="max-w-md space-y-3 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><BookOpenCheck className="size-6" /></span><h2 className="text-xl font-semibold">{accountAccess === "restricted" ? "Student or administrator access required" : accountAccess === "error" ? "Couldn’t verify account access" : "Sign in to chat with DigiLearn AI"}</h2><p className="text-sm leading-6 text-muted-foreground">{accountAccess === "restricted" ? "This study assistant is available to signed-in student and administrator accounts, separately from the Admin Portal." : accountAccess === "error" ? "Your account permissions could not be checked. Refresh the page or try again later." : "Sign in with a student or administrator account to ask questions. Your browser-saved chat history stays on this device."}</p>{accountAccess === "signed-out" && <Button asChild><Link to="/courses">Continue to Student Sign In</Link></Button>}</div>
              </div>
            ) : !activeThread ? <div className="grid min-h-96 flex-1 place-items-center text-sm text-muted-foreground">Opening conversation…</div> : (
              <>
                <Conversation className="min-h-0 flex-1">
                  <ConversationContent className="gap-5 p-4 sm:p-6">
                    {!activeThread.messages.length && <ConversationEmptyState className="min-h-64" icon={<BookOpenCheck className="size-10" />} title="Hello! 👋 Welcome to DigiLearn AI." description="What would you like to learn today? Ask in English, Tamil, or Tanglish." />}
                    {activeThread.messages.map((message) => message.role === "assistant" && !message.content ? null : (
                      <div key={message.id} className="space-y-1">
                        <Message from={message.role} className="max-w-full" lang={/[\u0B80-\u0BFF]/.test(message.content) ? "ta" : "en"} data-testid={message.role === "assistant" ? "assistant-message" : "user-message"}>
                          <MessageContent className={message.role === "user" ? "group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground" : "bg-transparent p-0"}>
                            {message.role === "assistant" ? <MessageResponse>{message.content}</MessageResponse> : <p className="whitespace-pre-wrap leading-6">{message.content}</p>}
                          </MessageContent>
                        </Message>
                        <div className={`flex items-center gap-2 px-1 text-[11px] text-muted-foreground ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                          <span>{message.role === "user" ? "You" : "DigiLearn AI"}</span><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
                          {message.role === "assistant" && message.content && <MessageActions><MessageAction label="Copy answer" tooltip="Copy answer" onClick={() => void copyAnswer(message.content)}><Copy className="size-3.5" /></MessageAction><MessageAction label="Read answer aloud" tooltip="Read answer aloud" onClick={() => playResponse(message.content)}><Volume2 className="size-3.5" /></MessageAction></MessageActions>}
                        </div>
                      </div>
                    ))}
                    {isSending && <div role="status" className="flex items-center gap-2 px-2 text-sm text-muted-foreground"><BookOpenCheck className="size-4 text-primary" /><Shimmer>{status === "submitted" ? "Thinking through your question…" : "Writing your answer…"}</Shimmer></div>}
                    {requestError && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{requestError}{retryQuestion && lastRequestMessages.length > 0 && <Button type="button" variant="link" className="ml-2 h-auto p-0 text-destructive underline" disabled={isSending} onClick={() => void sendQuestion(retryQuestion, true)}>Try again</Button>}</div>}
                  </ConversationContent>
                  <ConversationScrollButton />
                </Conversation>

                {!activeThread.messages.length && <div className="flex flex-wrap gap-2 px-4 pb-2 sm:px-6">{quickQuestions.map((prompt) => <Button key={prompt} type="button" size="sm" variant="outline" onClick={() => void sendQuestion(prompt)} disabled={isSending}>{prompt}</Button>)}</div>}
                <div className="border-t p-3 sm:p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Voice controls">
                    <label className="sr-only" htmlFor="chat-voice-language">Voice language</label>
                    <select id="chat-voice-language" aria-label="Voice language" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={voiceLanguage} disabled={isListening} onChange={(event) => { setVoiceLanguage(event.target.value as VoiceLanguage); setVoiceError(""); }}>
                      <option value="en-IN">English</option>
                      <option value="ta-IN">Tamil</option>
                    </select>
                    <Button type="button" size="sm" variant={voiceEnabled ? "default" : "outline"} aria-pressed={voiceEnabled} aria-label={`Voice replies ${voiceEnabled ? "on" : "off"}`} onClick={toggleVoiceReplies}>{voiceEnabled ? <Volume2 className="mr-2 size-4" /> : <VolumeX className="mr-2 size-4" />}{voiceEnabled ? "Voice replies on" : "Voice replies off"}</Button>
                    <Button type="button" size="sm" variant="outline" aria-label={isListening ? "Stop voice input" : "Start voice input"} disabled={isSending} onClick={isListening ? stopVoiceInput : startVoiceInput}>{isListening ? <MicOff className="mr-2 size-4" /> : <Mic className="mr-2 size-4" />}{isListening ? "Stop listening" : "Speak question"}</Button>
                    <Button type="button" size="sm" variant="ghost" aria-label="Play voice response" disabled={!speechText} onClick={() => playResponse(speechText)}><Play className="mr-1 size-4" />Play</Button>
                    <Button type="button" size="sm" variant="ghost" aria-label="Pause voice response" disabled={playbackStatus !== "playing"} onClick={pauseVoice}><Pause className="mr-1 size-4" />Pause</Button>
                    <Button type="button" size="sm" variant="ghost" aria-label="Resume voice response" disabled={playbackStatus !== "paused"} onClick={resumeVoice}><RotateCcw className="mr-1 size-4" />Resume</Button>
                    <Button type="button" size="sm" variant="ghost" aria-label="Stop voice playback" disabled={playbackStatus === "idle"} onClick={stopVoice}><Square className="mr-1 size-3.5" />Stop</Button>
                    <span className="text-xs text-muted-foreground">Voice input may ask for microphone permission. Recognized words appear in the question box before you send them.</span>
                  </div>
                  {voiceError && <p role="alert" className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive">{voiceError}</p>}
                  <PromptInput onSubmit={(message) => handleSubmit(message)} className="mx-auto max-w-4xl" aria-label="Ask DigiLearn AI">
                    <PromptInputTextarea id="digilearn-chat-prompt" aria-label="Ask DigiLearn AI" value={question} onChange={(event) => setQuestion(event.currentTarget.value)} maxLength={6000} placeholder="Ask your study question…" disabled={isSending} />
                    <PromptInputFooter className="justify-end border-t border-border/70 px-2 pb-2 pt-2">
                      <span className="mr-auto text-xs text-muted-foreground">Enter to send · Shift+Enter for a new line</span>
                      <PromptInputSubmit status={status} disabled={isSending || !question.trim()} aria-label="Send message" />
                    </PromptInputFooter>
                  </PromptInput>
                </div>
              </>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}