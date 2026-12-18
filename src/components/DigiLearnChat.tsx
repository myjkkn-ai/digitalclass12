import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Copy,
  FileText,
  Flag,
  Image as ImageIcon,
  LoaderCircle,
  Mic,
  MicOff,
  MessageCircle,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Square,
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import {
  chatMessageMetadataFromUnknown,
  chatStorageKey,
  createChat,
  createChatId,
  loadChatState,
  mergeArchivedChats,
  parseQuizResponse,
  persistChatState,
  scoreQuiz,
  searchChats,
  type ChatAttachment,
  type ChatLanguage,
  type ChatMessage,
  type ChatQuiz,
  type ChatState,
  type ChatSubject,
  type SavedChat,
} from "@/lib/digilearn-chat-storage";

const CHAT_ATTACHMENT_BUCKET = "digilearn-chat-attachments";
const CHAT_MODEL_NAME = "Gemini 3.8 Flash";
const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

interface PendingAttachment {
  id: string;
  file: File;
  mimeType: string;
}

interface ArchivedConversationRow {
  id: string;
  client_conversation_key: string | null;
  title: string;
  subject_key: string;
  study_mode: string;
  created_at: string;
  last_activity_at: string;
}

interface ArchivedMessageRow {
  id: string;
  conversation_id: string;
  message_key: string;
  position: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  metadata: unknown;
}

interface ChatGenerationRequest {
  message: string;
  messageKey: string;
  language: ChatLanguage;
  subject: ChatSubject;
  mode: "chat" | "quiz";
  studyMode: "normal" | "awaiting_quiz_topic";
  attachments: ChatAttachment[];
  replaceMessageKey?: string;
  regenerateMessageKey?: string;
}

interface FailedChatRequest {
  chatId: string;
  conversationTitle: string;
  assistantMessageId: string;
  request: ChatGenerationRequest;
}

const subjects: Array<{ value: ChatSubject; label: string }> = [
  { value: "general", label: "General assistant" },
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
  { label: "Ask a question", text: "", action: "focus" },
  { label: "Generate short notes", text: "Generate short notes about ", action: "prompt" },
  { label: "Practice quiz", text: "", action: "quiz" },
  { label: "Explain a lesson", text: "Explain ", action: "prompt" },
  { label: "Important questions", text: "Give me important exam questions about ", action: "prompt" },
] as const;

const followUpPrompts = [
  "Explain that more simply",
  "Give me another example",
  "Turn this into a 5-mark answer",
];

const mathPlugin = createMathPlugin({ singleDollarTextMath: true });
const responsePlugins = { cjk, code, math: mathPlugin, mermaid };

const allowedAttachmentTypes = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain", "text/markdown", "text/csv", "application/json",
]);

const mimeTypeForFile = (file: File) => {
  if (allowedAttachmentTypes.has(file.type)) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase();
  const byExtension: Record<string, string> = {
    md: "text/markdown", markdown: "text/markdown", txt: "text/plain", csv: "text/csv",
    json: "application/json", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
    webp: "image/webp", gif: "image/gif",
  };
  return extension ? byExtension[extension] ?? "" : "";
};

const safeFilename = (name: string) => name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-160) || "attachment";

const formatFileSize = (bytes: number) => bytes < 1024 * 1024
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

async function loadArchivedChats(userId: string): Promise<SavedChat[]> {
  const pageSize = 1000;
  const conversations: ArchivedConversationRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from("chatbot_conversations")
      .select("id,client_conversation_key,title,subject_key,study_mode,created_at,last_activity_at")
      .eq("user_id", userId)
      .order("last_activity_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as ArchivedConversationRow[];
    conversations.push(...page.filter((conversation) =>
      typeof conversation.client_conversation_key === "string" && conversation.client_conversation_key.trim().length > 0,
    ));
    if (page.length < pageSize) break;
  }
  if (!conversations.length) return [];

  const ids = conversations.map((conversation) => conversation.id);
  const messages: ArchivedMessageRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from("chatbot_messages")
      .select("id,conversation_id,message_key,position,role,content,created_at,metadata")
      .in("conversation_id", ids)
      .order("conversation_id", { ascending: true })
      .order("position", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as ArchivedMessageRow[];
    messages.push(...page);
    if (page.length < pageSize) break;
  }

  const grouped = new Map<string, ChatMessage[]>();
  for (const row of messages) {
    const list = grouped.get(row.conversation_id) ?? [];
    list.push({
      id: row.message_key,
      role: row.role,
      parts: [{ type: "text", text: row.content }],
      metadata: chatMessageMetadataFromUnknown(row.metadata, row.created_at),
    });
    grouped.set(row.conversation_id, list);
  }

  return conversations.map((conversation) => ({
    id: conversation.client_conversation_key,
    title: conversation.title,
    createdAt: conversation.created_at,
    updatedAt: conversation.last_activity_at,
    subject: subjects.some((subject) => subject.value === conversation.subject_key)
      ? conversation.subject_key as ChatSubject
      : "general",
    studyMode: conversation.study_mode === "awaiting_quiz_topic" ? "awaiting_quiz_topic" : "normal",
    messages: grouped.get(conversation.id) ?? [],
  }));
}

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

function PendingAttachmentPreview({
  attachment,
  onRemove,
  disabled,
}: {
  attachment: PendingAttachment;
  onRemove: (id: string) => void;
  disabled: boolean;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!attachment.mimeType.startsWith("image/")) return;
    const url = URL.createObjectURL(attachment.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [attachment.file, attachment.mimeType]);

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-background p-2">
      {previewUrl
        ? <img src={previewUrl} alt={`Preview of ${attachment.file.name}`} className="size-10 shrink-0 rounded object-cover" />
        : <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{attachment.file.name}</p>
        <p className="text-[10px] text-muted-foreground">{formatFileSize(attachment.file.size)}</p>
      </div>
      <Button type="button" size="icon" variant="ghost" className="size-7 shrink-0" aria-label={`Remove ${attachment.file.name}`} disabled={disabled} onClick={() => onRemove(attachment.id)}>
        <X className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}

const DigiLearnChat = ({ fullPage = false }: { fullPage?: boolean }) => {
  const { threadId } = useParams<{ threadId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [chatState, setChatState] = useState<ChatState | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [retryRequest, setRetryRequest] = useState<FailedChatRequest | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState("");
  const [deleteChatId, setDeleteChatId] = useState<string | null>(null);
  const [clearConfirmationOpen, setClearConfirmationOpen] = useState(false);
  const [isDeletingChat, setIsDeletingChat] = useState(false);
  const [isClearingChat, setIsClearingChat] = useState(false);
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
  const isUploadingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceBaseRef = useRef("");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const allFilesInputRef = useRef<HTMLInputElement>(null);
  const storageKey = chatStorageKey(userId);
  const scopedChatState = loadedStorageKey === storageKey ? chatState : null;
  const activeChat = scopedChatState?.chats.find((chat) => chat.id === scopedChatState.selectedChatId)
    ?? scopedChatState?.chats[0]
    ?? null;
  const lastMessage = activeChat?.messages[activeChat.messages.length - 1] ?? null;
  const archivedChatsQuery = useQuery({
    queryKey: ["digilearn-chat-archive", userId],
    enabled: authReady && !!userId && (fullPage || isOpen),
    queryFn: () => loadArchivedChats(userId!),
    staleTime: 15_000,
  });
  const visibleChats = useMemo(() => searchChats(scopedChatState?.chats ?? [], historySearch), [scopedChatState?.chats, historySearch]);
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
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserId(session?.user.id ?? null);
      setAuthReady(true);
    });
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      setUserId(!error && data.user ? data.user.id : null);
      setAuthReady(true);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!authReady || typeof window === "undefined") return;
    const state = loadChatState(window.localStorage, storageKey);
    setChatState(state);
    setLoadedStorageKey(storageKey);
  }, [authReady, storageKey]);

  useEffect(() => {
    if (chatState && loadedStorageKey === storageKey && typeof window !== "undefined") {
      persistChatState(window.localStorage, chatState, storageKey);
    }
  }, [chatState, loadedStorageKey, storageKey]);

  useEffect(() => {
    if (!fullPage || !threadId) return;
    if (threadId === "null") {
      navigate("/student", { replace: true });
      return;
    }
    if (!chatState || loadedStorageKey !== storageKey) return;
    setChatState((current) => {
      if (!current || current.selectedChatId === threadId) return current;
      const existing = current.chats.find((chat) => chat.id === threadId);
      if (existing) return { ...current, selectedChatId: threadId };
      const restored = createChat(new Date(), threadId);
      return { ...current, chats: [restored, ...current.chats], selectedChatId: threadId };
    });
  }, [chatState, fullPage, loadedStorageKey, navigate, storageKey, threadId]);

  useEffect(() => {
    if (!archivedChatsQuery.data || loadedStorageKey !== storageKey) return;
    setChatState((current) => current ? mergeArchivedChats(current, archivedChatsQuery.data) : current);
  }, [archivedChatsQuery.data, loadedStorageKey, storageKey]);

  useEffect(() => {
    if (archivedChatsQuery.error) toast.error("Saved chat history could not be refreshed. Your browser copy is still available.");
  }, [archivedChatsQuery.error]);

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

  const commitChatState = (update: (current: ChatState | null) => ChatState | null) => {
    setChatState((current) => {
      const next = update(current);
      if (next && loadedStorageKey === storageKey && typeof window !== "undefined") {
        persistChatState(window.localStorage, next, storageKey);
      }
      return next;
    });
  };

  const updateChat = (chatId: string, update: (chat: SavedChat) => SavedChat) => {
    commitChatState((current) => current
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
    if (isSendingRef.current) return;
    const chat = createChat();
    commitChatState((current) => {
      if (!current) return current;
      return { ...current, chats: [chat, ...current.chats], selectedChatId: chat.id };
    });
    setPrompt("");
    setPendingAttachments([]);
    if (fullPage) navigate(`/student/chat/${chat.id}`);
    else navigate(`/student/chat/${chat.id}`, { state: { returnTo: location.pathname } });
  };

  const openFullChat = () => {
    if (!activeChat) return;
    navigate(`/student/chat/${activeChat.id}`, { state: { returnTo: location.pathname } });
  };

  const closeFullChat = () => {
    const state = location.state as { returnTo?: string } | null;
    navigate(state?.returnTo || "/student", { replace: true });
  };

  const openConversation = (chatId: string) => {
    commitChatState((current) => current ? { ...current, selectedChatId: chatId } : current);
    setPrompt("");
    setPendingAttachments([]);
    if (!fullPage || threadId !== chatId) {
      navigate(`/student/chat/${chatId}`, { state: { returnTo: (location.state as { returnTo?: string } | null)?.returnTo ?? location.pathname } });
    }
  };

  const clearActiveChat = async () => {
    if (!activeChat || !activeChat.messages.length || isClearingChat) return;
    setIsClearingChat(true);
    try {
      const { error } = await supabase.functions.invoke("chat", { body: { action: "clear", conversationKey: activeChat.id } });
      if (error) throw error;
      updateChat(activeChat.id, (chat) => ({
        ...chat,
        title: "New conversation",
        messages: [],
        studyMode: "normal",
        updatedAt: new Date().toISOString(),
      }));
      setPrompt("");
      setPendingAttachments([]);
      await queryClient.invalidateQueries({ queryKey: ["digilearn-chat-archive", userId] });
      setClearConfirmationOpen(false);
      toast.success("Conversation messages cleared.");
    } catch {
      toast.error("This conversation could not be cleared. Please try again.");
    } finally {
      setIsClearingChat(false);
    }
  };

  const uploadPendingAttachments = async (files: PendingAttachment[], chatId: string, messageId: string): Promise<ChatAttachment[]> => {
    if (!files.length) return [];
    if (!userId) throw new Error("Sign in to attach files to your chat.");
    const uploaded: string[] = [];
    const result: ChatAttachment[] = [];
    for (const pending of files) {
      const path = `${userId}/${chatId}/${messageId}/${createChatId()}-${safeFilename(pending.file.name)}`;
      const { error } = await supabase.storage.from(CHAT_ATTACHMENT_BUCKET).upload(path, pending.file, {
        contentType: pending.mimeType,
        upsert: false,
      });
      if (error) {
        if (uploaded.length) await supabase.storage.from(CHAT_ATTACHMENT_BUCKET).remove(uploaded);
        throw new Error("One of the files could not be uploaded. Check your connection and file permissions.");
      }
      uploaded.push(path);
      result.push({ name: pending.file.name, mimeType: pending.mimeType, size: pending.file.size, storagePath: path });
    }
    return result;
  };

  const requestAnswer = async (
    chatId: string,
    conversationTitle: string,
    assistantMessageId: string,
    request: ChatGenerationRequest,
  ) => {
    if (isSendingRef.current) return;
    isSendingRef.current = true;
    setIsSending(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;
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
      if (!endpoint || !publishableKey) throw new Error("The learning assistant is unavailable right now. Please try again later.");
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token ?? publishableKey;
      const response = await fetch(`${endpoint}/functions/v1/chat`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "message",
          conversationKey: chatId,
          conversationTitle,
          message: request.message,
          messageKey: request.messageKey,
          assistantMessageKey: assistantMessageId,
          language: request.language,
          subject: request.subject,
          mode: request.mode,
          studyMode: request.studyMode,
          attachments: request.attachments,
          ...(request.replaceMessageKey ? { replaceMessageKey: request.replaceMessageKey } : {}),
          ...(request.regenerateMessageKey ? { regenerateMessageKey: request.regenerateMessageKey } : {}),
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
        if (event.type === "error") streamError = event.message ?? "The learning assistant is temporarily unavailable. Please try again shortly.";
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
      if (!responseCompleted) throw new Error("The answer ended before it was complete. Please regenerate it.");
      if (!answer.trim()) throw new Error("I couldn’t create an answer just now. Please try again.");

      if (request.mode === "quiz") {
        const quiz = parseQuizResponse(answer);
        if (!quiz) {
          updateMessage(chatId, assistantMessageId, (message) => ({ ...message, parts: [{ type: "text", text: "The quiz could not be formatted reliably. Please regenerate it." }] }));
          setRetryRequest({ chatId, conversationTitle, assistantMessageId, request });
          toast.error("The quiz could not be formatted reliably. Please regenerate it.");
          return;
        }
        updateMessage(chatId, assistantMessageId, (message) => ({ ...message, metadata: { ...message.metadata, quiz } }));
      }
      setRetryRequest((current) => current?.assistantMessageId === assistantMessageId ? null : current);
      await queryClient.invalidateQueries({ queryKey: ["digilearn-chat-archive", userId] });
    } catch (error) {
      if (controller.signal.aborted) {
        setRetryRequest((current) => current?.assistantMessageId === assistantMessageId ? null : current);
        updateMessage(chatId, assistantMessageId, (message) => ({
          ...message,
          parts: [{ type: "text", text: answer.trim() || "Generation stopped." }],
        }));
        return;
      }
      const detail = error instanceof Error ? error.message : "The learning assistant is temporarily unavailable. Please try again shortly.";
      const looksLikeQuizPayload = request.mode === "quiz" && /^(?:```(?:json)?\s*)?\s*\{/.test(answer.trim());
      const safeText = looksLikeQuizPayload
        ? "The quiz could not be formatted reliably. Please regenerate it."
        : answer.trim() ? `${answer}\n\n> ${detail}` : detail;
      updateMessage(chatId, assistantMessageId, (message) => ({ ...message, parts: [{ type: "text", text: safeText }] }));
      setRetryRequest({ chatId, conversationTitle, assistantMessageId, request });
      toast.error("Your answer could not be completed. Your question is saved—please try again.");
    } finally {
      abortControllerRef.current = null;
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const retryFailedAnswer = async () => {
    const failed = retryRequest;
    if (!failed || isSendingRef.current) return;
    updateMessage(failed.chatId, failed.assistantMessageId, (message) => ({
      ...message,
      parts: [{ type: "text", text: "" }],
    }));
    await requestAnswer(failed.chatId, failed.conversationTitle, failed.assistantMessageId, failed.request);
  };

  const stopGeneration = () => abortControllerRef.current?.abort();

  const sendMessage = async (rawPrompt: string) => {
    const text = rawPrompt.trim();
    if ((!text && !pendingAttachments.length) || !activeChat || isSendingRef.current || isUploadingRef.current) return;
    setAttachmentError("");
    setRetryRequest(null);
    const chatId = activeChat.id;
    const messageContent = text || `Please review the attached file${pendingAttachments.length === 1 ? "" : "s"}.`;
    const userMessage = makeMessage("user", messageContent);
    let uploadedAttachments: ChatAttachment[] = [];
    if (pendingAttachments.length) {
      isUploadingRef.current = true;
      setIsUploading(true);
      try {
        uploadedAttachments = await uploadPendingAttachments(pendingAttachments, chatId, userMessage.id);
      } catch (error) {
        setAttachmentError(error instanceof Error ? error.message : "The files could not be attached.");
        toast.error(error instanceof Error ? error.message : "The files could not be attached.");
        isUploadingRef.current = false;
        setIsUploading(false);
        return;
      }
      isUploadingRef.current = false;
      setIsUploading(false);
    }

    userMessage.metadata.attachments = uploadedAttachments;
    const assistantMessage = makeMessage("assistant", "");
    const mode = activeChat.studyMode === "awaiting_quiz_topic" ? "quiz" : "chat";
    const conversationTitle = activeChat.messages.length === 0
      ? (text.slice(0, 64) || `Review ${uploadedAttachments[0]?.name ?? "attachment"}`)
      : activeChat.title;
    updateChat(chatId, (chat) => ({
      ...chat,
      title: chat.messages.length === 0 ? conversationTitle : chat.title,
      studyMode: "normal",
      updatedAt: userMessage.metadata.createdAt,
      messages: [...chat.messages, userMessage, assistantMessage],
    }));
    setPrompt("");
    setPendingAttachments([]);
    await requestAnswer(chatId, conversationTitle, assistantMessage.id, {
      message: messageContent,
      messageKey: userMessage.id,
      language: scopedChatState?.language ?? "auto",
      subject: activeChat.subject,
      mode,
      studyMode: "normal",
      attachments: uploadedAttachments,
    });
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
    const answer = activeChat.messages[assistantIndex];
    const mode = answer.metadata.quiz ? "quiz" : "chat";
    updateMessage(activeChat.id, assistantMessageId, (message) => ({
      ...message,
      metadata: { createdAt: new Date().toISOString() },
      parts: [{ type: "text", text: "" }],
    }));
    await requestAnswer(activeChat.id, activeChat.title, assistantMessageId, {
      message: messageText(latestUser),
      messageKey: latestUser.id,
      language: scopedChatState?.language ?? "auto",
      subject: activeChat.subject,
      mode,
      studyMode: activeChat.studyMode,
      attachments: latestUser.metadata.attachments ?? [],
      regenerateMessageKey: latestUser.id,
    });
  };

  const editAndResend = async (messageId: string) => {
    if (!activeChat || isSendingRef.current) return;
    const text = editingDraft.trim();
    if (!text) return;
    const index = activeChat.messages.findIndex((message) => message.id === messageId && message.role === "user");
    if (index < 0) return;
    const original = activeChat.messages[index];
    const editedMessage: ChatMessage = {
      ...original,
      parts: [{ type: "text", text }],
      metadata: { ...original.metadata, createdAt: new Date().toISOString() },
    };
    const assistantMessage = makeMessage("assistant", "");
    const chatId = activeChat.id;
    const nextMessages = [...activeChat.messages.slice(0, index), editedMessage, assistantMessage];
    updateChat(chatId, (chat) => ({
      ...chat,
      title: index === 0 ? text.slice(0, 64) : chat.title,
      messages: nextMessages,
      studyMode: "normal",
      updatedAt: editedMessage.metadata.createdAt,
    }));
    setEditingMessageId(null);
    setEditingDraft("");
    await requestAnswer(chatId, activeChat.title, assistantMessage.id, {
      message: text,
      messageKey: editedMessage.id,
      language: scopedChatState?.language ?? "auto",
      subject: activeChat.subject,
      mode: "chat",
      studyMode: "normal",
      attachments: editedMessage.metadata.attachments ?? [],
      replaceMessageKey: editedMessage.id,
    });
  };

  const handleAttachmentSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!selectedFiles.length) return;
    if (!userId) {
      const message = "Sign in to attach files to your conversation.";
      setAttachmentError(message);
      toast.error(message);
      return;
    }

    const accepted: PendingAttachment[] = [];
    for (const file of selectedFiles) {
      if (pendingAttachments.length + accepted.length >= MAX_ATTACHMENTS) {
        setAttachmentError(`You can attach up to ${MAX_ATTACHMENTS} files per message.`);
        break;
      }
      const mimeType = mimeTypeForFile(file);
      if (!mimeType || !allowedAttachmentTypes.has(mimeType)) {
        setAttachmentError(`${file.name} is not a supported file type.`);
        continue;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setAttachmentError(`${file.name} is larger than the 10 MB limit.`);
        continue;
      }
      accepted.push({ id: createChatId(), file, mimeType });
    }
    if (accepted.length) {
      setAttachmentError("");
      setPendingAttachments((current) => [...current, ...accepted].slice(0, MAX_ATTACHMENTS));
    }
  };

  const removePendingAttachment = (id: string) => {
    setPendingAttachments((current) => current.filter((attachment) => attachment.id !== id));
  };

  const activateQuickPrompt = (item: typeof quickPrompts[number]) => {
    if (item.action === "focus") {
      window.requestAnimationFrame(() => document.getElementById("digilearn-question")?.focus());
      return;
    }
    if (item.action === "quiz") {
      if (activeChat) updateChat(activeChat.id, (chat) => ({ ...chat, studyMode: "awaiting_quiz_topic" }));
      setPrompt("Create a 5-question quiz about ");
    } else {
      setPrompt(item.text);
    }
    window.requestAnimationFrame(() => document.getElementById("digilearn-question")?.focus());
  };

  const updateQuizAnswer = (messageId: string, questionIndex: number, answerIndex: number) => {
    if (!activeChat) return;
    updateMessage(activeChat.id, messageId, (message) => {
      const quiz = message.metadata.quiz;
      if (!quiz || quiz.submitted) return message;
      const selectedAnswers = [...quiz.selectedAnswers];
      selectedAnswers[questionIndex] = answerIndex;
      return { ...message, metadata: { ...message.metadata, quiz: { ...quiz, selectedAnswers } } };
    });
  };

  const submitQuiz = async (messageId: string) => {
    if (!activeChat) return;
    const target = activeChat.messages.find((message) => message.id === messageId);
    const quiz = target?.metadata.quiz;
    if (!quiz || quiz.submitted) return;
    if (quiz.selectedAnswers.length < quiz.questions.length || quiz.questions.some((_, index) => quiz.selectedAnswers[index] === undefined)) {
      toast.error("Answer every question before submitting the quiz.");
      return;
    }
    const submittedQuiz: ChatQuiz = { ...quiz, submitted: true };
    updateMessage(activeChat.id, messageId, (message) => ({ ...message, metadata: { ...message.metadata, quiz: submittedQuiz } }));
    try {
      const { error } = await supabase.functions.invoke("chat", {
        body: { action: "quiz-state", conversationKey: activeChat.id, messageKey: messageId, quiz: submittedQuiz },
      });
      if (error) throw error;
    } catch {
      toast.error("Your score is shown here, but the quiz result could not be saved to your account.");
    }
  };

  const deleteConversation = async () => {
    const id = deleteChatId;
    if (!id || isDeletingChat) return;
    setIsDeletingChat(true);
    try {
      const { error } = await supabase.functions.invoke("chat", { body: { action: "delete", conversationKey: id } });
      if (error) throw error;
      const remaining = (scopedChatState?.chats ?? []).filter((chat) => chat.id !== id);
      const fallback = remaining[0] ?? createChat();
      commitChatState((current) => {
        if (!current) return current;
        const chats = current.chats.filter((chat) => chat.id !== id);
        if (!chats.length) chats.push(fallback);
        const selectedChatId = current.selectedChatId === id ? chats[0].id : current.selectedChatId;
        return { ...current, chats, selectedChatId };
      });
      setDeleteChatId(null);
      await queryClient.invalidateQueries({ queryKey: ["digilearn-chat-archive", userId] });
      if (fullPage && threadId === id) navigate(`/student/chat/${fallback.id}`, { replace: true });
      toast.success("Conversation deleted.");
    } catch {
      toast.error("This conversation could not be deleted. Please try again.");
    } finally {
      setIsDeletingChat(false);
    }
  };

  const submitFeedback = async (messageId: string, rating: number, report = "") => {
    if (!activeChat) return;
    try {
      const { error } = await supabase.functions.invoke("chatbot-feedback", {
        body: { kind: "response", conversationKey: activeChat.id, messageKey: messageId, rating, report },
      });
      if (error) throw error;
    } catch {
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
    try {
      const { error } = await supabase.functions.invoke("chatbot-feedback", {
        body: { kind: "general", category: studentFeedbackCategory, message },
      });
      if (error) throw error;
      setShowStudentFeedback(false);
      setStudentFeedbackText("");
      toast.success("Thanks for helping improve DigiLearn AI.");
    } catch {
      toast.error("Your feedback couldn’t be saved. Please try again.");
    } finally {
      setSubmittingStudentFeedback(false);
    }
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
    commitChatState((current) => current ? { ...current, language: language as ChatLanguage } : current);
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

  const isFullPageReady = authReady && loadedStorageKey === storageKey;
  const lastUserMessageId = activeChat?.messages.filter((message) => message.role === "user").slice(-1)[0]?.id;

  const historySidebar = (
    <aside className={`${isHistoryOpen ? "absolute inset-y-0 left-0 z-30 flex w-[min(86vw,20rem)] shadow-xl" : "hidden"} min-h-0 flex-col border-r bg-card md:relative md:inset-auto md:flex md:w-72 md:shrink-0 md:shadow-none`} aria-label="Conversation history">
      <div className="flex items-center justify-between gap-2 border-b p-3">
        <div>
          <h2 className="text-sm font-semibold">Your conversations</h2>
          <p className="text-xs text-muted-foreground">Search by title or message</p>
        </div>
        <Button type="button" size="icon" variant="ghost" className="md:hidden" aria-label="Close conversation history" onClick={() => setIsHistoryOpen(false)}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="space-y-2 border-b p-3">
        <Button type="button" className="w-full justify-start gap-2" onClick={startNewChat} disabled={!isFullPageReady || isSending || isUploading}>
          <Plus className="size-4" aria-hidden="true" />New conversation
        </Button>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} placeholder="Search conversations" aria-label="Search conversation history" className="pl-9" />
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {!visibleChats.length ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">No conversations match that search.</p>
        ) : visibleChats.map((chat) => (
          <div key={chat.id} className={`flex items-center gap-1 rounded-lg ${chat.id === activeChat?.id ? "bg-accent" : "hover:bg-accent/60"}`}>
            <button type="button" className="min-w-0 flex-1 px-3 py-2 text-left" aria-current={chat.id === activeChat?.id ? "page" : undefined} onClick={() => { openConversation(chat.id); setIsHistoryOpen(false); }}>
              <span className="block truncate text-sm font-medium">{chat.title || "New conversation"}</span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">{formatTime(chat.updatedAt)} · {chat.messages.length} messages</span>
            </button>
            <Button type="button" size="icon" variant="ghost" className="mr-1 size-8 shrink-0" aria-label={`Delete ${chat.title || "conversation"}`} disabled={isSending || isDeletingChat} onClick={() => setDeleteChatId(chat.id)}>
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>
      <div className="border-t p-3">
        <Button type="button" variant="outline" className="w-full justify-start gap-2" disabled={!activeChat?.messages.length || isSending || isClearingChat} onClick={() => setClearConfirmationOpen(true)}>
          <Trash2 className="size-4" aria-hidden="true" />Clear current conversation
        </Button>
      </div>
    </aside>
  );

  const chatPanel = (
    <section
      aria-label="DigiLearn AI chat"
      aria-modal={fullPage ? undefined : false}
      className={`relative flex min-h-0 flex-col overflow-hidden bg-background text-foreground ${fullPage ? "h-full w-full" : "h-[min(46rem,calc(100dvh-5rem))] w-[min(27rem,calc(100vw-2rem))] rounded-xl border text-card-foreground shadow-2xl"}`}
      role={fullPage ? undefined : "dialog"}
    >
      <header className="flex min-h-16 items-center gap-2 border-b px-3 py-2 sm:px-4">
        {fullPage ? (
          <>
            <Button type="button" size="icon" variant="ghost" className="md:hidden" aria-label="Open conversation history" onClick={() => setIsHistoryOpen(true)}>
              <Search className="size-4" aria-hidden="true" />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Return to student learning" onClick={closeFullChat}>
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Button>
          </>
        ) : (
          <div aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">DL</div>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold">DigiLearn AI</h1>
          <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground"><ShieldCheck className="size-3" aria-hidden="true" />Auto model · {CHAT_MODEL_NAME}</p>
        </div>
        {!fullPage && (
          <Select value={activeChat?.id ?? ""} onValueChange={openConversation}>
            <SelectTrigger aria-label="Choose conversation" className="h-9 max-w-32 min-w-20 text-xs sm:max-w-40">
              <SelectValue placeholder="Chat history" />
            </SelectTrigger>
            <SelectContent>
              {scopedChatState?.chats.map((chat) => <SelectItem key={chat.id} value={chat.id}>{chat.title || "New conversation"}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Button type="button" size="icon" variant="ghost" aria-label="Start a new conversation" title="New conversation" onClick={startNewChat} disabled={!isFullPageReady || isSending || isUploading}>
          <Plus className="size-4" aria-hidden="true" />
        </Button>
        {!fullPage ? (
          <>
            <Button type="button" size="icon" variant="ghost" aria-label="Open full-screen chat" title="Open full-screen chat" onClick={openFullChat}>
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Close chat" onClick={() => setIsOpen(false)}>
              <X className="size-4" aria-hidden="true" />
            </Button>
          </>
        ) : (
          <Button type="button" size="icon" variant="ghost" aria-label="Delete current conversation" disabled={!activeChat?.messages.length || isSending} onClick={() => setDeleteChatId(activeChat?.id ?? null)}>
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2 sm:px-4">
        <Select value={activeChat?.subject ?? "general"} onValueChange={selectSubject}>
          <SelectTrigger aria-label="Select subject" className="h-8 min-w-0 flex-1 text-xs sm:max-w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {subjects.map((subject) => <SelectItem key={subject.value} value={subject.value}>{subject.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={scopedChatState?.language ?? "auto"} onValueChange={setLanguage}>
          <SelectTrigger aria-label="Response language" className="h-8 w-28 shrink-0 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">Auto detect</SelectItem>
            <SelectItem value="english">English</SelectItem>
            <SelectItem value="tamil">தமிழ்</SelectItem>
          </SelectContent>
        </Select>
        <span className="hidden text-[11px] text-muted-foreground sm:inline">{userId ? "Private account history" : "Browser chat · sign in for account history"}</span>
      </div>

      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="gap-4 p-3 sm:p-4">
          {!isFullPageReady ? (
            <div className="flex h-full min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading your conversations…</div>
          ) : !activeChat?.messages.length ? (
            <ConversationEmptyState className="h-full min-h-[18rem] items-stretch justify-start gap-4 p-0 text-left">
              <Message from="assistant" className="max-w-full gap-1">
                <div className="text-xs font-semibold text-muted-foreground">DigiLearn AI</div>
                <MessageContent className="max-w-full rounded-2xl rounded-tl-sm bg-muted px-4 py-3 text-sm leading-relaxed">
                  Hello Student! 👋 Welcome to DigiLearn AI. What would you like to learn today?
                </MessageContent>
              </Message>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Quick actions</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {quickPrompts.map((item) => <Button key={item.label} type="button" variant="outline" className="h-auto justify-start whitespace-normal py-2.5 text-left text-xs" onClick={() => activateQuickPrompt(item)}>{item.label}</Button>)}
                  {managedQuestions.slice(0, 3).map((item) => <Button key={item.id} type="button" variant="ghost" className="h-auto justify-start whitespace-normal py-2 text-left text-xs text-muted-foreground" onClick={() => setSuggestedPrompt(item.question)}>{item.question}</Button>)}
                </div>
              </div>
            </ConversationEmptyState>
          ) : activeChat.messages.map((message) => {
            const isUser = message.role === "user";
            const text = messageText(message);
            const displayText = message.metadata.quiz ? "" : text;
            const isLatestAssistant = !isUser && message.id === lastMessage?.id;
            const isPending = !displayText && !message.metadata.quiz && isSending && isLatestAssistant;
            const isLatestUser = message.id === lastUserMessageId;
            if (!displayText && !isPending && !message.metadata.quiz && !(isUser && message.metadata.attachments?.length)) return null;

            return (
              <Message key={message.id} from={message.role} className="max-w-full gap-1">
                {!isUser && <div className="text-xs font-semibold text-muted-foreground">DigiLearn AI</div>}
                <MessageContent className={isUser ? "max-w-[92%] break-words rounded-2xl rounded-tr-sm bg-primary px-3 py-2.5 text-primary-foreground" : "max-w-full break-words px-0 py-0"}>
                  {editingMessageId === message.id ? (
                    <form className="space-y-2 rounded-xl border bg-card p-3 text-card-foreground" onSubmit={(event) => { event.preventDefault(); void editAndResend(message.id); }}>
                      <Textarea aria-label="Edit your message" value={editingDraft} maxLength={12000} rows={3} onChange={(event) => setEditingDraft(event.target.value)} />
                      <div className="flex justify-end gap-2"><Button type="button" size="sm" variant="ghost" onClick={() => { setEditingMessageId(null); setEditingDraft(""); }}>Cancel</Button><Button type="submit" size="sm" disabled={!editingDraft.trim() || isSending}>Save and resend</Button></div>
                    </form>
                  ) : isPending ? (
                    <Shimmer className="text-sm">Thinking…</Shimmer>
                  ) : displayText ? (
                    <MessageResponse mode={isSending && isLatestAssistant ? "streaming" : "static"} isAnimating={isSending && isLatestAssistant} plugins={responsePlugins}>
                      {renderableMarkdown(displayText)}
                    </MessageResponse>
                  ) : null}
                  {isUser && message.metadata.attachments?.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {message.metadata.attachments.map((attachment) => (
                        <div key={attachment.storagePath} className="flex min-w-0 items-center gap-2 rounded-lg border border-primary-foreground/20 bg-primary-foreground/10 px-2 py-1.5 text-xs">
                          {attachment.mimeType.startsWith("image/") ? <ImageIcon className="size-4 shrink-0" aria-hidden="true" /> : <FileText className="size-4 shrink-0" aria-hidden="true" />}
                          <span className="max-w-44 truncate">{attachment.name}</span><span className="shrink-0 opacity-75">{formatFileSize(attachment.size)}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </MessageContent>

                {message.metadata.quiz && (
                  <div className="w-full max-w-2xl space-y-4 rounded-xl border bg-card p-4 text-card-foreground shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold">{message.metadata.quiz.title}</h3>
                      {message.metadata.quiz.submitted && <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold">{scoreQuiz(message.metadata.quiz).correct}/{scoreQuiz(message.metadata.quiz).total} · {scoreQuiz(message.metadata.quiz).percentage}%</span>}
                    </div>
                    {message.metadata.quiz.questions.map((question, questionIndex) => (
                      <fieldset key={`${message.id}-${questionIndex}`} className="space-y-2">
                        <legend className="text-sm font-medium">{questionIndex + 1}. {question.question}</legend>
                        <div className="grid gap-2">
                          {question.options.map((option, optionIndex) => {
                            const selected = message.metadata.quiz?.selectedAnswers[questionIndex] === optionIndex;
                            const correct = message.metadata.quiz?.submitted && question.correctAnswer === optionIndex;
                            const wrongSelection = message.metadata.quiz?.submitted && selected && !correct;
                            return <button key={`${message.id}-${questionIndex}-${optionIndex}`} type="button" aria-pressed={selected} disabled={!!message.metadata.quiz?.submitted} onClick={() => updateQuizAnswer(message.id, questionIndex, optionIndex)} className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${correct ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" : wrongSelection ? "border-destructive bg-destructive/10" : selected ? "border-primary bg-primary/10" : "hover:bg-accent"}`}><span className="mr-2 font-medium">{String.fromCharCode(65 + optionIndex)}.</span>{option}</button>;
                          })}
                        </div>
                        {message.metadata.quiz.submitted && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{question.explanation}</p>}
                      </fieldset>
                    ))}
                    {!message.metadata.quiz.submitted && <Button type="button" onClick={() => void submitQuiz(message.id)}>Submit quiz</Button>}
                  </div>
                )}

                <MessageActions className="mt-0 min-h-7 text-[11px] text-muted-foreground">
                  <time dateTime={message.metadata.createdAt}>{formatTime(message.metadata.createdAt)}</time>
                  {isUser && isLatestUser && !isSending && editingMessageId !== message.id && <MessageAction aria-label="Edit your message" className="h-7 w-7" tooltip="Edit and resend" onClick={() => { setEditingMessageId(message.id); setEditingDraft(text); }}><Pencil className="size-3.5" aria-hidden="true" /></MessageAction>}
                  {!isUser && displayText && <>
                    <MessageAction aria-label="Copy answer" className="h-7 w-7" tooltip="Copy answer" onClick={() => void copyAnswer(text)}><Copy className="size-3.5" aria-hidden="true" /></MessageAction>
                    <MessageAction aria-label={speakingMessageId === message.id ? "Stop reading answer" : "Read answer aloud"} className="h-7 w-7" tooltip={speakingMessageId === message.id ? "Stop reading" : "Read aloud"} onClick={() => speakAnswer(message.id, text)}>{speakingMessageId === message.id ? <X className="size-3.5" aria-hidden="true" /> : <Volume2 className="size-3.5" aria-hidden="true" />}</MessageAction>
                    {isLatestAssistant && !isSending && <MessageAction aria-label="Regenerate answer" className="h-7 w-7" tooltip="Regenerate answer" onClick={() => void regenerateAnswer(message.id)}><RotateCcw className="size-3.5" aria-hidden="true" /></MessageAction>}
                    {!isSending && (ratedMessages[message.id] ? <span className="ml-1 inline-flex items-center gap-1" aria-label="Your rating was saved">{ratedMessages[message.id] <= 2 ? <ThumbsDown className="size-3.5" /> : <ThumbsUp className="size-3.5" />}Feedback saved</span> : <><MessageAction aria-label="Rate answer helpful" className="h-7 w-7" tooltip="Helpful" onClick={() => void submitFeedback(message.id, 5)}><ThumbsUp className="size-3.5" aria-hidden="true" /></MessageAction><MessageAction aria-label="Report answer" className="h-7 w-7" tooltip="Report this answer" onClick={() => { setReportingMessageId(message.id); setReportText(""); }}><ThumbsDown className="size-3.5" aria-hidden="true" /></MessageAction></>)}
                  </>}
                </MessageActions>

                {reportingMessageId === message.id && !isUser && (
                  <form className="space-y-2 rounded-lg border bg-muted/25 p-3" onSubmit={(event) => { event.preventDefault(); void submitFeedback(message.id, 1, reportText.trim()); }}>
                    <label htmlFor={`report-${message.id}`} className="text-xs font-medium">What should we review about this answer?</label>
                    <Textarea id={`report-${message.id}`} value={reportText} onChange={(event) => setReportText(event.target.value)} maxLength={2000} rows={2} placeholder="Optional details help the teaching team investigate." />
                    <div className="flex justify-end gap-2"><Button type="button" size="sm" variant="ghost" onClick={() => setReportingMessageId(null)}>Cancel</Button><Button type="submit" size="sm"><Flag className="mr-1 size-3.5" aria-hidden="true" />Send report</Button></div>
                  </form>
                )}
                {isLatestAssistant && !isSending && message.metadata.quiz === undefined && displayText && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {retryRequest?.assistantMessageId === message.id && <Button type="button" variant="outline" size="sm" className="h-auto px-2 py-1 text-xs" onClick={() => void retryFailedAnswer()}><RotateCcw className="mr-1 size-3.5" aria-hidden="true" />Retry</Button>}
                    {followUpPrompts.map((item) => <Button key={item} type="button" variant="outline" size="sm" className="h-auto whitespace-normal px-2 py-1 text-xs" onClick={() => setSuggestedPrompt(item)}>{item}</Button>)}
                  </div>
                )}
              </Message>
            );
          })}
        </ConversationContent>
      </Conversation>

      <PromptInput className="border-t bg-background p-3" onSubmit={({ text }) => { void sendMessage(text); }}>
        <p className="mb-2 px-1 text-[10px] leading-4 text-muted-foreground">{userId ? "Your signed-in conversations sync privately to your account." : "Guest chats stay in this browser; sign in to restore your history across devices."} School admins may review saved conversations under the school retention setting.</p>
        <div className="flex flex-wrap gap-2 px-1 pb-2">
          {pendingAttachments.map((attachment) => <PendingAttachmentPreview key={attachment.id} attachment={attachment} onRemove={removePendingAttachment} disabled={isUploading || isSending} />)}
        </div>
        {attachmentError && <p role="alert" className="px-1 pb-2 text-xs text-destructive">{attachmentError}</p>}
        <PromptInputTextarea
          id="digilearn-question"
          aria-label="Your learning question"
          autoFocus={!fullPage}
          className="max-h-36 min-h-14 resize-none border-0 shadow-none focus-visible:ring-0"
          maxLength={12000}
          placeholder={activeChat?.studyMode === "awaiting_quiz_topic" ? "What topic should the quiz cover?" : "Ask a question about your studies…"}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
        />
        <PromptInputFooter className="border-t px-1 py-1.5">
          <PromptInputTools>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Add attachment" title="Add attachment" disabled={isUploading || isSending}><Plus className="size-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="w-56">
                <DropdownMenuLabel>Attach to this message</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => imageInputRef.current?.click()}><ImageIcon className="mr-2 size-4" aria-hidden="true" />Upload Image</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => pdfInputRef.current?.click()}><FileText className="mr-2 size-4" aria-hidden="true" />Upload PDF</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => documentInputRef.current?.click()}><FileText className="mr-2 size-4" aria-hidden="true" />Upload Document</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => allFilesInputRef.current?.click()}><Paperclip className="mr-2 size-4" aria-hidden="true" />Attach Files</DropdownMenuItem>
                {!userId && <p className="px-2 py-1.5 text-xs text-muted-foreground">Sign in to upload private attachments.</p>}
              </DropdownMenuContent>
            </DropdownMenu>
            <input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="hidden" aria-label="Choose images" onChange={handleAttachmentSelection} />
            <input ref={pdfInputRef} type="file" accept="application/pdf,.pdf" multiple className="hidden" aria-label="Choose PDF files" onChange={handleAttachmentSelection} />
            <input ref={documentInputRef} type="file" accept=".docx,.txt,.md,.markdown,.csv,.json,text/plain,text/markdown,text/csv,application/json" multiple className="hidden" aria-label="Choose documents" onChange={handleAttachmentSelection} />
            <input ref={allFilesInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.docx,.txt,.md,.markdown,.csv,.json" multiple className="hidden" aria-label="Choose attachments" onChange={handleAttachmentSelection} />
            <PromptInputButton aria-label={isListening ? "Stop voice input" : "Start voice input"} className={isListening ? "text-destructive" : ""} onClick={toggleVoiceInput} title={isListening ? "Stop voice input" : "Speak your question"}>
              {isListening ? <MicOff className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
            </PromptInputButton>
            {isListening && <span className="text-xs text-muted-foreground">Listening…</span>}
            {isUploading && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><LoaderCircle className="size-3 animate-spin" aria-hidden="true" />Uploading</span>}
          </PromptInputTools>
          <PromptInputSubmit
            aria-label={isSending ? "Stop generating" : "Send message"}
            status={isSending ? "submitted" : "ready"}
            onStop={stopGeneration}
            disabled={!isSending && (isUploading || (!prompt.trim() && pendingAttachments.length === 0) || !activeChat)}
          >
            {isSending ? <Square className="size-4" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
          </PromptInputSubmit>
        </PromptInputFooter>
      </PromptInput>
      <div className="flex items-center justify-between gap-2 bg-background px-3 pb-2 text-[11px] text-muted-foreground">
        <span>For textbook-specific answers, share the relevant page.</span>
        <Button type="button" variant="link" size="sm" className="h-auto shrink-0 p-0 text-[11px]" onClick={() => setShowStudentFeedback((value) => !value)}>{showStudentFeedback ? "Close feedback" : "Share feedback"}</Button>
      </div>
      {showStudentFeedback && <form onSubmit={submitStudentFeedback} className="absolute inset-x-2 bottom-9 z-10 max-h-[55%] space-y-2 overflow-y-auto rounded-xl border bg-card p-3 shadow-lg"><div className="flex items-center justify-between gap-2"><label htmlFor="student-feedback-category" className="text-xs font-medium">Feedback type</label><Button type="button" size="sm" variant="ghost" onClick={() => setShowStudentFeedback(false)}>Close</Button></div><select id="student-feedback-category" value={studentFeedbackCategory} onChange={(event) => setStudentFeedbackCategory(event.target.value as "suggestion" | "issue")} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="suggestion">Suggestion</option><option value="issue">Report a problem</option></select><label htmlFor="student-feedback-message" className="text-xs font-medium">Your message</label><Textarea id="student-feedback-message" required maxLength={2000} rows={3} value={studentFeedbackText} onChange={(event) => setStudentFeedbackText(event.target.value)} placeholder="Tell the learning team what could be better…" /><Button size="sm" type="submit" disabled={submittingStudentFeedback || !studentFeedbackText.trim()}>{submittingStudentFeedback ? "Sending…" : "Send feedback"}</Button></form>}
    </section>
  );

  const confirmationDialogs = (
    <>
      <AlertDialog open={!!deleteChatId} onOpenChange={(open) => { if (!open && !isDeletingChat) setDeleteChatId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this conversation?</AlertDialogTitle>
            <AlertDialogDescription>This permanently removes the conversation, its saved messages, and uploaded attachments from your archive.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingChat}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={isDeletingChat} onClick={(event) => { event.preventDefault(); void deleteConversation(); }}>{isDeletingChat ? "Deleting…" : "Delete conversation"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={clearConfirmationOpen} onOpenChange={(open) => { if (!isClearingChat) setClearConfirmationOpen(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear this conversation?</AlertDialogTitle>
            <AlertDialogDescription>This removes its saved messages and uploaded attachments. The empty conversation remains in your history so you can continue it later.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClearingChat}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={isClearingChat} onClick={(event) => { event.preventDefault(); void clearActiveChat(); }}>{isClearingChat ? "Clearing…" : "Clear messages"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  if (fullPage) {
    return (
      <div className="fixed inset-0 z-[70] flex flex-col bg-background text-foreground">
        <div className="relative flex min-h-0 flex-1">
          {isHistoryOpen && <button type="button" className="absolute inset-0 z-20 bg-black/40 md:hidden" aria-label="Close conversation history" onClick={() => setIsHistoryOpen(false)} />}
          {historySidebar}
          <div className="min-w-0 flex-1">{chatPanel}</div>
        </div>
        {confirmationDialogs}
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 z-[60] flex flex-col items-start gap-3">
      {isOpen && <>{chatPanel}{confirmationDialogs}</>}
      <Button type="button" className="h-12 gap-2 rounded-full px-4 shadow-lg" aria-label={isOpen ? "Close DigiLearn AI" : "Open DigiLearn AI"} aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)}>
        {isOpen ? <X className="size-5" aria-hidden="true" /> : <MessageCircle className="size-5" aria-hidden="true" />}
        <span>DigiLearn AI</span>
      </Button>
    </div>
  );
};

export default DigiLearnChat;
