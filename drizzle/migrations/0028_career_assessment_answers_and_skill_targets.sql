ALTER TABLE public.student_skills
  ADD COLUMN target_percentage smallint;

ALTER TABLE public.student_skills
  ADD CONSTRAINT student_skills_target_percentage_range
  CHECK (target_percentage IS NULL OR target_percentage BETWEEN 0 AND 100);

CREATE TABLE public.student_skill_assessment_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES public.student_skill_assessments(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id text NOT NULL,
  topic text NOT NULL,
  selected_index smallint NOT NULL,
  correct_index smallint NOT NULL,
  is_correct boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_skill_assessment_answers_selected_index_range CHECK (selected_index BETWEEN 0 AND 3),
  CONSTRAINT student_skill_assessment_answers_correct_index_range CHECK (correct_index BETWEEN 0 AND 3),
  CONSTRAINT student_skill_assessment_answers_assessment_question_unique UNIQUE (assessment_id, question_id)
);

CREATE INDEX student_skill_assessment_answers_assessment_idx
  ON public.student_skill_assessment_answers (assessment_id);
CREATE INDEX student_skill_assessment_answers_owner_assessment_idx
  ON public.student_skill_assessment_answers (profile_id, assessment_id);

ALTER TABLE public.student_skill_assessment_answers ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.student_skill_assessment_answers TO authenticated;
GRANT ALL ON public.student_skill_assessment_answers TO service_role;

CREATE POLICY student_skill_assessment_answers_select_owner_or_admin
  ON public.student_skill_assessment_answers
  FOR SELECT
  TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );