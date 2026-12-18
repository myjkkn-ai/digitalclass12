import { describe, expect, it } from "vitest";
import { buildLessonResourceQuery, formatVideoDuration, pdfViewerUrl, youtubeVideoId } from "./resource-search";

describe("lesson resource search helpers", () => {
  it("builds the three searches from the course, lesson, and chapter", () => {
    expect(buildLessonResourceQuery("Python", "Loops", "For loops", "pdf")).toBe("Python Loops For loops PDF notes study material");
    expect(buildLessonResourceQuery("HTML", "HTML Basics", "Elements", "youtube")).toBe("HTML HTML Basics Elements tutorial for beginners");
    expect(buildLessonResourceQuery("Python", "Loops", "While loops", "practice")).toBe("Python Loops While loops practice questions exercises");
  });

  it("accepts only real YouTube video URLs with an 11-character video ID", () => {
    expect(youtubeVideoId("https://youtu.be/AbCdEf12345")).toBe("AbCdEf12345");
    expect(youtubeVideoId("https://www.youtube.com/watch?v=AbCdEf12345")).toBe("AbCdEf12345");
    expect(youtubeVideoId("https://youtube.com.evil.example/watch?v=AbCdEf12345")).toBeNull();
    expect(youtubeVideoId("https://youtube.com/watch?v=short")).toBeNull();
    expect(youtubeVideoId("javascript:alert(1)")).toBeNull();
  });

  it("formats available YouTube durations and leaves unknown durations blank", () => {
    expect(formatVideoDuration("PT12M7S")).toBe("12:07");
    expect(formatVideoDuration("PT1H2M3S")).toBe("1:02:03");
    expect(formatVideoDuration(null)).toBeNull();
  });

  it("uses direct PDF and Drive previews with a Google viewer fallback", () => {
    expect(pdfViewerUrl("https://cdn.example.edu/notes.pdf")).toBe("https://cdn.example.edu/notes.pdf");
    expect(pdfViewerUrl("https://drive.google.com/file/d/file-123/view")).toBe("https://drive.google.com/file/d/file-123/preview");
    expect(pdfViewerUrl("https://files.example.edu/view/notes")).toContain("https://docs.google.com/gview?embedded=1&url=");
  });
});