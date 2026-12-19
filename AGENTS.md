# Project architecture rules

- Keep DigiLearn AI tutoring conversations in versioned browser-local threads scoped to each signed-in account (including admins), keep model calls in edge functions, and keep chat controls out of the Admin Portal unless explicitly requested.
- Accept AI conversation history as plain text and assign model roles on the server; never forward caller-supplied message roles.
- Keep the Admin Portal isolated under `src/admin/` so management screens and access checks do not disturb the student experience.
- Keep routing declarative under the existing `BrowserRouter` and keep Zod's resolver aligned with its major version; major dependency updates require checks of existing student and admin flows because they affect the whole app.
- Keep the Student Feedback module isolated under `src/student-feedback/` so student submission and history stay separate from `src/admin/`.
- Keep the student Courses/Lessons library isolated under `src/student-courses/`; reuse existing subjects and study materials, require authenticated student accounts for view tracking, and record lesson opens through the existing activity log.
- Keep lesson resource discovery behind authenticated Edge Functions; store manual links on existing lesson records and keep YouTube API credentials server-side.
- Student learning-file previews stream through the authenticated `student-learning-resource` edge function, which checks current administrator or published-course access on every open; do not issue reusable storage URLs for this bucket.
- Keep student self-registration isolated under `src/student-registration/`; store profile details in `public.profiles`, rely on Auth for passwords and email, and never assign student accounts admin roles.
- Keep student career profiles, skills, assessments, job discovery, resumes, and applications isolated under `src/student-career/`; keep student-owned data behind owner policies and distinguish self-reported scores from verified results.
- Keep recruiter onboarding, verification, jobs, and applicant workflows isolated under `src/recruiter/`; assign and verify recruiter roles through protected server/database checks, and return candidate data only through narrowly scoped authorized paths.
- Keep Mappls location searches in the authenticated `mappls-location-search` edge function; never expose the Mappls API key to the browser.
- Keep the student tutoring chat isolated under `src/student-chat/`; preserve browser-local threaded history and keep its launcher off administrator pages.
- Keep external job-provider requests behind validated Edge Functions, keep provider credentials server-side, and store only source-backed listings with their original application links.
- Keep PWA install prompting and guarded service-worker registration isolated under `src/pwa/` so offline support cannot register in development or preview.