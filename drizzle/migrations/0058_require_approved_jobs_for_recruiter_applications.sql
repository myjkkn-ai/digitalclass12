CREATE OR REPLACE FUNCTION public.validate_job_application_sharing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  recruiter_job boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.job_listings jl
    WHERE jl.id = NEW.job_listing_id AND jl.source = 'recruiter'
  ) INTO recruiter_job;

  IF TG_OP = 'INSERT' AND recruiter_job THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.job_listings jl
      WHERE jl.id = NEW.job_listing_id AND jl.is_active AND jl.approval_status = 'approved'
    ) THEN
      RAISE EXCEPTION 'This recruiter job is not currently open for applications.';
    END IF;
    IF NEW.share_contact IS NOT TRUE THEN
      RAISE EXCEPTION 'Confirm contact sharing before applying to this recruiter job.';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.share_contact IS NOT TRUE AND NEW.share_contact IS TRUE THEN
    RAISE EXCEPTION 'Contact sharing must be chosen when submitting the application.';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.share_contact IS NOT TRUE THEN
    NEW.resume_id := NULL;
  END IF;

  IF NEW.resume_id IS NOT NULL THEN
    IF NEW.share_contact IS NOT TRUE THEN
      RAISE EXCEPTION 'Sharing a resume also requires sharing application contact details.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.student_resumes sr
      WHERE sr.id = NEW.resume_id AND sr.profile_id = NEW.profile_id
    ) THEN
      RAISE EXCEPTION 'The selected resume must belong to the applicant.';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND recruiter_job
    AND OLD.profile_id = (SELECT auth.uid())
    AND current_setting('app.recruiter_status_update', true) IS DISTINCT FROM 'on'
    AND NOT (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    AND (
      NEW.status IS DISTINCT FROM OLD.status
      OR NEW.interview_at IS DISTINCT FROM OLD.interview_at
    ) THEN
    RAISE EXCEPTION 'Employer application status and interview times are controlled by the recruiter.';
  END IF;

  RETURN NEW;
END;
$function$;