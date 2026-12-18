# Project architecture rules

- Keep DigiLearn AI tutoring conversations in versioned browser-local threads scoped to each signed-in account (including admins), keep model calls in edge functions, and keep chat controls out of the Admin Portal unless explicitly requested.
- Keep the Admin Portal isolated under `src/admin/` so management screens and access checks do not disturb the student experience.
- Keep routing declarative under the existing `BrowserRouter` and keep Zod's resolver aligned with its major version; major dependency updates require checks of existing student and admin flows because they affect the whole app.
- Keep the Student Feedback module isolated under `src/student-feedback/` so student submission and history stay separate from `src/admin/`.
- Keep the student Courses/Lessons library isolated under `src/student-courses/`; reuse existing subjects and study materials, require authenticated student accounts for view tracking, and record lesson opens through the existing activity log.
- Student course pages obtain learning-file links through the authenticated `student-learning-resource` edge function, which validates published lesson/course records before signing.
- Keep student self-registration isolated under `src/student-registration/`; store profile details in `public.profiles`, rely on Auth for passwords and email, and never assign student accounts admin roles.
- Keep student career profiles, skills, assessments, job discovery, resumes, and applications isolated under `src/student-career/`; keep student-owned data behind owner policies and distinguish self-reported scores from verified results.
- Keep the student tutoring chat isolated under `src/student-chat/`; preserve browser-local threaded history and keep its launcher off administrator pages.