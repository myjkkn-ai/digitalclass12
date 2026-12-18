import { describe, expect, it } from "vitest";
import { messageForFunctionError } from "./api";

describe("messageForFunctionError", () => {
  it("shows a safe error returned by the admin function", async () => {
    const error = Object.assign(new Error("Edge Function returned a non-2xx status code"), {
      context: new Response(JSON.stringify({ error: "Administrator access is required." }), { status: 403 }),
    });

    await expect(messageForFunctionError(error)).resolves.toBe("Administrator access is required.");
  });

  it("falls back to the SDK message when the response has no readable error", async () => {
    const error = Object.assign(new Error("The admin service is unavailable."), {
      context: new Response("not json", { status: 500 }),
    });

    await expect(messageForFunctionError(error)).resolves.toBe("The admin service is unavailable.");
  });
});