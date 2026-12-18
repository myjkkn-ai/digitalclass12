CREATE OR REPLACE FUNCTION public.protect_recruiter_account_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  identity_changed boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.review_note := '';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    RETURN NEW;
  END IF;

  IF current_setting('request.jwt.claim.role', true) = 'service_role'
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) THEN
    RETURN NEW;
  END IF;

  IF (SELECT auth.uid()) IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'You may only update your own recruiter profile.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
    OR NEW.review_note IS DISTINCT FROM OLD.review_note
    OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
    OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
    RAISE EXCEPTION 'Recruiter approval details can only be changed by an administrator.';
  END IF;

  identity_changed := NEW.recruiter_name IS DISTINCT FROM OLD.recruiter_name
    OR NEW.official_email IS DISTINCT FROM OLD.official_email
    OR NEW.phone_number IS DISTINCT FROM OLD.phone_number
    OR NEW.company_name IS DISTINCT FROM OLD.company_name
    OR NEW.company_website IS DISTINCT FROM OLD.company_website
    OR NEW.company_description IS DISTINCT FROM OLD.company_description
    OR NEW.company_location IS DISTINCT FROM OLD.company_location
    OR NEW.verification_document_path IS DISTINCT FROM OLD.verification_document_path;

  IF OLD.status = 'approved' AND identity_changed THEN
    NEW.status := 'pending';
    NEW.review_note := 'Company or contact details changed and need administrator review.';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    DELETE FROM public.user_roles
    WHERE user_id = OLD.id AND role = 'recruiter'::public.app_role;
    UPDATE public.job_listings
    SET approval_status = 'pending',
        is_active = false,
        reviewed_by = NULL,
        reviewed_at = NULL,
        approval_note = 'Recruiter company details changed; job reapproval is required.',
        updated_at = now()
    WHERE recruiter_owner_id = OLD.id AND approval_status = 'approved';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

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

DROP POLICY IF EXISTS recruiter_verification_documents_owner_or_admin_update ON storage.objects;
CREATE POLICY recruiter_verification_documents_owner_or_admin_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'recruiter-verification-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      AND EXISTS (
        SELECT 1 FROM public.recruiter_accounts ra
        WHERE ra.id = (SELECT auth.uid()) AND ra.status IN ('pending', 'rejected')
      )
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    )
  )
  WITH CHECK (
    bucket_id = 'recruiter-verification-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      AND EXISTS (
        SELECT 1 FROM public.recruiter_accounts ra
        WHERE ra.id = (SELECT auth.uid()) AND ra.status IN ('pending', 'rejected')
      )
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    )
  );

DROP POLICY IF EXISTS recruiter_verification_documents_owner_or_admin_delete ON storage.objects;
CREATE POLICY recruiter_verification_documents_owner_or_admin_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'recruiter-verification-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      AND EXISTS (
        SELECT 1 FROM public.recruiter_accounts ra
        WHERE ra.id = (SELECT auth.uid()) AND ra.status IN ('pending', 'rejected')
      )
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    )
  );