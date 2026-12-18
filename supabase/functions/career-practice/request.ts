import { z } from "npm:zod@4.6.6";

const mockInterviewTrackIds = ["hr", "python", "java", "sql", "aptitude"] as const;
const discussionTopicIds = ["ai_education", "internships_certifications", "remote_work", "projects_vs_exams"] as const;

export const CareerPracticeRequestSchema = z.object({
  action: z.enum(["turn", "finish"]),
  practiceType: z.enum(["mock_interview", "group_discussion"]),
  track: z.enum([...mockInterviewTrackIds, ...discussionTopicIds]),
  language: z.enum(["en", "ta"]),
  transcript: z.string().max(12000),
  userTurn: z.string().trim().min(1).max(2000).optional(),
}).strict().superRefine((request, context) => {
  const isMockTrack = (mockInterviewTrackIds as readonly string[]).includes(request.track);
  if ((request.practiceType === "mock_interview") !== isMockTrack) {
    context.addIssue({ code: "custom", path: ["track"], message: "Choose a track that matches the selected practice type." });
  }

  if (request.action === "turn" && request.transcript.trim() && !request.userTurn) {
    context.addIssue({ code: "custom", path: ["userTurn"], message: "Add your answer before continuing the practice." });
  }
  if (request.action === "turn" && !request.transcript.trim() && request.userTurn) {
    context.addIssue({ code: "custom", path: ["transcript"], message: "Start the practice before sending an answer." });
  }
  if (request.action === "finish" && (!request.transcript.trim() || !/(?:^|\n)Student:\s*\S/i.test(request.transcript))) {
    context.addIssue({ code: "custom", path: ["transcript"], message: "Answer at least one practice prompt before requesting feedback." });
  }
});

export type CareerPracticeRequest = z.infer<typeof CareerPracticeRequestSchema>;

export const mockInterviewTracks: Record<(typeof mockInterviewTrackIds)[number], string> = {
  hr: "HR interview",
  python: "Python technical interview",
  java: "Java technical interview",
  sql: "SQL technical interview",
  aptitude: "Aptitude interview",
};

export const discussionTopics: Record<(typeof discussionTopicIds)[number], string> = {
  ai_education: "Is AI more helpful than harmful in education?",
  internships_certifications: "Should students prioritize internships or certifications?",
  remote_work: "Is remote work a good starting point for fresh graduates?",
  projects_vs_exams: "Should practical projects count more than exams?",
};

export function getTrackLabel(request: Pick<CareerPracticeRequest, "practiceType" | "track">) {
  return request.practiceType === "mock_interview"
    ? mockInterviewTracks[request.track as keyof typeof mockInterviewTracks]
    : discussionTopics[request.track as keyof typeof discussionTopics];
}