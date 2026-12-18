export type PracticeMessage = { role: "user" | "assistant"; content: string };

export type CareerPracticeFeedback = {
  summary: string;
  dimensions: { label: string; score: number; note: string }[];
  strengths: string[];
  nextSteps: string[];
  scorePercent: number;
};

export function buildPracticeTranscript(messages: PracticeMessage[]) {
  return messages
    .map(({ role, content }) => `${role === "assistant" ? "DigiLearn AI" : "Student"}: ${content.trim()}`)
    .filter((line) => !line.endsWith(": "))
    .join("\n\n");
}

export function parsePracticeFeedback(value: unknown): CareerPracticeFeedback | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.summary !== "string" || typeof record.scorePercent !== "number" || !Number.isInteger(record.scorePercent) || record.scorePercent < 0 || record.scorePercent > 100) return null;
  if (!Array.isArray(record.dimensions) || record.dimensions.length !== 4 || !Array.isArray(record.strengths) || !Array.isArray(record.nextSteps)) return null;

  const dimensions: CareerPracticeFeedback["dimensions"] = [];
  for (const item of record.dimensions) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const dimension = item as Record<string, unknown>;
    if (typeof dimension.label !== "string" || typeof dimension.score !== "number" || !Number.isInteger(dimension.score) || dimension.score < 0 || dimension.score > 100 || typeof dimension.note !== "string") return null;
    dimensions.push({ label: dimension.label, score: dimension.score, note: dimension.note });
  }

  if (![...record.strengths, ...record.nextSteps].every((item) => typeof item === "string")) return null;
  return {
    summary: record.summary,
    dimensions,
    strengths: record.strengths as string[],
    nextSteps: record.nextSteps as string[],
    scorePercent: record.scorePercent,
  };
}