# Digital Class 12 Admin Portal

- [x] Add secure email/password admin access, admin-only routing, role management, profile-backed student management, and logout.
- [x] Keep public student account creation disabled, allow one-time first-admin setup only for the approved email, add confirmation resend, and reject student accounts from admin navigation.
- [x] Make Admin Portal Login the root landing page, keep student learning separately at `/student`, and preserve protected admin routes.
- [x] Add a one-time first-admin invitation for the pre-approved email, with email confirmation before role assignment and no public student registration.
- [x] Add show/hide password and a public recovery page that accepts only valid password-recovery sessions.
- [x] Build a real-data dashboard with verified student, subject, material, question, activity, registration, and chatbot metrics.
- [x] Add subject, study-material, announcement, feedback, and settings management with private uploads and published student views.
- [x] Add chatbot controls, knowledge management, suggested questions, admin-reviewed transcripts retained until an administrator deletes them, and privacy-safe usage analytics.
- [x] Add a separate student Courses/Lessons browsing page that uses existing Subjects and Study Materials and records authenticated lesson opens for real analytics.
- [ ] Verify lesson opens and most-viewed reports with a provisioned school account and a published lesson; the current database has no course or lesson records to exercise.
- [x] Upgrade approved React Router and Zod major versions, update validation compatibility, and clear remaining high-severity dependency findings.
- [ ] Complete the approved administrator’s email confirmation, then verify real admin sign-in and privileged actions; waits on the confirmation link in the owner’s inbox.

# Student Feedback Modules

- [x] Confirmed school-issued email/password accounts only; self-registration is not allowed.
- [x] Add a separate student-feedback table with owner-only student access and admin-only management; keep chatbot reports separate.
- [x] Add a separate student feedback area with private submissions, student name/class, ratings, statuses, and admin replies.
- [x] Add a dedicated admin feedback dashboard with real totals, rating averages, status counts, moderation, replies, and delete actions.
- [x] Add a separate evidence page with feedback submission trends, star-rating distribution, and status counts.
- [x] Add separate student/admin navigation and exact requested URLs without disturbing the existing learning pages.
- [ ] Verify student ownership restrictions and admin-only feedback management with real signed-in test flows; waits on confirmed admin/student accounts.
