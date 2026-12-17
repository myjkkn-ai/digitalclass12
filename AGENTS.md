# Project architecture rules

- Keep DigiLearn AI's interactive chat state in its versioned browser store, mirror transcripts to an admin-only Lovable Cloud archive with the configured retention period, and keep model calls in its edge function.
- Keep the Admin Portal isolated under `src/admin/` so management screens and access checks do not disturb the student experience.
- Keep routing declarative under the existing `BrowserRouter` and keep Zod's resolver aligned with its major version; major dependency updates require checks of existing student and admin flows because they affect the whole app.
- Keep the Student Feedback module isolated under `src/student-feedback/` so student submission and history stay separate from `src/admin/`.
- Keep the student Courses/Lessons library isolated under `src/student-courses/`; reuse existing subjects and study materials, require authenticated student accounts for view tracking, and record lesson opens through the existing activity log.
- Keep student self-registration isolated under `src/student-registration/`; store profile details in `public.profiles`, rely on Auth for passwords and email, and never assign student accounts admin roles.
- Keep student career profiles, skills, assessments, job discovery, resumes, and applications isolated under `src/student-career/`; keep student-owned data behind owner policies and distinguish self-reported scores from verified results.