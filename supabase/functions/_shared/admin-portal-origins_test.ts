import { isAllowedAdminPortalOrigin } from "./admin-portal-origins.ts";

Deno.test("admin portal accepts its current shared website and published origins", () => {
  if (!isAllowedAdminPortalOrigin("https://digitalclass12.lovable.app")) {
    throw new Error("The shared website shown in the report must reach the protected admin service.");
  }
  if (!isAllowedAdminPortalOrigin("https://skilltrack-journey-guy.gptengineer.run")) {
    throw new Error("The published project URL must remain supported.");
  }
});

Deno.test("admin portal origin checks still reject unrelated websites", () => {
  if (isAllowedAdminPortalOrigin("https://unrelated.example")) {
    throw new Error("An unrelated website must not be added to the admin origin allowlist.");
  }
  if (!isAllowedAdminPortalOrigin(null)) {
    throw new Error("Non-browser calls without an Origin header remain supported.");
  }
});