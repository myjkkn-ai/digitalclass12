import { z } from "npm:zod@4.6.6";

const MessageSchema = z.object({
  content: z.string().trim().min(1).max(4000),
});

export const CareerAssistantRequestSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(12),
}).strict();