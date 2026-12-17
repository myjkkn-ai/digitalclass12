CREATE TABLE public.job_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  external_id text NOT NULL,
  title text NOT NULL,
  company_name text NOT NULL,
  company_logo text,
  location text,
  country text,
  is_remote boolean NOT NULL DEFAULT false,
  job_type text,
  required_skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  qualification text,
  minimum_experience text,
  salary_text text,
  description text NOT NULL,
  source_url text NOT NULL,
  application_url text NOT NULL,
  published_at timestamptz,
  source_updated_at timestamptz,
  visa_sponsorship text,
  work_authorization text,
  relocation_available boolean,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_listings_source_valid CHECK (source IN ('arbeitnow', 'remotive')),
  CONSTRAINT job_listings_external_id_valid CHECK (char_length(external_id) BETWEEN 1 AND 240),
  CONSTRAINT job_listings_title_valid CHECK (char_length(btrim(title)) BETWEEN 1 AND 240),
  CONSTRAINT job_listings_company_valid CHECK (char_length(btrim(company_name)) BETWEEN 1 AND 240),
  CONSTRAINT job_listings_description_length CHECK (char_length(description) <= 40000),
  CONSTRAINT job_listings_source_url_valid CHECK (source_url ~ '^https://'),
  CONSTRAINT job_listings_application_url_valid CHECK (application_url ~ '^https://')
);

CREATE UNIQUE INDEX job_listings_source_external_unique ON public.job_listings (source, external_id);
CREATE INDEX job_listings_active_published_idx ON public.job_listings (is_active, published_at DESC);
CREATE INDEX job_listings_location_idx ON public.job_listings (country, location) WHERE is_active;

ALTER TABLE public.job_listings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.job_listings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.job_listings TO authenticated;

CREATE POLICY job_listings_public_active_read
ON public.job_listings FOR SELECT TO anon
USING (is_active);

CREATE POLICY job_listings_students_and_admins_read
ON public.job_listings FOR SELECT TO authenticated
USING (is_active OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY job_listings_admin_insert
ON public.job_listings FOR INSERT TO authenticated
WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY job_listings_admin_update
ON public.job_listings FOR UPDATE TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY job_listings_admin_delete
ON public.job_listings FOR DELETE TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));