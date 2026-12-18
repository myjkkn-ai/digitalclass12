# Digital Class 12 Admin Portal

## DigiLearn AI
- [x] Remove the DigiLearn AI tutoring chatbot from student/admin interfaces and disable its server endpoints; permanently delete archived conversations and messages while preserving unrelated student features and the separate Career Assistant.
- [ ] Drop the empty, deprecated chatbot database tables after backward-incompatible migration permission is enabled; chatbot records, usage activity, attachment bucket, and upload policies are already removed.

- [x] Add secure email/password admin access, admin-only routing, role management, profile-backed student management, and logout.
- [x] Allow student self-registration while keeping one-time first-admin setup restricted to the approved email and rejecting student accounts from admin navigation.
- [x] Make Admin Portal Login the root landing page, keep student learning separately at `/student`, and preserve protected admin routes.
- [x] Add a one-time first-admin invitation for the pre-approved email, with email confirmation before role assignment and no public student registration.
- [x] Add show/hide password and a public recovery page that accepts only valid password-recovery sessions.
- [x] Build a real-data dashboard with verified student, subject, material, question, activity, registration, and chatbot metrics.
- [x] Add subject, study-material, announcement, feedback, and settings management with private uploads and published student views.
- [x] Add chatbot controls, knowledge management, suggested questions, admin-reviewed transcripts retained until an administrator deletes them, and privacy-safe usage analytics.
- [x] Add a separate student Courses/Lessons browsing page that uses existing Subjects and Study Materials and records authenticated lesson opens for real analytics.
- [ ] Verify lesson opens and most-viewed reports with a registered student account and a published lesson; the current database has no course or lesson records to exercise.
- [x] Upgrade approved React Router and Zod major versions, update validation compatibility, and clear remaining high-severity dependency findings.
- [ ] Complete the approved administrator’s email confirmation, then verify real admin sign-in and privileged actions; waits on the confirmation link in the owner’s inbox.
- [x] Apply the uploaded Admin Workspace and student profile changes: remove the dedicated AI page and update profile fields with the requested choices.

# Student Feedback Modules

- [x] Student feedback remains private to each signed-in student; students can now create an account through the separate registration page.
- [x] Add a separate student-feedback table with owner-only student access and admin-only management; keep chatbot reports separate.
- [x] Add a separate student feedback area with private submissions, student name/class, ratings, statuses, and admin replies.
- [x] Add a dedicated admin feedback dashboard with real totals, rating averages, status counts, moderation, replies, and delete actions.
- [x] Add a separate evidence page with feedback submission trends, star-rating distribution, and status counts.
- [x] Add separate student/admin navigation and exact requested URLs without disturbing the existing learning pages.
- [ ] Verify student ownership restrictions and admin-only feedback management with real signed-in test flows; waits on confirmed admin/student accounts.
- [ ] Verify email confirmation, Google sign-in, student registration, and email/password login using real student credentials; waits on inbox access and provider flow.

# Student Career Platform

- [x] Add private career-profile fields, owner/admin-protected student skills, and database-recorded skill-change history.
- [x] Use transparent skill averages and the requested match bands for career recommendations; remove sample progress trends.
- [x] Add a signed-in student career profile, unlimited self-assessed skills, profile completion details, and database-recorded progress history.
- [x] Add private resume/certificate uploads with student-owned storage, signed file access, and administrator access controls.
- [ ] Verify profile edits, skill updates, assessment result history, and document upload/download with a confirmed student account.
- [x] Add server-scored technical, code-reading, aptitude, and written-communication quizzes; keep saved results separate from self-assessments.
- [ ] Add executable coding challenges and broader communication assessments; current quizzes are short multiple-choice learning checks, not certifications.
- [x] Integrate verified public Europe/UK and remote job feeds, show original sources/application links, allow browsing without sign-up, and refresh at most four times daily.
- [x] Add real-data job search filters and transparent self-assessed skill matching; label source coverage gaps and never show sample jobs.
- [ ] Add India-local and broader global sources after a suitable provider is connected; add distance, visa, eligibility, and internship filters as source data permits.
- [x] Add the private profile-aware AI Career Assistant with real active job-listing context and location-sharing preference respected.
- [x] Add saved, job-specific skill-gap learning plans with curated resources and tracked steps from current verified listings.
- [x] Complete the owner-selected Resume & learning milestone: private project/certificate records, multi-version resume builder, AI feedback, and job-focused learning plans.
- [x] Add student-owned project and self-reported certification records for richer matching; keep them unverified until a review flow exists.
- [ ] Add structured student-owned work and internship experience records.
- [x] Add private saved-job lists and student-owned application tracking with status, interview dates, and notes.
- [ ] Add dedicated internship/fresher discovery and student notifications when feed data supports them.
- [ ] Verify profile edits, skill updates, assessment results, AI answers, document uploads/downloads, saved jobs, and application edits with a confirmed student account.
- [x] Add multiple editable resume versions, three layouts, on-demand AI feedback, and browser print-to-PDF.
- [ ] Extract text from uploaded resume files for review; current AI feedback reviews content entered in the builder.
- [ ] Add geolocation permission, reverse geocoding, and manual location editing for nearby-job recommendations.
- [x] Extend protected Admin Portal student records and real dashboard totals for active job listings and tracked applications.
- [ ] Add company/recruiter profiles, recruiter verification, job moderation, and corresponding protected Admin Portal management.
- [ ] Add a student career dashboard with real readiness, profile, assessment, saved-job, application, and interview summaries.
- [ ] Add a dedicated Career Intelligence page with evidence-grounded eligibility, resume, interview, and skill-gap guidance.
- [ ] Add secure recruiter invitations, candidate search, interview scheduling, application updates, and authorized messaging.
- [ ] Add student notifications, report/fake-job review, and global location-aware search only when trusted data sources support them.
- [ ] Complete the broader platform security/performance and end-to-end audit after a signed-in student test account and usable sample records are available.
