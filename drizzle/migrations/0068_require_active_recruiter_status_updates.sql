CREATE OR REPLACE FUNCTION public.update_recruiter_application_status(
  p_application_id uuid,
  p_status text,
  p_interview_at timestamptz DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  recruiter_id uuid := (SELECT auth.uid());
  application_row public.job_applications%ROWTYPE;
  job_row public.job_listings%ROWTYPE;
BEGIN
  IF recruiter_id IS NULL
    OR NOT (SELECT public.is_current_user_active())
    OR NOT (SELECT public.has_role(recruiter_id, 'recruiter'::public.app_role))
    OR NOT EXISTS (
      SELECT 1
      FROM public.recruiter_accounts ra
      WHERE ra.id = recruiter_id
        AND ra.status = 'approved'
    ) THEN
    RAISE EXCEPTION 'Approved, active recruiter access is required.' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('under_review', 'shortlisted', 'interview_scheduled', 'selected', 'rejected') THEN
    RAISE EXCEPTION 'Choose a valid employer application status.' USING ERRCODE = '22023';
  END IF;
  IF p_status = 'interview_scheduled' AND p_interview_at IS NULL THEN
    RAISE EXCEPTION 'Add an interview time before scheduling an interview.' USING ERRCODE = '22023';
  END IF;

  SELECT ja.* INTO application_row
  FROM public.job_applications ja
  JOIN public.job_listings jl ON jl.id = ja.job_listing_id
  WHERE ja.id = p_application_id
    AND jl.recruiter_owner_id = recruiter_id
    AND jl.approval_status = 'approved'
  FOR UPDATE OF ja;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application was not found for one of your approved jobs.' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO job_row FROM public.job_listings WHERE id = application_row.job_listing_id;

  PERFORM set_config('app.recruiter_status_update', 'on', true);
  UPDATE public.job_applications
  SET status = p_status, interview_at = p_interview_at, updated_at = now()
  WHERE id = p_application_id;

  IF application_row.status IS DISTINCT FROM p_status
    OR application_row.interview_at IS DISTINCT FROM p_interview_at THEN
    INSERT INTO public.student_notifications (
      profile_id, notification_type, title, body, href, related_job_application_id
    ) VALUES (
      application_row.profile_id,
      'application_update',
      CASE WHEN p_status = 'interview_scheduled' THEN 'Interview scheduled' ELSE 'Application update' END,
      'The employer updated your application for ' || job_row.title || ' at ' || job_row.company_name || '. Status: ' || replace(initcap(p_status), '_', ' ') || CASE WHEN p_interview_at IS NOT NULL THEN ' · Interview: ' || to_char(p_interview_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC' ELSE '' END,
      '/student/applications',
      p_application_id
    );
  END IF;
  RETURN true;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.update_recruiter_application_status(uuid, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_recruiter_application_status(uuid, text, timestamptz) TO authenticated;