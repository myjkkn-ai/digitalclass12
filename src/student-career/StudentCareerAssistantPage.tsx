import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink } from "react-router-dom";
import { BriefcaseBusiness, LogOut, Send, Sparkles } from "lucide-react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { toast } from "sonner";
import { MessageResponse } from "@/components/ai-elements/message";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

type StudentIdentity = { id: string; email: string | null };
type CareerMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: string };
const quickPrompts = [
  "Which roles fit my current skills?",
  "What should I learn next for a software job?",
  "How can I improve my career profile?",
  "Help me prepare for a fresher interview.",
];

export default function StudentCareerAssistantPage() {
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [messages, setMessages] = useState<CareerMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [retryQuestion, setRetryQuestion] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const syncUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      setUser(!error && data.user ? { id: data.user.id, email: data.user.email ?? null } : null);
      setSessionLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) { setUser(null); setMessages([]); setSessionLoading(false); }
      else queueMicrotask(() => { if (active) void syncUser(); });
    });
    void syncUser();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, isSending, requestError]);

  const sendQuestion = async (rawQuestion: string, appendUserMessage = true) => {
    const text = rawQuestion.trim();
    if (!text || !user || isSending) return;
    setRequestError("");
    setRetryQuestion(text);
    const userMessage: CareerMessage = { id: crypto.randomUUID(), role: "user", content: text, createdAt: new Date().toISOString() };
    const nextMessages = appendUserMessage ? [...messages, userMessage].slice(-12) : messages.slice(-12);
    if (appendUserMessage) setMessages(nextMessages);
    setQuestion("");
    setIsSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("career-assistant", {
        body: { messages: nextMessages.map(({ role, content }) => ({ role, content })) },
      });
      if (error) {
        const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
        throw new Error(details || "Career assistant request failed.");
      }
      if (typeof data?.answer !== "string" || !data.answer.trim()) throw new Error("No answer was returned.");
      const assistantMessage: CareerMessage = { id: crypto.randomUUID(), role: "assistant", content: data.answer, createdAt: new Date().toISOString() };
      setMessages((current) => [...current, assistantMessage].slice(-12));
      setRetryQuestion("");
    } catch {
      setRequestError("The career assistant is temporarily unavailable. Your question is saved here; try again when the service is ready.");
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendQuestion(question);
  };

  const signIn = async (event: FormEvent) => {
    event.preventDefault(); setSignInError(""); setSigningIn(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSigningIn(false);
    if (error || !data.user) { setSignInError("Sign-in failed. Check your student email and password, then try again."); return; }
    setUser({ id: data.user.id, email: data.user.email ?? null });
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null); setMessages([]);
    toast.success("You have been signed out.");
  };

  const navClass = ({ isActive }: { isActive: boolean }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span><div><p className="font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Career Assistant</p></div></div>{user && <div className="flex items-center gap-3"><span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">{user.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></div>}</div>
        <nav aria-label="Student navigation" className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-4 sm:px-6"><NavLink to="/student" end className={navClass}>Student Dashboard</NavLink><NavLink to="/student/profile" className={navClass}>Career Profile</NavLink><NavLink to="/student/assessment" className={navClass}>Skill Assessment</NavLink><NavLink to="/student/career-assistant" className={navClass}>Career AI</NavLink><NavLink to="/student/jobs" className={navClass}>Find Jobs</NavLink><NavLink to="/student/applications" className={navClass}>Applications</NavLink><NavLink to="/student/saved-jobs" className={navClass}>Saved Jobs</NavLink><NavLink to="/student/development" className={navClass}>Career Toolkit</NavLink><NavLink to="/courses" className={navClass}>Courses &amp; Lessons</NavLink><NavLink to="/feedback" className={navClass}>Feedback</NavLink></nav>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <div><p className="flex items-center gap-2 text-sm font-medium text-primary"><Sparkles className="size-4" />Guidance based on your saved profile</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">AI Career Assistant</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Ask about suitable roles, skill gaps, fresher interviews, or next steps. When signed in, DigiLearn AI uses only relevant education, skills, recent quiz results, and available job listings from your account.</p></div>

        {sessionLoading ? <div className="h-40 animate-pulse rounded-xl border bg-muted/40" /> : !user ? <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>Sign in for personalized career guidance</CardTitle><CardDescription>Your profile is used only to tailor answers to your question. It is not shown to other students.</CardDescription></CardHeader><CardContent className="space-y-4"><form onSubmit={(event) => void signIn(event)} className="space-y-4"><div className="space-y-2"><Label htmlFor="career-ai-email">Email address</Label><Input id="career-ai-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="career-ai-password">Password</Label><Input id="career-ai-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>{signInError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{signInError}</p>}<Button type="submit" className="w-full" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</Button></form><p className="text-center text-sm text-muted-foreground">Need an account? <Link to="/student/register" className="font-medium text-primary underline">Register as a student</Link></p></CardContent></Card> : (
          <>
            <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-lg">Start with a question</CardTitle><CardDescription>Current job data includes Europe, UK, and remote listings. It does not yet cover all India-local or worldwide openings.</CardDescription></CardHeader><CardContent className="flex flex-wrap gap-2">{quickPrompts.map((prompt) => <Button key={prompt} type="button" size="sm" variant="outline" disabled={isSending} onClick={() => void sendQuestion(prompt)}>{prompt}</Button>)}</CardContent></Card>

            <Card className="border-border/70 shadow-none"><CardContent className="space-y-5 p-4 sm:p-6">
              <div role="log" aria-label="Career assistant conversation" aria-live="polite" className="max-h-[55vh] min-h-56 space-y-4 overflow-y-auto rounded-xl bg-muted/20 p-4">
                {!messages.length && <div className="mx-auto max-w-lg py-9 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Sparkles className="size-6" /></span><p className="mt-4 font-semibold">Hi! I’m your DigiLearn Career Assistant.</p><p className="mt-2 text-sm leading-6 text-muted-foreground">I can help you connect your skills and education to practical next steps. Your self-ratings and short quiz scores are kept distinct.</p></div>}
                {messages.map((message) => <div key={message.id} className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm ${message.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "mr-auto border bg-card"}`}><div className="mb-1 flex items-center justify-between gap-3 text-[11px] opacity-75"><span>{message.role === "user" ? "You" : "DigiLearn AI"}</span><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time></div>{message.role === "assistant" ? <MessageResponse className="leading-6">{message.content}</MessageResponse> : <p className="whitespace-pre-wrap leading-6">{message.content}</p>}</div>)}
                {isSending && <div className="mr-auto flex items-center gap-2 rounded-2xl border bg-card px-4 py-3 text-sm text-muted-foreground"><span className="flex gap-1" aria-hidden="true"><span className="size-1.5 animate-bounce rounded-full bg-primary" /><span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:120ms]" /><span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:240ms]" /></span>Thinking about your profile…</div>}
                {requestError && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{requestError}{retryQuestion && <Button type="button" variant="link" className="ml-2 h-auto p-0 text-destructive underline" disabled={isSending} onClick={() => void sendQuestion(retryQuestion, false)}>Try again</Button>}</div>}
                <div ref={endRef} />
              </div>
              <form onSubmit={handleSubmit} className="flex items-end gap-2"><div className="min-w-0 flex-1 space-y-2"><Label className="sr-only" htmlFor="career-ai-question">Ask a career question</Label><Input id="career-ai-question" maxLength={2000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about roles, skills, or your next step…" disabled={isSending} /></div><Button type="submit" aria-label="Send career question" disabled={isSending || !question.trim()}><Send className="size-4" /><span className="ml-2 hidden sm:inline">Send</span></Button></form>
              <p className="text-xs leading-5 text-muted-foreground">AI guidance can be incomplete. Confirm job requirements on the original listing. Your current location is used only when location-based recommendations are enabled in your profile.</p>
            </CardContent></Card>
          </>
        )}
      </main>
    </div>
  );
}