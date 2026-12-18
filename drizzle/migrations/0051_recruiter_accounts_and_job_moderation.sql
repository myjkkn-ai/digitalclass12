ALTER TABLE public.profiles
  ADD COLUMN recruiter_discoverable boolean NOT NULL DEFAULT false,
  ADD COLUMN recruiter_resume_discoverable boolean NOT NULL DEFAULT false;

CREATE INDEX profiles_recruiter_discoverable_idx
  ON public.profiles (id)
  WHERE recruiter_discoverable = true;

CREATE TABLE public.recruiter_accounts (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  recruiter_name text NOT NULL,
  official_email text NOT NULL,
  phone_number text NOT NULL,
  company_name text NOT NULL,
  company_website text,
  company_description text NOT NULL DEFAULT '',
  company_location text NOT NULL DEFAULT '',
  verification_document_path text,
  status text NOT NULL DEFAULT 'pending',
  review_note text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recruiter_accounts_status_valid CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  CONSTRAINT recruiter_accounts_name_valid CHECK (length(btrim(company_name)) BETWEEN 2 AND 200),
  CONSTRAINT recruiter_accounts_contact_valid CHECK (length(btrim(recruiter_name)) BETWEEN 2 AND 100 AND length(btrim(phone_number)) BETWEEN 7 AND 40)
);

CREATE INDEX recruiter_accounts_status_created_idx
  ON public.recruiter_accounts (status, created_at DESC);

GRANT SELECT, UPDATE ON public.recruiter_accounts TO authenticated;
GRANT ALL ON public.recruiter_accounts TO service_role;
ALTER TABLE public.recruiter_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY recruiter_accounts_owner_or_admin_read
  ON public.recruiter_accounts FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY recruiter_accounts_owner_update
  ON public.recruiter_accounts FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND status <> 'suspended')
  WITH CHECK (id = (SELECT auth.uid()) AND status IN ('pending', 'approved', 'rejected'));

ALTER TABLE public.job_listings
  ADD COLUMN recruiter_owner_id uuid REFERENCES public.recruiter_accounts(id) ON DELETE SET NULL,
  ADD COLUMN approval_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN approval_note text;

ALTER TABLE public.job_listings
  ADD CONSTRAINT job_listings_approval_status_valid CHECK (approval_status IN ('pending', 'approved', 'rejected'));

CREATE INDEX job_listings_recruiter_owner_created_idx
  ON public.job_listings (recruiter_owner_id, created_at DESC)
  WHERE recruiter_owner_id IS NOT NULL;
CREATE INDEX job_listings_approval_created_idx
  ON public.job_listings (approval_status, created_at DESC);

DROP POLICY IF EXISTS job_listings_public_active_read ON public.job_listings;
CREATE POLICY job_listings_public_active_read
  ON public.job_listings FOR SELECT TO anon
  USING (is_active AND approval_status = 'approved');

DROP POLICY IF EXISTS job_listings_students_and_admins_read ON public.job_listings;
CREATE POLICY job_listings_students_and_admins_read
  ON public.job_listings FOR SELECT TO authenticated
  USING (
    (is_active AND approval_status = 'approved')
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (recruiter_owner_id = (SELECT auth.uid()) AND (SELECT public.has_role((SELECT auth.uid()), 'recruiter'::public.app_role)))
    OR id IN (SELECT sj.job_listing_id FROM public.saved_jobs sj WHERE sj.profile_id = (SELECT auth.uid()))
    OR id IN (SELECT ja.job_listing_id FROM public.job_applications ja WHERE ja.profile_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS job_listings_admin_insert ON public.job_listings;
CREATE POLICY job_listings_admin_or_approved_recruiter_insert
  ON public.job_listings FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (
      recruiter_owner_id = (SELECT auth.uid())
      AND source = 'recruiter'
      AND approval_status = 'pending'
      AND NOT is_active
      AND reviewed_by IS NULL
      AND reviewed_at IS NULL
      AND (SELECT public.has_role((SELECT auth.uid()), 'recruiter'::public.app_role))
      AND EXISTS (
        SELECT 1 FROM public.recruiter_accounts ra
        WHERE ra.id = (SELECT auth.uid())
          AND ra.status = 'approved'
          AND ra.company_name = job_listings.company_name
      )
    )
  );

DROP POLICY IF EXISTS job_listings_admin_update ON public.job_listings;
CREATE POLICY job_listings_admin_or_owner_update
  ON public.job_listings FOR UPDATE TO authenticated
  USING (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (
      recruiter_owner_id = (SELECT auth.uid())
      AND source = 'recruiter'
      AND (SELECT public.has_role((SELECT auth.uid()), 'recruiter'::public.app_role))
      AND EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = (SELECT auth.uid()) AND ra.status = 'approved')
    )
  )
  WITH CHECK (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (
      recruiter_owner_id = (SELECT auth.uid())
      AND source = 'recruiter'
      AND (SELECT public.has_role((SELECT auth.uid()), 'recruiter'::public.app_role))
      AND EXISTS (SELECT 1 FROM public.recruiter_accounts ra WHERE ra.id = (SELECT auth.uid()) AND ra.status = 'approved')
    )
  );

CREATE OR REPLACE FUNCTION public.protect_recruiter_account_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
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

  IF OLD.status = 'approved' AND (
    NEW.recruiter_name IS DISTINCT FROM OLD.recruiter_name
    OR NEW.official_email IS DISTINCT FROM OLD.official_email
    OR NEW.phone_number IS DISTINCT FROM OLD.phone_number
    OR NEW.company_name IS DISTINCT FROM OLD.company_name
    OR NEW.company_website IS DISTINCT FROM OLD.company_website
    OR NEW.company_description IS DISTINCT FROM OLD.company_description
    OR NEW.company_location IS DISTINCT FROM OLD.company_location
    OR NEW.verification_document_path IS DISTINCT FROM OLD.verification_document_path
  ) THEN
    NEW.status := 'pending';
    NEW.review_note := 'Company or contact details changed and need administrator review.';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    DELETE FROM public.user_roles
    WHERE user_id = OLD.id AND role = 'recruiter'::public.app_role;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER recruiter_accounts_protect_review_fields
  BEFORE INSERT OR UPDATE ON public.recruiter_accounts
  FOR EACH ROW EXECUTE FUNCTION public.protect_recruiter_account_review_fields();

CREATE OR REPLACE FUNCTION public.protect_recruiter_job_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.recruiter_owner_id IS NOT NULL THEN
    IF NEW.recruiter_owner_id IS DISTINCT FROM (SELECT auth.uid()) THEN
      RAISE EXCEPTION 'A recruiter can only create their own job listing.';
    END IF;
    NEW.source := 'recruiter';
    NEW.approval_status := 'pending';
    NEW.is_active := false;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.approval_note := NULL;
    SELECT ra.company_name INTO NEW.company_name
    FROM public.recruiter_accounts ra
    WHERE ra.id = NEW.recruiter_owner_id AND ra.status = 'approved';
    IF NEW.company_name IS NULL THEN
      RAISE EXCEPTION 'An approved recruiter company profile is required.';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.recruiter_owner_id IS NOT NULL
    AND OLD.recruiter_owner_id = (SELECT auth.uid()) THEN
    NEW.recruiter_owner_id := OLD.recruiter_owner_id;
    NEW.source := 'recruiter';
    NEW.approval_status := 'pending';
    NEW.is_active := false;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.approval_note := NULL;
    SELECT ra.company_name INTO NEW.company_name
    FROM public.recruiter_accounts ra
    WHERE ra.id = OLD.recruiter_owner_id AND ra.status = 'approved';
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER job_listings_protect_recruiter_review_fields
  BEFORE INSERT OR UPDATE ON public.job_listings
  FOR EACH ROW EXECUTE FUNCTION public.protect_recruiter_job_review_fields();

ALTER TABLE public.job_applications
  ADD COLUMN resume_id uuid REFERENCES public.student_resumes(id) ON DELETE SET NULL,
  ADD COLUMN share_contact boolean NOT NULL DEFAULT false;
CREATE INDEX job_applications_resume_id_idx ON public.job_applications (resume_id) WHERE resume_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_job_application_sharing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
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

  IF TG_OP = 'UPDATE' AND EXISTS (
    SELECT 1 FROM public.job_listings jl
    WHERE jl.id = OLD.job_listing_id AND jl.source = 'recruiter'
  ) AND OLD.profile_id = (SELECT auth.uid())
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

CREATE TRIGGER job_applications_validate_recruiter_sharing
  BEFORE INSERT OR UPDATE ON public.job_applications
  FOR EACH ROW EXECUTE FUNCTION public.validate_job_application_sharing();

CREATE POLICY recruiter_verification_documents_owner_or_admin_read
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'recruiter-verification-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    )
  );

CREATE POLICY recruiter_verification_documents_owner_upload
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'recruiter-verification-documents'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND EXISTS (
      SELECT 1 FROM public.recruiter_accounts ra
      WHERE ra.id = (SELECT auth.uid()) AND ra.status IN ('pending', 'rejected')
    )
  );

CREATE POLICY recruiter_verification_documents_owner_or_admin_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'recruiter-verification-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    )
  )
  WITH CHECK (
    bucket_id = 'recruiter-verification-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    )
  );

CREATE POLICY recruiter_verification_documents_owner_or_admin_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'recruiter-verification-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    )
  );

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  full_name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1), '')), '');
  age_text text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'age', '')), '');
  birth_text text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'date_of_birth', '')), '');
  account_type text := lower(coalesce(new.raw_user_meta_data ->> 'account_type', ''));
  company_name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'company_name', '')), '');
  recruiter_phone text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'phone_number', '')), '');
  company_website text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'company_website', '')), '');
  company_description text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'company_description', '')), '');
  company_location text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'company_location', '')), '');
  parsed_age smallint;
  parsed_birth date;
BEGIN
  IF full_name IS NULL OR char_length(full_name) > 100 THEN
    RAISE EXCEPTION 'A valid full name is required.';
  END IF;

  IF age_text IS NOT NULL THEN
    IF age_text !~ '^[0-9]{1,3}$' THEN
      RAISE EXCEPTION 'Age must be a whole number.';
    END IF;
    parsed_age := age_text::smallint;
    IF parsed_age < 5 OR parsed_age > 120 THEN
      RAISE EXCEPTION 'Age must be between 5 and 120.';
    END IF;
  END IF;

  IF birth_text IS NOT NULL THEN
    IF birth_text !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'Date of birth must use YYYY-MM-DD format.';
    END IF;
    parsed_birth := birth_text::date;
    IF parsed_birth > CURRENT_DATE THEN
      RAISE EXCEPTION 'Date of birth cannot be in the future.';
    END IF;
    IF parsed_age IS NULL THEN
      parsed_age := date_part('year', age(CURRENT_DATE, parsed_birth))::smallint;
      IF parsed_age < 5 OR parsed_age > 120 THEN
        RAISE EXCEPTION 'Date of birth must produce an age between 5 and 120.';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.profiles (
    id, display_name, age, phone_number, date_of_birth, gender, college_name, degree,
    department, graduation_year, current_academic_year, current_semester,
    gpa_value, gpa_scale, percentage, backlogs, career_objective, linkedin_url,
    github_url, portfolio_url
  ) VALUES (
    new.id, full_name, parsed_age,
    nullif(btrim(new.raw_user_meta_data ->> 'phone_number'), ''), parsed_birth,
    nullif(btrim(new.raw_user_meta_data ->> 'gender'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'college_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'degree'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'department'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'graduation_year'), '')::smallint,
    nullif(btrim(new.raw_user_meta_data ->> 'current_academic_year'), '')::smallint,
    nullif(btrim(new.raw_user_meta_data ->> 'current_semester'), '')::smallint,
    nullif(btrim(new.raw_user_meta_data ->> 'gpa_value'), '')::numeric,
    nullif(btrim(new.raw_user_meta_data ->> 'gpa_scale'), '')::numeric,
    nullif(btrim(new.raw_user_meta_data ->> 'percentage'), '')::numeric,
    nullif(btrim(new.raw_user_meta_data ->> 'backlogs'), '')::smallint,
    nullif(btrim(new.raw_user_meta_data ->> 'career_objective'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'linkedin_url'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'github_url'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'portfolio_url'), '')
  )
  ON CONFLICT (id) DO UPDATE
  SET display_name = EXCLUDED.display_name,
      age = coalesce(EXCLUDED.age, public.profiles.age),
      phone_number = coalesce(EXCLUDED.phone_number, public.profiles.phone_number),
      date_of_birth = coalesce(EXCLUDED.date_of_birth, public.profiles.date_of_birth),
      gender = coalesce(EXCLUDED.gender, public.profiles.gender),
      college_name = coalesce(EXCLUDED.college_name, public.profiles.college_name),
      degree = coalesce(EXCLUDED.degree, public.profiles.degree),
      department = coalesce(EXCLUDED.department, public.profiles.department),
      graduation_year = coalesce(EXCLUDED.graduation_year, public.profiles.graduation_year),
      current_academic_year = coalesce(EXCLUDED.current_academic_year, public.profiles.current_academic_year),
      current_semester = coalesce(EXCLUDED.current_semester, public.profiles.current_semester),
      gpa_value = coalesce(EXCLUDED.gpa_value, public.profiles.gpa_value),
      gpa_scale = coalesce(EXCLUDED.gpa_scale, public.profiles.gpa_scale),
      percentage = coalesce(EXCLUDED.percentage, public.profiles.percentage),
      backlogs = coalesce(EXCLUDED.backlogs, public.profiles.backlogs),
      career_objective = coalesce(EXCLUDED.career_objective, public.profiles.career_objective),
      linkedin_url = coalesce(EXCLUDED.linkedin_url, public.profiles.linkedin_url),
      github_url = coalesce(EXCLUDED.github_url, public.profiles.github_url),
      portfolio_url = coalesce(EXCLUDED.portfolio_url, public.profiles.portfolio_url),
      updated_at = now();

  IF account_type = 'recruiter' THEN
    IF company_name IS NULL OR length(company_name) < 2 OR length(company_name) > 200
      OR recruiter_phone IS NULL OR length(recruiter_phone) < 7 OR length(recruiter_phone) > 40 THEN
      RAISE EXCEPTION 'Valid recruiter and company details are required.';
    END IF;
    INSERT INTO public.recruiter_accounts (
      id, recruiter_name, official_email, phone_number, company_name,
      company_website, company_description, company_location, status
    ) VALUES (
      new.id, full_name, lower(coalesce(new.email, '')), recruiter_phone, company_name,
      company_website, coalesce(company_description, ''), coalesce(company_location, ''), 'pending'
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN new;
END;
$function$;