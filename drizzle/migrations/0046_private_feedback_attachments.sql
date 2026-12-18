ALTER TABLE public.student_feedback
  ADD COLUMN attachment_path text,
  ADD COLUMN attachment_mime_type text,
  ADD COLUMN attachment_size_bytes bigint;

ALTER POLICY "Students can submit their own feedback"
  ON public.student_feedback
  WITH CHECK (
    student_id = (select auth.uid())
    AND status = 'pending'
    AND admin_reply = ''
    AND (
      (attachment_path IS NULL AND attachment_mime_type IS NULL AND attachment_size_bytes IS NULL)
      OR (
        attachment_path LIKE ((select auth.uid())::text || '/%')
        AND attachment_mime_type IN ('image/jpeg', 'image/png', 'image/webp')
        AND attachment_size_bytes BETWEEN 1 AND 5242880
      )
    )
  );

CREATE POLICY "Feedback image owners and admins can view"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'student-feedback-attachments'
    AND (
      (storage.foldername(name))[1] = (select auth.uid())::text
      OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    )
  );

CREATE POLICY "Students can upload their own feedback images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'student-feedback-attachments'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

CREATE POLICY "Feedback image owners and admins can remove"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'student-feedback-attachments'
    AND (
      (storage.foldername(name))[1] = (select auth.uid())::text
      OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    )
  );