import { useState, type FormEvent } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { LoaderCircle, MessageCircle, RotateCcw, Sparkles, Target } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { buildPracticeTranscript, parsePracticeFeedback, type CareerPracticeFeedback, type PracticeMessage } from "./practice-ui";

type PracticeType = "mock_interview" | "group_discussion";
type Language = "en" | "ta";
type Track = "hr" | "python" | "java" | "sql" | "aptitude" | "ai_education" | "internships_certifications" | "remote_work" | "projects_vs_exams";
type PracticeHistoryRow = {
  id: string;
  practice_type: PracticeType;
  track: string;
  language: Language;
  score_percent: number;
  completed_at: string;
};

const trackOptions: Record<PracticeType, { value: Track; label: string }[]> = {
  mock_interview: [
    { value: "hr", label: "HR interview" },
    { value: "python", label: "Python technical interview" },
    { value: "java", label: "Java technical interview" },
    { value: "sql", label: "SQL technical interview" },
    { value: "aptitude", label: "Aptitude interview" },
  ],
  group_discussion: [
    { value: "ai_education", label: "Is AI more helpful than harmful in education?" },
    { value: "internships_certifications", label: "Should students prioritize internships or certifications?" },
    { value: "remote_work", label: "Is remote work a good starting point for fresh graduates?" },
    { value: "projects_vs_exams", label: "Should practical projects count more than exams?" },
  ],
};

const MAX_STUDENT_TURNS = 6;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

async function readFunctionError(error: Error) {
  if (!(error instanceof FunctionsHttpError)) return error.message || "Career AI practice could not continue.";
  const responseText = await error.context.text().catch(() => "");
  try {
    const body: unknown = JSON.parse(responseText);
    return isRecord(body) && typeof body.error === "string" ? body.error : "Career AI practice could not continue.";
  } catch {
    return "Career AI practice could not continue.";
  }
}

function humanPracticeType(type: PracticeType) {
  return type === "mock_interview" ? "Mock interview" : "Group discussion";
}

export function CareerPracticePanel({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [practiceType, setPracticeType] = useState<PracticeType>("mock_interview");
  const [track, setTrack] = useState<Track>("hr");
  const [language, setLanguage] = useState<Language>("en");
  const [messages, setMessages] = useState<PracticeMessage[]>([]);
  const [draftAnswer, setDraftAnswer] = useState("");
  const [feedback, setFeedback] = useState<CareerPracticeFeedback | null>(null);
  const [requestError, setRequestError] = useState("");
  const [saveWarning, setSaveWarning] = useState("");
  const [busyAction, setBusyAction] = useState<"turn" | "finish" | null>(null);

  const historyQuery = useQuery({
    queryKey: ["career-practice-history", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<PracticeHistoryRow[]> => {
      const { data, error } = await supabase
        .from("student_career_practice_sessions")
        .select("id,practice_type,track,language,score_percent,completed_at")
        .eq("profile_id", userId)
        .order("completed_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return (data ?? []) as PracticeHistoryRow[];
    },
  });

  const practiceMutation = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const { data, error } = await supabase.functions.invoke("career-practice", { body });
      if (error) throw new Error(await readFunctionError(error));
      if (!isRecord(data)) throw new Error("Career AI practice returned an unreadable response.");
      if (typeof data.error === "string") throw new Error(data.error);
      return data;
    },
    onSuccess: async (data) => {
      if (data.saved === true) await queryClient.invalidateQueries({ queryKey: ["career-practice-history", userId] });
    },
  });

  const isBusy = practiceMutation.isPending;
  const studentTurns = messages.filter((message) => message.role === "user").length;

  const resetPractice = (nextType = practiceType) => {
    setPracticeType(nextType);
    setTrack(nextType === "mock_interview" ? "hr" : "ai_education");
    setMessages([]);
    setDraftAnswer("");
    setFeedback(null);
    setRequestError("");
    setSaveWarning("");
    setBusyAction(null);
  };

  const switchPracticeType = (nextType: PracticeType) => {
    if (nextType === practiceType || isBusy) return;
    if (messages.length && !feedback && !window.confirm("This practice is not finished. Start a new one without saving a score?")) return;
    resetPractice(nextType);
  };

  const resetCurrentPractice = () => {
    if (isBusy) return;
    if (!window.confirm("Reset this unfinished practice without saving a score?")) return;
    resetPractice(practiceType);
  };

  const requestTurn = async (answer?: string) => {
    if (isBusy || feedback) return;
    const trimmedAnswer = answer?.trim() ?? "";
    if (messages.length && !trimmedAnswer) return;
    if (studentTurns >= MAX_STUDENT_TURNS && trimmedAnswer) return;

    const priorMessages = messages;
    const studentMessage: PracticeMessage | null = trimmedAnswer ? { role: "user", content: trimmedAnswer } : null;
    const optimisticMessages = studentMessage ? [...priorMessages, studentMessage] : priorMessages;
    setMessages(optimisticMessages);
    setRequestError("");
    setSaveWarning("");
    setBusyAction("turn");
    if (studentMessage) setDraftAnswer("");

    try {
      const data = await practiceMutation.mutateAsync({
        action: "turn",
        practiceType,
        track,
        language,
        transcript: buildPracticeTranscript(priorMessages),
        ...(studentMessage ? { userTurn: studentMessage.content } : {}),
      });
      if (typeof data.answer !== "string" || !data.answer.trim()) throw new Error("Career AI practice did not return a question.");
      setMessages([...optimisticMessages, { role: "assistant", content: data.answer.trim() }]);
    } catch (error) {
      setMessages(priorMessages);
      if (studentMessage) setDraftAnswer(studentMessage.content);
      setRequestError(error instanceof Error ? error.message : "Career AI practice is temporarily unavailable.");
    } finally {
      setBusyAction(null);
    }
  };

  const finishPractice = async () => {
    if (isBusy || feedback || studentTurns < 1) return;
    setRequestError("");
    setSaveWarning("");
    setBusyAction("finish");
    try {
      const data = await practiceMutation.mutateAsync({
        action: "finish",
        practiceType,
        track,
        language,
        transcript: buildPracticeTranscript(messages),
      });
      const parsedFeedback = parsePracticeFeedback(data.feedback);
      if (!parsedFeedback) throw new Error("Career AI returned feedback that could not be displayed.");
      setFeedback(parsedFeedback);
      if (data.saved !== true) setSaveWarning(typeof data.warning === "string" ? data.warning : "Your score is ready, but practice history could not be saved.");
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Practice feedback is temporarily unavailable.");
    } finally {
      setBusyAction(null);
    }
  };

  const submitAnswer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void requestTurn(draftAnswer);
  };

  return (
    <section className="space-y-4" aria-labelledby="career-practice-title">
      <Card className="border-border/70 shadow-none">
        <CardHeader>
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Target className="size-5" /></span>
            <div>
              <CardTitle id="career-practice-title">Career practice studio</CardTitle>
              <CardDescription className="mt-1">Practice interviews and group discussions with supportive, evidence-based coaching.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div role="group" aria-label="Choose a practice type" className="grid gap-2 sm:grid-cols-2">
            {(["mock_interview", "group_discussion"] as const).map((type) => (
              <Button key={type} type="button" variant={practiceType === type ? "default" : "outline"} aria-pressed={practiceType === type} disabled={isBusy} onClick={() => switchPracticeType(type)}>
                {type === "mock_interview" ? <MessageCircle className="mr-2 size-4" /> : <Sparkles className="mr-2 size-4" />}
                {humanPracticeType(type)}
              </Button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
            <div className="space-y-2">
              <Label htmlFor="career-practice-track">{practiceType === "mock_interview" ? "Interview track" : "Discussion topic"}</Label>
              <select id="career-practice-track" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={track} disabled={Boolean(messages.length) || isBusy} onChange={(event) => setTrack(event.target.value as Track)}>
                {trackOptions[practiceType].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="career-practice-language">Practice language</Label>
              <select id="career-practice-language" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={language} disabled={Boolean(messages.length) || isBusy} onChange={(event) => setLanguage(event.target.value as Language)}>
                <option value="en">English</option>
                <option value="ta">தமிழ் (Tamil)</option>
              </select>
            </div>
          </div>

          <div role="log" aria-label={`${humanPracticeType(practiceType)} conversation`} aria-live="polite" className="max-h-[46vh] min-h-48 space-y-3 overflow-y-auto rounded-xl border bg-muted/20 p-3 sm:p-4">
            {!messages.length && <div className="mx-auto max-w-lg py-7 text-center"><Sparkles className="mx-auto size-7 text-primary" /><p className="mt-3 font-medium">Ready when you are</p><p className="mt-1 text-sm leading-6 text-muted-foreground">Start a {practiceType === "mock_interview" ? "one-question-at-a-time interview" : "guided discussion"}; your profile helps tailor practice to your learning goals.</p></div>}
            {messages.map((message, index) => <article key={`${index}-${message.role}`} className={`max-w-[94%] rounded-2xl px-4 py-3 text-sm leading-6 ${message.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "mr-auto border bg-card"}`}><p className="mb-1 text-[11px] font-medium opacity-70">{message.role === "user" ? "You" : "DigiLearn AI"}</p><p className="whitespace-pre-wrap">{message.content}</p></article>)}
            {busyAction && <p role="status" className="mr-auto rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">{busyAction === "finish" ? "Reviewing your practice and preparing feedback…" : messages.length ? "Preparing the next turn…" : "Preparing your first prompt…"}</p>}
          </div>

          {requestError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{requestError}</p>}

          {!messages.length && !feedback ? (
            <Button type="button" disabled={isBusy} onClick={() => void requestTurn()}>
              {isBusy ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}
              {isBusy ? "Starting practice…" : "Start practice"}
            </Button>
          ) : !feedback ? (
            <div className="space-y-3">
              <form onSubmit={submitAnswer} className="space-y-2">
                <Label htmlFor="career-practice-answer">Your response</Label>
                <Textarea id="career-practice-answer" maxLength={1200} rows={4} value={draftAnswer} onChange={(event) => setDraftAnswer(event.target.value)} placeholder="Write your answer in English or Tamil…" disabled={isBusy || studentTurns >= MAX_STUDENT_TURNS} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{studentTurns} of {MAX_STUDENT_TURNS} responses · {draftAnswer.length}/1200</p>
                  <Button type="submit" disabled={isBusy || !draftAnswer.trim() || studentTurns >= MAX_STUDENT_TURNS}>{isBusy ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : null}Send response</Button>
                </div>
              </form>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={isBusy || studentTurns < 1} onClick={() => void finishPractice()}>{busyAction === "finish" ? "Preparing feedback…" : "Finish and get feedback"}</Button>
                {studentTurns >= MAX_STUDENT_TURNS && <p className="self-center text-sm text-muted-foreground">You have reached the practice turn limit; finish to see your feedback.</p>}
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><p className="text-sm font-medium text-primary">Coaching estimate</p><p className="text-3xl font-semibold">{feedback.scorePercent}<span className="text-base font-normal text-muted-foreground"> / 100</span></p></div>
                <Button type="button" variant="outline" onClick={() => resetPractice()}><RotateCcw className="mr-2 size-4" />Start another practice</Button>
              </div>
              <p className="text-sm leading-6 text-muted-foreground">{feedback.summary}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {feedback.dimensions.map((dimension) => <div key={dimension.label} className="rounded-lg border p-3"><div className="flex justify-between gap-2 text-sm font-medium"><span>{dimension.label}</span><span>{dimension.score}/100</span></div><p className="mt-1 text-xs leading-5 text-muted-foreground">{dimension.note}</p></div>)}
              </div>
              <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-sm font-medium">Strengths</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{feedback.strengths.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div><div><p className="text-sm font-medium">Next steps</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{feedback.nextSteps.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div></div>
              <p className="text-xs leading-5 text-muted-foreground">This is practice feedback, not a professional assessment or promise of employment. The transcript stays on this page; saved history contains only your score and feedback.</p>
              {saveWarning && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">{saveWarning}</p>}
            </div>
          )}

          {messages.length > 0 && !feedback && <Button type="button" variant="ghost" size="sm" disabled={isBusy} onClick={resetCurrentPractice}><RotateCcw className="mr-2 size-4" />Reset this unfinished practice</Button>}
          <p className="text-xs leading-5 text-muted-foreground">Your conversation remains only on this page. Completed scores and coaching notes are private to your account; no transcript is saved.</p>
        </CardContent>
      </Card>

      <Card className="border-border/70 shadow-none">
        <CardHeader><CardTitle className="text-lg">Practice history</CardTitle><CardDescription>Your latest saved coaching scores. Past conversations are not stored.</CardDescription></CardHeader>
        <CardContent>
          {historyQuery.isLoading ? <div className="h-20 animate-pulse rounded-lg bg-muted/50" aria-label="Loading practice history" />
            : historyQuery.isError ? <p role="alert" className="text-sm text-destructive">Practice history could not be loaded right now.</p>
              : historyQuery.data?.length ? <ul className="divide-y">{historyQuery.data.map((session) => <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"><div><p className="font-medium">{humanPracticeType(session.practice_type)} · {session.track}</p><p className="text-xs text-muted-foreground">{session.language === "ta" ? "Tamil" : "English"} · {new Date(session.completed_at).toLocaleDateString()}</p></div><p className="text-lg font-semibold">{session.score_percent}<span className="text-sm font-normal text-muted-foreground"> / 100</span></p></li>)}</ul>
                : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No completed practice sessions yet.</p>}
        </CardContent>
      </Card>
    </section>
  );
}