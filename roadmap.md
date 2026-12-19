# Digital Class 12 Admin Portal

## Installable Digital Class app
- [x] Add the branded install manifest, 192/512/maskable Android icons, iOS touch icon, and safe-area metadata.
- [x] Precache the app shell and show a friendly offline page while keeping authenticated page navigations network-only and excluding OAuth redirects.
- [x] Add the Android install prompt and iOS Safari home-screen hint; verify mobile layout, installation UI, registration guards, icon sizes, and production output.
- [ ] Republish the frontend so home-screen installation and offline fallback are available on the shared website.

## Job Finder local and international coverage
- [x] Trace the original refresh feeds (Europe, UK, remote) and expand them with country-specific Jooble results where keys are available.
- [x] Correct the preview mismatch: the public query returned 1,433 active listings, while the added "Any work mode" filter incorrectly excluded them.
- [x] Add dynamic location, role, skill, salary, qualification, experience, job-type, and work-mode filters without inventing missing listing details.
- [x] Record Jooble as the selected source and defer Adzuna until its ongoing-use license is available.
- [x] Add validated server-side Jooble search for ten selected country markets, keeping credentials private and preserving original application links.
- [x] Verify live listings for India, the US, Canada, Australia, Germany, France, UAE, Singapore, and Japan; test India pagination and persistence.
- [x] Deduplicate repeated source pages in job discovery, recommendations, company listings, and resume-target choices without deleting stored records.
- [x] Verify all 1,529 unique source pages, local-first retention, city/country filters, original links, and desktop/mobile controls.
- [ ] Resolve the UK Jooble search's HTTP 403; the owner confirmed its key is active, but Jooble still denies that market request.
- [ ] Expand beyond the ten enabled markets only when matching country keys or a licensed source are available.

## Job Finder, profile links, Project Ideas, and DigiLearn AI voice update
- [x] Prioritize verified listings for saved/manual locations, Tamil Nadu, India, remote, and international jobs; keep source details truthful.
- [x] Remove GitHub and portfolio contact-link fields from resume editing, preview, and PDF without changing project links or other profile details.
- [x] Add 12 practical CS, AI/ML, web/full-stack, and analytics briefs to the existing published project catalog.
- [x] Add browser speech recognition and response playback controls for English and Tamil in DigiLearn AI.
- [x] Verify signed-in screens, job details, project records, location sorting/filter logic, removed links, voice controls, and mobile layout; browser speech interfaces used test doubles.
- [ ] Confirm actual microphone permission and audible English/Tamil playback on a device browser; the sandbox used simulated speech APIs.
- [x] Keep Careerjet off because it requires forwarding visitor IP and browser details; Jooble searches send only the selected search term and location.

## DigiLearn AI website correction pass
- [x] Keep the DigiLearn Welcome page at `/`, preserve the Admin Access and Student Register destinations, and return all signed-out roles to Welcome.
- [x] Keep Reports & Analytics inside the Admin Portal view and allow administrator access to the existing tutoring page through its own role checks.
- [x] Limit new My Documents uploads to resumes and certificates while preserving existing saved files.
- [x] Retrieve all current approved job listings across Find Jobs, recommendations, company profiles, and skill suggestions; deduplicate feeds and rank Find Jobs by saved skills.
- [x] Let signed-out visitors browse the public Find Jobs feed while keeping saved-job and application actions account-gated.
- [x] Add a question-based, AI-generated career-interest report inside Career AI; clearly label its curated questions and session-only result.
- [x] Enable active signed-in students to select a verified college by State → District → searchable College, while retaining manual entry and missing-college requests.
- [ ] Complete student and approved company/recruiter end-to-end checks with owner-authorized accounts; no approved company/recruiter account is currently available.

## DIGITALCLASS12 platform expansion
- [x] Stage 1 implementation: add recruiter registration, pending company verification, private document review, admin recruiter/job approvals, recruiter job management, applicant status workflows, and student-controlled discovery without changing student or admin login.
- [ ] Verify recruiter registration, document review, job approval, applications, and status notifications end to end with an owner-authorized recruiter/student account.
- [x] Limit recruiter candidate visibility to applicants for their own approved jobs and students who explicitly opt in; keep resumes separately consented and private notes hidden.
- [ ] Stage 2: complete AI career intelligence, including the remaining goal-based 30/60/90-day roadmap and any supported voice practice.
- [x] Add English/Tamil mock-interview and group-discussion practice, private score history without transcripts, an evidence-based readiness score, and feedback for selected approved active jobs.
- [ ] Stage 3: extend Courses & Lessons with learner progress, quizzes, assignments, coding practice, and completion certificates.
- [ ] Stage 4: add shareable student portfolios, mentor requests and scheduling, professional community tools, notifications, and suspicious-job reporting.
- [ ] Stage 5: add international job sources and filters only where trusted listings provide the required fields; retain original sources and never invent listings or visa eligibility.
- [x] Add a shared persistent light/dark choice to the entry, student navigation, recruiter access/workspace, and admin workspace.
- [ ] Stage 6: unify the visual system across student, recruiter, and admin areas, including responsive layouts and a user-accessible light/dark choice.

## Latest student-app functionality update
- [x] Centralize student/admin logout, clear cached account data, return to the appropriate Login page, and protect private student routes from direct access and browser Back.
- [x] Replace current/preferred job-location suggestions with manual entries; support preferred-location edits, show saved locations on the dashboard, and apply opted-in locations to job filtering and recommendation tie-breaks.
- [x] Verify My Skills, a saved assessment result, location filtering/recommendations against current London listings, and the existing Feedback submission/history flow using temporary accounts; remove all test rows afterward.
- [x] Add a four-step, multi-version resume editor with editable education, skills, work history, projects, certifications, and extra details; generate and visually check direct PDF downloads.
- [x] Remove Learning Plans from student screens without deleting stored learning-plan records.
- [x] Replace the local six-card project-idea list with a public database catalog, all requested project fields/categories/difficulty levels, search and filters, full details, saved favorites, and selected-project state.
- [x] Exercise the Admin Portal logout click with an authorized administrator session; successful logout returns to DigiLearn Welcome.

## DigiLearn AI
- [x] Delete the previous tutoring transcripts, chatbot-only records, attachment bucket, and old browser history while preserving unrelated student features and the separate Career Assistant.
- [x] Restore DigiLearn AI tutoring with the uploaded answer guidance, Gemini 3.8 Flash, responsive chat pages, and multiple conversations saved in this browser.
- [ ] Drop the empty, deprecated chatbot database tables after backward-incompatible migration permission is enabled; chatbot records, usage activity, attachment bucket, and upload policies are already removed.

- [x] Add secure email/password admin access, admin-only routing, role management, profile-backed student management, and logout.
- [x] Allow student self-registration while keeping one-time first-admin setup restricted to the approved email and rejecting student accounts from admin navigation.
- [x] Keep DigiLearn Welcome at the root, route Admin Dashboard through `/admin/access`, keep student learning separately at `/student`, and preserve protected admin routes.
- [x] Add a one-time first-admin invitation for the pre-approved email, with email confirmation before role assignment and no public student registration.
- [x] Add show/hide password and a public recovery page that accepts only valid password-recovery sessions.
- [x] Build a real-data dashboard with verified student, subject, material, question, activity, and registration metrics.
- [x] Add subject, study-material, announcement, feedback, and settings management with private uploads and published student views.
- [x] Add a separate student Courses/Lessons browsing page that uses existing Subjects and Study Materials and records authenticated lesson opens for real analytics.
- [x] Extend existing lessons with administrator-managed PDF/video links and automatic/manual resource-search mode without duplicating course tables.
- [ ] Configure `YOUTUBE_DATA_API_KEY` through the secure project secret form and test live video search with a published lesson; the request was declined and no key was saved.
- [ ] Choose an available PDF/practice search provider or have a workspace admin enable Exa; the connector request was rejected, and Google Custom Search is closed to new customers.
- [ ] Verify lesson opens and most-viewed reports with a registered student account and a published lesson; the current database has no course or lesson records to exercise.
- [x] Upgrade approved React Router and Zod major versions, update validation compatibility, and clear remaining high-severity dependency findings.
- [ ] Complete the approved administrator’s email confirmation, then verify real admin sign-in and privileged actions; waits on the confirmation link in the owner’s inbox.
- [x] Apply the uploaded Admin Workspace and student profile changes: remove the dedicated AI page and update profile fields with the requested choices.

# Student Feedback Modules

- [x] Student feedback remains private to each signed-in student; students can now create an account through the separate registration page.
- [x] Add a separate student-feedback table with owner-only student access and admin-only management; keep chatbot reports separate.
- [x] Add a separate student feedback area with private submissions, student name/class, ratings, statuses, and admin replies.
- [x] Add a dedicated admin feedback dashboard with real totals, rating averages, status counts, moderation, replies, and delete actions.
- [x] Add private image attachments to student feedback with owner upload/access and authorized administrator review.
- [x] Add a separate evidence page with feedback submission trends, star-rating distribution, and status counts.
- [x] Add separate student/admin navigation and exact requested URLs without disturbing the existing learning pages.
- [ ] Verify student ownership restrictions and admin-only feedback management with real signed-in test flows; waits on confirmed admin/student accounts.
- [ ] Verify email confirmation and student email/password registration/login with an owner-authorized test account; no inbox credentials were provided.

# Student Career Platform

- [x] Add private career-profile fields, owner/admin-protected student skills, and database-recorded skill-change history.
- [x] Use transparent skill averages and the requested match bands for career recommendations; remove sample progress trends.
- [x] Add a signed-in student career profile, unlimited self-assessed skills, profile completion details, and database-recorded progress history.
- [x] Add private resume/certificate uploads with student-owned storage, signed file access, and administrator access controls.
- [x] Keep private resume and certificate uploads in separate sections, each with independent upload, preview, download, replacement, and delete actions.
- [x] Keep resume and certificate file management only on My Documents while preserving existing student documents.
- [x] Add 1–5 star self-ratings to Career Profile and the skill manager, with saved ratings loaded after refresh.
- [x] Use manually entered current and preferred job locations; do not request GPS or automatically detect device location.
- [x] Add managed Google sign-in to student sign-in and registration; provider is enabled and hosted redirect addresses are allowed.
- [x] Apply manually saved locations to local job filtering and opted-in recommendation ranking; no Mappls key is needed for these manual fields.
- [ ] Complete Google sign-in and student email/password registration/login with an owner-authorized student account; the sandbox did not complete an external Google sign-in.
- [x] Keep the dedicated skill manager with live-feed skill suggestions, multi-select, student-chosen target percentages, and progress-to-target tracking.
- [x] Save question-level assessment answer snapshots securely and let students review their selected and correct answers.
- [ ] Verify career-profile field edits and an actual employer-side application with a real student account; the app can only open the source application page.
- [x] Add server-scored technical, code-reading, aptitude, and written-communication quizzes; keep saved results separate from self-assessments.
- [ ] Add executable coding challenges and broader communication assessments; current quizzes are short multiple-choice learning checks, not certifications.
- [x] Integrate verified public Europe/UK and remote job feeds, show original sources/application links, allow browsing without sign-up, and refresh at most four times daily.
- [x] Add real-data job search filters for skill, role, company, experience text, region, and profile/manual local text; label source coverage gaps and never show sample jobs.
- [x] Add persistent job recommendations ranked from matching student skill ratings, with directly related assessment evidence as a tie-breaker and real Apply Now links.
- [x] Add company-profile pages aggregated from active real job listings; show available logos, locations, and roles without inventing missing biographies or websites.
- [ ] Resolve UK Jooble access and expand country coverage only with matching keys or a licensed source; add distance, visa, eligibility, and internship filters only when trusted data supports them.
- [x] Add the private profile-aware AI Career Assistant with real active job-listing context and location-sharing preference respected.
- [x] Add saved, job-specific skill-gap learning plans with curated resources and tracked steps from current verified listings.
- [x] Complete the student resume and project-tools milestone: private project/certificate records, multi-version resume builder, AI feedback, and direct PDF downloads.
- [x] Add student-owned project and self-reported certification records for richer matching; keep them unverified until a review flow exists.
- [x] Add and populate the official India-wide AISHE college directory, student missing-college requests, and administrator-managed corrections/imports.
- [ ] Add structured student-owned work and internship experience records.
- [x] Add private saved-job lists and student-owned application tracking with status, interview dates, and notes.
- [x] Add a student dashboard with live profile, document, skill, assessment, opportunity, recent-activity, and application summaries; keep GPA off the overview.
- [x] Add a dedicated skill-improvement page with current/target levels, progress, published lesson matches, and curated resources.
- [x] Load a database-backed Project Ideas catalog with student-owned favorite and selected-project choices.
- [ ] Add company biographies and standalone websites, and true nearby distance results, when a trusted company/location data source is available.
- [ ] Add dedicated internship/fresher discovery and student notifications when feed data supports them.
- [ ] Verify profile edits, skill updates, assessment results, AI answers, document uploads/downloads, saved jobs, and application edits with a confirmed student account.
- [x] Add multiple editable resume versions, three layouts, on-demand AI feedback, and generated PDF downloads.
- [ ] Extract text from uploaded resume files for review; current AI feedback reviews content entered in the builder.
- [x] Keep location entry manual and use the student's saved city/state text for local job filters and opted-in recommendations; do not request device geolocation.
- [ ] Build admin-approved company accounts and student-controlled live location sharing; only administrators and verified company accounts may see a location while sharing is active.
- [x] Extend protected Admin Portal student records and real dashboard totals for active job listings and tracked applications.
- [x] Add recruiter accounts, recruiter verification, job moderation, and corresponding protected Admin Portal management.
- [x] Add a dedicated Career Intelligence experience with evidence-grounded job advice, readiness, resume, interview, and skill-gap guidance.
- [x] Add candidate search, interview scheduling, and employer-controlled application updates with student notification history.
- [ ] Add recruiter invitations and secure recruiter-to-applicant messaging.
- [ ] Add suspicious-job reports, course/learning notifications, and global location-aware search only when trusted data sources support them.
- [x] Browser-test the main student flow using a temporary student account and real feed listings: document upload/view/download/delete, skills/targets, scored quiz and saved-answer review, recommendations, location filters, company pages, and application tracking.
- [ ] Complete the broader platform security/performance audit and verify profile-field edits with an owner-provided student account.
- [x] Repair multi-administrator registration: verify sent invitations, complete registration server-side, and add admin account management without changing existing accounts.
- [ ] Verify the reported second admin account end to end; the owner says registration finished on the shared site, but live records show one admin role and no invitation record.

# Selected Security Findings

- [x] Retire obsolete chat and feedback endpoints, reject moderator-only conversation cleanup, and assign model message roles on the server.
- [x] Remove first-administrator setup endpoints after the approved setup was claimed.
- [x] Protect job-feed refresh behind a managed six-hour schedule while preserving public job browsing.
- [x] Replace reusable lesson links with previews that recheck current sign-in, administrator access, or course publication before streaming.
- [x] Restrict direct learning-file reads to administrators; students use the authenticated preview that rechecks publication on every request.
- [x] Implement one-time-code first-admin registration with atomic role assignment and a permanent bootstrap lock; additional administrators still use approved invitations.
- [ ] Configure `ADMIN_FIRST_SETUP_CODE` in Project Settings → Secrets before using bootstrap in an empty, unclaimed instance. The current live project already has one administrator and its bootstrap is claimed.
- [ ] Publish the updated Courses and Admin pages so the live screens use the protected preview flow.
- [x] Keep college-directory edits administrator-only while allowing active signed-in students to browse official AISHE records through guarded lookup functions.
- [x] Require active administrator or moderator accounts to review private tutoring conversations; require active administrator accounts for deletion.
