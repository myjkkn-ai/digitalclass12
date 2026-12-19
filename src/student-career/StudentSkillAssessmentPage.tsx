import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck, LogOut, ShieldCheck } from "lucide-react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { StudentCareerNavigation } from "./StudentCareerShared";
import { useAuthSignOut } from "@/hooks/use-auth-sign-out";

type StudentIdentity = { id: string; email: string | null };
type AssessmentType = "technical" | "coding" | "aptitude" | "communication";
type AssessmentQuestion = { id: string; topic: string; prompt: string; options: string[] };
type AssessmentRow = Pick<Tables<"student_skill_assessments">, "id" | "assessment_type" | "score_percent" | "question_count" | "correct_count" | "strengths" | "improvement_areas" | "completed_at">;
type QuestionPack = { assessmentType: AssessmentType; title: string; questions: AssessmentQuestion[] };

async function readableAssessmentError(error: unknown, fallback: string) {
  if (!(error instanceof FunctionsHttpError)) return error instanceof Error ? error.message : fallback;
  const text = await error.context.text().catch(() => "");
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") return body.error;
  } catch {
    // Use a safe status-specific fallback below.
  }
  if (error.context.status === 429) return "The assessment service is busy. Wait a moment and try again.";
  if (error.context.status === 401) return "Your session has expired. Sign in again to continue.";
  return fallback;
}

const categories: { id: AssessmentType; title: string; description: string }[] = [
  { id: "technical", title: "Technical foundations", description: "Web, Python, SQL, version control, and web protocols." },
  { id: "coding", title: "Coding and code reading", description: "Short code-output and programming-concept questions." },
  { id: "aptitude", title: "Aptitude and reasoning", description: "Percentages, patterns, ratios, rates, and logic." },
  { id: "communication", title: "Written communication", description: "Grammar, clarity, reading comprehension, and professional writing." },
];

const assessmentLabels: Record<AssessmentType, string> = {
  technical: "Technical foundations",
  coding: "Coding and code reading",
  aptitude: "Aptitude and reasoning",
  communication: "Written communication",
};

export default function StudentSkillAssessmentPage() {
  const signOut = useAuthSignOut("/student/login");
  const queryClient = useQueryClient();
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState<QuestionPack | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [latestResult, setLatestResult] = useState<AssessmentRow | null>(null);
  const [reviewAssessmentId, setReviewAssessmentId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const syncUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      setUser(!error && data.user ? { id: data.user.id, email: data.user.email ?? null } : null);
      setSessionLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) { setUser(null); setSessionLoading(false); }
      else queueMicrotask(() => { if (active) void syncUser(); });
    });
    void syncUser();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const historyQuery = useQuery({
    queryKey: ["student-skill-assessment-results", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skill_assessments").select("id,assessment_type,score_percent,question_count,correct_count,strengths,improvement_areas,completed_at").eq("profile_id", user!.id).order("completed_at", { ascending: false }).limit(20);
      if (error) throw error;
      return (data ?? []) as AssessmentRow[];
    },
  });

  const answersQuery = useQuery({
    queryKey: ["student-skill-assessment-answers", user?.id, reviewAssessmentId],
    enabled: !!user && !!reviewAssessmentId,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skill_assessment_answers").select("question_id,topic,question_prompt,selected_answer,correct_answer,is_correct").eq("profile_id", user!.id).eq("assessment_id", reviewAssessmentId!).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const startMutation = useMutation({
    mutationFn: async (assessmentType: AssessmentType) => {
      const { data, error } = await supabase.functions.invoke("student-skill-assessment", { body: { action: "questions", assessmentType } });
      if (error) throw error;
      if (!data?.questions?.length) throw new Error("This assessment is temporarily unavailable.");
      return data as QuestionPack;
    },
    onSuccess: (pack) => { setActiveQuiz(pack); setAnswers({}); setLatestResult(null); },
    onError: (error) => { void readableAssessmentError(error, "The assessment could not be started. Check your connection and try again.").then(toast.error); },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!activeQuiz) throw new Error("Start an assessment first.");
      const { data, error } = await supabase.functions.invoke("student-skill-assessment", { body: { action: "submit", assessmentType: activeQuiz.assessmentType, answers } });
      if (error) throw error;
      if (!data?.result) throw new Error("The assessment result was not returned.");
      return data.result as AssessmentRow;
    },
    onSuccess: async (result) => {
      setLatestResult(result);
      setReviewAssessmentId(result.id);
      await queryClient.invalidateQueries({ queryKey: ["student-skill-assessment-results", user?.id] });
      toast.success("Your scored assessment was saved to your account.");
    },
    onError: (error) => { void readableAssessmentError(error, "Your score could not be saved. Please try submitting again.").then(toast.error); },
  });

  const signIn = async (event: FormEvent) => {
    event.preventDefault(); setSignInError(""); setSigningIn(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSigningIn(false);
    if (error || !data.user) { setSignInError("Sign-in failed. Check your student email and password, then try again."); return; }
    setUser({ id: data.user.id, email: data.user.email ?? null });
  };

  const allAnswered = Boolean(activeQuiz?.questions.length) && activeQuiz!.questions.every((question) => Number.isInteger(answers[question.id]));
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><ClipboardCheck className="size-5" /></span><div><p className="font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Student skill assessment</p></div></div>{user && <div className="flex items-center gap-3"><span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">{user.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></div>}</div>
        <StudentCareerNavigation />
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <div><p className="text-sm font-medium text-primary">Separate scored results from self-ratings</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Skill Assessment</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Take short quizzes in technical foundations, code reading, aptitude, or written communication. Answers are scored on the server and saved privately to your account.</p></div>

        {sessionLoading ? <div className="h-40 animate-pulse rounded-xl border bg-muted/40" /> : !user ? <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>Sign in to take an assessment</CardTitle><CardDescription>Scores are saved to your private student profile. These short quizzes are learning checks, not professional certificates.</CardDescription></CardHeader><CardContent className="space-y-4"><form onSubmit={(event) => void signIn(event)} className="space-y-4"><div className="space-y-2"><Label htmlFor="assessment-email">Email address</Label><Input id="assessment-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="assessment-password">Password</Label><Input id="assessment-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>{signInError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{signInError}</p>}<Button type="submit" className="w-full" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</Button></form><p className="text-center text-sm text-muted-foreground">Need an account? <Link to="/student/register" className="font-medium text-primary underline">Register as a student</Link></p></CardContent></Card> : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {categories.map((category) => <Card key={category.id} className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-lg">{category.title}</CardTitle><CardDescription>{category.description}</CardDescription></CardHeader><CardContent><Button type="button" variant="outline" className="w-full" disabled={startMutation.isPending || submitMutation.isPending} onClick={() => startMutation.mutate(category.id)}>{startMutation.isPending && startMutation.variables === category.id ? "Loading questions…" : `Start ${category.title}`}</Button></CardContent></Card>)}
            </div>

            {startMutation.isError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{startMutation.error instanceof Error ? startMutation.error.message : "The assessment could not be loaded. Please try again."}</p>}

            {activeQuiz && <Card className="border-border/70 shadow-none"><CardHeader><CardTitle>{activeQuiz.title}</CardTitle><CardDescription>{activeQuiz.questions.length} multiple-choice questions · one answer per question</CardDescription></CardHeader><CardContent className="space-y-6">
              {activeQuiz.questions.map((question, index) => <fieldset key={question.id} className="space-y-3 rounded-xl border p-4"><legend className="px-1 text-sm font-medium">{index + 1}. {question.prompt}</legend><div className="grid gap-2 sm:grid-cols-2">{question.options.map((option, optionIndex) => <label key={optionIndex} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors ${answers[question.id] === optionIndex ? "border-primary bg-primary/5" : "hover:bg-muted/40"}`}><input type="radio" name={`answer-${question.id}`} value={optionIndex} checked={answers[question.id] === optionIndex} onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))} className="mt-0.5 accent-primary" />{option}</label>)}</div></fieldset>)}
              <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{Object.keys(answers).length} of {activeQuiz.questions.length} answered</p><Button type="button" disabled={!allAnswered || submitMutation.isPending} onClick={() => submitMutation.mutate()}>{submitMutation.isPending ? "Scoring…" : "Submit answers"}</Button></div>
            </CardContent></Card>}

            {submitMutation.isError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{submitMutation.error instanceof Error ? submitMutation.error.message : "Your result could not be saved. Your selected answers are still here; try submitting again."}</p>}

              {latestResult && <Card className="border-primary/30 bg-primary/[0.03] shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><CheckCircle2 className="size-5 text-primary" />Assessment result</CardTitle><CardDescription>{assessmentLabels[latestResult.assessment_type as AssessmentType]} · {latestResult.correct_count} of {latestResult.question_count} correct</CardDescription></CardHeader><CardContent className="space-y-4"><p className="text-4xl font-semibold tabular-nums">{latestResult.score_percent}%</p><p className="text-sm text-muted-foreground">This score reflects this short quiz only. It is not a certificate or a measure of every part of your skill.</p><div className="grid gap-4 sm:grid-cols-2"><div><h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 text-primary" />Topics answered correctly</h3><p className="mt-2 text-sm text-muted-foreground">{latestResult.strengths.length ? latestResult.strengths.join(", ") : "Keep practicing and try again."}</p></div><div><h3 className="text-sm font-semibold">Topics to review</h3><p className="mt-2 text-sm text-muted-foreground">{latestResult.improvement_areas.length ? latestResult.improvement_areas.join(", ") : "No missed topics in this quiz."}</p></div></div><Button type="button" variant="outline" onClick={() => { setActiveQuiz(null); setLatestResult(null); setAnswers({}); }}>Choose another assessment</Button></CardContent></Card>}

              {reviewAssessmentId && <Card className="border-border/70 shadow-none"><CardHeader><CardTitle>Saved answers</CardTitle><CardDescription>Question and answer snapshots from your saved assessment attempt.</CardDescription></CardHeader><CardContent>{answersQuery.isLoading ? <div className="h-20 animate-pulse rounded-lg bg-muted/40" /> : answersQuery.error ? <p role="alert" className="text-sm text-destructive">Saved answers could not be loaded.</p> : !answersQuery.data?.length ? <p className="text-sm text-muted-foreground">No answer details are stored for this attempt.</p> : <div className="space-y-3">{answersQuery.data.map((answer) => <article key={answer.question_id} className="rounded-lg border p-3"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-medium">{answer.topic}</h3><span className={`text-xs font-medium ${answer.is_correct ? "text-primary" : "text-destructive"}`}>{answer.is_correct ? "Correct" : "Review"}</span></div><p className="mt-2 text-sm">{answer.question_prompt}</p><p className="mt-2 text-xs text-muted-foreground">Your answer: {answer.selected_answer}</p>{!answer.is_correct && <p className="mt-1 text-xs text-muted-foreground">Correct answer: {answer.correct_answer}</p>}</article>)}</div>}</CardContent></Card>}

            <Card className="border-border/70 shadow-none"><CardHeader><CardTitle>Recent assessment results</CardTitle><CardDescription>Your saved server-scored quiz history and selected-answer review; only you and authorized administrators can view it.</CardDescription></CardHeader><CardContent>{historyQuery.isLoading ? <div className="h-20 animate-pulse rounded-lg bg-muted/40" /> : historyQuery.error ? <p role="alert" className="text-sm text-destructive">Assessment history could not be loaded.</p> : !historyQuery.data?.length ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No scored assessments yet. Choose a quiz above to begin.</p> : <div className="divide-y rounded-xl border">{historyQuery.data.map((result) => <div key={result.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium">{assessmentLabels[result.assessment_type as AssessmentType] ?? result.assessment_type}</p><p className="mt-1 text-xs text-muted-foreground">{result.correct_count}/{result.question_count} correct · {new Date(result.completed_at).toLocaleDateString()}</p></div><div className="flex items-center gap-3"><span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">{result.score_percent}%</span><Button type="button" size="sm" variant="outline" onClick={() => { setReviewAssessmentId(result.id); setLatestResult(result); }}>Review answers</Button></div></div>)}</div>}</CardContent></Card>
          </>
        )}
      </main>
    </div>
  );
}