CREATE INDEX recruiter_accounts_reviewed_by_idx ON public.recruiter_accounts (reviewed_by) WHERE reviewed_by IS NOT NULL;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_recruiter_resume_visibility_requires_discovery
  CHECK (NOT recruiter_resume_discoverable OR recruiter_discoverable);

CREATE TABLE public.student_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  notification_type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  href text NOT NULL,
  related_job_application_id uuid REFERENCES public.job_applications(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT student_notifications_type_valid CHECK (notification_type IN ('application_update')),
  CONSTRAINT student_notifications_title_valid CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  CONSTRAINT student_notifications_body_valid CHECK (length(btrim(body)) BETWEEN 1 AND 1000),
  CONSTRAINT student_notifications_href_local CHECK (href LIKE '/%')
);

CREATE INDEX student_notifications_profile_created_idx
  ON public.student_notifications (profile_id, created_at DESC, id DESC);
CREATE INDEX student_notifications_application_idx
  ON public.student_notifications (related_job_application_id)
  WHERE related_job_application_id IS NOT NULL;

GRANT SELECT ON public.student_notifications TO authenticated;
GRANT ALL ON public.student_notifications TO service_role;
ALTER TABLE public.student_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY student_notifications_owner_read
  ON public.student_notifications FOR SELECT TO authenticated
  USING (profile_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.review_recruiter_account(
  p_recruiter_id uuid,
  p_decision text,
  p_review_note text DEFAULT ''
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  confirmed_at timestamptz;
  document_path text;
BEGIN
  IF (SELECT auth.uid()) IS NULL
    OR NOT (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'Administrator access is required to review recruiter accounts.' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Choose a valid recruiter review decision.' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(p_review_note, '')) > 2000 THEN
    RAISE EXCEPTION 'The review note is too long.' USING ERRCODE = '22023';
  END IF;

  SELECT ra.verification_document_path, u.email_confirmed_at
    INTO document_path, confirmed_at
  FROM public.recruiter_accounts ra
  JOIN auth.users u ON u.id = ra.id
  WHERE ra.id = p_recruiter_id
  FOR UPDATE OF ra;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recruiter registration was not found.' USING ERRCODE = 'P0002';
  END IF;
  IF p_decision = 'approved' THEN
    IF confirmed_at IS NULL THEN
      RAISE EXCEPTION 'The recruiter must confirm their email before approval.' USING ERRCODE = '22023';
    END IF;
    IF document_path IS NULL OR NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'recruiter-verification-documents' AND o.name = document_path
    ) THEN
      RAISE EXCEPTION 'A company verification document is required before approval.' USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.recruiter_accounts
  SET status = p_decision,
      review_note = btrim(coalesce(p_review_note, '')),
      reviewed_by = (SELECT auth.uid()),
      reviewed_at = now(),
      updated_at = now()
  WHERE id = p_recruiter_id;

  IF p_decision = 'approved' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (p_recruiter_id, 'recruiter'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles
    WHERE user_id = p_recruiter_id AND role = 'recruiter'::public.app_role;
  END IF;
  RETURN true;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.review_recruiter_account(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_recruiter_account(uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.search_recruiter_candidates(
  p_query text DEFAULT NULL,
  p_skill text DEFAULT NULL,
  p_location text DEFAULT NULL,
  p_limit integer DEFAULT 25
)
RETURNS TABLE (
  profile_id uuid,
  display_name text,
  email text,
  college_name text,
  degree text,
  department text,
  graduation_year smallint,
  current_location text,
  career_objective text,
  career_interests text[],
  skills text[],
  resume_available boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  recruiter_id uuid := (SELECT auth.uid());
  query_text text := nullif(btrim(coalesce(p_query, '')), '');
  skill_text text := nullif(btrim(coalesce(p_skill, '')), '');
  location_text text := nullif(btrim(coalesce(p_location, '')), '');
BEGIN
  IF recruiter_id IS NULL
    OR NOT (SELECT public.has_role(recruiter_id, 'recruiter'::public.app_role))
    OR NOT EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = recruiter_id AND ra.status = 'approved') THEN
    RAISE EXCEPTION 'Approved recruiter access is required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT p.id,
         p.display_name,
         u.email::text,
         p.college_name,
         p.degree,
         p.department,
         p.graduation_year,
         p.current_location,
         p.career_objective,
         p.career_interests,
         coalesce(skill_list.names, ARRAY[]::text[]),
         (p.recruiter_resume_discoverable AND EXISTS (
           SELECT 1 FROM public.student_resumes sr WHERE sr.profile_id = p.id
         )) AS resume_available
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  LEFT JOIN LATERAL (
    SELECT array_agg(DISTINCT ss.skill_name ORDER BY ss.skill_name) AS names
    FROM public.student_skills ss
    WHERE ss.profile_id = p.id
  ) skill_list ON true
  WHERE p.recruiter_discoverable
    AND u.email_confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
    AND (query_text IS NULL OR concat_ws(' ', p.display_name, u.email, p.college_name, p.degree, p.department, p.career_objective) ILIKE '%' || query_text || '%')
    AND (skill_text IS NULL OR EXISTS (
      SELECT 1 FROM public.student_skills ss
      WHERE ss.profile_id = p.id AND ss.skill_name ILIKE '%' || skill_text || '%'
    ))
    AND (location_text IS NULL OR concat_ws(' ', p.current_location, array_to_string(p.preferred_locations, ' ')) ILIKE '%' || location_text || '%')
  ORDER BY p.display_name, p.id
  LIMIT least(greatest(coalesce(p_limit, 25), 1), 100);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.search_recruiter_candidates(text, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_recruiter_candidates(text, text, text, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_recruiter_candidate_resume(p_profile_id uuid)
RETURNS TABLE (
  resume_id uuid,
  title text,
  target_role text,
  template_key text,
  content jsonb,
  updated_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  recruiter_id uuid := (SELECT auth.uid());
BEGIN
  IF recruiter_id IS NULL
    OR NOT (SELECT public.has_role(recruiter_id, 'recruiter'::public.app_role))
    OR NOT EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = recruiter_id AND ra.status = 'approved') THEN
    RAISE EXCEPTION 'Approved recruiter access is required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT sr.id, sr.title, sr.target_role, sr.template_key, sr.content, sr.updated_at
  FROM public.student_resumes sr
  JOIN public.profiles p ON p.id = sr.profile_id
  JOIN auth.users u ON u.id = p.id
  WHERE p.id = p_profile_id
    AND u.email_confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
    AND (
      EXISTS (
        SELECT 1
        FROM public.job_applications ja
        JOIN public.job_listings jl ON jl.id = ja.job_listing_id
        WHERE ja.profile_id = p.id
          AND ja.resume_id = sr.id
          AND ja.share_contact
          AND jl.recruiter_owner_id = recruiter_id
          AND jl.approval_status = 'approved'
      )
      OR (
        p.recruiter_discoverable
        AND p.recruiter_resume_discoverable
        AND sr.id = (
          SELECT latest.id FROM public.student_resumes latest
          WHERE latest.profile_id = p.id
          ORDER BY latest.updated_at DESC, latest.id DESC
          LIMIT 1
        )
      )
    )
  ORDER BY sr.updated_at DESC, sr.id DESC
  LIMIT 1;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.get_recruiter_candidate_resume(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_recruiter_candidate_resume(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_recruiter_applicants(p_job_listing_id uuid)
RETURNS TABLE (
  application_id uuid,
  profile_id uuid,
  student_name text,
  student_email text,
  college_name text,
  degree text,
  department text,
  current_location text,
  status text,
  interview_at timestamptz,
  applied_at timestamptz,
  resume_shared boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  recruiter_id uuid := (SELECT auth.uid());
BEGIN
  IF recruiter_id IS NULL
    OR NOT (SELECT public.has_role(recruiter_id, 'recruiter'::public.app_role))
    OR NOT EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = recruiter_id AND ra.status = 'approved') THEN
    RAISE EXCEPTION 'Approved recruiter access is required.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.job_listings jl
    WHERE jl.id = p_job_listing_id AND jl.recruiter_owner_id = recruiter_id AND jl.approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'This job is not approved for your recruiter account.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT ja.id, p.id, p.display_name, u.email::text, p.college_name, p.degree, p.department,
         p.current_location, ja.status, ja.interview_at, ja.applied_at, (ja.resume_id IS NOT NULL)
  FROM public.job_applications ja
  JOIN public.profiles p ON p.id = ja.profile_id
  JOIN auth.users u ON u.id = p.id
  WHERE ja.job_listing_id = p_job_listing_id
    AND ja.share_contact
    AND u.email_confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
  ORDER BY ja.applied_at DESC NULLS LAST, ja.created_at DESC, ja.id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.list_recruiter_applicants(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_recruiter_applicants(uuid) TO authenticated;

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
    OR NOT (SELECT public.has_role(recruiter_id, 'recruiter'::public.app_role))
    OR NOT EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = recruiter_id AND ra.status = 'approved') THEN
    RAISE EXCEPTION 'Approved recruiter access is required.' USING ERRCODE = '42501';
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

CREATE OR REPLACE FUNCTION public.mark_student_notification_read(p_notification_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Sign in to update notifications.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.student_notifications
  SET read_at = coalesce(read_at, now())
  WHERE id = p_notification_id AND profile_id = (SELECT auth.uid());
  RETURN FOUND;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.mark_student_notification_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_student_notification_read(uuid) TO authenticated;