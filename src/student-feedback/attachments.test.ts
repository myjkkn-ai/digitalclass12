import { describe, expect, it } from "vitest";
import { validateFeedbackAttachment } from "./attachments";

describe("validateFeedbackAttachment", () => {
  it("allows supported image types within the storage limit", () => {
    expect(validateFeedbackAttachment({ type: "image/jpeg", size: 1200 } as File)).toBeNull();
    expect(validateFeedbackAttachment({ type: "image/png", size: 5 * 1024 * 1024 } as File)).toBeNull();
  });

  it("rejects unsupported, empty, and oversized files", () => {
    expect(validateFeedbackAttachment({ type: "application/pdf", size: 100 } as File)).toContain("JPG, PNG, or WebP");
    expect(validateFeedbackAttachment({ type: "image/png", size: 0 } as File)).toContain("empty");
    expect(validateFeedbackAttachment({ type: "image/webp", size: 5 * 1024 * 1024 + 1 } as File)).toContain("5 MB");
  });
});