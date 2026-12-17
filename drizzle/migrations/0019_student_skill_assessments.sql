CREATE TABLE public.student_skill_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assessment_type text NOT NULL CHECK (assessment_type IN ('technical', 'coding', 'aptitude', 'communication')),
  score_percent smallint NOT NULL CHECK (score_percent BETWEEN 0 AND 100),
  question_count smallint NOT NULL CHECK (question_count BETWEEN 1 AND 100),
  correct_count smallint NOT NULL CHECK (correct_count BETWEEN 0 AND question_count),
  strengths text[] NOT NULL DEFAULT '{}'::text[],
  improvement_areas text[] NOT NULL DEFAULT '{}'::text[],
  completed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX student_skill_assessments_profile_completed_idx
  ON public.student_skill_assessments (profile_id, completed_at DESC);

GRANT SELECT ON public.student_skill_assessments TO authenticated;
GRANT ALL ON public.student_skill_assessments TO service_role;

ALTER TABLE public.student_skill_assessments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students and administrators can read skill assessment results"
  ON public.student_skill_assessments
  FOR SELECT
  TO authenticated
  USING (
    profile_id = (select auth.uid())
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'moderator'::public.app_role))
  );