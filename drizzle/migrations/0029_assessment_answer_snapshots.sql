ALTER TABLE public.student_skill_assessment_answers
  ADD COLUMN question_prompt text NOT NULL DEFAULT '',
  ADD COLUMN selected_answer text NOT NULL DEFAULT '',
  ADD COLUMN correct_answer text NOT NULL DEFAULT '';