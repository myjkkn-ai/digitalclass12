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

  IF TG_OP = 'INSERT' AND NEW.status IS DISTINCT FROM 'applied' THEN
    RAISE EXCEPTION 'New applications must start as applied.' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' AND recruiter_job THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.job_listings jl
      WHERE jl.id = NEW.job_listing_id AND jl.is_active AND jl.approval_status = 'approved'
    ) THEN
      RAISE EXCEPTION 'This recruiter job is not currently open for applications.';
    END IF;
    IF NEW.share_contact IS NOT TRUE THEN
      RAISE EXCEPTION 'Confirm contact sharing before applying to this recruiter job.' USING ERRCODE = '42501';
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
    AND NEW.job_listing_id IS DISTINCT FROM OLD.job_listing_id
    AND OLD.profile_id = (SELECT auth.uid())
    AND current_setting('app.recruiter_status_update', true) IS DISTINCT FROM 'on'
    AND NOT (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    AND NEW.status IS DISTINCT FROM 'applied' THEN
    RAISE EXCEPTION 'A tracked application can only move to a recruiter job while its status is Applied.' USING ERRCODE = '42501';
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

ALTER POLICY "Users and admins can read profiles"
ON public.profiles
USING (
  id = (SELECT auth.uid())
  OR (
    (SELECT public.is_current_user_active())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

ALTER POLICY "Users can edit their own profile and admins can manage all prof"
ON public.profiles
USING (
  id = (SELECT auth.uid())
  OR (
    (SELECT public.is_current_user_active())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
)
WITH CHECK (
  id = (SELECT auth.uid())
  OR (
    (SELECT public.is_current_user_active())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

ALTER POLICY student_documents_select_owner_or_admin
ON public.student_documents
USING (
  profile_id = (SELECT auth.uid())
  OR (
    (SELECT public.is_current_user_active())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

ALTER POLICY student_documents_insert_owner_or_admin
ON public.student_documents
WITH CHECK (
  profile_id = (SELECT auth.uid())
  OR (
    (SELECT public.is_current_user_active())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

ALTER POLICY student_documents_update_owner_or_admin
ON public.student_documents
USING (
  profile_id = (SELECT auth.uid())
  OR (
    (SELECT public.is_current_user_active())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
)
WITH CHECK (
  profile_id = (SELECT auth.uid())
  OR (
    (SELECT public.is_current_user_active())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

ALTER POLICY student_documents_delete_owner_or_admin
ON public.student_documents
USING (
  profile_id = (SELECT auth.uid())
  OR (
    (SELECT public.is_current_user_active())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

CREATE OR REPLACE FUNCTION public.review_recruiter_account(p_recruiter_id uuid, p_decision text, p_review_note text DEFAULT ''::text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  confirmed_at timestamptz;
  document_path text;
  document_submitted_at timestamptz;
  identity_updated_at timestamptz;
BEGIN
  IF (SELECT auth.uid()) IS NULL
    OR NOT (SELECT public.is_current_user_active())
    OR NOT (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'Active administrator access is required to review recruiter accounts.' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Choose a valid recruiter review decision.' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(p_review_note, '')) > 2000 THEN
    RAISE EXCEPTION 'The review note is too long.' USING ERRCODE = '22023';
  END IF;

  SELECT ra.verification_document_path, ra.verification_document_submitted_at, ra.identity_updated_at, u.email_confirmed_at
    INTO document_path, document_submitted_at, identity_updated_at, confirmed_at
  FROM public.recruiter_accounts ra
  JOIN auth.users u ON u.id = ra.id
  WHERE ra.id = p_recruiter_id
  FOR UPDATE OF ra;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recruiter registration was not found.' USING ERRCODE = 'P0002';
  END IF;
  IF p_decision = 'approved' THEN
    IF EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = p_recruiter_id AND ur.role IN ('admin'::public.app_role, 'moderator'::public.app_role)
    ) THEN
      RAISE EXCEPTION 'This account already has administrator access and cannot be converted into a recruiter account.' USING ERRCODE = '22023';
    END IF;
    IF confirmed_at IS NULL THEN
      RAISE EXCEPTION 'The recruiter must confirm their email before approval.' USING ERRCODE = '22023';
    END IF;
    IF document_path IS NULL OR document_submitted_at IS NULL OR document_submitted_at < identity_updated_at
      OR NOT EXISTS (
        SELECT 1 FROM storage.objects o
        WHERE o.bucket_id = 'recruiter-verification-documents'
          AND o.name = document_path
          AND o.created_at = document_submitted_at
      ) THEN
      RAISE EXCEPTION 'A newly uploaded company verification document is required before approval.' USING ERRCODE = '22023';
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
    UPDATE public.job_listings
    SET approval_status = 'pending',
        is_active = false,
        reviewed_by = NULL,
        reviewed_at = NULL,
        approval_note = 'Recruiter account is not approved; listing requires administrator review.',
        updated_at = now()
    WHERE recruiter_owner_id = p_recruiter_id AND approval_status = 'approved';
  END IF;
  RETURN true;
END;
$function$;

DO $verify_application_insert_status$
DECLARE
  verification_profile uuid;
  public_listing uuid;
BEGIN
  SELECT p.id, jl.id INTO verification_profile, public_listing
  FROM public.profiles p
  JOIN public.job_listings jl ON jl.source <> 'recruiter'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.job_applications ja
    WHERE ja.profile_id = p.id AND ja.job_listing_id = jl.id
  )
  LIMIT 1;

  IF verification_profile IS NOT NULL AND public_listing IS NOT NULL THEN
    BEGIN
      INSERT INTO public.job_applications (profile_id, job_listing_id, status, notes, share_contact)
      VALUES (verification_profile, public_listing, 'selected', '', false);
      RAISE EXCEPTION 'Security verification failed: a new application accepted a non-Applied status.' USING ERRCODE = 'P0001';
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;
  END IF;
END;
$verify_application_insert_status$;