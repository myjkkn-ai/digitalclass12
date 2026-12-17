CREATE TABLE public.saved_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  job_listing_id uuid NOT NULL REFERENCES public.job_listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_jobs_unique_student_listing UNIQUE (profile_id, job_listing_id)
);

CREATE INDEX saved_jobs_job_listing_id_idx ON public.saved_jobs (job_listing_id);

ALTER TABLE public.saved_jobs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.saved_jobs TO authenticated;

CREATE POLICY saved_jobs_select_owner_or_admin
ON public.saved_jobs FOR SELECT TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY saved_jobs_insert_owner_or_admin
ON public.saved_jobs FOR INSERT TO authenticated
WITH CHECK (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY saved_jobs_update_owner_or_admin
ON public.saved_jobs FOR UPDATE TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
WITH CHECK (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY saved_jobs_delete_owner_or_admin
ON public.saved_jobs FOR DELETE TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE TABLE public.job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  job_listing_id uuid NOT NULL REFERENCES public.job_listings(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'applied',
  applied_at timestamptz,
  interview_at timestamptz,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_applications_status_valid CHECK (status IN ('applied', 'under_review', 'shortlisted', 'interview_scheduled', 'selected', 'rejected')),
  CONSTRAINT job_applications_notes_length CHECK (char_length(notes) <= 3000),
  CONSTRAINT job_applications_unique_student_listing UNIQUE (profile_id, job_listing_id)
);

CREATE INDEX job_applications_job_listing_id_idx ON public.job_applications (job_listing_id);

ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_applications TO authenticated;

CREATE POLICY job_applications_select_owner_or_admin
ON public.job_applications FOR SELECT TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY job_applications_insert_owner_or_admin
ON public.job_applications FOR INSERT TO authenticated
WITH CHECK (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY job_applications_update_owner_or_admin
ON public.job_applications FOR UPDATE TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
WITH CHECK (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY job_applications_delete_owner_or_admin
ON public.job_applications FOR DELETE TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

DROP POLICY job_listings_students_and_admins_read ON public.job_listings;

CREATE POLICY job_listings_students_and_admins_read
ON public.job_listings FOR SELECT TO authenticated
USING (
  is_active
  OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  OR id IN (SELECT job_listing_id FROM public.saved_jobs WHERE profile_id = (select auth.uid()))
  OR id IN (SELECT job_listing_id FROM public.job_applications WHERE profile_id = (select auth.uid()))
);