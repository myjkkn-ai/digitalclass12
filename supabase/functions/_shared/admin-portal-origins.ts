const ADMIN_PORTAL_ORIGINS = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "https://digitalclass12.lovable.app",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

export function isAllowedAdminPortalOrigin(origin: string | null): boolean {
  return origin === null || ADMIN_PORTAL_ORIGINS.has(origin);
}