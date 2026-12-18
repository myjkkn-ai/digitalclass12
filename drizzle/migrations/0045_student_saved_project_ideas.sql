CREATE TABLE public.student_saved_project_ideas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  idea_key text NOT NULL CHECK (char_length(idea_key) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_saved_project_ideas_profile_key_unique UNIQUE (profile_id, idea_key)
);
ALTER TABLE public.student_saved_project_ideas ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.student_saved_project_ideas TO authenticated;
CREATE POLICY "Students can read their saved project ideas"
  ON public.student_saved_project_ideas FOR SELECT TO authenticated
  USING (profile_id = (select auth.uid()));
CREATE POLICY "Students can save their own project ideas"
  ON public.student_saved_project_ideas FOR INSERT TO authenticated
  WITH CHECK (profile_id = (select auth.uid()));
CREATE POLICY "Students can remove their own saved project ideas"
  ON public.student_saved_project_ideas FOR DELETE TO authenticated
  USING (profile_id = (select auth.uid()));