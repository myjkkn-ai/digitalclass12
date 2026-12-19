import { describe, expect, it } from "vitest";
import { shouldRegisterPwa } from "./registration-policy";

const productionContext = {
  search: "",
  production: true,
  inIframe: false,
};

describe("PWA service worker registration policy", () => {
  it("allows a published site and custom domain", () => {
    expect(shouldRegisterPwa({ ...productionContext, hostname: "skilltrack-journey-guy.gptengineer.run" })).toBe(true);
    expect(shouldRegisterPwa({ ...productionContext, hostname: "digitalclass12.lovable.app" })).toBe(true);
    expect(shouldRegisterPwa({ ...productionContext, hostname: "classes.example.org" })).toBe(true);
  });

  it("blocks development, Lovable previews, and embedded previews", () => {
    expect(shouldRegisterPwa({ ...productionContext, production: false, hostname: "classes.example.org" })).toBe(false);
    expect(shouldRegisterPwa({ ...productionContext, hostname: "id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app" })).toBe(false);
    expect(shouldRegisterPwa({ ...productionContext, hostname: "preview-2--project.gptengineer.run" })).toBe(false);
    expect(shouldRegisterPwa({ ...productionContext, hostname: "project--abc123-dev.lovable.app" })).toBe(false);
    expect(shouldRegisterPwa({ ...productionContext, hostname: "classes.example.org", inIframe: true })).toBe(false);
    expect(shouldRegisterPwa({ ...productionContext, hostname: "main-preview.example.org", delegatedPreviewHostname: "main-preview.example.org" })).toBe(false);
  });

  it("blocks local previews and the explicit service-worker kill switch", () => {
    expect(shouldRegisterPwa({ ...productionContext, hostname: "localhost" })).toBe(false);
    expect(shouldRegisterPwa({ ...productionContext, hostname: "classes.example.org", search: "?sw=off" })).toBe(false);
  });
});