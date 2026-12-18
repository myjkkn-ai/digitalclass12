CREATE UNIQUE INDEX job_applications_profile_job_unique
  ON public.job_applications (profile_id, job_listing_id);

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
  document_submitted_at timestamptz;
  identity_updated_at timestamptz;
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