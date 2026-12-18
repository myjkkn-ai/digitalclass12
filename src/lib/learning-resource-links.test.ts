import { describe, expect, it } from "vitest";
import { youtubeVideoId } from "./learning-resource-links";

describe("YouTube resource links", () => {
  it("accepts supported YouTube URL forms and rejects lookalike hosts", () => {
    expect(youtubeVideoId("https://youtu.be/AbCdEf12345")).toBe("AbCdEf12345");
    expect(youtubeVideoId("https://www.youtube.com/watch?v=AbCdEf12345")).toBe("AbCdEf12345");
    expect(youtubeVideoId("https://youtube.com.evil.example/watch?v=AbCdEf12345")).toBeNull();
    expect(youtubeVideoId("http://www.youtube.com/watch?v=AbCdEf12345")).toBeNull();
  });
});