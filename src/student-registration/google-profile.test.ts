import { describe, expect, it } from "vitest";
import { googleProfileUpdatesForMissingFields } from "./google-profile";

describe("Google profile updates", () => {
  it("fills only missing name and avatar fields", () => {
    expect(googleProfileUpdatesForMissingFields(
      { display_name: "", avatar_url: null },
      { full_name: "Riya Sharma", picture: "https://images.example.test/riya.png" },
    )).toEqual({
      display_name: "Riya Sharma",
      avatar_url: "https://images.example.test/riya.png",
    });
  });

  it("does not replace any existing profile value", () => {
    expect(googleProfileUpdatesForMissingFields(
      { display_name: "riya", avatar_url: "https://existing.example.test/avatar.png" },
      { name: "Riya Sharma", picture: "https://images.example.test/riya.png" },
    )).toEqual({});
  });

  it("ignores absent names and non-HTTPS avatars", () => {
    expect(googleProfileUpdatesForMissingFields(
      { display_name: "", avatar_url: null },
      { name: "R", picture: "http://images.example.test/riya.png" },
    )).toEqual({});
  });
});