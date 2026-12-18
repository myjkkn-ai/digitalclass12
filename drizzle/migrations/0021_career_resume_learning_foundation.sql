CREATE TABLE public.student_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  role text,
  technologies text[] NOT NULL DEFAULT '{}',
  repository_url text,
  demo_url text,
  started_on date,
  completed_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_projects_dates_valid CHECK (completed_on IS NULL OR started_on IS NULL OR completed_on >= started_on)
);
CREATE INDEX student_projects_profile_updated_idx ON public.student_projects (profile_id, updated_at DESC);
ALTER TABLE public.student_projects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.student_projects FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_projects TO authenticated;
GRANT ALL ON TABLE public.student_projects TO service_role;
CREATE POLICY student_projects_owner_or_admin ON public.student_projects FOR ALL TO authenticated USING (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))) WITH CHECK (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TABLE public.student_certifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  issuing_organization text NOT NULL,
  issued_on date,
  expires_on date,
  credential_url text,
  related_skills text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_certifications_dates_valid CHECK (expires_on IS NULL OR issued_on IS NULL OR expires_on >= issued_on),
  CONSTRAINT student_certifications_credential_url_web CHECK (credential_url IS NULL OR credential_url ~ '^https?://')
);
CREATE INDEX student_certifications_profile_updated_idx ON public.student_certifications (profile_id, updated_at DESC);
ALTER TABLE public.student_certifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.student_certifications FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_certifications TO authenticated;
GRANT ALL ON TABLE public.student_certifications TO service_role;
CREATE POLICY student_certifications_owner_or_admin ON public.student_certifications FOR ALL TO authenticated USING (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))) WITH CHECK (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TABLE public.student_resumes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  target_role text NOT NULL DEFAULT '',
  template_key text NOT NULL DEFAULT 'classic',
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  analysis jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_resumes_template_valid CHECK (template_key IN ('classic', 'modern', 'compact')),
  CONSTRAINT student_resumes_content_object CHECK (jsonb_typeof(content) = 'object'),
  CONSTRAINT student_resumes_analysis_object CHECK (analysis IS NULL OR jsonb_typeof(analysis) = 'object')
);
CREATE INDEX student_resumes_profile_updated_idx ON public.student_resumes (profile_id, updated_at DESC);
ALTER TABLE public.student_resumes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.student_resumes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_resumes TO authenticated;
GRANT ALL ON TABLE public.student_resumes TO service_role;
CREATE POLICY student_resumes_owner_or_admin ON public.student_resumes FOR ALL TO authenticated USING (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))) WITH CHECK (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TABLE public.student_learning_roadmaps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_job_listing_id uuid REFERENCES public.job_listings(id) ON DELETE SET NULL,
  target_job_title text NOT NULL,
  target_company_name text NOT NULL DEFAULT '',
  target_job_source_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_learning_roadmaps_source_url_web CHECK (target_job_source_url IS NULL OR target_job_source_url ~ '^https?://'),
  CONSTRAINT student_learning_roadmaps_id_profile_unique UNIQUE (id, profile_id)
);
CREATE INDEX student_learning_roadmaps_profile_updated_idx ON public.student_learning_roadmaps (profile_id, updated_at DESC);
CREATE INDEX student_learning_roadmaps_target_job_idx ON public.student_learning_roadmaps (target_job_listing_id);
ALTER TABLE public.student_learning_roadmaps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.student_learning_roadmaps FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_learning_roadmaps TO authenticated;
GRANT ALL ON TABLE public.student_learning_roadmaps TO service_role;
CREATE POLICY student_learning_roadmaps_owner_or_admin ON public.student_learning_roadmaps FOR ALL TO authenticated USING (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))) WITH CHECK (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TABLE public.student_learning_roadmap_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  position smallint NOT NULL,
  skill_name text NOT NULL,
  resource_title text,
  resource_url text,
  practice_project text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'not_started',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_learning_roadmap_steps_owner_fk FOREIGN KEY (roadmap_id, profile_id) REFERENCES public.student_learning_roadmaps(id, profile_id) ON DELETE CASCADE,
  CONSTRAINT student_learning_roadmap_steps_position_positive CHECK (position > 0),
  CONSTRAINT student_learning_roadmap_steps_status_valid CHECK (status IN ('not_started', 'in_progress', 'completed')),
  CONSTRAINT student_learning_roadmap_steps_resource_url_web CHECK (resource_url IS NULL OR resource_url ~ '^https?://'),
  CONSTRAINT student_learning_roadmap_steps_unique_position UNIQUE (roadmap_id, position)
);
CREATE INDEX student_learning_roadmap_steps_roadmap_idx ON public.student_learning_roadmap_steps (roadmap_id);
CREATE INDEX student_learning_roadmap_steps_profile_roadmap_idx ON public.student_learning_roadmap_steps (profile_id, roadmap_id, position);
ALTER TABLE public.student_learning_roadmap_steps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.student_learning_roadmap_steps FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_learning_roadmap_steps TO authenticated;
GRANT ALL ON TABLE public.student_learning_roadmap_steps TO service_role;
CREATE POLICY student_learning_roadmap_steps_owner_or_admin ON public.student_learning_roadmap_steps FOR ALL TO authenticated USING (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))) WITH CHECK (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

COMMENT ON TABLE public.student_projects IS 'Private student-owned project records; descriptions and skills are self-reported, not independently verified.';
COMMENT ON TABLE public.student_certifications IS 'Private student-owned certification claims; records remain unverified unless a separate review process is added.';
COMMENT ON TABLE public.student_resumes IS 'Private editable resume versions and analysis results owned by each student.';
COMMENT ON TABLE public.student_learning_roadmaps IS 'Private learning plans tied to real job listing snapshots and student skill gaps.';
COMMENT ON TABLE public.student_learning_roadmap_steps IS 'Private student-owned skill development steps for saved job-specific roadmaps.';