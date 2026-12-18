CREATE OR REPLACE FUNCTION public.validate_job_application_sharing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  recruiter_job boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.job_listings jl
    WHERE jl.id = NEW.job_listing_id AND jl.source = 'recruiter'
  ) INTO recruiter_job;

  IF TG_OP = 'INSERT' AND recruiter_job THEN
    IF NEW.status IS DISTINCT FROM 'applied' THEN
      RAISE EXCEPTION 'New applications to recruiter-posted jobs must start as applied.' USING ERRCODE = '42501';
    END IF;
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

CREATE OR REPLACE FUNCTION public.get_recruiter_candidate_resume(p_profile_id uuid)
RETURNS TABLE(resume_id uuid, title text, target_role text, template_key text, content jsonb, updated_at timestamptz)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  recruiter_id uuid := (SELECT auth.uid());
BEGIN
  IF recruiter_id IS NULL
    OR NOT (SELECT public.is_current_user_active())
    OR NOT (SELECT public.has_role(recruiter_id, 'recruiter'::public.app_role))
    OR NOT EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = recruiter_id AND ra.status = 'approved') THEN
    RAISE EXCEPTION 'Approved active recruiter access is required.' USING ERRCODE = '42501';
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

CREATE OR REPLACE FUNCTION public.list_recruiter_applicants(p_job_listing_id uuid)
RETURNS TABLE(application_id uuid, profile_id uuid, student_name text, student_email text, college_name text, degree text, department text, current_location text, status text, interview_at timestamptz, applied_at timestamptz, resume_shared boolean)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  recruiter_id uuid := (SELECT auth.uid());
BEGIN
  IF recruiter_id IS NULL
    OR NOT (SELECT public.is_current_user_active())
    OR NOT (SELECT public.has_role(recruiter_id, 'recruiter'::public.app_role))
    OR NOT EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = recruiter_id AND ra.status = 'approved') THEN
    RAISE EXCEPTION 'Approved active recruiter access is required.' USING ERRCODE = '42501';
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

CREATE OR REPLACE FUNCTION public.search_recruiter_candidates(p_query text DEFAULT NULL, p_skill text DEFAULT NULL, p_location text DEFAULT NULL, p_limit integer DEFAULT 25)
RETURNS TABLE(profile_id uuid, display_name text, email text, college_name text, degree text, department text, graduation_year smallint, current_location text, career_objective text, career_interests text[], skills text[], resume_available boolean)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  recruiter_id uuid := (SELECT auth.uid());
  query_text text := nullif(btrim(coalesce(p_query, '')), '');
  skill_text text := nullif(btrim(coalesce(p_skill, '')), '');
  location_text text := nullif(btrim(coalesce(p_location, '')), '');
BEGIN
  IF recruiter_id IS NULL
    OR NOT (SELECT public.is_current_user_active())
    OR NOT (SELECT public.has_role(recruiter_id, 'recruiter'::public.app_role))
    OR NOT EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = recruiter_id AND ra.status = 'approved') THEN
    RAISE EXCEPTION 'Approved active recruiter access is required.' USING ERRCODE = '42501';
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

ALTER POLICY recruiter_verification_documents_owner_or_admin_read
ON storage.objects
USING (
  bucket_id = 'recruiter-verification-documents'
  AND (
    (
      (storage.foldername(name))[1] = ((SELECT auth.uid()))::text
      AND (SELECT public.is_current_user_active())
      AND EXISTS (
        SELECT 1 FROM public.recruiter_accounts ra
        WHERE ra.id = (SELECT auth.uid())
          AND ra.status IN ('pending', 'approved', 'rejected')
      )
    )
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);