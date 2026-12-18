import { useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { LoaderCircle, RefreshCw, Sparkles, Target } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { ReadinessResponseSchema } from "./readiness-ui";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

async function errorMessage(error: Error) {
  if (!(error instanceof FunctionsHttpError)) return error.message || "Readiness review could not be completed.";
  const text = await error.context.text().catch(() => "");
  try {
    const body: unknown = JSON.parse(text);
    return isRecord(body) && typeof body.error === "string" ? body.error : "Readiness review could not be completed.";
  } catch {
    return "Readiness review could not be completed.";
  }
}

export function CareerReadinessPanel() {
  const [language, setLanguage] = useState<"en" | "ta">("en");
  const readinessMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("student-career-readiness", { body: { language } });
      if (error) throw new Error(await errorMessage(error));
      const parsed = ReadinessResponseSchema.safeParse(data);
      if (!parsed.success) throw new Error("The readiness review returned information that could not be validated.");
      return parsed.data;
    },
  });

  const result = readinessMutation.data;
  return (
    <Card className="border-border/70 shadow-none">
      <CardHeader>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Target className="size-5" /></span>
          <div><CardTitle>AI job readiness review</CardTitle><CardDescription className="mt-1">A provisional progress indicator from your saved profile, learning checks, practice, and records.</CardDescription></div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-40 space-y-2"><Label htmlFor="readiness-language">Explanation language</Label><select id="readiness-language" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={language} disabled={readinessMutation.isPending} onChange={(event) => setLanguage(event.target.value as "en" | "ta")}><option value="en">English</option><option value="ta">தமிழ் (Tamil)</option></select></div>
          <Button type="button" disabled={readinessMutation.isPending} onClick={() => readinessMutation.mutate()}>{readinessMutation.isPending ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : result ? <RefreshCw className="mr-2 size-4" /> : <Sparkles className="mr-2 size-4" />}{readinessMutation.isPending ? "Reviewing saved evidence…" : result ? "Refresh readiness review" : "Calculate readiness"}</Button>
        </div>

        {readinessMutation.isError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{readinessMutation.error instanceof Error ? readinessMutation.error.message : "Readiness review is temporarily unavailable."}</p>}

        {result && <div className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
            <div className="rounded-xl border bg-muted/20 p-4 text-center"><p className="text-xs uppercase tracking-wide text-muted-foreground">Provisional score</p>{result.snapshot.score === null ? <p className="mt-2 text-lg font-semibold">Not enough evidence yet</p> : <p className="mt-1 text-4xl font-semibold">{result.snapshot.score}<span className="text-base font-normal text-muted-foreground"> / 100</span></p>}<p className="mt-2 text-xs text-muted-foreground">Based on {result.snapshot.assessedCategories} of {result.snapshot.totalCategories} categories</p></div>
            <div className="rounded-xl border p-4"><p className="text-sm leading-6">{result.explanation.summary}</p><p className="mt-3 text-xs leading-5 text-muted-foreground">{result.explanation.caveat}</p></div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {result.snapshot.dimensions.map((dimension) => <div key={dimension.key} className="rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">{dimension.label}</p><p className="text-sm font-semibold">{dimension.score}/100</p></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-label={`${dimension.label} score`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={dimension.score}><div className="h-full rounded-full bg-primary" style={{ width: `${dimension.score}%` }} /></div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{dimension.evidence}</p>
            </div>)}
          </div>

          {result.snapshot.missingCategories.length > 0 && <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Not yet represented by saved data: {result.snapshot.missingCategories.join(", ")}.</p>}
          <div><h3 className="text-sm font-semibold">Suggested next steps</h3><ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-muted-foreground">{result.explanation.nextSteps.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}</ol></div>
        </div>}

        <p className="text-xs leading-5 text-muted-foreground">The score is an equal-weight average of categories with saved evidence; missing categories are excluded rather than treated as zero. Self-entered skills, projects, and certifications are not verified. This score does not guarantee employment or eligibility.</p>
      </CardContent>
    </Card>
  );
}