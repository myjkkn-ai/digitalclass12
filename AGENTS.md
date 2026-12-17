# Project architecture rules

- Keep DigiLearn AI's interactive chat state in its versioned browser store, mirror transcripts to an admin-only Lovable Cloud archive with the configured retention period, and keep model calls in its edge function.
- Keep the Admin Portal isolated under `src/admin/` so management screens and access checks do not disturb the student experience.