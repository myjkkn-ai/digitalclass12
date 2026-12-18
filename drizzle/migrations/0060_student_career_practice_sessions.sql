CREATE TABLE public.student_career_practice_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  practice_type text NOT NULL CHECK (practice_type IN ('mock_interview', 'group_discussion')),
  track text NOT NULL CHECK (char_length(track) BETWEEN 1 AND 120),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ta')),
  score_percent smallint NOT NULL CHECK (score_percent BETWEEN 0 AND 100),
  feedback jsonb NOT NULL CHECK (jsonb_typeof(feedback) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX student_career_practice_sessions_owner_completed_idx
  ON public.student_career_practice_sessions (profile_id, completed_at DESC);

ALTER TABLE public.student_career_practice_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY student_career_practice_sessions_select_own
  ON public.student_career_practice_sessions
  FOR SELECT TO authenticated
  USING (profile_id = (select auth.uid()) AND (select public.is_current_user_active()));

CREATE POLICY student_career_practice_sessions_delete_own
  ON public.student_career_practice_sessions
  FOR DELETE TO authenticated
  USING (profile_id = (select auth.uid()) AND (select public.is_current_user_active()));

REVOKE ALL ON TABLE public.student_career_practice_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.student_career_practice_sessions TO authenticated;
GRANT ALL ON TABLE public.student_career_practice_sessions TO service_role;