import { useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useMutation } from "@tanstack/react-query";
import { LoaderCircle, Sparkles, Target } from "lucide-react";
import { MarkdownResponse } from "@/components/MarkdownResponse";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { buildCareerAssessmentPrompt, careerInterestQuestions, scoreCareerInterest } from "./career-assessment";

type Report = { answer: string; interests: ReturnType<typeof scoreCareerInterest> };

async function readableCareerError(error: unknown) {
  if (!(error instanceof FunctionsHttpError)) return error instanceof Error ? error.message : "Career recommendations are temporarily unavailable.";
  const text = await error.context.text().catch(() => "");
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") return body.error;
  } catch {
    // Use a safe status-specific message when the function response is not JSON.
  }
  if (error.context.status === 429) return "Career AI is busy right now. Wait a moment before trying again.";
  if (error.context.status === 402) return "AI credits are temporarily unavailable. Please contact the app administrator.";
  return "Career recommendations could not be generated. Your answers are still here; please try again.";
}

export function CareerInterestAssessmentPanel() {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [language, setLanguage] = useState<"en" | "ta">("en");
  const assessmentMutation = useMutation<Report, Error>({
    mutationFn: async () => {
      const interests = scoreCareerInterest(answers);
      const { data, error } = await supabase.functions.invoke("career-assistant", {
        body: { messages: [{ content: buildCareerAssessmentPrompt(answers, language) }] },
      });
      if (error) throw new Error(await readableCareerError(error));
      if (typeof data?.answer !== "string" || !data.answer.trim()) throw new Error("The career report was empty. Your answers are still here; please try again.");
      return { answer: data.answer.trim(), interests };
    },
  });

  const answeredCount = careerInterestQuestions.filter((question) => Number.isInteger(answers[question.id])).length;
  const isComplete = answeredCount === careerInterestQuestions.length;
  const result = assessmentMutation.data;

  return (
    <Card className="border-primary/20 shadow-none">
      <CardHeader>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Target className="size-5" /></span>
          <div><CardTitle>AI Career Assessment</CardTitle><CardDescription className="mt-1">Answer a short interest check, then get career directions grounded in your answers and saved profile.</CardDescription></div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="text-sm text-muted-foreground">{answeredCount} of {careerInterestQuestions.length} answered</p>
          <label className="space-y-1.5 text-sm"><span className="block font-medium">Report language</span><select aria-label="Career assessment report language" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={language} disabled={assessmentMutation.isPending} onChange={(event) => setLanguage(event.target.value as "en" | "ta")}><option value="en">English</option><option value="ta">தமிழ் (Tamil)</option></select></label>
        </div>

        <div className="space-y-4">
          {careerInterestQuestions.map((question, index) => (
            <fieldset key={question.id} className="space-y-3 rounded-xl border p-4">
              <legend className="px-1 text-sm font-semibold">{index + 1}. {question.prompt}</legend>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {question.options.map((option, optionIndex) => (
                  <label key={option.label} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm transition-colors ${answers[question.id] === optionIndex ? "border-primary bg-primary/5" : "hover:bg-muted/40"}`}>
                    <input type="radio" name={`career-interest-${question.id}`} value={optionIndex} checked={answers[question.id] === optionIndex} disabled={assessmentMutation.isPending} onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))} className="mt-0.5 accent-primary" />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>

        {assessmentMutation.isError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{assessmentMutation.error.message}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="max-w-2xl text-xs leading-5 text-muted-foreground">This is an educational reflection, not a validated psychological test or a hiring guarantee. Your answers are sent only when you request the report and are not saved as a separate assessment history.</p>
          <Button type="button" disabled={!isComplete || assessmentMutation.isPending} onClick={() => assessmentMutation.mutate()}>{assessmentMutation.isPending ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}{assessmentMutation.isPending ? "Preparing your report…" : result ? "Refresh recommendations" : "Get AI career recommendations"}</Button>
        </div>

        {result && <section aria-labelledby="career-assessment-results" className="space-y-4 rounded-xl border bg-muted/15 p-4 sm:p-5">
          <div><h3 id="career-assessment-results" className="text-lg font-semibold">Your career assessment report</h3><p className="mt-1 text-sm text-muted-foreground">Interest areas are calculated from your choices; role guidance also considers your profile and approved active listings.</p></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {result.interests.map((interest) => <div key={interest.id} className="rounded-lg border bg-card p-3"><div className="flex justify-between gap-2 text-xs"><span>{interest.label}</span><span className="font-semibold">{interest.percent}%</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="meter" aria-label={`${interest.label} interest`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={interest.percent}><div className="h-full bg-primary" style={{ width: `${interest.percent}%` }} /></div></div>)}
          </div>
          <MarkdownResponse className="rounded-lg border bg-card p-4 text-sm leading-6">{result.answer}</MarkdownResponse>
        </section>}
      </CardContent>
    </Card>
  );
}