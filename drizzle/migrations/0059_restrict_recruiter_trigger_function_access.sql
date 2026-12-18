REVOKE EXECUTE ON FUNCTION public.protect_recruiter_account_review_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_recruiter_job_review_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_job_application_sharing() FROM PUBLIC, anon, authenticated;
CREATE INDEX job_listings_reviewed_by_idx ON public.job_listings (reviewed_by) WHERE reviewed_by IS NOT NULL;