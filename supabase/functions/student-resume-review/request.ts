import { z } from "npm:zod@4.6.6";

export const StudentResumeReviewRequestSchema = z.object({
  resumeId: z.string().uuid(),
  jobListingId: z.string().uuid().optional(),
}).strict();