REVOKE ALL ON public.student_feedback FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_feedback TO authenticated;