REVOKE INSERT, UPDATE, DELETE ON public.student_feedback FROM authenticated;
GRANT INSERT (student_id, student_name, student_class, rating, message) ON public.student_feedback TO authenticated;
GRANT UPDATE (status, admin_reply, updated_at) ON public.student_feedback TO authenticated;
GRANT DELETE ON public.student_feedback TO authenticated;

DROP POLICY "Students can submit their own feedback" ON public.student_feedback;
CREATE POLICY "Students can submit their own feedback"
ON public.student_feedback FOR INSERT TO authenticated
WITH CHECK (
  student_id = (SELECT auth.uid())
  AND status = 'pending'
  AND admin_reply = ''
);