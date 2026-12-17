CREATE TYPE public.app_role AS ENUM ('admin', 'moderator');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
GRANT USAGE ON TYPE public.app_role TO authenticated, service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE POLICY "Users can read their roles and admins can read all roles"
ON public.user_roles FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  avatar_url text,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX profiles_display_name_lower_idx ON public.profiles (lower(display_name));
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users and admins can read profiles"
ON public.profiles FOR SELECT TO authenticated
USING (id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Users can create their own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "Users can edit their own profile and admins can manage all profiles"
ON public.profiles FOR UPDATE TO authenticated
USING (id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK (id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''), NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();

CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  image_path text,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.subjects TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.subjects TO authenticated;
GRANT ALL ON public.subjects TO service_role;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anonymous visitors can read published subjects"
ON public.subjects FOR SELECT TO anon USING (is_published);
CREATE POLICY "Users can read published subjects and admins can read all"
ON public.subjects FOR SELECT TO authenticated
USING (is_published OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can create subjects"
ON public.subjects FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update subjects"
ON public.subjects FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete subjects"
ON public.subjects FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.study_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  title text NOT NULL,
  chapter text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  file_path text NOT NULL,
  mime_type text NOT NULL DEFAULT 'application/pdf',
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_materials_subject_id_idx ON public.study_materials(subject_id);
GRANT SELECT ON public.study_materials TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.study_materials TO authenticated;
GRANT ALL ON public.study_materials TO service_role;
ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anonymous visitors can read materials for published subjects"
ON public.study_materials FOR SELECT TO anon
USING (is_published AND EXISTS (SELECT 1 FROM public.subjects s WHERE s.id = subject_id AND s.is_published));
CREATE POLICY "Users can read published materials and admins can read all"
ON public.study_materials FOR SELECT TO authenticated
USING (
  (is_published AND EXISTS (SELECT 1 FROM public.subjects s WHERE s.id = subject_id AND s.is_published))
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
);
CREATE POLICY "Admins can create study materials"
ON public.study_materials FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update study materials"
ON public.study_materials FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete study materials"
ON public.study_materials FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  starts_at timestamptz,
  ends_at timestamptz,
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX announcements_dates_idx ON public.announcements (starts_at, ends_at);
GRANT SELECT ON public.announcements TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anonymous visitors can read active announcements"
ON public.announcements FOR SELECT TO anon
USING (is_published AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now()));
CREATE POLICY "Users can read active announcements and admins can read all"
ON public.announcements FOR SELECT TO authenticated
USING (
  (is_published AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now()))
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
);
CREATE POLICY "Admins can create announcements"
ON public.announcements FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update announcements"
ON public.announcements FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete announcements"
ON public.announcements FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  category text NOT NULL DEFAULT 'general',
  message text NOT NULL DEFAULT '',
  rating smallint,
  status text NOT NULL DEFAULT 'open',
  resolution_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feedback_rating_range CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  CONSTRAINT feedback_status_value CHECK (status IN ('open', 'in_review', 'resolved'))
);
CREATE INDEX feedback_created_at_idx ON public.feedback(created_at DESC);
CREATE INDEX feedback_status_idx ON public.feedback(status, created_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.feedback TO authenticated;
GRANT ALL ON public.feedback TO service_role;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students can submit feedback and admins can read all"
ON public.feedback FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Signed in students can create feedback"
ON public.feedback FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Admins can manage feedback"
ON public.feedback FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.chatbot_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  is_enabled boolean NOT NULL DEFAULT true,
  system_prompt text NOT NULL DEFAULT '',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.chatbot_settings TO authenticated;
GRANT ALL ON public.chatbot_settings TO service_role;
ALTER TABLE public.chatbot_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage chatbot settings"
ON public.chatbot_settings FOR ALL TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
INSERT INTO public.chatbot_settings (id) VALUES (1);

CREATE TABLE public.chatbot_knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  file_path text,
  source_name text,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chatbot_knowledge_subject_id_idx ON public.chatbot_knowledge(subject_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chatbot_knowledge TO authenticated;
GRANT ALL ON public.chatbot_knowledge TO service_role;
ALTER TABLE public.chatbot_knowledge ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage chatbot knowledge"
ON public.chatbot_knowledge FOR ALL TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.chatbot_suggested_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  question text NOT NULL,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chatbot_suggested_subject_idx ON public.chatbot_suggested_questions(subject_id);
GRANT SELECT ON public.chatbot_suggested_questions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.chatbot_suggested_questions TO authenticated;
GRANT ALL ON public.chatbot_suggested_questions TO service_role;
ALTER TABLE public.chatbot_suggested_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anonymous visitors can read published suggested questions"
ON public.chatbot_suggested_questions FOR SELECT TO anon USING (is_published);
CREATE POLICY "Users can read published suggestions and admins can read all"
ON public.chatbot_suggested_questions FOR SELECT TO authenticated
USING (is_published OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can create suggested questions"
ON public.chatbot_suggested_questions FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update suggested questions"
ON public.chatbot_suggested_questions FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete suggested questions"
ON public.chatbot_suggested_questions FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.chatbot_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_key text NOT NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  event_type text NOT NULL DEFAULT 'message',
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chatbot_usage_occurred_idx ON public.chatbot_usage_events(occurred_at DESC);
CREATE INDEX chatbot_usage_subject_idx ON public.chatbot_usage_events(subject_id, occurred_at DESC);
GRANT SELECT ON public.chatbot_usage_events TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE ON public.chatbot_usage_events TO service_role;
ALTER TABLE public.chatbot_usage_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read chatbot usage analytics"
ON public.chatbot_usage_events FOR SELECT TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.student_activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_type text NOT NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX student_activity_profile_time_idx ON public.student_activity_events(profile_id, occurred_at DESC);
CREATE INDEX student_activity_subject_time_idx ON public.student_activity_events(subject_id, occurred_at DESC);
GRANT SELECT, INSERT ON public.student_activity_events TO authenticated;
GRANT ALL ON public.student_activity_events TO service_role;
ALTER TABLE public.student_activity_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students can read and add their own activity and admins can read all"
ON public.student_activity_events FOR SELECT TO authenticated
USING (profile_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Students can add their own activity"
ON public.student_activity_events FOR INSERT TO authenticated
WITH CHECK (profile_id = (SELECT auth.uid()));

CREATE TABLE public.app_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage application settings"
ON public.app_settings FOR ALL TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
INSERT INTO public.app_settings (id) VALUES (1);

CREATE POLICY "Public can read published learning resources"
ON storage.objects FOR SELECT TO anon
USING (
  bucket_id = 'admin-learning-resources'
  AND (
    EXISTS (SELECT 1 FROM public.study_materials sm JOIN public.subjects s ON s.id = sm.subject_id WHERE sm.file_path = storage.objects.name AND sm.is_published AND s.is_published)
    OR EXISTS (SELECT 1 FROM public.subjects s WHERE s.image_path = storage.objects.name AND s.is_published)
  )
);
CREATE POLICY "Users can read published resources and admins can read all files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'admin-learning-resources'
  AND (
    EXISTS (SELECT 1 FROM public.study_materials sm JOIN public.subjects s ON s.id = sm.subject_id WHERE sm.file_path = storage.objects.name AND sm.is_published AND s.is_published)
    OR EXISTS (SELECT 1 FROM public.subjects s WHERE s.image_path = storage.objects.name AND s.is_published)
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  )
);
CREATE POLICY "Admins can upload learning resources"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'admin-learning-resources' AND (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update learning resources"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'admin-learning-resources' AND (SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK (bucket_id = 'admin-learning-resources' AND (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete learning resources"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'admin-learning-resources' AND (SELECT public.has_role((SELECT auth.uid()), 'admin')));