import { describe, expect, it } from "vitest";
import { emptyResumeContent } from "./development";
import { createResumePdf } from "./resume-pdf";

describe("resume PDF output", () => {
  it("creates a non-empty, readable PDF from a saved resume", () => {
    const pdf = createResumePdf({ title: "Data Analyst Resume", targetRole: "Junior Analyst", templateKey: "modern", content: { ...emptyResumeContent, fullName: "Ari Student", email: "ari@example.com", education: ["B.Sc · Computer Science"], skills: ["SQL", "Python"] } });
    const bytes = new Uint8Array(pdf.output("arraybuffer"));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(500);
  });
});