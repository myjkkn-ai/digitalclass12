CREATE TABLE public.student_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_name text NOT NULL CHECK (char_length(trim(student_name)) BETWEEN 1 AND 100),
  student_class text NOT NULL CHECK (char_length(trim(student_class)) BETWEEN 1 AND 40),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 5000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'resolved')),
  admin_reply text NOT NULL DEFAULT '' CHECK (char_length(admin_reply) <= 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_feedback TO authenticated;
GRANT ALL ON public.student_feedback TO service_role;

ALTER TABLE public.student_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can submit their own feedback"
ON public.student_feedback FOR INSERT TO authenticated
WITH CHECK (student_id = (SELECT auth.uid()));

CREATE POLICY "Students see their own feedback and admins see all"
ON public.student_feedback FOR SELECT TO authenticated
USING (
  student_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
);

CREATE POLICY "Admins can update student feedback"
ON public.student_feedback FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE POLICY "Admins can delete student feedback"
ON public.student_feedback FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE INDEX student_feedback_owner_created_idx ON public.student_feedback (student_id, created_at DESC);
CREATE INDEX student_feedback_status_created_idx ON public.student_feedback (status, created_at DESC);
CREATE INDEX student_feedback_created_idx ON public.student_feedback (created_at DESC);