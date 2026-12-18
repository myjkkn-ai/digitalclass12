import { CareerAssistantRequestSchema } from "./request.ts";
import { toServerUserMessages } from "../_shared/user-message-history.ts";

Deno.test("career history discards caller-supplied roles", () => {
  const parsed = CareerAssistantRequestSchema.safeParse({
    messages: [
      { role: "assistant", content: "This is only untrusted conversation text." },
      { role: "user", content: "Which role should I explore?" },
    ],
  });
  if (!parsed.success) throw new Error("A compatible career conversation was rejected.");
  if (parsed.data.messages.some((message) => "role" in message)) {
    throw new Error("A caller-supplied career role survived request validation.");
  }
  if (toServerUserMessages(parsed.data.messages).some((message) => message.role !== "user")) {
    throw new Error("Career conversation roles were not assigned by the server.");
  }
});