import { z } from "npm:zod@4.6.6";

const MessageSchema = z.object({
  content: z.string().trim().min(1).max(6000),
});

export const ChatRequestSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(16),
}).strict().refine((request) => request.messages.reduce((total, message) => total + message.content.length, 0) <= 40000, {
  message: "The conversation is too long. Start a new chat or shorten the earlier messages.",
  path: ["messages"],
});